import { direction, realAngle, amplitudes, rad, literal } from "./stateDesign.js";

export const groups = [
  ["Single-qubit", ["H", "X", "Y", "Z", "S", "T"]],
  ["Rotation", ["Rx", "Ry", "Rz"]],
  ["Controlled", ["CX", "CZ"]],
];
export const gateLabels = {
  H: "Hadamard",
  X: "Pauli X",
  Y: "Pauli Y",
  Z: "Pauli Z",
  S: "Phase π/2",
  T: "Phase π/4",
  Rx: "X rotation",
  Ry: "Y rotation",
  Rz: "Z rotation",
  CX: "Controlled X",
  CZ: "Controlled Z",
  J: "Entanglement",
  UB: "Bob’s strategy",
  UA: "Alice’s strategy",
  J_dag: "Disentanglement",
};
export const protocol = { J: "J", UB: "Uᵦ", UA: "Uₐ", J_dag: "J†" };
export const defaults = [60, 90, 30, 60, 45];
export const examples = {
  bell: "Bell pair",
  single: "Interference",
  phase: "Phase & entanglement",
  cross: "Cross-wire CX",
  ghz: "GHZ",
  qbos: "Battle of the Sexes",
  empty: "Empty circuit",
};
export const zero = () => ({ theta: 0, phi: 0, chi: 0, mode: "fixed" });
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const has = (obj, key) => Object.hasOwn(obj, key);
const between = (x, lo, hi) => Number.isFinite(x) && lo <= x && x <= hi;
const wire = (k, n) => Number.isInteger(k) && between(k, 1, n);

// Angles in input states are radians. Gate rotations and game controls use degrees.
// A gate is [name,target], [name,target,control] or [name,target,null,degrees].
export function example(key = "bell", count = 2) {
  const n = key === "empty" ? count : key === "single" ? 1 : ["bell", "qbos"].includes(key) ? 2 : 5;
  const initial = range(n).map(zero);
  let gates = [],
    gameAngles = null;
  if (key === "single") {
    initial[0] = { theta: 90 * rad, phi: 120 * rad, chi: 0, mode: "angles" };
    gates = [["H", 1]];
  } else if (key === "cross") {
    gates = [
      ["H", 2],
      ["CX", 5, 2],
    ];
  } else if (key === "phase") {
    initial[1] = { theta: 60 * rad, phi: 135 * rad, chi: 0, mode: "angles" };
    gates = [
      ["H", 1],
      ["H", 3],
      ["S", 3],
      ["CX", 4, 1],
      ["Z", 4],
      ["CX", 5, 2],
    ];
  } else if (key === "qbos") {
    gates = [
      ["J", 1],
      ["UB", 2],
      ["UA", 1],
      ["J_dag", 1],
    ];
    gameAngles = [...defaults];
  } else if (key !== "empty") {
    gates = [["H", 1], ...range(n - 1).map((i) => ["CX", i + 1, 1])];
  }
  return {
    schemaVersion: 2,
    algebra: "QCA",
    qubits: n,
    initial,
    gates,
    gameAngles,
    observe: [],
    step: gates.length,
    name: key,
  };
}

const legacyGates = { H1: ["H", 1], H2: ["H", 2], CX12: ["CX", 2, 1], CX21: ["CX", 1, 2] };
export function upgrade(old) {
  const d = example("bell");
  d.initial = old.initial.map(({ theta, phi, chi }) => ({
    ...direction(theta, phi, chi),
    mode: theta || chi ? "angles" : "fixed",
  }));
  d.gates = old.steps.map(({ gate }) => [...legacyGates[gate]]);
  d.observe = old.steps.flatMap((s, i) => (s.observe ? [i + 1] : []));
  d.step = d.gates.length;
  d.name = "custom";
  return d;
}

