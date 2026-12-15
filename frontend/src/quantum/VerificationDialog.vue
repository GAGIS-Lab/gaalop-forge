<template>
  <dialog ref="dialog" @close="$emit('close')" aria-label="Consistency verification">
    <div class="row heading">
      <strong>Consistency verification {{ bell ? "· Bell sign test" : "" }}</strong>
      <span class="push"></span>
      <button class="text" :disabled="!report" @click="exportReport">Export report</button>
      <button class="text" @click="dialog.close()">Close</button>
    </div>
    <div v-if="!bell" class="row source-row">
      <div class="segment">
        <button :aria-pressed="!backend" @click="backend = false">Browser QCA</button>
        <button :aria-pressed="backend" @click="backend = true">
          GAALOP · {{ returned }}/{{ generated.states.length }}
        </button>
      </div>
      <span class="push"></span>
      <button
        class="text"
        :disabled="busy || codeOnly"
        @click="
          backend = true;
          $emit('runAll');
        "
      >
        {{ running ? "Running…" : "Run all steps in GAALOP" }}
      </button>
    </div>
    <p v-if="backend">
      Standard matrices compared with returned GAALOP states. Only steps in this response are checked. Running all
      steps may take longer for larger circuits.
    </p>
    <p v-else>
      {{ bell ? "This temporary Bell circuit leaves your draft unchanged. " : "" }}Standard matrices compared with a
      browser evaluation of the generated QCA script. Tolerance 10⁻⁸.
    </p>
    <p v-if="codeOnly && !bell" class="hint">
      Code Only does not return states. Choose an output mode with visualization to check GAALOP results.
    </p>
    <div v-if="!backend" class="row testbar">
      <b>Test copy</b>
      <button
        v-for="(label, key) in design.gameAngles ? gameTrials : trials"
        :key="key"
        :aria-pressed="trial === key"
        :disabled="key === 'parity' && !parity"
        :title="key === 'parity' && !parity ? 'No parity factor in this circuit' : undefined"
        @click="
          trial = key;
          index = design.gates.length;
        "
      >
        {{ label }}
      </button>
    </div>
    <div v-if="report?.changed?.length" class="trial">
      <b>Test only · exported .gs unchanged</b> &nbsp; <code>{{ report.changed.join(" ") }}</code>
    </div>
    <template v-if="report">
      <div class="row step-row">
        <b :class="report.passed ? 'pass' : 'fail'">{{ summary }}</b>
        <span class="push"></span>
        <label
          >Inspect step
          <select v-model.number="index">
            <option v-for="(state, i) in report.checks" :key="i" :value="i">
              {{ state ? (state.ok ? "✓" : "!") : "—" }} {{ i }} ·
              {{ i ? gateTitle(design.gates[i - 1]) : "Input" }} {{ state ? "" : "(not returned)" }}
            </option>
          </select>
        </label>
      </div>
      <template v-if="check">
        <div class="metrics">
          <div v-for="[label, value, bad] in metrics" :key="label">
            <span>{{ label }}</span
            ><strong :class="{ fail: bad }">{{ value }}</strong>
          </div>
        </div>
        <div class="info" :class="{ trial: !check.ok }">
          <b>{{ outcome }}</b> &nbsp; {{ reason }}
        </div>
        <div class="compare" tabindex="0">
          <table>
            <thead>
              <tr>
                <th>Basis</th>
                <th>Matrix α</th>
                <th>{{ target }} α</th>
                <th>Matrix P</th>
                <th>{{ target }} P</th>
                <th>|Δα|</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(z, i) in check.expected"
                :key="i"
                :class="{
                  different:
                    distance(z, check.actual[i]) > tolerance ||
                    Math.abs(probability(z) - check.probabilities[i]) > tolerance,
                }"
              >
                <td>
                  |{{ bits(i, design.qubits) }}⟩<span v-if="!check.order"> / |{{ check.labels[i] }}⟩</span>
                </td>
                <td>{{ complex(z) }}</td>
                <td>{{ complex(check.actual[i]) }}</td>
                <td>{{ probability(z).toFixed(7) }}</td>
                <td>{{ check.probabilities[i].toFixed(7) }}</td>
                <td>{{ sci(distance(z, check.actual[i])) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <p v-else>GAALOP did not return this step. Run all steps to include it.</p>
      <p v-if="report.payouts">
        {{ report.changed.length ? "Test copy" : "Final QCA" }} payoffs · Alice {{ report.payouts[0].toFixed(6) }} &nbsp; Bob
        {{ report.payouts[1].toFixed(6) }} &nbsp;
        <strong :class="{ fail: report.payoffError > tolerance }">Max |Δ| {{ sci(report.payoffError) }}</strong>
      </p>
      <details>
        <summary>How the metrics are computed</summary>
        <p>
          F = |⟨a|b⟩|² / (‖a‖² ‖b‖²). Alignment removes one common phase when the overlap is nonzero. Raw
          amplitudes, probabilities, total probability, bit order and residual are checked without rescaling. The
          threshold is 10⁻⁸.
        </p>
        <p>
          Residual measures coefficients outside the ket subspace. The browser uses orthogonal blades, GAALOP uses
          the server’s basis. Their residual norms can differ. State checks do not execute generated target code.
        </p>
      </details>
    </template>
    <p v-else role="status">{{ pending }}</p>
  </dialog>
</template>
<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { downloadText } from "../fileAccess.js";
import { example, generate } from "./circuitDesign.js";
import { gateTitle, sci, complex } from "./gateMath.js";
import { bits, probability, tolerance, distance } from "./simulate.js";
import { gameTrials, hasParity, trials } from "./qcaVerification.js";
import { useVerification } from "./useVerification.js";

const props = defineProps({
  composer: Object,
  local: Object,
  localError: String,
  serverChecks: Array,
  output: Object,
  bell: Boolean,
  busy: Boolean,
  running: Boolean,
  status: String,
  message: String,
  stale: Boolean,
  startBackend: Boolean,
});
defineEmits(["close", "runAll"]);
const dialog = ref(),
  backend = ref(props.startBackend);
const sample = example("bell");
const design = computed(() => (props.bell ? sample : props.composer.design));
const generated = computed(() => (props.bell ? generate(sample) : props.composer.generated));
const index = ref(design.value.step);
const trial = ref(props.bell ? "parity" : "normal");
const parity = computed(() => hasParity(generated.value));
const codeOnly = computed(() => props.composer.settings.outputMode === "CODE_ONLY");
const target = computed(() => (backend.value ? "GAALOP" : "QCA"));
const { result: copy, error } = useVerification(
  () => design.value,
  () => (backend.value || (!props.bell && trial.value === "normal") ? null : trial.value)
);
const returned = computed(() => props.serverChecks.filter(Boolean).length);
const report = computed(() => {
  if (backend.value) {
    if (!returned.value) return null;
    const checks = props.serverChecks;
    return {
      checks,
      passed: checks.every((c) => !c || c.ok),
      returned: returned.value,
      complete: returned.value === checks.length,
    };
  }
  return !props.bell && trial.value === "normal" ? props.local : copy.value;
});
const pending = computed(() => {
  if (!backend.value) return error.value || props.localError || "Checking the circuit…";
  if (props.running) return "Running GAALOP…";
  if (props.status === "error" || (props.status === "idle" && props.message)) return props.message;
  if (props.stale) return "Inputs changed. Run again to check the current circuit.";
  return "No GAALOP states returned yet.";
});
watch(
  report,
  (value) => {
    const first = value?.checks.findIndex((c) => c && !c.ok) ?? -1;
    if (first >= 0) index.value = first;
  },
  { immediate: true }
);
const check = computed(() => report.value?.checks[index.value]);
const summary = computed(() => {
  const { checks, passed } = report.value;
  const issue = checks.findIndex((c) => c && !c.ok);
  if (!passed) return issue >= 0 ? "First difference at step " + issue : "Payoff mismatch";
  if (backend.value) return "✓ " + returned.value + " of " + checks.length + " steps returned and consistent";
  return "✓ All " + checks.length + " states agree";
});
const metrics = computed(() => {
  const c = check.value;
  return [
    ["Max |Δα|", sci(c.amplitudeError), c.amplitudeError > tolerance],
    ["Max |ΔP|", sci(c.probabilityError), c.probabilityError > tolerance],
    ["Fidelity", c.fidelity.toFixed(8), 1 - c.fidelity > tolerance],
    ["Phase-aligned Δα", sci(c.aligned), c.aligned > tolerance],
    [target.value + " ΣP", c.total.toFixed(8), Math.abs(1 - c.total) > tolerance],
    [target.value + " residual", sci(c.residual), Math.abs(c.residual) > tolerance],
  ];
});
const outcome = computed(() =>
  check.value.ok ? "Amplitudes agree" : check.value.physical ? "Global phase only" : "State mismatch"
);
const reason = computed(() => {
  const c = check.value;
  if (!c.order)
    return "Basis order differs. The first column lists matrix / GAALOP labels. Rows are compared by position.";
  if (c.ok) return "All comparisons use unrounded coefficients.";
  if (c.physical)
    return (
      "Phase offset " +
      ((c.phase * 180) / Math.PI).toFixed(3) +
      "°. Physical states agree, raw coefficients differ."
    );
  if (Math.abs(c.residual) > tolerance) return "Components outside the ket subspace can be invisible to fidelity.";
  if (Math.abs(c.total - 1) > tolerance) return "Total probability differs from one.";
  if (c.probabilityError <= tolerance)
    return "Probabilities agree, but a relative phase or amplitude error remains.";
  return "Compare the highlighted amplitudes and probabilities.";
});
function exportReport() {
  const script = backend.value ? props.output.submittedScript : generated.value.script;
  downloadText(
    JSON.stringify(
      {
        source: backend.value
          ? "GAALOP response vs standard matrices"
          : "Browser Clifford products vs standard matrices",
        tolerance,
        design: design.value,
        script,
        states: generated.value.states,
        selectedStep: index.value,
        ...report.value,
      },
      null,
      2
    ),
    "qca-verification.json"
  );
}
onMounted(() => dialog.value.showModal());
</script>
<style scoped>
dialog {
  width: min(1010px, 91vw);
  max-height: 92vh;
  border: 1px solid #d9e5f7;
  border-radius: 10px;
  padding: 12px 20px 18px;
  color: #243957;
  font:
    13px/1.5 "Segoe UI",
    sans-serif;
  overflow-wrap: anywhere;
}
dialog::backdrop {
  background: #132d5350;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.heading {
  border-bottom: 1px solid #dfebf9;
  padding-bottom: 10px;
  font-size: 15px;
}
.heading button,
.row button,
.row select {
  font-size: 12px;
}
.source-row,
.step-row {
  margin: 10px 0;
}
.testbar {
  padding: 9px 12px;
  border-radius: 6px;
  background: #f5f8fd;
}
.testbar button {
  border: 1px solid #d6e3fa;
  background: white;
}
.testbar button[aria-pressed="true"] {
  color: #2455ff;
  background: #eef4ff;
  border-color: #99b7fa;
}
.trial {
  padding: 7px 12px;
  color: #8f5113;
  background: #fff7e8;
  max-height: 78px;
  overflow: auto;
}
.pass {
  color: #00796c;
}
.fail {
  color: #b8412b;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 8px;
}
.metrics > div {
  padding: 8px 11px;
  border: 1px solid #dfebf9;
  border-radius: 6px;
}
.metrics span {
  color: #52698a;
  font-size: 12px;
}
.metrics strong {
  display: block;
  font:
    600 16px/1.7 Consolas,
    monospace;
}
.info {
  margin: 12px 0;
  padding: 9px 12px;
  background: #f2f6ff;
  border-radius: 5px;
}
.info.trial {
  background: #fff7e8;
}
.compare {
  max-height: 32vh;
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
  padding: 7px 12px;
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
.different td {
  color: #af351f;
  background: #fff1eb;
  font-weight: 600;
}
summary {
  cursor: pointer;
  margin-top: 10px;
  color: #2455df;
}
p {
  color: #556c8c;
  margin: 8px 0 12px;
  white-space: pre-wrap;
}
.hint {
  color: #975313;
}
</style>
