import assert from "node:assert/strict";
import { compile } from "./qca-test-api.mjs";
import { nextTick } from "vue";
import { useComposer } from "../src/quantum/useComposer.js";
import { example, examples, generate, parseVisual, bellDesign, groups } from "../src/quantum/circuitDesign.js";
import { simulate, reduced, compareState, bits } from "../src/quantum/simulate.js";
import { initialForm, buildRequest, validateResults } from "../src/quantum/model.js";

const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, x + " vs " + y);
const norm = (v) => v.reduce((sum, [x, y]) => sum + x * x + y * y, 0);
const roundTrip = (d) => parseVisual(JSON.stringify(d));
const bell = example();
for (const key of Object.keys(examples)) {
  const d = example(key);
  assert.deepEqual(roundTrip(d), d);
  for (let i = 0; i <= d.step; i++) close(norm(simulate(d, i)), 1);
}
for (const invalid of [
  { qubits: 6 },
  { step: -1 },
  { initial: [] },
  { gates: [["CX", 1, 1]] },
  { gates: [["Ry", 1, null, 361]] },
  { gates: [["UA", 1]] },
  { gates: [["Z", 3]] },
  { gates: [["constructor", 1]] },
  { schemaVersion: 4 },
  { observe: [3] },
  { algebra: "QRA" },
])
  assert.throws(() => roundTrip({ ...bell, step: 0, ...invalid }));
assert.deepEqual(roundTrip(bellDesign()).gates, bell.gates);
const ghz = example("ghz");
for (let k = 1; k <= 5; k++) reduced(simulate(ghz), 5, k).forEach((x) => close(x, 0));
assert.match(generate(ghz).script.optimizeCode, /X5 = Z1\*Z2\*Z3\*Z4\*\(f5\+f5T\)/);
assert.throws(() => example("qbos"), /Unknown circuit/);
assert.deepEqual(roundTrip({ ...bell, schemaVersion: 2, gameAngles: null }), bell);
const interference = example("single");
const main = generate(interference).script.optimizeCode;
Object.assign(interference.initial[0], { theta: 0, phi: 0 });
assert.equal(generate(interference).script.optimizeCode, main);
interference.initial[0].mode = "real";
assert.match(generate(interference).script.variableAssignments, /alpha1=0;/);
const raw = simulate(bell);
const r = {
  nqubits: 2,
  labels: raw.map((_, i) => bits(i, 2)),
  real: raw.map((v) => v[0]),
  imaginary: raw.map((v) => v[1]),
  probabilities: raw.map((v) => norm([v])),
  totalProbability: 1,
  residualNorm: 0,
};
assert.ok(compareState(bell, 2, r).ok);
for (const patch of [
  { real: r.real.map((x) => -x) },
  { labels: [...r.labels].reverse() },
  { totalProbability: 0.9 },
  { residualNorm: 0.2 },
]) {
  assert.ok(!compareState(bell, 2, { ...r, ...patch }).ok);
}
console.log("Design validation, symbolic inputs, reduced states and verification checks passed.");

// Mirror browser persistence without requiring a browser or reaching other drafts.
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};
const composer = useComposer();
const first = composer.identity;
composer.design.step = 1;
assert.equal(composer.identity, first);
assert.equal(composer.form.multivectorsVisualized, ":psi1;\n:psi2;");
composer.resize(5);
assert.equal(composer.design.initial.length, 5);
assert.notEqual(composer.identity, first);
composer.undo();
assert.equal(composer.identity, first);
composer.replace(example("single"));
composer.settings.codegenPlugins = "PYTHON";
composer.edit((d) => {
  d.initial[0].theta = 0.42;
});
await nextTick();
const restored = useComposer();
assert.equal(restored.identity, composer.identity);
assert.equal(restored.design.initial[0].theta, 0.42);
assert.equal(restored.settings.codegenPlugins, "PYTHON");
assert.equal(storage.size, 1);
storage.clear();
const previousKey = "quantum-gaalop-visual-v2";
const legacy = { ...bell, schemaVersion: 2, name: "qbos", gates: [["J", 1]], step: 1 };
const saved = JSON.stringify({ design: legacy });
storage.set(previousKey, saved);
const fallback = useComposer();
assert.match(fallback.warning, /Could not restore/);
fallback.replace(example("cross"));
await nextTick();
assert.equal(storage.get(previousKey), saved);
assert.equal(useComposer().design.name, "cross");
console.log("Undo, reload, independent visual persistence and step identity passed.");

if (process.env.QCA_TEST_URL) {
  async function run(d, label, mode = "CODE_AND_VISUALIZATION") {
    const { script, states, selected } = generate(roundTrip(d));
    const request = buildRequest({
      ...initialForm(),
      ...script,
      algebraDimension: d.qubits,
      codegenPlugins: "MATLAB",
      outputMode: mode,
    });
    const payload = await compile(request, label);
    if (mode !== "VISUALIZATION_ONLY") assert.ok(payload.optimizeResult?.trim(), label);
    if (mode !== "CODE_ONLY") {
      const result = validateResults(payload.quantumResults, d.qubits);
      for (const i of selected) {
        const check = compareState(d, i, result[states[i]], 1e-10);
        assert.ok(check?.ok, label + " " + states[i] + " " + JSON.stringify(check));
      }
    }
    console.log(label, "passed");
  }
  await run(example("single"), "1q interference");
  await run(interference, "1q free alpha");
  const prepared = example("empty", 2);
  prepared.initial[0] = { theta: Math.PI / 2, phi: 5.1, chi: -0.3, mode: "fixed" };
  prepared.initial[1] = { theta: Math.PI, phi: 0, chi: Math.PI, mode: "real" };
  await run(prepared, "Fixed input with global phase and negative real amplitude");
  await run(bell, "Bell pair", "CODE_ONLY");
  await run({ ...bell, observe: [0, 1] }, "Bell pair states", "VISUALIZATION_ONLY");
  const mixed = example("empty", 2);
  mixed.gates = [
    ["H", 1],
    ["S", 1],
    ["H", 2],
    ["CX", 1, 2],
    ["CZ", 1, 2],
    ["X", 2],
    ["Y", 2],
    ["Z", 2],
    ["T", 2],
    ["Rx", 1, null, -53],
    ["Ry", 2, null, 67],
    ["Rz", 1, null, 0],
  ];
  mixed.step = mixed.gates.length;
  mixed.observe = mixed.gates.map((_, i) => i);
  assert.deepEqual(new Set(mixed.gates.map((g) => g[0])), new Set(groups.flatMap((g) => g[1])));
  await run(mixed, "All 11 gates, every step");
  for (const n of [3, 4, 5]) {
    const d = example("empty", n);
    d.gates = ghz.gates.slice(0, n);
    d.step = n;
    await run(d, n + "q GHZ");
  }
  await run(example("phase"), "5q phase and entanglement");
}
