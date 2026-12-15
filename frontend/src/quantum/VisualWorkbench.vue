<template>
  <section class="q-visual">
    <div class="top">
      <CircuitEditor :composer="composer" :wire="wire" @input="editInput" @inspect="inspect" />
      <article class="panel source" :class="{ wide }">
        <header class="source-tabs">
          <button v-for="[key, label] in panes" :key="key" :aria-pressed="pane === key" @click="pane = key">
            {{ label }}
          </button>
          <span class="push"></span>
          <button
            :title="
              pane === 'math'
                ? d.step
                  ? 'Expand gate matrix'
                  : 'Inspect input state'
                : wide
                  ? 'Close expanded view'
                  : 'Expand code'
            "
            @click="expand"
          >
            <FullscreenExitOutlined v-if="wide" /><FullscreenOutlined v-else />
          </button>
        </header>
        <template v-if="pane === 'math'">
          <GateMath :key="d.step" :design="d" :generated="generated" @source="showSource" @expand="expand" />
          <button
            class="verification"
            :class="{ bad: localError || (localCheck && !localCheck.ok) }"
            @click="verification = 'browser'"
          >
            <template v-if="localCheck">
              <b>{{ localCheck.ok ? "✓ Consistent" : "Mismatch" }}</b>
              <span>Δα {{ sci(localCheck.amplitudeError) }}</span>
              <span>F {{ localCheck.fidelity.toFixed(6) }}</span>
            </template>
            <b v-else>{{ localError ? "Check unavailable" : "Checking…" }}</b>
            <b>Browser details ↗</b>
          </button>
        </template>
        <pre v-else-if="pane === 'code'" class="listing">{{
          output?.code || (running ? "Compiling…" : "Run with code generation enabled to see the output.")
        }}</pre>
        <div v-else ref="listing" class="listing">
          <div
            v-for="(line, i) in lines"
            :key="i"
            class="line"
            :class="{ highlight: highlight.includes(i + 1), comment: line.startsWith('//') }"
          >
            <span>{{ i + 1 }}</span
            ><code
              ><b>{{ prefix(line) }}</b
              >{{ line.slice(prefix(line).length) }}</code
            >
          </div>
          <div v-if="!lines.length" class="muted">
            No free inputs. Select Free θ, φ, χ or Free α in the input panel, or add a rotation.
          </div>
        </div>
        <nav v-if="pane === 'script'" aria-label="Script sections">
          <button v-for="(title, key) in tabs" :key="key" :aria-pressed="tab === key" @click="tab = key">
            {{ title }}
          </button>
          <button class="text" :disabled="busy" @click="$emit('review')">Apply to Script Workbench</button>
        </nav>
        <nav v-else-if="pane === 'code'" class="code-actions" aria-label="Generated code actions">
          <span>{{ output?.language || "" }}</span>
          <span class="push"></span>
          <button class="text" :disabled="!output?.code" @click="$emit('copy')">
            {{ copied ? "Copied" : "Copy" }}
          </button>
          <FileSaveButton
            label="generated code"
            compact
            :busy="saving"
            :disabled="busy || !output?.code"
            @save="$emit('save')"
          />
        </nav>
      </article>
    </div>
    <div class="rail" :class="{ failed: issue }" role="status">
      <button class="origin" title="Compare GAALOP states" @click="verification = 'backend'">
        {{ check?.ok ? "GAALOP verified" : "Browser preview" }}
      </button>
      <code>{{ name }}</code>
      <span>ΣP = {{ total.toFixed(6) }}</span>
      <span v-if="server">Residual = {{ server.residualNorm.toExponential(2) }}</span>
      <button
        class="status-check"
        :class="{ bad: localError || (local && !local.passed) }"
        @click="verification = 'browser'"
      >
        {{
          local
            ? (local.passed ? "✓ Browser " : "! Browser ") +
              local.checks.filter((r) => r.ok).length +
              "/" +
              local.checks.length +
              " · " +
              (local.passed ? "Consistent" : "Review") +
              " ↗"
            : localError
              ? "Check failed"
              : "Checking…"
        }}
      </button>
      <button class="bell-test" @click="verification = 'bell'">Bell sign test</button>
      <button v-if="notice" class="notice" :title="notice" @click="showNotice">{{ notice }}</button>
      <span class="push"></span>
      <label v-for="(label, i) in views" :key="label">
        <input type="checkbox" v-model="visible[i]" :disabled="shown === 1 && visible[i]" />{{ label }}
      </label>
    </div>
    <GateMatrix
      v-if="matrixOpen && d.step"
      :design="d"
      :generated="generated"
      @close="matrixOpen = false"
      @source="showSource"
    />
    <VerificationDialog
      v-if="verification"
      :composer="composer"
      :local="local"
      :local-error="localError"
      :server-checks="serverChecks"
      :output="output"
      :bell="verification === 'bell'"
      :start-backend="verification === 'backend'"
      :busy="busy"
      :running="running"
      :status="status"
      :stale="stale"
      :message="message"
      @close="verification = ''"
      @run-all="$emit('runAll')"
    />
    <dialog ref="details" class="notice-dialog">
      <p>{{ notice }}</p>
      <button class="text" @click="details.close()">Close</button>
    </dialog>
    <div class="bottom" :style="{ gridTemplateColumns: widths }">
      <article v-show="visible[0]" class="panel">
        <header>
          <strong>Probabilities</strong><span class="muted">{{ rows.length }} of {{ state.length }}</span
          ><span class="push"></span>
          <div class="segment">
            <button :aria-pressed="!all" @click="all = false">Nonzero</button>
            <button :aria-pressed="all" @click="all = true">All</button>
          </div>
        </header>
        <div class="plot" :class="{ dense: rows.length > 8 }">
          <div v-for="tick in [0, 1, 2, 3, 4]" :key="tick" class="gridline" :style="{ bottom: tick * 25 + '%' }">
            <span>{{ percent((tick * scale) / 4) }}</span>
          </div>
          <button
            v-for="r in rows"
            :key="r.label"
            :class="{ focus: r.label === selected }"
            class="bar"
            :title="r.label + ' · ' + percent(r.p)"
            @click="choose(r.label)"
          >
            <i :style="{ height: Math.min(100, (100 * r.p) / scale) + '%' }"
              ><span v-if="rows.length <= 8">{{ percent(r.p) }}</span></i
            >
            <code>{{ r.label }}</code>
          </button>
        </div>
      </article>
      <article v-show="visible[1]" class="panel">
        <header>
          <strong>Complex amplitudes</strong><span class="push"></span>
          <button v-if="!visible[0]" @click="all = !all">{{ all ? "Nonzero" : "All" }}</button>
          <span class="muted">q1 → q{{ d.qubits }}</span>
        </header>
        <div ref="table" class="table">
          <table>
            <thead>
              <tr>
                <th>Basis</th>
                <th>Real</th>
                <th>Imag.</th>
                <th>Phase</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in rows"
                :key="r.label"
                tabindex="0"
                :class="{ focus: selected === r.label }"
                @click="choose(r.label)"
                @keydown.enter="choose(r.label)"
                :title="'P = ' + r.p + ' · ' + r.x + ' + i(' + r.y + ')'"
              >
                <td>|{{ r.label }}⟩</td>
                <td>{{ format(r.x) }}</td>
                <td>{{ format(r.y) }}</td>
                <td>
                  <template v-if="r.p > 1e-24"
                    ><i class="phase" :style="{ transform: 'rotate(' + -r.angle + 'deg)' }"></i
                    >{{ r.angle }}°</template
                  ><template v-else>—</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="d.gameAngles" class="payoff" title="Computed from final probabilities">
          <strong>Final payoffs</strong><span>Alice {{ scores[0].toFixed(4) }}</span
          ><span>Bob {{ scores[1].toFixed(4) }}</span>
        </div>
      </article>
      <article v-show="visible[2]" class="panel">
        <header>
          <strong>Bloch sphere</strong><span class="push"></span>
          <select v-model.number="wire" aria-label="Bloch qubit">
            <option v-for="i in d.qubits" :key="i" :value="i">q{{ i }}</option>
          </select>
          <div class="segment">
            <button :aria-pressed="!atStep" @click="atStep = false">Input</button>
            <button :aria-pressed="atStep" @click="atStep = true">At step</button>
          </div>
        </header>
        <QuantumInput
          :key="composer.version + '-' + wire"
          :state="d.initial[wire - 1]"
          :wire="wire"
          :vector="atStep ? reduced(state, d.qubits, wire) : null"
          @change="setInput"
        />
      </article>
    </div>
  </section>
