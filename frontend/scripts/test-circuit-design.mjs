import assert from "node:assert/strict";
import { compile } from "./qca-test-api.mjs";
import { bellDesign, circuitScript, parseDesign } from "../src/quantum/circuitDesign.js";
import { initialForm, buildRequest } from "../src/quantum/model.js";

const bell = bellDesign();
const generated = circuitScript(bell);
assert.equal(generated.script.variableAssignments, "");
assert.equal(generated.script.multivectorsVisualized, ":psi1;\n:psi2;");
assert.deepEqual(circuitScript(parseDesign(JSON.stringify(bell))), generated);
for (const [index, step] of bell.steps.entries()) {
  const loc = generated.locations[index];
  const lines = generated.script.optimizeCode.split("\n");
  assert.ok(lines[loc.definition - 1].startsWith(step.gate + "="));
  assert.ok(lines[loc.line - 1].includes(loc.output + "=" + step.gate + "*" + loc.input));
}
for (const patch of [{ qubits: 1 }, { schemaVersion: 2 }, { initial: [] },
  { steps: [{ gate: "__proto__", observe: false }] }, { steps: [{ gate: "H1", observe: 1 }] },
  { initial: [{ theta: "0", phi: 0, chi: 0 }, bell.initial[1]] }]) {
  assert.throws(() => parseDesign(JSON.stringify({ ...bell, ...patch })));
}
const input = (theta, phi = 0, chi = 0) => ({ theta, phi, chi });
const zero = input(0), one = input(Math.PI), plus = input(Math.PI / 2);
const oldSouth = { ...bell, steps: [], initial: [input(Math.PI, Math.PI / 2), zero] };
assert.match(circuitScript(oldSouth).script.variableAssignments, /phi1=0;/);
const migrated = parseDesign(JSON.stringify(oldSouth));
assert.deepEqual(migrated.initial[0], input(Math.PI, 0, Math.PI / 2));
assert.deepEqual(parseDesign(JSON.stringify(migrated)), migrated);
const product = { ...bell, initial: [plus, input(Math.PI / 2, Math.PI / 2)], steps: [] };
const code = circuitScript(product).script;
assert.ok(code.optimizeCode.indexOf("*f1T)") < code.optimizeCode.indexOf("*f2T)"));
assert.equal(code.multivectorsVisualized, ":psiIn;");
console.log("Circuit order, observations, source lines and file round trip passed.");

// Optional integration run against a local server. Compare amplitudes, not only probabilities.
if (process.env.QCA_TEST_URL) {
  async function verify(initial, gates, real, imaginary = [0, 0, 0, 0]) {
    const steps = gates.map(gate => ({ gate, observe: false }));
    const { script } = circuitScript({ initial, steps });
    const request = buildRequest({ ...initialForm("QCA"), ...script, codegenPlugins: "MATLAB" }, "QCA");
    const result = await compile(request, gates.join(", ") || "Initial state");
    const state = result.quantumResults[gates.length ? "psi" + gates.length : "psiIn"];
    const check = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, gates.join(",") + " " + x + " vs " + y);
    check(state.totalProbability, 1);
    check(state.residualNorm, 0);
    real.forEach((v, i) => check(state.real[i], v));
    imaginary.forEach((v, i) => check(state.imaginary[i], v));
  }
  const s = Math.SQRT1_2;
  await verify([zero, zero], ["H1", "CX12"], [s, 0, 0, s]);
  await verify([zero, zero], ["H2", "CX21"], [s, 0, 0, s]);
  await verify(product.initial, [], [0.5, 0, 0.5, 0], [0, 0.5, 0, 0.5]);
  await verify([one, one], ["H2"], [0, 0, s, -s]);
  await verify([one, zero], ["CX12"], [0, 0, 0, 1]);
  await verify([zero, one], ["CX21"], [0, 0, 0, 1]);
  await verify([one, zero], ["CX21"], [0, 0, 1, 0]);
  await verify([zero, one], ["CX12"], [0, 1, 0, 0]);
  await verify([input(0, 0, Math.PI / 2), plus], ["H2"], [0, 0, 0, 0], [1, 0, 0, 0]);
  await verify(migrated.initial, [], [0, 0, 0, 0], [0, 0, 1, 0]);
  await verify([zero, input(Math.PI, Math.PI / 2)], [], [0, 1, 0, 0]);
  console.log("Eleven QCA service amplitude checks passed.");
}
