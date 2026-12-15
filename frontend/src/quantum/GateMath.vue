<template>
  <div class="gate-math">
    <div class="name">
      <strong>{{ gate ? gateTitle(gate) : "Input state" }}</strong>
      <span v-if="gate">{{ gateLabels[gate[0]] }}</span>
      <button @click="$emit('source')">
        {{ gate ? "Lines" : "Line" }} {{ generated.loc[design.step].join(" & ") }} ↗
      </button>
    </div>
    <template v-if="gate">
      <div class="pair">
        <section>
          <h4>Gate matrix · {{ math.rows.length }} × {{ math.rows.length }}</h4>
          <div class="matrix">
            <span v-if="gate[0] === 'H'">1/√2</span>
            <div class="bracket" :style="{ '--dim': math.rows.length }">
              <span v-for="(cell, i) in math.rows.flat()" :key="i" :class="{ zero: cell === '0' }">{{ cell }}</span>
            </div>
          </div>
        </section>
        <section>
          <h4>Tensor product</h4>
          <div v-for="line in math.embed.split('\n')" :key="line" class="formula">
            <template v-for="(factor, i) in line.split(' ⊗ ')" :key="i"
              ><span v-if="i"> ⊗ </span
              ><b :class="{ accent: !['I', '+ I'].includes(factor) }">{{ factor }}</b></template
            >
          </div>
          <small>{{ math.legend }}</small>
        </section>
      </div>
      <div class="equation">
        <h4>QCA operator <span>j = ei₁ei₂</span></h4>
        <div class="formula" v-for="line in math.ga" :key="line">
          <template v-for="(part, i) in line.split('†')" :key="i"
            ><sup v-if="i">†</sup
            ><template v-for="(text, k) in math.parity ? part.split(math.parity) : [part]" :key="k"
              ><mark v-if="k">{{ math.parity }}</mark
              >{{ text }}</template
            ></template
          >
        </div>
        <small v-if="math.note" :title="math.note">{{ math.note }}</small>
      </div>
      <button v-if="!expanded" class="full" @click="$emit('expand')">
        Full {{ dim }} × {{ dim }} matrix &amp; sparse view ↗
      </button>
      <section v-else class="mapping">
        <h4>Circuit record → operator → state</h4>
        <div>
          <code>{{ JSON.stringify(gate) }}</code> {{ plan }}
        </div>
        <div class="dep">
          <div v-for="entry in trace" :key="entry.number" :class="{ key: entry.highlight }">
            <span>{{ entry.number }}</span
            >{{ entry.line }}
          </div>
        </div>
        <small
          >The last line applies the selected operator to {{ generated.states[design.step - 1] }}. Definitions may
          be shared by several gates.</small
        >
      </section>
    </template>
    <template v-else>
      <div class="equation">
        <h4>Single-qubit amplitudes</h4>
        <div class="formula">a₀ = e<sup>iχ</sup> cos(θ/2) &nbsp; a₁ = e<sup>i(χ+φ)</sup> sin(θ/2)</div>
      </div>
      <div class="equation">
        <h4>Tensor product</h4>
        <div class="formula">
          <span v-for="q in design.qubits" :key="q"
            >{{ q > 1 ? " ⊗ " : "" }}|ψ<sub>{{ q }}</sub
            >⟩</span
          >
        </div>
      </div>
      <div class="equation">
        <h4>QCA preparation · ordered by wire</h4>
        <div class="formula">
          ∏<sub>k=1…n</sub> (a₀ₖ + a₁ₖ fₖ<sup>†</sup>) · ∏<sub>k=1…n</sub> fₖ fₖ<sup>†</sup>
        </div>
        <small>q₁ is the most significant bit. Select a gate to inspect its operator.</small>
      </div>
    </template>
  </div>
