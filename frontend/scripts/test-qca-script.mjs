import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseScriptFile, serializeScriptFile } from "../src/scriptFile.js";
import { algebra } from "../src/quantum/qcaClifford.js";
import { buildRequest, initialForm, validateResults } from "../src/quantum/model.js";
import { compareVectors, probability } from "../src/quantum/simulate.js";
import { compile } from "./qca-test-api.mjs";

// Read the same three sections that the Script Workbench opens. No circuit generator.
const file = new URL("../../examples/qca/qca_battle_of_the_sexes.gs", import.meta.url);
const source = parseScriptFile(readFileSync(file, "utf8").trimEnd());
assert.deepEqual(parseScriptFile(serializeScriptFile(source)), source);
assert.equal(source.multivectorsVisualized, ":psi_final;");
const names = ["ket00", "coupled", "afterB", "afterA", "psi_final"];
const ga = algebra(2);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + " vs " + b);

// Independent 4x4 matrices in |00>, |01>, |10>, |11> order.
// The second Witt mode changes sign when the first mode is occupied.
function reference([gamma, ta, pa, tb, pb]) {
  const complex = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const couple = (angle) => {
    const c = Math.cos(angle / 2), s = Math.sin(angle / 2);
    return [
      [c, 0, 0, [0, s]], [0, c, [0, -s], 0],
      [0, [0, -s], c, 0], [[0, s], 0, 0, c],
    ];
  };
  const a = Math.sin(ta / 2), b = Math.sin(tb / 2);
  const u = complex(Math.cos(ta / 2), pa), v = complex(Math.cos(ta / 2), -pa);
  const w = complex(Math.cos(tb / 2), pb), z = complex(Math.cos(tb / 2), -pb);
  const B = [[w, b, 0, 0], [-b, z, 0, 0], [0, 0, w, -b], [0, 0, b, z]];
  const A = [[u, 0, a, 0], [0, u, 0, a], [-a, 0, v, 0], [0, -a, 0, v]];
  const states = [[[1, 0], [0, 0], [0, 0], [0, 0]]];
  for (const matrix of [couple(gamma), B, A, couple(-gamma)]) {
    const input = states.at(-1);
    states.push(matrix.map((row) => row.reduce(([re, im], value, i) => {
      const [x, y] = input[i], [r, s] = Array.isArray(value) ? value : [value, 0];
      return [re + r * x - s * y, im + s * x + r * y];
    }, [0, 0])));
  }
  return states;
}

const keys = ["gamma", "theta1", "phi1", "theta2", "phi2"];
for (const angles of [null, [0, 0, 0, 0, 0], [72, 117, 12, 104, 83]]) {
  const variableAssignments = angles
    ? keys.map((key, i) => key + "=" + angles[i] * Math.PI / 180 + ";").join("\n")
    : source.variableAssignments;
  const env = ga.evaluate([variableAssignments, source.optimizeCode].join("\n").split("\n"));
  const expected = reference(keys.map((key) => ga.number(env.get(key))));
  names.forEach((name, i) => {
    const { v, residual } = ga.project(env.get(name));
    assert.ok(compareVectors(expected[i], v, residual).ok, name);
  });
  const probabilities = expected.at(-1).map(probability);
  ["P00", "P01", "P10", "P11"].forEach((key, i) => close(ga.number(env.get(key)), probabilities[i]));
  const [p, , , q] = probabilities;
  close(ga.number(env.get("PayoffA")), 3 * p + 2 * q);
  close(ga.number(env.get("PayoffB")), 2 * p + 3 * q);

  if (process.env.QCA_TEST_URL) {
    const request = buildRequest({
      ...initialForm(), ...source, variableAssignments, algebraDimension: 2,
      functionName: "qca_battle_of_the_sexes", codegenPlugins: "MATLAB",
      outputMode: angles ? "VISUALIZATION_ONLY" : "CODE_AND_VISUALIZATION",
      multivectorsVisualized: names.map((name) => ":" + name + ";").join("\n"),
    });
    const payload = await compile(request, "QCA script example");
    if (!angles) {
      assert.match(payload.optimizeResult, /PayoffA/i);
      assert.match(payload.optimizeResult, /PayoffB/i);
    }
    const results = validateResults(payload.quantumResults, 2);
    names.forEach((name, i) => {
      const state = results[name];
      const vector = state.real.map((x, j) => [x, state.imaginary[j]]);
      assert.ok(compareVectors(expected[i], vector, state.residualNorm, 1e-10, state).ok, name);
    });
  }
}
console.log("Standalone QCA script passed for three parameter sets, five states and both payoffs.");