// Rebuild a whitelisted data object. Never interpolate user-supplied expressions.
export function parseVisual(text) {
  const data = JSON.parse(text);
  if (data?.schemaVersion === 1) return upgrade(parseDesign(text));
  const { schemaVersion, algebra, qubits: n, initial, gates, observe, gameAngles, step, name } = data || {};
  if (
    schemaVersion !== 2 ||
    algebra !== "QCA" ||
    !wire(n, 5) ||
    !Array.isArray(initial) ||
    initial.length !== n ||
    !Array.isArray(gates) ||
    !Array.isArray(observe) ||
    ![step, ...observe].every((i) => Number.isInteger(i) && between(i, 0, gates.length))
  )
    throw new Error("Choose a valid QCA design with 1–5 qubits.");
  if (
    gameAngles !== null &&
    !(
      n === 2 &&
      Array.isArray(gameAngles) &&
      gameAngles.length === 5 &&
      gameAngles.every((v, i) => between(v, 0, i % 2 ? 180 : 90))
    )
  )
    throw new Error("Invalid two-player settings.");
  const clean = initial.map(({ theta, phi, chi, mode }) => {
    if (
      !between(theta, 0, Math.PI) ||
      !between(phi, 0, 2 * Math.PI) ||
      !between(chi, -Math.PI, Math.PI) ||
      !["fixed", "angles", "real"].includes(mode) ||
      ((theta === 0 || theta === Math.PI) && phi !== 0) ||
      (mode === "real" && realAngle(amplitudes({ theta, phi, chi })) === null)
    )
      throw new Error("Invalid input state.");
    return { theta, phi, chi, mode };
  });
  for (const gate of gates) {
    if (!Array.isArray(gate)) throw new Error("Invalid gate.");
    const [g, t, c, a] = gate;
    if (
      typeof g !== "string" ||
      !has(gateLabels, g) ||
      !wire(t, n) ||
      (has(protocol, g) && (!gameAngles || t !== (g === "UB" ? 2 : 1))) ||
      (g.startsWith("C")
        ? gate.length !== 3 || !wire(c, n) || t === c
        : g.startsWith("R")
          ? gate.length !== 4 || c !== null || !between(a, -360, 360)
          : gate.length !== 2)
    )
      throw new Error("Invalid gate, wire or angle.");
  }
  return {
    schemaVersion,
    algebra,
    qubits: n,
    initial: clean,
    gates,
    observe: [...new Set(observe)],
    gameAngles,
    step,
    name: typeof name === "string" && has(examples, name) ? name : "custom",
  };
}

export function bellDesign() {
  return {
    schemaVersion: 1,
    algebra: "QCA",
    qubits: 2,
    initial: [0, 1].map(() => ({ theta: 0, phi: 0, chi: 0 })),
    steps: [
      { gate: "H1", observe: true },
      { gate: "CX12", observe: true },
    ],
  };
}

// Only numeric input states and known gate IDs can flow from a file to a script.
export function parseDesign(text) {
  const data = JSON.parse(text);
  if (
    data?.schemaVersion !== 1 ||
    data.algebra !== "QCA" ||
    data.qubits !== 2 ||
    !Array.isArray(data.initial) ||
    data.initial.length !== 2 ||
    !Array.isArray(data.steps)
  )
    throw new Error("Choose a version 1 two-qubit QCA design.");
  const initial = data.initial.map(({ theta, phi, chi }) => {
    if (
      ![theta, phi, chi].every(Number.isFinite) ||
      theta < 0 ||
      theta > Math.PI ||
      phi < 0 ||
      phi > 2 * Math.PI ||
      Math.abs(chi) > Math.PI
    )
      throw new Error("Invalid angle in design.");
    // Older v1 files encoded the south-pole coefficient as exp(j*(chi+phi)).
    // Preserve that coefficient while making the phase visible and editable.
    if (theta === Math.PI && phi) {
      chi = (chi + phi) % (2 * Math.PI);
      if (chi > Math.PI) chi -= 2 * Math.PI;
    }
    return direction(theta, phi, chi);
  });
  const steps = data.steps.map(({ gate, observe }) => {
    if (typeof gate !== "string" || !Object.hasOwn(legacyGates, gate) || typeof observe !== "boolean")
      throw new Error("Unknown gate or observation setting.");
    return { gate, observe };
  });
  return { schemaVersion: 1, algebra: "QCA", qubits: 2, initial, steps };
}

export function circuitScript(legacy) {
  const { script, loc, states } = generate(upgrade(legacy));
  script.optimizeCode = script.optimizeCode.replaceAll(" ", "");
  return {
    script,
    locations: loc
      .slice(1)
      .map(([definition, line], i) => ({ definition, line, input: states[i], output: states[i + 1] })),
  };
}