</template>
<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from "vue";
import { FullscreenOutlined, FullscreenExitOutlined } from "@ant-design/icons-vue";
import FileSaveButton from "../components/FileSaveButton.vue";
import GateMath from "./GateMath.vue";
import GateMatrix from "./GateMatrix.vue";
import VerificationDialog from "./VerificationDialog.vue";
import { useVerification } from "./useVerification.js";
import { sci } from "./gateMath.js";
import CircuitEditor from "./CircuitEditor.vue";
import QuantumInput from "./QuantumInput.vue";
import { bits, compareReturned, payoff, reduced, simulate } from "./simulate.js";
const props = defineProps({
  composer: Object,
  busy: Boolean,
  running: Boolean,
  output: Object,
  stale: Boolean,
  status: String,
  message: String,
  copied: Boolean,
  saving: Boolean,
});
defineEmits(["copy", "save", "review", "runAll"]);
const d = computed(() => props.composer.design);
const generated = computed(() => props.composer.generated);
const panes = [
  ["script", "GAALOPScript"],
  ["math", "Gate Math"],
  ["code", "Generated Code"],
];
const pane = ref("math"),
  matrixOpen = ref(false),
  verification = ref("");
const { result: local, error: localError } = useVerification(() => d.value);
const localCheck = computed(() => local.value?.checks[d.value.step]);
function showSource() {
  wide.value = false;
  pane.value = "script";
  tab.value = "optimizeCode";
}
function expand() {
  if (pane.value !== "math") wide.value = !wide.value;
  else if (d.value.step) matrixOpen.value = true;
  else verification.value = "browser";
}
watch(pane, () => {
  wide.value = false;
});
const tab = ref("optimizeCode"),
  wide = ref(false),
  listing = ref(),
  table = ref(),
  details = ref();