</template>
<script setup>
import { computed } from "vue";
import { gateTrace, gateLabels, protocol } from "./circuitDesign.js";
import { detailFor, gateTitle } from "./gateMath.js";
import { rad } from "./stateDesign.js";
const props = defineProps({ design: Object, generated: Object, expanded: Boolean });
defineEmits(["source", "expand"]);
const gate = computed(() => props.design.gates[props.design.step - 1]);
const dim = computed(() => 2 ** props.design.qubits);
const math = computed(() => detailFor(props.design));
const trace = computed(() => gateTrace(props.generated, props.design.step));
const plan = computed(() => {
  const [g, t, c, a] = gate.value;
  if (c) return "Control q" + c + " · target q" + t + " · local order |control, target⟩";
  if (protocol[g]) return "Two-qubit game protocol";
  return (
    "Target q" +
    t +
    (a === undefined ? "" : " · angle" + props.design.step + " = " + Number((a * rad).toFixed(6)) + " rad")
  );
});
</script>
<style scoped>
.gate-math {
  flex: 1;
  overflow: auto;
  min-height: 0;
  scrollbar-width: thin;
  padding: 0 14px;
  font:
    13px "Segoe UI",
    sans-serif;
  color: #253754;
}
.name {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 37px;
  color: #536a89;
}
.name strong {
  font-size: 15px;
  color: #193c77;
}
.gate-math button {
  font-size: 12px;
  color: #2455ff;
  padding: 2px 0;
}
.name button {
  margin-left: auto;
}
.pair {
  display: grid;
  grid-template-columns: minmax(115px, auto) 1fr;
  border-block: 1px solid #e3ebf6;
  padding: 10px 0;
  gap: 14px;
}
.pair section + section {
  border-left: 1px solid #e3ebf6;
  padding-left: 13px;
}
h4 {
  font: 600 12px "Segoe UI";
  color: #526a90;
  margin: 0 0 5px;
  display: flex;
  justify-content: space-between;
}
h4 span {
  font:
    12px Consolas,
    monospace;
}
.formula,
.matrix {
  font:
    17px/1.4 "Cambria Math",
    Cambria,
    Georgia,
    serif;
  color: #1d3559;
}
.formula b {
  font-weight: 400;
}
.formula b.accent {
  color: #007f79;
  font-weight: 600;
}
.formula mark {
  color: #6a43b5;
  background: #f1ebff;
  border-radius: 3px;
  padding: 1px 3px;
}
.formula sup {
  font-size: 0.68em;
  line-height: 0;
}
small {
  display: block;
  font: 12px/1.4 "Segoe UI";
  white-space: pre-line;
  margin-top: 5px;
  color: #536889;
}
.matrix {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  margin: 7px 0 1px;
}
.bracket {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--dim), auto);
  gap: 0 11px;
  text-align: center;
  padding: 3px 10px;
  line-height: 1.17;
  color: #174dc3;
  font-size: 16px;
}
.bracket:before,
.bracket:after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  border: 1.5px solid #516787;
  width: 5px;
}
.bracket:before {
  left: 0;
  border-right: 0;
}
.bracket:after {
  right: 0;
  border-left: 0;
}
.zero {
  color: #8191ab;
}
.equation {
  padding: 9px 0 3px;
}
.equation + .equation,
.mapping {
  border-top: 1px solid #e3ebf6;
}
.full {
  margin: 1px 0 5px;
}
.mapping {
  margin-top: 8px;
  padding: 12px 0;
  color: #536b90;
}
.mapping code {
  display: inline-block;
  background: #eff4ff;
  color: #2455ff;
  padding: 6px;
  margin-right: 6px;
}
.dep {
  margin: 7px 0;
  background: #f6f8fc;
  padding: 5px 0;
  max-height: 24vh;
  overflow: auto;
  font:
    13px/1.6 Consolas,
    monospace;
}
.dep > div {
  padding: 1px 9px;
  overflow-wrap: anywhere;
}
.dep span {
  display: inline-block;
  width: 26px;
  color: #7284a0;
}
.dep .key {
  background: #e7efff;
  color: #1c489f;
}
@media (max-height: 950px) {
  .name {
    min-height: 30px;
  }
  .equation,
  .pair {
    padding-block: 5px;
  }
  .bracket {
    font-size: 14px;
    line-height: 1.1;
  }
  .formula {
    font-size: 16px;
    line-height: 1.28;
  }
  h4 {
    margin-bottom: 3px;
  }
  small {
    margin-top: 3px;
  }
  .matrix {
    margin: 3px 0;
  }
  .full {
    margin-bottom: 2px;
  }
}
@media (max-width: 1400px) {
  .gate-math {
    padding: 0 10px;
  }
  .bracket {
    column-gap: 9px;
  }
  .pair {
    gap: 10px;
  }
  .pair section + section {
    padding-left: 10px;
  }
}
@media (max-height: 800px) {
  .gate-math:not(:has(.mapping)) {
    .name {
      min-height: 26px;
    }
    .pair,
    .equation {
      padding-block: 3px;
    }
    .matrix {
      margin-block: 0;
    }
    .bracket {
      padding-block: 1px;
    }
    .equation small {
      text-overflow: ellipsis;
      overflow: hidden;
      white-space: nowrap;
      margin-top: 1px;
    }
    .full {
      margin: 0;
    }
  }
}
</style>
