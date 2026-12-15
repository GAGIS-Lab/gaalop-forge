<template>
  <article class="panel operations">
    <header>
      <strong>Operations</strong><span class="push"></span>
      <button title="Import design" @click="file.click()"><FolderOpenOutlined /></button>
      <button title="Export design" @click="downloadText(JSON.stringify(d, null, 2), 'qca.qdesign.json')">
        <DownloadOutlined />
      </button>
      <input ref="file" hidden type="file" accept=".json" @change="open" />
    </header>
    <div class="palette">
      <section v-for="[label, names] in groups" :key="label">
        <div>{{ label }}</div>
        <button
          v-for="g in names"
          :key="g"
          :class="color(g)"
          :title="gateLabels[g]"
          :disabled="d.qubits === 1 && g.startsWith('C')"
          :aria-pressed="pending?.g === g"
          draggable="true"
          @dragstart="start($event, g)"
          @dragend="drag = null"
          @click="pending = pending?.g === g ? null : { g }"
        >
          {{ g }}
        </button>
      </section>
    </div>
    <footer>
      <button v-if="pending" class="text" @click="pending = null">Cancel {{ pending.g }}</button>
      <span v-else>{{ hint }}</span>
    </footer>
  </article>
  <article class="panel circuit" @keydown.esc="pending = null">
    <header>
      <strong>Circuit</strong>
      <select aria-label="Example circuit" :value="d.name" @change="loadExample($event.target.value)">
        <option v-if="d.name === 'custom'" value="custom" disabled>Custom circuit</option>
        <option v-for="(label, key) in examples" :key="key" :value="key">{{ label }}</option>
      </select>
      <button title="Undo circuit edit" :disabled="!composer.history.length" @click="composer.undo()">
        <UndoOutlined />
      </button>
      <button title="Clear circuit" @click="loadExample('empty')"><ClearOutlined /></button>
      <span class="push"></span>
      <button title="Previous step" :disabled="!d.step" @click="inspect(d.step - 1)"><LeftOutlined /></button>
      <b>Step {{ d.step }} / {{ d.gates.length }}</b>
      <button title="Next step" :disabled="d.step === d.gates.length" @click="inspect(d.step + 1)">
        <RightOutlined />
      </button>
      <button title="Final state" :disabled="d.step === d.gates.length" @click="inspect(d.gates.length)">
        <StepForwardOutlined />
      </button>
    </header>
    <div ref="viewport" class="viewport">
      <div class="board" :style="{ '--count': d.qubits, '--steps': d.gates.length + 1 }">
        <div class="wires">
          <div v-for="q in d.qubits" :key="q" class="wire">
            <button :title="'Edit input q' + q" :aria-pressed="wire === q" @click="input(q)">
              q{{ q }} <span>{{ ket(d.initial[q - 1]) }}</span>
            </button>
          </div>
        </div>
        <div v-for="(gate, i) in columns" :key="i" class="column" :class="{ current: gate && i + 1 === d.step }">
          <button v-if="gate" class="index" :title="'Inspect step ' + (i + 1)" @click="inspect(i + 1)">
            {{ i + 1 }}{{ d.observe.includes(i + 1) ? " •" : "" }}
          </button>
          <div class="slots">
            <span
              v-if="gate && other(gate)"
              class="connector"
              :class="color(gate[0])"
              :style="connector(gate)"
            ></span>
            <div v-for="q in d.qubits" :key="q" class="cell" @dragover.prevent @drop.prevent="drop(i, q)">
              <button
                v-if="gate && [gate[1], other(gate)].includes(q)"
                class="node"
                :class="[
                  color(gate[0]),
                  { control: gate[2] === q, target: !!gate[2] && gate[1] === q, sign: gate[0] === 'UB' && q === 1 },
                ]"
                :title="gateLabels[gate[0]] + ' · step ' + (i + 1) + ' · q' + q"
                draggable="true"
                @dragstart="start($event, gate[0], i, q)"
                @dragend="drag = null"
                @click="pending ? place(i, q) : inspect(i + 1)"
              >
                {{ symbol(gate, q) }}
              </button>
              <button
                v-else
                class="slot"
                :class="{
                  visible: !gate || pending || drag,
                  chosen: pending?.control === q && pending?.index === i,
                }"
                :title="'Insert at step ' + (i + 1) + ' on q' + q"
                @click="place(i, q)"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <footer>
      <div class="detail">
        <div v-if="pending">{{ pending.g }} · {{ hint }}</div>
        <div v-else-if="current">{{ gateLabels[current[0]] }} · {{ wireLabel }}</div>
        <div v-else>Input state · q1 is the most significant bit</div>
        <code :title="expression">{{ expression }}</code>
      </div>
      <label v-if="current?.[0].startsWith('R')">
        <input
          type="number"
          aria-label="Rotation angle"
          min="-360"
          max="360"
          step="any"
          :value="current[3]"
          @change="rotation"
        />°
      </label>
      <button v-if="d.gameAngles" class="text" @click="game = true">Game parameters</button>
      <button v-if="current?.[0] === 'CX'" title="Swap control and target" @click="swap"><SwapOutlined /></button>
      <button title="Pin this step for Run" :aria-pressed="d.observe.includes(d.step)" @click="pin">
        <PushpinOutlined />
      </button>
      <button v-if="current" title="Delete gate" @click="remove"><DeleteOutlined /></button>
    </footer>
    <GameSettings v-if="game && d.gameAngles" :composer="composer" @close="game = false" />
  </article>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import {
  ClearOutlined,
  DeleteOutlined,
  DownloadOutlined,
  FolderOpenOutlined,
  LeftOutlined,
  PushpinOutlined,
  RightOutlined,
  StepForwardOutlined,
  SwapOutlined,
  UndoOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { downloadText } from "../fileAccess.js";
import { example, examples, gateLabels, groups, parseVisual, protocol } from "./circuitDesign.js";
import GameSettings from "./GameSettings.vue";
const props = defineProps({ composer: Object, wire: Number });
const emit = defineEmits(["input", "inspect"]);
const d = computed(() => props.composer.design);
const columns = computed(() => [...d.value.gates, null]);
const current = computed(() => d.value.gates[d.value.step - 1]);
const viewport = ref(),
  file = ref(),
  game = ref(false),
  pending = ref(null),
  drag = ref(null);
const hint = computed(() => {
  const p = pending.value;
  if (!p) return "Drag a gate, or select one and click a slot.";
  if (p.control) return "Choose a different target wire.";
  return p.g.startsWith("C") ? "Choose the control wire." : "Choose a wire and step.";
});
const expression = computed(() =>
  d.value.step ? props.composer.generated.ops[d.value.step - 1] : props.composer.generated.states[0]
);
const wireLabel = computed(() => {
  const [g, t, c] = current.value;
  if (g.startsWith("J")) return "q1, q2";
  if (g === "UB") return "q2 with q1 parity";
  return (c ? "q" + c + " → " : "") + "q" + t;
});
function color(g) {
  return ["CX", "CZ", "UB"].includes(g) ? "teal" : /^[RSTJ]/.test(g) ? "purple" : "blue";
}
function other([g, , c]) {
  return g.startsWith("J") ? 2 : g === "UB" ? 1 : c;
}
function connector(gate) {
  const a = gate[1],
    b = other(gate);
  return {
    top: ((Math.min(a, b) - 0.5) * 100) / d.value.qubits + "%",
    height: (Math.abs(a - b) * 100) / d.value.qubits + "%",
  };
}
function symbol([g, , c], q) {
  if (c === q) return "";
  if (g === "UB" && q === 1) return "±";
  return protocol[g] || (g === "CX" ? "+" : g === "CZ" ? "Z" : g);
}
function ket(s) {
  return s.theta === 0 ? "|0⟩" : s.theta === Math.PI ? "|1⟩" : "|ψ⟩";
}
function loadExample(key) {
  props.composer.replace(example(key, d.value.qubits));
}
async function open(event) {
  const chosen = event.target.files[0];
  event.target.value = "";
  if (!chosen) return;
  try {
    if (chosen.size > 1024 * 1024) throw new Error("Choose a design smaller than 1 MiB.");
    props.composer.replace(parseVisual(await chosen.text()));
  } catch (e) {
    message.error(e.message);
  }
}
function inspect(step) {
  pending.value = null;
  d.value.step = step;
  emit("inspect");
}
function input(q) {
  if (pending.value) place(d.value.gates.length, q);
  else emit("input", q);
}
watch(
  () => props.composer.version,
  () => {
    pending.value = null;
    drag.value = null;
    game.value = false;
  }
);
watch(
  [() => d.value.step, () => props.composer.version],
  () => {
    const el = viewport.value.querySelector(".current");
    if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    else viewport.value.scrollLeft = 0;
  },
  { flush: "post" }
);
function start(event, g, index, wire) {
  pending.value = null;
  drag.value = { g, index, wire };
  event.dataTransfer.setData("text/plain", g);
  event.dataTransfer.effectAllowed = index === undefined ? "copy" : "move";
}
function place(index, q) {
  const p = pending.value;
  if (!p) {
    message.info("Select a gate in Operations first.");
    return;
  }
  if (p.g.startsWith("C")) {
    if (!p.control) {
      pending.value = { ...p, index, control: q };
      return;
    }
    if (q === p.control) return;
    insert(p.index, [p.g, q, p.control]);
  } else insert(index, p.g.startsWith("R") ? [p.g, q, null, 90] : [p.g, q]);
  pending.value = null;
}
function drop(index, q) {
  const item = drag.value;
  drag.value = null;
  if (!item) return;
  if (item.index === undefined) {
    pending.value = item;
    place(index, q);
    return;
  }
  const gate = [...d.value.gates[item.index]];
  if (!protocol[item.g]) {
    const endpoint = gate[2] === item.wire ? 2 : 1;
    if (q !== gate[3 - endpoint]) gate[endpoint] = q;
  }
  insert(Math.min(index, d.value.gates.length - 1), gate, item.index);
}
function insert(index, gate, from) {
  props.composer.edit((design) => {
    const pinned = design.observe.map((step) => design.gates[step - 1]);
    if (from !== undefined) design.gates.splice(from, 1);
    design.gates.splice(index, 0, gate);
    // Pins follow the same operation when steps are inserted or moved.
    design.observe = design.observe.map((step, i) => {
      if (step === 0) return 0;
      if (step - 1 === from) return index + 1;
      return design.gates.indexOf(pinned[i]) + 1;
    });
    design.step = index + 1;
  });
  emit("inspect");
}
function remove() {
  pending.value = null;
  props.composer.edit((design) => {
    design.observe = design.observe
      .filter((step) => step !== design.step)
      .map((step) => step > design.step ? step - 1 : step);
    design.step--;
    design.gates.splice(design.step, 1);
  });
}
function swap() {
  props.composer.edit(() => {
    const g = current.value;
    [g[1], g[2]] = [g[2], g[1]];
  });
}
function rotation(event) {
  const a = event.target.valueAsNumber;
  if (Number.isFinite(a) && Math.abs(a) <= 360)
    props.composer.edit(() => {
      current.value[3] = a;
    });
  else event.target.value = current.value[3];
}
function pin() {
  props.composer.edit((design) => {
    const { step, observe } = design;
    design.observe = observe.includes(step) ? observe.filter((i) => i !== step) : [...observe, step];
  });
}
</script>

<style scoped>
.blue {
  --ink: #315fec;
  --tint: #eaf0ff;
  --edge: #cadbff;
}
.purple {
  --ink: #8051ce;
  --tint: #f2edff;
  --edge: #e1d7ff;
}
.teal {
  --ink: #008380;
  --tint: #e1f7f4;
  --edge: #afe8e2;
}
.palette {
  flex: 1;
  overflow: auto;
  padding: 12px 14px;
  color: #516889;
}
.palette section {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  margin-bottom: 12px;
}
.palette section div {
  grid-column: 1/-1;
}
.palette button,
.node,
.slot {
  border-radius: 6px;
  font-weight: 600;
  font-size: 15px;
  cursor: grab;
  height: 36px;
  color: var(--ink);
  background: var(--tint);
  border: 1px solid var(--edge);
}
.palette button[aria-pressed="true"],
.palette button:enabled:hover,
.node {
  background: var(--ink);
  color: white;
  border-color: var(--ink);
}
footer {
  background: #f9fbff;
  min-height: 54px;
  display: flex;
  align-items: center;
  gap: 6px;
  border-top: 1px solid #e2ebfa;
  padding: 6px 13px;
  font-size: 12px;
  color: #536b8d;
}
.operations footer {
  background: white;
}
.operations footer button {
  margin: auto;
}
@media (max-height: 760px) {
  .operations footer {
    font-size: 11px;
    min-height: 32px;
  }
  .operations .palette section {
    margin-bottom: 4px;
    gap: 3px;
  }
  .operations .palette button {
    height: 26px;
  }
  .operations .palette {
    padding: 5px 10px;
  }
}
.viewport {
  flex: 1;
  overflow: auto;
  background: radial-gradient(#dce7fa 0.65px, transparent 0.8px) 0 0/15px 15px;
}
.board {
  position: relative;
  display: grid;
  height: 100%;
  min-height: calc(30px + var(--count) * 40px);
  min-width: calc(120px + var(--steps) * 56px);
  padding: 4px 15px 4px 98px;
  grid-template-columns: repeat(var(--steps), 1fr);
}
.column,
.wires {
  position: relative;
  display: flex;
  align-items: center;
  padding-top: 22px;
}
.wires {
  position: absolute;
  inset: 4px 15px 4px 12px;
  flex-direction: column;
  justify-content: center;
}
.wire {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  height: min(calc(100% / var(--count)), 67px);
}
.wire button {
  width: 74px;
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 600;
  color: #253754;
}
.wire span {
  color: #2455ff;
  font:
    14px Consolas,
    monospace;
}
.wire:after {
  content: "";
  height: 1px;
  background: #87a5dc;
  margin-left: 10px;
  flex: 1;
}
.index {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  font:
    12px Consolas,
    monospace;
}
.current:before {
  content: "";
  position: absolute;
  inset: 1px auto 1px 50%;
  width: 52px;
  transform: translateX(-50%);
  border-radius: 6px;
  border: 1px solid #d2e2ff;
  background: #dbe8ff99;
}
.current .index {
  font-weight: bold;
  color: #2455ff;
}
.slots {
  position: relative;
  width: 100%;
  height: min(100%, calc(var(--count) * 67px));
  display: grid;
  grid-template-rows: repeat(var(--count), 1fr);
}
.cell {
  display: grid;
  place-items: center;
  position: relative;
}
.slot,
.node {
  position: relative;
  width: 34px;
  height: 34px;
  padding: 0;
  display: grid;
  place-items: center;
}
.slot {
  opacity: 0;
  cursor: pointer;
  background: #f7faff;
  border: 1px dashed #bcd2ff;
  color: #7995cb;
}
.slot.visible,
.cell:hover .slot,
.slot:focus {
  opacity: 1;
}
.slot.chosen {
  background: #008380;
  color: white;
}
.node.control {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}
.node.target,
.node.sign {
  background: white;
  border: 2px solid var(--ink);
  color: var(--ink);
  border-radius: 50%;
  font-size: 19px;
}
.node.sign {
  width: 22px;
  height: 22px;
  font-size: 13px;
}
.current .node {
  outline: 2px solid var(--ink);
  outline-offset: 3px;
}
.connector {
  position: absolute;
  left: calc(50% - 1px);
  width: 2px;
  background: var(--ink);
}
.detail {
  min-width: 0;
  flex: 1;
  line-height: 19px;
}
.detail code {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #173971;
  font:
    13px Consolas,
    monospace;
}
input[type="number"] {
  width: 62px;
  padding: 3px;
  border: 1px solid #cedaf0;
  border-radius: 4px;
}
@media (max-height: 925px) {
  .palette {
    padding: 6px 11px;
  }
  .palette section {
    margin-bottom: 5px;
    gap: 4px;
  }
  .palette button {
    height: 30px;
  }
  footer {
    min-height: 42px;
    padding: 4px 9px;
  }
  .board {
    min-height: calc(30px + var(--count) * 36px);
  }
  .node,
  .slot {
    height: 28px;
    width: 28px;
  }
  .current .node {
    outline-offset: 2px;
  }
}
</style>
