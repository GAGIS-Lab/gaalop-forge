import assert from "node:assert/strict";
import { amplitudes, angles, direction, realAngle, realState, slots, bindValues, outputError, stateScript, rad, literal } from "../src/quantum/stateDesign.js";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + " vs " + b);
for (const t of [0, 0.0001, 30, 90, 160, 179.999, 180]) {
  for (const p of [0, 90, 180, 270, 359.99]) {
    for (const c of [0, -180, -80, 10, 90, 180]) {
      const v = amplitudes({ theta: t * rad, phi: p * rad, chi: c * rad });
      close(Math.hypot(...v), 1);
      amplitudes(angles(v)).forEach((x, i) => close(x, v[i]));
    }
  }
}
for (const a of [-90, -45, 0, 45, 90]) {
  const v = amplitudes(realState(a * rad));
  close(realAngle(v), a * rad);
  close(v[2], Math.sin(a * rad));
}
const south = { theta: Math.PI, phi: Math.PI / 2, chi: 0 };
assert.deepEqual(amplitudes(south), [0, 0, 1, 0]);
assert.deepEqual(direction(Math.PI, south.phi, 0), angles([0, 0, 1, 0]));
assert.match(stateScript(south, false).variableAssignments, /phi=0;/);
assert.deepEqual(amplitudes(angles([0, 0, 0, 1])), [0, 0, 0, 1]);
assert.equal(angles([0, 0, 0, 1]).chi, Math.PI / 2);
assert.deepEqual(amplitudes(realState(-Math.PI / 2)), [0, 0, -1, 0]);
assert.ok(amplitudes({ ...south, theta: Math.PI - 1e-7 })[3] > 0.999999);
assert.equal(realAngle([0, 0, 0, 1]), null);
assert.equal(realAngle([-1, 0, 0, 0]), null);
const source = "// b0=2;\r\nb0 = 0.7071; c0=0.00; /* b1=3; */ b1= -1.2E-3; c1=0;\nother=cos(x);";
const bound = bindValues(source, slots);
const quoted = '// "exp 1" b0=42;\r\n/* "quoted" */ ' + source;
const mapped = bindValues(quoted, slots);
assert.equal(mapped.replace([0.8, 0, -0.0012, 0]), quoted.replace("0.7071", "0.8"));
for (const suffix of ['name="trial";', 'note="unfinished;', '//#pragma range 0<=b0<=1'])
  assert.throws(() => bindValues(source + "\n" + suffix, slots));
assert.deepEqual(bound.values, [0.7071, 0, -0.0012, 0]);
assert.equal(bound.replace(bound.values), source);
assert.equal(bound.replace([1, 0, 0, 0]), source.replace("0.7071", "1").replace("-1.2E-3", "0"));
assert.throws(() => bindValues(source, ["b0", "b0", "b1", "c1"]));
for (const extra of ["b0=1;", "/*", "macro={1}", "x=b0=1;", "x=2"]) {
  assert.throws(() => bindValues(source + extra, slots));
}
for (const value of ["pi/2", "x", "+1", "1e+", "1e900", "0.1 * 2", "1/*comment*/.2"]) {
  assert.throws(() => bindValues(source.replace("0.7071", value), slots));
}
assert.equal(literal(1e22), "1e22");
assert.throws(() => literal(Infinity));
const s = { theta: Math.PI / 2, phi: Math.PI, chi: 0 };
for (const gate of [true, false]) {
  const script = stateScript(s, gate);
  assert.ok(script.optimizeCode.includes(gate ? "?psiOut=" : "?psiIn="));
  assert.ok(!script.optimizeCode.includes("globalPhase"));
  assert.equal(outputError(script), "");
}
assert.ok(stateScript({ ...s, chi: 1 }, true).optimizeCode.includes("globalPhase*"));
const base = { optimizeCode: "psi=f1*f1T; // ?psi;", variableAssignments: "", multivectorsVisualized: "/*:psi;*/" };
assert.match(outputError({ ...base, outputMode: "CODE_ONLY" }), /code output/);
assert.match(outputError({ ...base, outputMode: "VISUALIZATION_ONLY" }), /state/);
assert.match(outputError({ ...base, outputMode: "CODE_AND_VISUALIZATION" }), /code output/);
assert.equal(outputError({ ...base, outputMode: "CODE_AND_VISUALIZATION", optimizeCode: "?psi=f1*f1T;" }), "");
assert.equal(outputError({ ...base, outputMode: "CODE_ONLY", optimizeCode: "?psi=f1*f1T;" }), "");
assert.equal(outputError({ ...base, outputMode: "VISUALIZATION_ONLY", multivectorsVisualized: ":psi;" }), "");
assert.equal(outputError({ ...base, outputMode: "VISUALIZATION_ONLY", optimizeCode: ":psi=f1*f1T;" }), "");
console.log("State, phase, assignment spans, script generation and QCA mode checks passed.");
