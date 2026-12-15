<template>
  <div class="spinor">
    <BlochSphere :state="state" :disabled="!unit" :vector="vector" @point="point" />
    <div v-if="vector" class="data">
      <strong>{{ length < 1 - 1e-9 ? "Mixed state" : "Pure state" }}</strong>
      <span>Length &nbsp; {{ length.toFixed(4) }}</span>
      <span>Purity &nbsp; {{ ((1 + length ** 2) / 2).toFixed(4) }}</span>
      <small>Reduced state of q{{ wire }}</small>
    </div>
    <div v-else class="controls">
      <div class="mini">
        <button
          v-for="option in ['Angles', 'Real', 'Coeffs']"
          :key="option"
          :aria-pressed="tab === option"
          :disabled="option !== 'Coeffs' && !unit"
          @click="tab = option"
        >
          {{ option }}
        </button>
      </div>
      <template v-if="tab === 'Coeffs'">
        <div class="fields">
          <label v-for="(label, i) in slots" :key="label"
            >{{ label }}
            <input type="number" step="any" :value="draft[i]" @input="edit(i, $event.target.value)" />
          </label>
        </div>
        <div class="actions">
          <button v-if="!unit" :disabled="!norm || !Number.isFinite(norm)" @click="normalize">
            Normalize copy
          </button>
          <button v-if="!unit && !rawValues" @click="sync">Discard</button>
          <small v-if="unit">‖ψ‖² = 1</small>
        </div>
        <small v-if="!unit">{{
          rawValues ? "Raw input · sphere paused" : "Not applied · enter a unit state"
        }}</small>
      </template>
      <p v-else-if="tab === 'Real' && alpha === null">
        Real mode needs real amplitudes with b₀ ≥ 0. Choose +Z to reset.
      </p>
      <template v-else>
        <label v-for="axis in axes" :key="axis.key" class="axis">
          <span
            >{{ axis.label }} <b>{{ +axis.value.toFixed(2) }}°</b></span
          >
          <input
            type="range"
            :min="axis.min"
            :max="axis.max"
            step="0.1"
            :value="axis.value"
            :disabled="axis.locked"
            @input="adjust(axis.key, +$event.target.value)"
          />
        </label>
        <small v-if="tab === 'Real'">b₀ = cos α &nbsp; b₁ = sin α</small>
      </template>
      <div v-if="unit && tab !== 'Coeffs'" class="presets">
        <button
          v-for="[label, t, p] in presets"
          :key="label"
          :title="'Prepare ' + label"
          @click="set({ theta: t * rad, phi: p * rad, chi: 0 })"
        >
          {{ label }}
        </button>
      </div>
    </div>
    <div v-if="vector" class="strip">r = ({{ vector.map((v) => v.toFixed(3)).join(", ") }})</div>
    <div v-else-if="!rawValues" class="strip">
      <span
        >P(0) {{ (Math.cos(state.theta / 2) ** 2).toFixed(3) }} · P(1)
        {{ (Math.sin(state.theta / 2) ** 2).toFixed(3) }}</span
      >
      <select aria-label="Input parameters" :value="state.mode" @change="setMode($event.target.value)">
        <option value="fixed">Fixed input</option>
        <option value="angles">Free θ, φ, χ</option>
        <option value="real" :disabled="alpha === null">Free α</option>
      </select>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import BlochSphere from "./BlochSphere.vue";