const payoffLines = `// QCA basis amplitudes in order 00, 01, 10, 11.
// Each f_k . f_kT is 1/2. Four contractions give the factor 1/16.
// Contracting ei1 then ei2 extracts the j component.
vac00 = ket00*psi_final;
amp00 = 16*(f2 . (f2T . (f1 . (f1T . vac00))));
re00 = ei2 . (ei1 . (amp00*j));
im00 = ei2 . (ei1 . amp00);
?P00 = re00*re00 + im00*im00;

vac01 = ket00*f2*psi_final;
amp01 = 16*(f2 . (f2T . (f1 . (f1T . vac01))));
re01 = ei2 . (ei1 . (amp01*j));
im01 = ei2 . (ei1 . amp01);
?P01 = re01*re01 + im01*im01;

vac10 = ket00*f1*psi_final;
amp10 = 16*(f2 . (f2T . (f1 . (f1T . vac10))));
re10 = ei2 . (ei1 . (amp10*j));
im10 = ei2 . (ei1 . amp10);
?P10 = re10*re10 + im10*im10;

vac11 = ket00*f2*f1*psi_final;
amp11 = 16*(f2 . (f2T . (f1 . (f1T . vac11))));
re11 = ei2 . (ei1 . (amp11*j));
im11 = ei2 . (ei1 . amp11);
?P11 = re11*re11 + im11*im11;

// Coordinated outcomes pay (3,2) and (2,3).
?PayoffA = 3*P00 + 2*P11;
?PayoffB = 2*P00 + 3*P11;`.split("\n");