const tabs = {
  optimizeCode: "Main",
  variableAssignments: "Assignments",
  multivectorsVisualized: "Visualize",
};
const lines = computed(() => generated.value.script[tab.value]?.split("\n") || []);
const highlight = computed(() =>
  tab.value === "optimizeCode"
    ? generated.value.loc[d.value.step]
    : tab.value === "multivectorsVisualized"
      ? [generated.value.selected.indexOf(d.value.step) + 1]
      : []
);
function prefix(line) {
  return line.match(/^\??\w+(?=\s*=)/)?.[0] || "";
}
function scrollLine() {
  const host = listing.value;
  const line = host?.querySelectorAll(".highlight").item(highlight.value.length - 1);
  if (line) host.scrollTop = line.offsetTop - host.clientHeight * 0.65;
  else if (host) host.scrollTop = 0;
}
watch([highlight, wide, pane], scrollLine, { flush: "post" });
onMounted(() => {
  scrollLine();
  window.addEventListener("keydown", escape);
  window.addEventListener("resize", scrollLine);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", escape);
  window.removeEventListener("resize", scrollLine);
});
function escape(e) {
  if (e.key === "Escape") wide.value = false;
}
const views = ["Probabilities", "Amplitudes", "Bloch sphere"];
const visible = ref([true, true, true]);
const shown = computed(() => visible.value.filter(Boolean).length);
const widths = computed(() =>
  ["1.22fr", ".96fr", "1fr"]
    .filter((_, i) => visible.value[i])
    .map((w) => "minmax(0," + w + ")")
    .join(" ")
);
const wire = ref(1),
  atStep = ref(false),
  all = ref(false);
