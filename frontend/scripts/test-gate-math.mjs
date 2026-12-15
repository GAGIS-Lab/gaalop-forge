import assert from "node:assert/strict";
import { compile } from "./qca-test-api.mjs";
import { example, examples, generate, gateTrace, gateLabels } from "../src/quantum/circuitDesign.js";
import { detailFor } from "../src/quantum/gateMath.js";
import { verifyCircuit, verifyOperator } from "../src/quantum/qcaVerification.js";
import { compareReturned, compareState, payoff, probability, tolerance } from "../src/quantum/simulate.js";
import { initialForm, buildRequest, validateResults } from "../src/quantum/model.js";

const seen = new Set();
let count = 0,
  worst = 0;
function verify(d) {
  const { checks, passed, payoffError } = verifyCircuit(d);
  assert.ok(passed);
  assert.ok(payoffError < 1e-10);
  assert.equal(checks.length, d.gates.length + 1);
  for (const c of checks) {
    assert.ok(c.amplitudeError < 1e-10 && c.probabilityError < 1e-10 && c.residual < 1e-10);
    assert.ok(c.order && c.physical);
  }
  const generated = generate(d);
  d.gates.forEach(([name], i) => {
    const step = i + 1,
      cursor = { ...d, step };
    const info = detailFor(cursor);
    assert.ok(info.rows.length && info.ga.length && info.embed);
    assert.ok(info.rows.every((row) => row.length === info.rows.length));
    const trace = gateTrace(generated, step);
    assert.equal(trace.at(-2).line, generated.ops[i]);
    assert.equal(trace.at(-1).number, generated.loc[step][1]);
    const result = verifyOperator(cursor);
    assert.ok(result.ok, name + " at " + step);
    worst = Math.max(worst, result.delta, result.residual);
    seen.add(name);
    count++;
  });
}
for (const key of Object.keys(examples)) verify(example(key));
for (const n of [1, 2, 3, 4, 5]) {
  const d = example("empty", n);
  for (let k = 1; k <= n; k++) {
    d.initial[k - 1] = { mode: k % 2 ? "angles" : "fixed", theta: 0.38 * k, phi: 0.7 * k, chi: -0.23 * k };
    d.gates.push(
      ...["H", "Y", "X", "Z", "S", "T"].map((g) => [g, k]),
      ["Rx", k, null, 0],
      ["Ry", k, null, -124.2],
      ["Rz", k, null, 72]
    );
    if (k > 1) d.gates.push(["CX", 1, k], ["CZ", 1, k], ["CX", k, 1], ["CZ", k, 1]);
  }
  d.step = d.gates.length;
  verify(d);
}
for (let i = 0; i < 5; i++) {
  const game = example("qbos");
  game.gameAngles = [19 * i, 33 * i, 18 * i, 38 * i, 12 * i];
  game.initial[1] = { mode: "real", theta: Math.PI / 3, phi: Math.PI, chi: 0 };
  verify(game);
}
assert.deepEqual(seen, new Set(Object.keys(gateLabels)));
const cross = example("cross"),
  math = detailFor(cross);
assert.equal(math.parity, "Z₁Z₂Z₃Z₄");
assert.equal(math.embed, "I ⊗ P₀ ⊗ I ⊗ I ⊗ I\n+ I ⊗ P₁ ⊗ I ⊗ I ⊗ X");
assert.equal(verifyOperator(cross).columns[8][9][0], 1);
const bell = example("bell"),
  snapshot = JSON.stringify(bell);
const parity = verifyCircuit(bell, "parity"),
  phase = verifyCircuit(bell, "phase"),
  outside = verifyCircuit(bell, "residual");