export function generate({ qubits: n, initial, gates, gameAngles, step, observe }) {
  const game = !!gameAngles,
    original = game && gates.map(([g]) => g).join(",") === "J,UB,UA,J_dag";
  const lines = ["j = ei1*ei2;"],
    assign = [],
    loc = [],
    ops = [],
    definitions = new Map(),
    factors = [];
  const def = (key, rhs) => {
    if (!definitions.has(key)) {
      lines.push(key + " = " + rhs + ";");
      definitions.set(key, lines.length);
    }
    return key;
  };
  const p = (k) => "f" + k + "*f" + k + "T",
    m = (k) => "f" + k + "T*f" + k;
  const z = (k) => def("Z" + k, p(k) + " - " + m(k));
  const xy = (axis, k) =>
    def(
      axis + k,
      [...range(k - 1).map(z), axis === "X" ? "(f" + k + "+f" + k + "T)" : "j*(f" + k + "T-f" + k + ")"].join("*")
    );
  const codes = new Set(gates.map(([op]) => op));
  if (game) {
    lines.unshift(
      "// QCA | 2 qubits | Battle of the Sexes",
      "// q1 = Alice, q2 = Bob. Angles in radians.",
      original
        ? "// Preserve the ordered geometric product J_dag * UA * UB * J."
        : "// Edited circuit. Read the operations in execution order."
    );
    def("P1", p(1));
    def("N1", m(1));
    def("P2", p(2));
    def("N2", m(2));
    def("ket00", "P1*P2");
    ["gamma", "theta1", "phi1", "theta2", "phi2"].forEach((key, i) => {
      if (i === 0 ? codes.has("J") || codes.has("J_dag") : codes.has(i <= 2 ? "UA" : "UB"))
        assign.push(key + "=" + gameAngles[i] * rad + ";");
    });
  } else def("Id", range(n).map(p).join("*"));
  initial.forEach(({ theta: t, phi: a, chi: h, mode }, i) => {
    const k = i + 1;
    if (mode === "real") {
      const alpha = "alpha" + k;
      assign.push(alpha + "=" + literal(realAngle(amplitudes({ theta: t, phi: a, chi: h }))) + ";");
      factors.push("(cos(" + alpha + ") + sin(" + alpha + ")*f" + k + "T)");
      return;
    }
    if (mode === "fixed" && !t && !h) return;
    // The declaration, never the current value, controls symbolic inputs.
    const parameter = (name, value) => {
      if (mode === "fixed") return "(" + literal(value) + ")";
      assign.push(name + k + "=" + literal(value) + ";");
      return name + k;
    };
    if (mode === "angles" || h) {
      const chi = parameter("chi", h);
      factors.push("(cos(" + chi + ")+j*sin(" + chi + "))");
    }
    const theta = parameter(game ? "inputTheta" : "theta", t),
      phi = parameter(game ? "inputPhi" : "phi", a);
    const phase = def("phase" + k, "cos(" + phi + ") + j*sin(" + phi + ")");
    factors.push(def("input" + k, "(cos(" + theta + "/2) + " + phase + "*sin(" + theta + "/2)*f" + k + "T)"));
  });
  let prev = game ? "ket00" : "Id";
  if (!game || factors.length || !gates.length) {
    const key = game && !gates.length ? "psi_final" : "psiIn";
    lines.push((gates.length ? "" : "?") + key + " = " + [...factors, prev].join("*") + ";");
    prev = key;
  }
  loc.push([lines.length]);
  const states = [prev];
  gates.forEach(([g, t, c, a], i) => {
    let op = protocol[g] ? g : g + (c || "") + t;
    if (g === "J" || g === "J_dag") {
      def("K", "(f1+f1T)*(f2T-f2)");
      def(op, "cos(gamma/2) " + (g === "J" ? "+" : "-") + " j*sin(gamma/2)*K");
    }
    if (g === "UA" || g === "UB") {
      if (g === "UB" && original) lines.push("// Second Witt mode acts before the first.");
      const phase = def("phase" + g[1], "cos(phi" + t + ") + j*sin(phi" + t + ")");
      const back = def("back" + g[1], "cos(phi" + t + ") - j*sin(phi" + t + ")");
      def(op, `cos(theta${t}/2)*(${phase}*P${t} + ${back}*N${t}) + sin(theta${t}/2)*(f${t}-f${t}T)`);
    }
    if (g === "H") def(op, "(" + z(t) + " + " + xy("X", t) + ")/sqrt(2)");
    if (g === "X" || g === "Y") xy(g, t);
    if (g === "Z") z(t);
    if (g === "S" || g === "T") def(op, p(t) + " + " + (g === "S" ? "j" : "((1+j)/sqrt(2))") + "*" + m(t));
    if (c) def(op, p(c) + " + " + m(c) + "*" + (g === "CX" ? xy("X", t) : z(t)));
    if (g.startsWith("R")) {
      const angle = "angle" + (i + 1),
        axis = g[1].toUpperCase();
      assign.push(angle + "=" + a * rad + ";");
      op += "step" + (i + 1);
      def(op, "cos(" + angle + "/2) - j*sin(" + angle + "/2)*" + (axis === "Z" ? z(t) : xy(axis, t)));
    }
    const line = definitions.get(op);
    ops.push(lines[line - 1]);
    const output =
      game && i === gates.length - 1
        ? "psi_final"
        : original
          ? ["coupled", "afterB", "afterA"][i]
          : "psi" + (i + 1);
    states.push(output);
    lines.push((i === gates.length - 1 ? "?" : "") + output + " = " + op + "*" + prev + ";");
    loc.push([line, lines.length]);
    prev = output;
  });
  if (game) lines.push("", ...payoffLines);
  const selected = [...new Set([...observe, step, gates.length])].sort((a, b) => a - b);
  const script = {
    optimizeCode: lines.join("\n"),
    variableAssignments: assign.join("\n"),
    multivectorsVisualized: selected.map((i) => ":" + states[i] + ";").join("\n"),
  };
  return { script, loc, ops, states, selected };
}

// Look up actual source positions, including definitions reused by multiple gates.
export function gateTrace(generated, step) {
  const [definition, execution] = generated.loc[step];
  const lines = generated.script.optimizeCode.split("\n"),
    byName = new Map();
  lines.forEach((line, i) => {
    const name = line.match(/^\??(\w+)\s*=/)?.[1];
    if (name) byName.set(name, i + 1);
  });
  const used = new Set();
  function visit(number) {
    if (used.has(number)) return;
    used.add(number);
    const line = lines[number - 1];
    for (const id of line.slice(line.indexOf("=") + 1).match(/[a-zA-Z_]\w*/g) || []) {
      if (byName.has(id)) visit(byName.get(id));
    }
  }
  visit(definition);
  return [...used]
    .sort((a, b) => a - b)
    .concat(execution ? [execution] : [])
    .map((number) => ({
      number,
      line: lines[number - 1],
      highlight: number === definition || number === execution,
    }));
}
