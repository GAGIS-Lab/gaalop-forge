import { amplitudes, rad } from "./stateDesign.js";
import { protocol } from "./circuitDesign.js";

const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
const add = ([a, b], [c, d]) => [a + c, b + d];
const polar = (r, t) => [r * Math.cos(t), r * Math.sin(t)];

// Ordered Clifford product, including the second mode's sign for q1 = 1.
function applyProtocol(v, g, angles) {
  const [gamma, ta, pa, tb, pb] = angles.map((a) => a * rad);
  // -Y⊗Y swaps 00 with 11, and swaps 01 with 10 with a minus sign.
  function couple(sign) {
    v = v.map((a, i) =>
      add(
        mul(a, [Math.cos(gamma / 2), 0]),
        mul(v[3 - i], [0, sign * (i === 0 || i === 3 ? 1 : -1) * Math.sin(gamma / 2)])
      )
    );
  }
  function move(bit, t, p) {
    for (let i = 0; i < 4; i++) {
      if (i & bit) continue;
      const a = v[i],
        b = v[i | bit],
        c = Math.cos(t / 2);
      const s = Math.sin(t / 2) * (bit === 1 && i & 2 ? -1 : 1);
      v[i] = add(mul(a, polar(c, p)), mul(b, [s, 0]));
      v[i | bit] = add(mul(a, [-s, 0]), mul(b, polar(c, -p)));
    }
  }
  if (g === "J") couple(1);
  if (g === "UB") move(1, tb, pb);
  if (g === "UA") move(2, ta, pa);
  if (g === "J_dag") couple(-1);
  return v;
}

export function simulate(design, end = design.step, angles = design.gameAngles) {
  const { initial, gates } = design;
  let state = [[1, 0]];
  for (const input of initial) {
    const [a, b, c, d] = amplitudes(input);
    state = state.flatMap((v) => [mul(v, [a, b]), mul(v, [c, d])]);
  }
  for (let i = 0; i < end; i++) state = applyGate(state, gates[i], design.qubits, angles);
  return state;
}

// This function consumes the input vector. Copy it before retaining an intermediate state.
export function applyGate(state, [g, t, c, angle], n, angles) {
  if (protocol[g]) return applyProtocol(state, g, angles);
  const mask = (k) => 1 << (n - k);
  const a = ((angle ?? 90) * rad) / 2,
    r = Math.cos(a),
    s = Math.sin(a),
    d = Math.SQRT1_2;
  const matrices = {
    H: [
      [d, 0],
      [d, 0],
      [d, 0],
      [-d, 0],
    ],
    X: [
      [0, 0],
      [1, 0],
      [1, 0],
      [0, 0],
    ],
    Y: [
      [0, 0],
      [0, -1],
      [0, 1],
      [0, 0],
    ],
    Z: [
      [1, 0],
      [0, 0],
      [0, 0],
      [-1, 0],
    ],
    S: [
      [1, 0],
      [0, 0],
      [0, 0],
      [0, 1],
    ],
    T: [
      [1, 0],
      [0, 0],
      [0, 0],
      [d, d],
    ],
    Rx: [
      [r, 0],
      [0, -s],
      [0, -s],
      [r, 0],
    ],
    Ry: [
      [r, 0],
      [-s, 0],
      [s, 0],
      [r, 0],
    ],
    Rz: [polar(1, -a), [0, 0], [0, 0], polar(1, a)],
  };
  const [aa, ab, ba, bb] = matrices[c ? g.slice(1) : g];
  for (let i = 0; i < state.length; i++) {
    if (i & mask(t) || (c && !(i & mask(c)))) continue;
    const j = i | mask(t),
      u = state[i],
      v = state[j];
    state[i] = add(mul(aa, u), mul(ab, v));
    state[j] = add(mul(ba, u), mul(bb, v));
  }
  return state;
}

export function payoff(state) {
  const [p, , , q] = state.map(([x, y]) => x * x + y * y);
  return [3 * p + 2 * q, 2 * p + 3 * q];
}

export function reduced(v, n, q) {
  const mask = 1 << (n - q);
  let x = 0,
    y = 0,
    z = 0;
  for (let i = 0; i < v.length; i++) {
    if (i & mask) continue;
    const [a, b] = v[i],
      [c, d] = v[i | mask];
    x += 2 * (a * c + b * d);
    y += 2 * (a * d - b * c);
    z += a * a + b * b - c * c - d * d;
  }
  return [x, y, z];
}

export const bits = (i, n) => i.toString(2).padStart(n, "0");

export const tolerance = 1e-8;
export const probability = ([x, y]) => x * x + y * y;
export const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);

// Strict agreement tests the actual coefficients. Physical equivalence allows
// one common phase, but still requires a unit vector and a small residual.
export function compareVectors(expected, actual, residual, eps = tolerance, reported = null) {
  const size = expected.length;
  if (!size || actual.length !== size) throw Error("Different state dimensions.");
  const order =
    !reported ||
    (2 ** reported.nqubits === size &&
      reported.labels.length === size &&
      reported.labels.every((label, i) => label === bits(i, reported.nqubits)));
  let normA = 0,
    normB = 0,
    real = 0,
    imag = 0,
    amplitudeError = 0,
    probabilityError = 0;
  const probabilities = reported?.probabilities ?? actual.map(probability);
  expected.forEach(([x, y], i) => {
    const [u, v] = actual[i];
    real += x * u + y * v;
    imag += x * v - y * u;
    normA += x * x + y * y;
    normB += u * u + v * v;
    amplitudeError = Math.max(amplitudeError, distance(expected[i], actual[i]));
    probabilityError = Math.max(
      probabilityError,
      Math.abs(probability(expected[i]) - probabilities[i]),
      Math.abs(probability(actual[i]) - probabilities[i])
    );
  });
  const sum = probabilities.reduce((z, p) => z + p, 0);
  const total = reported?.totalProbability ?? sum;
  const overlap = Math.hypot(real, imag);
  const phase = overlap > 1e-14 ? Math.atan2(imag, real) : null;
  const fidelity = normA * normB ? Math.min(1, overlap ** 2 / (normA * normB)) : 0;
  const shift = polar(1, -(phase ?? 0));
  const aligned = Math.max(...expected.map((z, i) => distance(z, mul(actual[i], shift))));
  const physical =
    order &&
    Math.max(
      Math.abs(normA - 1),
      Math.abs(normB - 1),
      Math.abs(total - 1),
      Math.abs(sum - 1),
      Math.abs(residual),
      probabilityError,
      aligned,
      1 - fidelity
    ) <= eps;
  return {
    ok: physical && amplitudeError <= eps,
    physical,
    order,
    amplitudeError,
    probabilityError,
    aligned,
    phase,
    fidelity,
    total,
    residual,
    tolerance: eps,
    expected,
    actual,
    probabilities,
    labels: reported?.labels,
  };
}
export function compareState(design, index, result, eps = tolerance) {
  if (!result) return null;
  return compareResult(simulate(design, index), result, eps);
}

// Walk the register once, including for a response with every step pinned.
// Null entries distinguish unrequested states from verified results.
export function compareReturned(design, names, states) {
  if (!states || !Object.keys(states).length) return names.map(() => null);
  let state = simulate(design, 0);
  return names.map((name, i) => {
    if (i) state = applyGate(state.slice(), design.gates[i - 1], design.qubits, design.gameAngles);
    return states[name] ? compareResult(state, states[name], tolerance) : null;
  });
}

function compareResult(expected, result, eps) {
  return compareVectors(
    expected,
    result.real.map((x, i) => [x, result.imaginary[i]]),
    result.residualNorm,
    eps,
    result
  );
}