assert.equal(
  parity.checks.findIndex((c) => !c.ok),
  2
);
const bad = parity.checks.at(-1);
assert.ok(
  bad.probabilityError < tolerance && bad.amplitudeError > 1.4 && bad.fidelity < tolerance && !bad.physical
);
const offset = phase.checks.at(-1);
assert.ok(!offset.ok && offset.physical && offset.aligned < tolerance && offset.fidelity > 1 - tolerance);
const leak = outside.checks.at(-1);
assert.ok(!leak.physical && leak.residual > 0.1 && leak.amplitudeError < tolerance);
assert.equal(JSON.stringify(bell), snapshot);
assert.throws(() => verifyCircuit(bell, "flip"));
// Make the sign and leakage controls distinguishable from a payoff-changing perturbation.
for (const game of [example("qbos"), { ...example("qbos"), gates: [], step: 0, observe: [] }]) {
  const original = generate(game).script;
  const unmodified = verifyCircuit(game).checks.at(-1).actual;
  for (const trial of ["phase", "residual", "flip"]) {
    const report = verifyCircuit(game, trial);
    const last = report.checks.at(-1);
    const lines = report.checkedMain.split("\n");
    assert.equal(report.changed.length, 1);
    const index = lines.indexOf(report.changed[0]);
    assert.match(lines[index - 1], /^\?psi_final = /);
    assert.ok(index < lines.indexOf("vac00 = ket00*psi_final;"));
    assert.ok(!report.passed);
    payoff(last.actual).forEach((value, i) => assert.ok(Math.abs(value - report.payouts[i]) < 1e-10));
    if (trial === "flip") {
      assert.ok(report.payoffError > 0.1 && last.probabilityError > 0.1);
      assert.ok(last.residual < tolerance && Math.abs(last.total - 1) < tolerance);
      assert.deepEqual(last.actual, [2, 3, 0, 1].map((i) => unmodified[i]));
    } else {
      assert.ok(report.payoffError < tolerance && last.probabilityError < tolerance);
      assert.ok(trial === "phase" ? last.physical : last.residual > 0.1);
    }
    assert.deepEqual(generate(game).script, original);
  }
}
const names = generate(bell).states;
const outputs = verifyCircuit(bell).checks.map(({ actual }) => ({
  real: actual.map((z) => z[0]),
  imaginary: actual.map((z) => z[1]),
  residualNorm: 0,
  probabilities: actual.map(probability),
  totalProbability: 1,
  nqubits: 2,
  labels: ["00", "01", "10", "11"],
}));
const partial = compareReturned(bell, names, { [names[2]]: outputs[2] });
assert.deepEqual(
  partial.map((r) => r?.ok ?? null),
  [null, null, true]
);
const altered = Object.fromEntries(names.map((name, i) => [name, outputs[i]]));
altered[names[1]].real = outputs[1].real.map((x) => -x);
assert.deepEqual(
  compareReturned(bell, names, altered).map((r) => r.ok),
  [true, false, true]
);
altered[names[2]].labels.reverse();
assert.equal(compareReturned(bell, names, altered)[2].order, false);
assert.throws(() => verifyCircuit(example("single"), "parity"));
assert.throws(() => verifyCircuit(bell, "unrecognized"));
console.log(
  count + " gate instances checked against all basis inputs. Maximum operator error or residual " + worst
);
console.log("Parity, global phase, leakage, payoff recomputation, non-mutating trials and source traces passed.");

if (process.env.QCA_TEST_URL) {
  let total = 0,
    maxDelta = 0;
  for (const key of ["single", "bell", "qbos", "cross", "phase"]) {
    const d = example(key);
    const { script, states } = generate(d);
    const local = verifyCircuit(d);
    const req = buildRequest({
      ...initialForm(),
      ...script,
      algebraDimension: d.qubits,
      codegenPlugins: "MATLAB",
      outputMode: "VISUALIZATION_ONLY",
    });
    req.script.multivectorsVisualized = states.map((name) => ":" + name + ";").join("\n");
    const payload = await compile(req, key);
    const values = validateResults(payload.quantumResults, d.qubits);
    states.forEach((name, i) => {
      const server = compareState(d, i, values[name], 1e-10);
      assert.ok(server?.ok && server.physical, key + " " + name);
      const vector = local.checks[i].actual;
      vector.forEach(([x, y], j) => {
        const [u, v] = server.actual[j];
        maxDelta = Math.max(
          maxDelta,
          Math.hypot(x - u, y - v),
          Math.abs(probability(vector[j]) - server.probabilities[j])
        );
      });
      total++;
    });
    console.log(key, states.length, "GAALOP states passed");
  }
  assert.ok(maxDelta < 1e-10);
  console.log(total + " states compared. Maximum browser QCA vs GAALOP amplitude or probability error " + maxDelta);
}
