<template>
  <div class="globe">
    <svg ref="svg" viewBox="-129 -124 258 248" role="img"
      aria-label="Bloch sphere. Drag the state tip to move it or drag the background to orbit. Use the angle controls for keyboard input."
      @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="end" @lostpointercapture="end">
      <defs>
        <radialGradient :id="light" cx="35%" cy="28%" r="78%">
          <stop stop-color="#fff" /><stop offset="1" stop-color="#e3edff" />
        </radialGradient>
      </defs>
      <circle r="96" :fill="`url(#${light})`" stroke="#b4c9e9" />
      <path v-for="(line, i) in circles" :key="i" :d="line" fill="none" stroke="#b0c7e5" stroke-width=".8" :stroke-dasharray="i % 2 ? '3 3' : null" />
      <g v-for="a in axes" :key="a.name">
        <line :x1="-a.x" :y1="-a.y" :x2="a.x" :y2="a.y" stroke="#7895b8" stroke-width=".85" />
        <template v-if="a.name === 'Z'">
          <text :y="a.y*1.16" dy="4">+Z |0⟩</text>
          <text :y="-a.y*1.16" dy="4">−Z |1⟩</text>
        </template>
        <text v-else :x="a.x*1.16" :y="a.y*1.16" dy="4">{{ a.name }}</text>
      </g>
      <circle r="2.7" fill="#29477a" />
      <g v-if="!disabled">
        <path :d="'M0 0 L'+tip.x+' '+tip.y" stroke="#2455ff" stroke-width="2.7" :stroke-dasharray="tip.z < 0 ? '5 3' : null" />
        <circle :cx="tip.x" :cy="tip.y" r="6" stroke="#2455ff" stroke-width="2.5" :fill="tip.z < 0 ? 'white' : '#2455ff'" />
        <circle v-if="!vector" :cx="tip.x" :cy="tip.y" r="15" fill="transparent" style="cursor: crosshair" data-tip />
      </g>
    </svg>
    <div class="view">
      <button type="button" @click="az += Math.PI; el = -el">Flip view</button>
      <span>{{ disabled ? 'No direction' : tip.z < 0 ? 'Back' : 'Front' }}</span>
      <button type="button" @click="az = home; el = tilt">Reset view</button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, useId } from "vue";
import { phase, rad } from "./stateDesign.js";
const light = useId();
const props = defineProps({ state: Object, disabled: Boolean, vector: Array });
const emit = defineEmits(["point"]);
const home = -55 * rad, tilt = 20 * rad;
const az = ref(home), el = ref(tilt), svg = ref(null);
let drag = null;
const { cos, sin, hypot } = Math;
function project(x, y, z) {
  const horizontal = x * cos(az.value) + y * sin(az.value);
  return {
    x: 96 * (y * cos(az.value) - x * sin(az.value)),
    y: 96 * (horizontal * sin(el.value) - z * cos(el.value)),
    z: horizontal * cos(el.value) + z * sin(el.value)
  };
}
const tip = computed(() => {
  if (props.vector) return project(...props.vector);
  const { theta, phi } = props.state;
  return project(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta));
});
const axes = computed(() => ["X", "Y", "Z"].map((name, i) => ({
  name, ...project(Number(i === 0), Number(i === 1), Number(i === 2))
})));
const circles = computed(() => [0, 1, 2].flatMap(i => {
  const paths = ["", ""];
  let last;
  for (let k = 0; k <= 120; k++) {
    const a = k * Math.PI / 60;
    const xyz = [cos(a), sin(a)];
    xyz.splice(i, 0, 0);
    const p = project(...xyz);
    if (last) paths[Number(p.z < 0)] += "M" + last.x + " " + last.y + "L" + p.x + " " + p.y;
    last = p;
  }
  return paths;
}));
function start(event) {
  if (drag || event.button !== 0) return;
  svg.value.setPointerCapture(event.pointerId);
  drag = { id: event.pointerId, state: event.target.hasAttribute("data-tip"),
    x: event.clientX, y: event.clientY, az: az.value, el: el.value, sign: tip.value.z < 0 ? -1 : 1 };
}
function end(event) {
  if (event.pointerId === drag?.id) drag = null;
}
function move(event) {
  if (!drag || event.pointerId !== drag.id) return;
  if (!drag.state || props.vector) {
    az.value = drag.az - (event.clientX - drag.x) * 0.012;
    el.value = Math.max(-1.45, Math.min(1.45, drag.el + (event.clientY - drag.y) * 0.012));
    return;
  }
  const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.value.getScreenCTM().inverse());
  const scale = Math.max(96, hypot(pt.x, pt.y));
  const r = pt.x / scale, up = -pt.y / scale;
  const depth = drag.sign * Math.sqrt(Math.max(0, 1 - r*r - up*up));
  const h = depth * cos(el.value) - up * sin(el.value);
  const z = depth * sin(el.value) + up * cos(el.value);
  const theta = Math.atan2(hypot(h, r), z);
  emit("point", theta, hypot(h, r) < 1e-12 ? props.state.phi : phase(az.value + Math.atan2(r, h)));
}
</script>

<style scoped>
.globe { display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:0; height:100%; }
.view { font-size:11px; white-space:nowrap; }
svg { flex:1; min-height:0; display: block; max-width: 300px; width: 100%; margin: auto; touch-action: none; cursor: grab; user-select: none; }
svg:active { cursor: grabbing; }
text { text-anchor: middle; font: 600 12px Arial, sans-serif; fill: #3d5d88; }
.view { display: flex; align-items: center; justify-content: space-between; gap: 6px; color: #546a89; }
button { background: none; font: inherit; color: #204bc9; border: none; cursor: pointer; padding: 5px; }
button:hover { text-decoration: underline; }
</style>
