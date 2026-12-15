<template>
  <dialog ref="dialog" @close="$emit('close')">
    <header><strong>Bind assignments</strong><button @click="dialog.close()">Cancel</button></header>
    <p>Map the four coefficients to distinct numeric assignments. Only those values will change.</p>
    <div class="mapping">
      <label v-for="(slot, i) in slots" :key="slot"
        >{{ slot }} <input v-model.trim="names[i]" @input="fields = null"
      /></label>
      <button @click="read">Read values</button>
    </div>
    <p v-if="issue" role="alert">{{ issue }}</p>
    <template v-if="fields">
      <div class="binding-input">
        <QuantumInput :key="readVersion" :state="state" :raw-values="values" @raw="update" />
      </div>
      <p v-if="!unit" role="alert">Not normalized. Only apply raw values for diagnostics.</p>
      <div class="diff">
        <pre>{{ original }}</pre>
        <pre>{{ next }}</pre>
      </div>
      <button
        :disabled="!next || source !== original || busy"
        @click="
          $emit('apply', next);
          dialog.close();
        "
      >
        {{ unit ? "Apply values" : "Apply raw values" }}
      </button>
    </template>
  </dialog>
</template>
<script setup>
import { computed, onMounted, ref } from "vue";
import QuantumInput from "./QuantumInput.vue";
import { angles, bindValues, slots } from "./stateDesign.js";
const props = defineProps({ source: String, busy: Boolean });
defineEmits(["apply", "close"]);
const original = props.source;
const dialog = ref(),
  names = ref([...slots]),
  fields = ref(null),
  readVersion = ref(0),
  issue = ref(""),
  values = ref([]);
const state = ref({ theta: 0, phi: 0, chi: 0 });
const unit = computed(() => Math.abs(Math.hypot(...values.value) ** 2 - 1) < 1e-10);
const next = computed(() => (values.value.every(Number.isFinite) ? fields.value?.replace(values.value) : ""));
function update(v) {
  values.value = v;
  if (unit.value) state.value = angles(v);
}
function read() {
  issue.value = "";
  try {
    fields.value = bindValues(original, names.value);
    update(fields.value.values);
    // A non-unit read leaves the sphere state unchanged. Reset the coefficient draft only on explicit reads.
    readVersion.value++;
  } catch (e) {
    issue.value = e.message;
    fields.value = null;
  }
}
onMounted(() => {
  dialog.value.showModal();
  read();
});
</script>
<style scoped>
dialog {
  width: 700px;
  border: 1px solid #dbe5f5;
  border-radius: 10px;
  color: #243956;
  font-size: 14px;
}
dialog::backdrop {
  background: #132d5350;
}
header,
.mapping,
.diff {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
input {
  width: 75px;
  border: 1px solid #cfdaec;
  border-radius: 4px;
  padding: 5px;
}
.binding-input {
  height: 255px;
  display: flex;
  margin-top: 12px;
}
button {
  padding: 6px 10px;
  border: 1px solid #ccd9f3;
  border-radius: 5px;
  background: white;
  color: #2455ff;
  cursor: pointer;
}
button:disabled {
  opacity: 0.45;
}
pre {
  padding: 10px;
  background: #f4f7fc;
  flex: 1;
  overflow: auto;
  max-height: 160px;
}
p[role="alert"] {
  color: #ad4911;
}
</style>