import { amplitudes, angles, direction, phase, rad, realAngle, realState, slots } from "./stateDesign.js";
const props = defineProps({ state: Object, vector: Array, wire: Number, rawValues: Array });
const emit = defineEmits(["change", "raw"]);
const presets = [
  ["+Z", 0, 0],
  ["+X", 90, 0],
  ["+Y", 90, 90],
  ["−X", 90, 180],
  ["−Y", 90, 270],
  ["−Z", 180, 0],
];
const tab = ref(props.state.mode === "real" ? "Real" : "Angles");
const draft = ref([]);
const values = computed(() => draft.value.map((s) => (s === "" ? NaN : Number(s))));
const norm = computed(() => Math.hypot(...values.value));
const unit = computed(() => Math.abs(norm.value ** 2 - 1) < 1e-10);
const alpha = computed(() => realAngle(values.value));
const length = computed(() => Math.hypot(...(props.vector || [])));
const axes = computed(() =>
  tab.value === "Real"
    ? [{ key: "alpha", label: "α Real", min: -90, max: 90, value: (alpha.value ?? 0) / rad }]
    : [
        { key: "theta", label: "θ Polar", min: 0, max: 180, value: props.state.theta / rad },
        {
          key: "phi",
          label: "φ Relative",
          min: 0,
          max: 360,
          value: props.state.phi / rad,
          locked: props.state.theta === 0 || props.state.theta === Math.PI,
        },
        { key: "chi", label: "χ Global", min: -180, max: 180, value: props.state.chi / rad },
      ]
);
function sync() {
  draft.value = (props.rawValues || amplitudes(props.state)).map(String);
  if (!unit.value) tab.value = "Coeffs";
}
watch(() => props.state, sync, { immediate: true });
function set(next) {
  const mode = props.state.mode === "real" && realAngle(amplitudes(next)) === null ? "angles" : props.state.mode;
  if (props.rawValues) emit("raw", amplitudes(next));
  else emit("change", { ...next, mode });
}
function setMode(mode) {
  if (mode === "real") tab.value = "Real";
  emit("change", { ...props.state, mode });
}
function point(theta, phi) {
  set(direction(theta, phi, props.state.chi));
}
function adjust(key, value) {
  const a = value * rad;
  if (key === "alpha") set(realState(a));
  else if (key === "theta") point(a, props.state.phi);
  else set({ ...props.state, [key]: key === "phi" ? phase(a) : a });
}
function edit(i, value) {
  draft.value[i] = value;
  if (props.rawValues) emit("raw", values.value);
  else if (unit.value) set(angles(values.value));
}
function normalize() {
  const normalized = values.value.map((x) => x / norm.value);
  if (props.rawValues) emit("raw", normalized);
  else set(angles(normalized));
}
</script>

<style scoped>
.spinor {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  flex: 1;
  align-items: center;
  min-height: 0;
  gap: 2px 8px;
  overflow: auto;
  font:
    13px "Segoe UI",
    sans-serif;
}
.controls,
.data {
  min-width: 0;
  padding: 6px 12px 6px 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.data {
  gap: 15px;
}
.mini,
.presets,
.actions,
.strip,
.axis span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
}
button,
select {
  font: 12px Arial;
  border: 1px solid #dbe5f5;
  background: white;
  color: #405875;
  border-radius: 4px;
  padding: 4px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
button[aria-pressed="true"],
button:hover:enabled {
  color: #2455ff;
  background: #edf3ff;
  border-color: #c8dbff;
}
.mini button,
.presets button {
  flex: 1;
  padding: 4px 1px;
  font-size: 12px;
}
.axis input {
  display: block;
  width: 100%;
  margin: 2px 0;
  accent-color: #2455ff;
}
.axis b {
  color: #2455ff;
  font:
    13px Consolas,
    monospace;
}
.strip {
  grid-column: 1/-1;
  border-top: 1px solid #e3ebf6;
  background: #f8faff;
  padding: 5px 10px;
  font:
    12px Consolas,
    monospace;
  min-height: 30px;
}
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}
.fields input {
  width: 100%;
  min-width: 0;
  padding: 3px;
  border: 1px solid #cdd8ea;
  border-radius: 4px;
  font:
    12px Consolas,
    monospace;
}
.actions {
  justify-content: flex-start;
}
small {
  color: #536b8d;
  font-size: 12px;
}
@media (max-height: 870px) {
  .controls {
    gap: 2px;
    font-size: 12px;
    padding-block: 2px;
  }
  .axis input {
    height: 13px;
  }
  .strip {
    padding: 2px 7px;
  }
  .presets button,
  .mini button {
    padding-block: 2px;
  }
  .data {
    gap: 7px;
  }
}
</style>