watch(() => props.composer.version, resetView, { immediate: true });
function resetView() {
  if (pane.value === "code") pane.value = "math";
  wire.value = ["phase", "cross"].includes(d.value.name) && d.value.qubits >= 2 ? 2 : 1;
  atStep.value = !!d.value.gameAngles || ["ghz", "cross"].includes(d.value.name);
  all.value = !!d.value.gameAngles;
  tab.value = "optimizeCode";
}
function editInput(q) {
  visible.value[2] = true;
  wire.value = q;
  atStep.value = false;
}
function inspect() {
  if (pane.value === "code") pane.value = "math";
  tab.value = "optimizeCode";
  atStep.value = true;
}
function setInput(next) {
  props.composer.edit((s) => (s.initial[wire.value - 1] = next), "input-" + wire.value);
}
const name = computed(() => generated.value.states[d.value.step]);
const server = computed(() => props.output?.states[name.value]);
const serverChecks = computed(() => compareReturned(d.value, generated.value.states, props.output?.states));
const check = computed(() => serverChecks.value[d.value.step]);
const firstMismatch = computed(() => serverChecks.value.findIndex((c) => c && !c.ok));
const issue = computed(() => firstMismatch.value >= 0 || props.status === "error");
function showNotice() {
  if (firstMismatch.value >= 0) verification.value = "backend";
  else details.value.showModal();
}
const notice = computed(() => {
  if (props.running) return "Running GAALOP…";
  if (props.status === "error") return props.message;
  if (check.value && !check.value.ok) {
    const c = check.value;
    return (
      "Mismatch · " +
      (c.order
        ? "Δ amplitude " +
          c.amplitudeError.toExponential(2) +
          " · Δ probability " +
          c.probabilityError.toExponential(2)
        : "Basis order differs") +
      " · backend ΣP " +
      server.value.totalProbability
    );
  }
  if (firstMismatch.value >= 0) return "GAALOP mismatch at step " + firstMismatch.value;
  if (props.stale) return "Inputs changed · Run again";
  if (props.output?.mode === "CODE_ONLY") return "Code only · no state check";
  if (props.output && !server.value) return "Step not returned · Run to check";
  if (props.status === "idle" && props.message) return props.message;
  if (props.composer.warning) return props.composer.warning;
  if (d.value.qubits >= 4 && !server.value) return "Larger circuits may take longer to compile";
  return "";
});
const state = computed(() =>
  check.value?.ok ? server.value.real.map((x, i) => [x, server.value.imaginary[i]]) : simulate(d.value)
);
const total = computed(() =>
  check.value?.ok ? server.value.totalProbability : state.value.reduce((s, [x, y]) => s + x * x + y * y, 0)
);
const scores = computed(() =>
  payoff(d.value.step === d.value.gates.length ? state.value : simulate(d.value, d.value.gates.length))
);
const rows = computed(() =>
  state.value
    .map(([x, y], i) => ({
      x,
      y,
      label: bits(i, d.value.qubits),
      p: check.value?.ok ? server.value.probabilities[i] : x * x + y * y,
      angle: Math.round((Math.atan2(y, x) * 180) / Math.PI),
    }))
    .filter((r) => all.value || r.p > 1e-12)
);
const scale = computed(() => Math.max(0.05, Math.ceil(Math.max(...rows.value.map((r) => r.p)) * 20 - 1e-10) / 20));
const focus = ref("");
const selected = computed(() =>
  rows.value.some((r) => r.label === focus.value) ? focus.value : rows.value[0]?.label
);
async function choose(label) {
  focus.value = label;
  await nextTick();
  table.value.querySelector(".focus")?.scrollIntoView({ block: "nearest" });
}
function percent(p) {
  return +(100 * p).toFixed(2) + "%";
}
function format(x) {
  return Math.abs(x) < 0.00005 ? "0.0000" : x.toFixed(4);
}
</script>

