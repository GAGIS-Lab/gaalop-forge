<template>
  <dialog ref="modal" @close="$emit('close')">
    <header><strong>Battle of the Sexes</strong><button class="text" @click="modal.close()">Done</button></header>
    <p>q1 · Alice &nbsp; q2 · Bob &nbsp; · &nbsp; Uᵦ includes the parity of q1. Angles are exported in radians.</p>
    <div class="content">
      <div>
        <label v-for="(name, i) in labels" :key="name">
          {{ name }} <b>{{ d.gameAngles[i] }}°</b>
          <input
            type="range"
            min="0"
            :max="i % 2 ? 180 : 90"
            step="0.1"
            :value="d.gameAngles[i]"
            @input="change(i, +$event.target.value)"
          />
        </label>
        <button class="text" @click="composer.edit((s) => (s.gameAngles = [...defaults]))">Reset angles</button>
      </div>
      <div>
        <strong>Final payoffs · Browser preview</strong>
        <p>
          <b>Alice {{ current[0].toFixed(4) }}</b> &nbsp; <b class="bob">Bob {{ current[1].toFixed(4) }}</b>
        </p>
        <svg viewBox="-25 -14 320 226" aria-label="Final payoffs over gamma">
          <g v-for="i in [0, 1, 2, 3]" :key="i">
            <path :d="'M0 ' + (180 - i * 60) + 'h270'" stroke="#dae3f3" />
            <text x="-16" :y="184 - i * 60">{{ i }}</text>
          </g>
          <text v-for="i in [0, 30, 60, 90]" :key="i" :x="i * 3" y="200" text-anchor="middle">{{ i }}°</text>
          <line
            :x1="3 * d.gameAngles[0]"
            :x2="3 * d.gameAngles[0]"
            y2="180"
            stroke="#6880a6"
            stroke-dasharray="4 3"
          />
          <g v-for="(color, k) in ['#2455ff', '#008380']" :key="color">
            <polyline
              :points="sweep.map((v, i) => [3 * i, 180 - 60 * v[k]].join(',')).join(' ')"
              fill="none"
              :stroke="color"
              stroke-width="2"
            />
            <circle :cx="d.gameAngles[0] * 3" :cy="180 - current[k] * 60" r="4" :fill="color" />
          </g>
        </svg>
        <small>Alice = 3P₀₀ + 2P₁₁ &nbsp; · &nbsp; Bob = 2P₀₀ + 3P₁₁</small>
      </div>
    </div>
  </dialog>
</template>
<script setup>
import { computed, ref, onMounted } from "vue";
import { defaults } from "./circuitDesign.js";
import { payoff, simulate } from "./simulate.js";
const props = defineProps({ composer: Object });
defineEmits(["close"]);
const modal = ref();
const labels = ["γ Entanglement", "θ₁ Alice", "φ₁ Alice", "θ₂ Bob", "φ₂ Bob"];
const d = computed(() => props.composer.design);
const evaluate = (angles) => payoff(simulate(d.value, d.value.gates.length, angles));
const current = computed(() => evaluate(d.value.gameAngles));
const sweep = computed(() => Array.from({ length: 91 }, (_, i) => evaluate([i, ...d.value.gameAngles.slice(1)])));
function change(i, v) {
  props.composer.edit((s) => (s.gameAngles[i] = v), "game-" + i);
}
onMounted(() => modal.value.showModal());
</script>
<style scoped>
dialog {
  width: 720px;
  padding: 16px 24px 24px;
  border: 1px solid #dae5f6;
  border-radius: 10px;
  color: #253754;
  font-size: 14px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #e2ebfa;
  padding-bottom: 10px;
  margin-bottom: 10px;
}
dialog::backdrop {
  background: #132d5350;
}
.content {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 45px;
  margin-top: 22px;
}
label,
input {
  display: block;
  width: 100%;
  margin: 7px 0 15px;
  accent-color: #2455ff;
}
b {
  color: #2455ff;
}
label b {
  float: right;
}
.bob {
  color: #008380;
}
svg {
  width: 100%;
  font-size: 11px;
  fill: #51698b;
}
</style>
