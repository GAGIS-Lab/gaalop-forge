<template>
  <dialog ref="modal" @close="$emit('close')" aria-label="Gate matrix and QCA operator">
    <div class="toolbar">
      <strong>Gate Math · {{ gateTitle(design.gates[design.step - 1]) }} · Step {{ design.step }}</strong
      ><button class="text" @click="modal.close()">Close</button>
    </div>
    <div class="layout">
      <GateMath
        :design="design"
        :generated="generated"
        expanded
        @source="
          $emit('source');
          modal.close();
        "
      />
      <section>
        <div class="toolbar">
          <strong>Full operator · {{ dim }} × {{ dim }}</strong>
          <div class="segment">
            <button :aria-pressed="!sparse" @click="sparse = false">Matrix</button
            ><button :aria-pressed="sparse" @click="sparse = true">Sparse</button>
          </div>
        </div>
        <div class="toolbar">
          <div class="segment">
            <button :aria-pressed="!qca" @click="qca = false">Standard</button
            ><button :aria-pressed="qca" @click="qca = true">QCA on basis states</button>
          </div>
          <small>Rounded to 6 decimals</small>
        </div>
        <template v-if="result">
          <div :key="String(sparse)" class="grid" tabindex="0">
            <table v-if="sparse">
              <thead>
                <tr>
                  <th>Input</th>
                  <th>Output</th>
                  <th>Coefficient</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in entries" :key="entry.input + '-' + entry.output">
                  <td>{{ entry.input }}</td>
                  <td>{{ entry.output }}</td>
                  <td class="nonzero" :title="entry.value.join(', ')">{{ complex(entry.value) }}</td>
                </tr>
              </tbody>
            </table>
            <table v-else>
              <thead>
                <tr>
                  <th>out ∕ in</th>
                  <th v-for="id in labels" :key="id">{{ id }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(id, i) in labels" :key="id">
                  <th>{{ id }}</th>
                  <td
                    v-for="(col, j) in columns"
                    :key="j"
                    :title="labels[j] + ' → ' + id + ' · ' + col[i].join(', ')"
                    :class="{ nonzero: probability(col[i]) > 1e-24 }"
                  >
                    {{ complex(col[i]) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p :class="result.ok ? 'pass' : 'error'">
            <b>{{ result.ok ? "✓ All " + dim + " basis inputs agree" : "Operator mismatch" }}</b> &nbsp; Max |ΔU|
            {{ sci(result.delta) }} &nbsp; Residual {{ sci(result.residual) }}
          </p>
          <small
            >Browser check of the selected gate at its current parameters. q1 is the most significant bit. Columns
            are inputs, rows are outputs. Sparse view shows |α| &gt; 10⁻¹².</small
          >
        </template>
        <p v-else>{{ error || "Checking all basis inputs…" }}</p>
      </section>
    </div>
  </dialog>
</template>
<script setup>
import { computed, onMounted, ref } from "vue";
import GateMath from "./GateMath.vue";
import { complex, gateTitle, sci } from "./gateMath.js";
import { bits, probability } from "./simulate.js";
import { useVerification } from "./useVerification.js";
const props = defineProps({ design: Object, generated: Object });
defineEmits(["source", "close"]);
const modal = ref(),
  qca = ref(false),
  sparse = ref(false);
const { result, error } = useVerification(
  () => props.design,
  () => "operator"
);
const dim = computed(() => 2 ** props.design.qubits);
const labels = computed(() => Array.from({ length: dim.value }, (_, i) => bits(i, props.design.qubits)));
const columns = computed(() => (qca.value ? result.value.qca : result.value.columns));
const entries = computed(() =>
  columns.value.flatMap((col, j) =>
    col.flatMap((value, i) =>
      probability(value) > 1e-24 ? [{ value, input: labels.value[j], output: labels.value[i] }] : []
    )
  )
);
onMounted(() => modal.value.showModal());
</script>
<style scoped>
dialog {
  width: min(1290px, 94vw);
  max-height: 90vh;
  padding: 10px 18px 18px;
  border: 1px solid #dae5f6;
  border-radius: 10px;
  color: #253754;
  font:
    14px "Segoe UI",
    sans-serif;
}
dialog::backdrop {
  background: #132d5350;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: space-between;
  padding: 5px 0;
}
.layout {
  display: grid;
  grid-template-columns: 39% minmax(0, 1fr);
  gap: 14px;
  padding-top: 12px;
  border-top: 1px solid #e3ebf6;
  margin-top: 5px;
}
.layout section {
  border-left: 1px solid #e3ebf6;
  padding: 0 8px 0 20px;
}
.grid {
  overflow: auto;
  max-height: 51vh;
  border: 1px solid #e1eaf7;
  border-radius: 6px;
  margin-top: 6px;
}
table {
  border-collapse: separate;
  border-spacing: 0;
  width: 100%;
  font:
    12px Consolas,
    monospace;
  text-align: center;
}
th,
td {
  border-bottom: 1px solid #edf2fa;
  padding: 5px 7px;
  min-width: 32px;
  white-space: nowrap;
}
th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #f6f9fd;
  color: #425a78;
  font-weight: 500;
}
th:first-child {
  left: 0;
  z-index: 2;
}
tbody th {
  top: auto;
}
thead th:first-child {
  z-index: 3;
}
td {
  color: #8394ad;
}
.nonzero {
  background: #eaf2ff;
  color: #163e93;
}
tr:hover td {
  background: #edf9f8;
}
small {
  color: #536b89;
  font-size: 12px;
}
.pass {
  color: #00756b;
}
.error {
  color: #ab392b;
}
p {
  font-size: 13px;
  margin: 12px 0 5px;
}
</style>