<style>
.q-visual {
  display: grid;
  grid-template-rows: minmax(0, 1.15fr) auto minmax(0, 1fr);
  gap: 5px;
  font:
    13px "Segoe UI",
    sans-serif;
  min-width: 0;
  min-height: 0;
  color: #152f54;
}
.q-visual .top,
.q-visual .bottom {
  display: grid;
  min-width: 0;
  min-height: 0;
  gap: 12px;
}
.q-visual .top {
  grid-template-columns: clamp(165px, 12.7vw, 215px) minmax(0, 1fr) minmax(406px, 32%);
}
.q-visual .panel {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: white;
  border: 1px solid #dfe9f8;
  border-radius: 9px;
  overflow: hidden;
  box-shadow: 0 1px 3px #233a6210;
}
.q-visual :where(.panel) > header {
  flex: none;
  height: 40px;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 13px;
  border-bottom: 1px solid #e2ebfa;
  white-space: nowrap;
}
.q-visual header strong {
  font-size: 14px;
  font-weight: 600;
}
.q-visual .push {
  flex: 1;
}
.q-visual :where(button, select) {
  font: inherit;
  color: #516889;
  cursor: pointer;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  padding: 4px 6px;
}
.q-visual :where(button):disabled {
  cursor: default;
  opacity: 0.4;
}
.q-visual :where(button):focus-visible {
  outline: 2px solid #2455ff;
  outline-offset: 1px;
}
.q-visual :where(button):where(:enabled:hover, [aria-pressed="true"]) {
  color: #2455ff;
  background: #edf3ff;
}
.q-visual select,
.q-visual .text {
  border: 1px solid #dce6fa;
  background: white;
  color: #23416a;
}
.q-visual .text {
  color: #2455ff;
  font-size: 12px;
}
.q-visual input {
  accent-color: #2455ff;
}
.q-visual .muted {
  color: #647a9d;
  font-size: 12px;
}
.q-visual .segment {
  display: flex;
  padding: 3px;
  border-radius: 7px;
  background: #e9eff8;
}
.q-visual .segment button {
  padding: 3px 8px;
  font-size: 12px;
}
.q-visual .segment button[aria-pressed="true"] {
  color: #2455ff;
  background: #fff;
  font-weight: 600;
  box-shadow: 0 1px 3px #23416a1c;
}
@media (max-height: 880px), (max-width: 1450px) {
  .q-visual :where(.panel) > header {
    height: 34px;
    padding: 0 9px;
    gap: 4px;
  }
  .q-visual .top,
  .q-visual .bottom {
    gap: 8px;
  }
  .q-visual header button {
    padding: 3px 5px;
  }
  .q-visual header strong {
    font-size: 13px;
  }
}
</style>

<style scoped>
.source .source-tabs {
  gap: 3px;
  padding: 0 9px;
}
.source .source-tabs button {
  border: 0;
  background: transparent;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  height: 100%;
  padding: 0 9px;
  font-size: 13px;
}
.source .source-tabs button[aria-pressed="true"] {
  border-bottom-color: #2455ff;
  color: #2455ff;
  font-weight: 600;
}
.source .verification {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  flex: none;
  border: 0;
  border-top: 1px solid #d4ede9;
  border-radius: 0;
  background: #f0faf8;
  color: #006e62;
  min-height: 33px;
  padding: 5px 12px;
  font:
    12px Consolas,
    monospace;
}
.source .verification b {
  font: 600 12px "Segoe UI";
}
.rail .origin {
  padding: 0;
  font-weight: 600;
  color: inherit;
}
.rail .status-check,
.rail .bell-test {
  padding: 2px 7px;
  color: #007169;
  background: #f0fcfa;
  border-color: #bde3dc;
}
.rail .bell-test {
  background: white;
  border-color: #c4d9fc;
  color: #2455da;
}
.source .bad,
.rail .bad {
  color: #ad432c;
  background: #fff4ec;
  border-color: #f0c8b9;
}
.source nav {
  align-items: center;
  gap: 4px;
  justify-content: space-between;
  padding: 5px 8px;
}
.source nav button {
  font-size: 12px;
}
.source .code-actions {
  padding-inline: 12px;
}
@media (max-width: 1400px) {
  .source .source-tabs button {
    padding-inline: 6px;
  }
  .source nav button {
    padding-inline: 4px;
  }
  .q-visual .rail {
    gap: 7px;
    padding-inline: 8px;
  }
}
@media (max-height: 840px) {
  .source .verification {
    min-height: 28px;
  }
}

