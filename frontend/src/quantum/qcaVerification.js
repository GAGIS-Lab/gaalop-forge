import { algebra } from "./qcaClifford.js";
import { generate, gateTrace } from "./circuitDesign.js";
import { applyGate, compareVectors, distance, payoff, simulate, tolerance } from "./simulate.js";

export const trials = {
  normal: "As generated",
  parity: "Omit parity",
  phase: "Global −1",
  residual: "Add leakage",
};
export const gameTrials = { ...trials, flip: "Flip q₁" };
const parityPattern = /^([XY]\d+ = )(?:Z\d+\*)+/;
export function hasParity(generated) {
  return generated.script.optimizeCode.split("\n").some((l) => parityPattern.test(l));
}

// Only evaluate scripts from the trusted generator. Test edits never touch a
// draft, its file, or the real compiler request.
export function verifyCircuit(design, trial = "normal") {
  const generated = generate(design);
  if (!Object.hasOwn(design.gameAngles ? gameTrials : trials, trial)) throw Error("Unknown verification test.");
  if (trial === "parity" && !hasParity(generated)) throw Error("This circuit has no X or Y parity factor.");
  const ga = algebra(design.qubits);
  const { states, script } = generated;
  const last = states.at(-1);
  const original = script.optimizeCode.split("\n");
  const lines = original.map((l) => (trial === "parity" ? l.replace(parityPattern, "$1") : l));
  const changed = lines.filter((l, i) => l !== original[i]);
  // The last source location is the 1-based state assignment. Payoffs consume that state afterwards.
  const vacuum = design.gameAngles ? "ket00" : "Id";
  const perturbation = {
    phase: `-${last}`,
    residual: `${last} + 0.125*(1 - ${vacuum})`,
    flip: `(f1+f1T)*${last}`,
  }[trial];
  if (perturbation) {
    const statement = `${last} = ${perturbation};`;
    lines.splice(generated.loc.at(-1).at(-1), 0, statement);
    changed.push(statement);
  }
  const values = new Map();
  const stateNames = new Set(states);
  const env = ga.evaluate([...script.variableAssignments.split("\n"), ...lines], (key, mv, scope) => {
    if (!stateNames.has(key)) return;
    values.set(key, ga.project(mv));
    // Each numbered state only feeds the next step. Release dense intermediate
    // multivectors, retaining the reusable vacuum and the final game state.
    if (/^psi\d+$/.test(key)) scope.delete("psi" + (Number(key.slice(3)) - 1));
  });
  let vector = simulate(design, 0);
  const checks = states.map((name, i) => {
    if (i) vector = applyGate(vector.slice(), design.gates[i - 1], design.qubits, design.gameAngles);
    const projection = values.get(name);
    return compareVectors(vector, projection.v, projection.residual);
  });
  const payouts = design.gameAngles ? ["PayoffA", "PayoffB"].map((k) => ga.number(env.get(k))) : null;
  const payoffError = payouts
    ? Math.max(...payoff(checks.at(-1).expected).map((x, i) => Math.abs(x - payouts[i])))
    : 0;
  const passed = checks.every((r) => r.ok) && payoffError <= tolerance;
  return { trial, checks, passed, payoffError, payouts, changed, checkedMain: lines.join("\n") };
}

// Each column is the image of a computational basis ket, independently
// computed using the standard gate and the generated QCA operator.
export function verifyOperator(design) {
  const { step, qubits: n, gates, gameAngles } = design;
  if (!step) throw Error("Choose a gate first.");
  const ga = algebra(n);
  const generated = generate(design);
  const { script, ops } = generated;
  const lines = gateTrace(generated, step)
    .slice(0, -1)
    .map((entry) => entry.line);
  const env = ga.evaluate([...script.variableAssignments.split("\n"), ...lines]);
  const op = env.get(ops[step - 1].split(" ")[0]);
  const columns = ga.kets.map((_, j) =>
    applyGate(
      ga.kets.map((_, i) => [Number(i === j), 0]),
      gates[step - 1],
      n,
      gameAngles
    )
  );
  let delta = 0,
    residual = 0;
  const qca = ga.kets.map(([ket], j) => {
    const r = ga.project(ga.product(op, ket));
    residual = Math.max(residual, r.residual);
    r.v.forEach((v, i) => (delta = Math.max(delta, distance(v, columns[j][i]))));
    return r.v;
  });
  return { columns, qca, delta, residual, ok: Math.max(delta, residual) <= tolerance };
}