.source.wide {
  position: fixed;
  inset: 4vh 6vw;
  z-index: 999;
  box-shadow: 0 0 0 10vw #18335377;
}
.listing {
  flex: 1;
  position: relative;
  overflow: auto;
  margin: 0;
  padding-block: 6px;
  font:
    13px/1.6 Consolas,
    monospace;
}
pre.listing,
.listing .muted {
  padding: 12px;
}
.line {
  display: flex;
  align-items: baseline;
  min-height: 1.6em;
  padding: 0 7px;
  border-left: 3px solid transparent;
}
.line span {
  min-width: 3ch;
  text-align: right;
  color: #8192ad;
  font-size: 11px;
  margin-right: 10px;
  user-select: none;
}
.line code {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: #183a74;
}
.line b {
  color: #2455ff;
  font-weight: 500;
}
.comment code {
  color: #398158;
}
.highlight {
  background: #eaf1ff;
  border-color: #2455ff;
}
nav {
  display: flex;
  justify-content: space-around;
  padding: 5px 3px;
  border-top: 1px solid #e2ebfa;
  font-size: 12px;
}
nav button {
  padding: 5px;
}
.rail {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 32px;
  border: 1px solid #b4d6ff;
  border-radius: 5px;
  background: #eaf4ff;
  padding: 4px 12px;
  font-size: 12px;
  white-space: nowrap;
}
.rail .origin:before {
  content: "";
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #08857d;
  margin-right: 9px;
}
.rail code {
  color: #2455ff;
}
.rail label {
  display: flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}
.rail.failed {
  color: #9f392b;
  border-color: #f1bbc0;
  background: #fff3ee;
}
.rail.failed .origin:before {
  background: #c35c35;
}
.notice {
  padding: 0;
  color: inherit;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  text-decoration: underline dotted #8296b0;
}
.notice-dialog {
  width: 660px;
  border: 1px solid #d6e3f6;
  color: #23416a;
  border-radius: 10px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.plot {
  flex: 1;
  position: relative;
  display: flex;
  margin: 27px 18px 33px 54px;
}
.plot.dense {
  margin-bottom: 53px;
}
.gridline {
  position: absolute;
  left: 0;
  right: 0;
  border-bottom: 1px dashed #dce6f7;
  color: #7287a5;
  font-size: 11px;
}
.gridline span {
  position: absolute;
  right: calc(100% + 6px);
  transform: translateY(-50%);
}
.bar {
  display: flex;
  align-items: end;
  justify-content: center;
  position: relative;
  padding: 0;
  flex: 1;
  min-width: 0;
  border: none;
}
.bar i {
  display: block;
  position: relative;
  width: 68%;
  max-width: 65px;
  border-radius: 4px 4px 0 0;
  background: #3967ec;
  color: #193653;
  font:
    normal 11px "Segoe UI",
    sans-serif;
}
.bar i span,
.bar code {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(100% + 4px);
}
.bar code {
  top: calc(100% + 8px);
  bottom: auto;
  font:
    11px Consolas,
    monospace;
  color: #253754;
}
.dense .bar code {
  writing-mode: vertical-rl;
  font-size: 10px;
}
.bar.focus i,
.bar:hover i {
  background: #008380;
}
.table {
  flex: 1;
  overflow: auto;
}
table {
  border-collapse: collapse;
  text-align: right;
  font:
    13px Consolas,
    monospace;
  width: 100%;
}
td,
th {
  padding: 6px 12px;
  border-bottom: 1px solid #edf2fa;
  font-weight: 400;
}
td:first-child,
th:first-child {
  text-align: left;
}
th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #f7f9fc;
  color: #536989;
  font:
    12px "Segoe UI",
    sans-serif;
}
tr {
  cursor: pointer;
}
tr.focus,
tr:hover {
  background: #e6f6f5;
  color: #006d6b;
}
.phase {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid #d1dcf2;
  vertical-align: middle;
  margin-right: 6px;
  background: linear-gradient(#7853de, #7853de) right center/50% 1.5px no-repeat white;
}
.payoff {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 12px;
  border-top: 1px solid #e2ebfa;
  background: #f8faff;
}
.payoff span {
  font:
    13px Consolas,
    monospace;
  color: #2455ff;
}
.payoff span:last-child {
  color: #008380;
}
@media (max-width: 1440px), (max-height: 840px) {
  td,
  th {
    padding: 5px 8px;
  }
  .rail {
    gap: 9px;
  }
  .listing {
    font-size: 12px;
  }
  nav button {
    padding: 4px;
  }
  .plot {
    margin-left: 46px;
    margin-right: 10px;
  }
  .bar i {
    font-size: 10px;
  }
}
</style>
