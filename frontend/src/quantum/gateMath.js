import { rad } from "./stateDesign.js";
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Mathematical notation follows |q1...qn⟩, the same order as the generated file.
const sub = (k) =>
  String(k)
    .split("")
    .map((x) => "₀₁₂₃₄₅₆₇₈₉"[+x])
    .join("");
export const gateTitle = ([g, t, c]) =>
  c ? g + " · q" + sub(c) + " → q" + sub(t) : g + " · q" + sub(t);
export const sci = (v) =>
  v === 0
    ? "0"
    : Math.abs(v) >= 0.001
      ? String(+v.toFixed(6))
      : v.toExponential(2).replace("e+", "e").replace("e-", "e−");
const smallNum = (x) => (Math.abs(x) < 1e-12 ? "0" : String(+x.toFixed(6)).replace("-", "−"));
export function complex([x, y]) {
  if (Math.abs(y) < 1e-12) return smallNum(x);
  const c = (Math.abs(Math.abs(y) - 1) < 1e-12 ? "" : smallNum(Math.abs(y))) + "i";
  return Math.abs(x) < 1e-12 ? (y < 0 ? "−" : "") + c : smallNum(x) + (y < 0 ? "−" : "+") + c;
}
export function detailFor({ qubits: n, gates, step }) {
  const [g, t, c, a] = gates[step - 1];
  const k = sub(t),
    w = sub(c || 1),
    fx = "f" + k,
    ft = fx + "†";
  const parity = range(t - 1)
    .map((i) => "Z" + sub(i))
    .join("");
  const A = g.startsWith("R") ? g[1].toUpperCase() : g === "CX" || g === "H" ? "X" : g;
  const needs = !!parity && ["X", "Y"].includes(A);
  const factor = needs ? parity : "";
  const axis = A + k;
  const xy = axis + " = " + factor + (A === "X" ? "(" + fx + " + " + ft + ")" : "j(" + ft + " − " + fx + ")");
  const project = "P₀ = |0⟩⟨0|,  P₁ = |1⟩⟨1|";
  const local = (wire, op) =>
    range(n)
      .map((i) => (i === wire ? op : "I"))
      .join(" ⊗ ");
  const controlled = (p, b) =>
    range(n)
      .map((i) => (i === c ? p : i === t && b ? b : "I"))
      .join(" ⊗ ");
  const tensor = c
    ? controlled("P₀", "") + "\n+ " + controlled("P₁", g.slice(1))
    : local(t, g.startsWith("R") ? g + "(λ)" : g);
  const p0 = "f" + w + "f" + w + "†",
    p1 = "f" + w + "†f" + w;
  const Z = "Z" + k + " = " + fx + ft + " − " + ft + fx;
  const config = {
    H: [
      ["1", "1"],
      ["1", "−1"],
    ],
    X: [
      ["0", "1"],
      ["1", "0"],
    ],
    Y: [
      ["0", "−i"],
      ["i", "0"],
    ],
    Z: [
      ["1", "0"],
      ["0", "−1"],
    ],
    S: [
      ["1", "0"],
      ["0", "i"],
    ],
    T: [
      ["1", "0"],
      ["0", "(1+i)/√2"],
    ],
    Rx: [
      ["c", "−is"],
      ["−is", "c"],
    ],
    Ry: [
      ["c", "−s"],
      ["s", "c"],
    ],
    Rz: [
      ["c−is", "0"],
      ["0", "c+is"],
    ],
    CX: [
      ["1", "0", "0", "0"],
      ["0", "1", "0", "0"],
      ["0", "0", "0", "1"],
      ["0", "0", "1", "0"],
    ],
    CZ: [
      ["1", "0", "0", "0"],
      ["0", "1", "0", "0"],
      ["0", "0", "1", "0"],
      ["0", "0", "0", "−1"],
    ],
  };

  let ga = [],
    note = "",
    legend = c ? project : "q₁ is the most significant bit.";
  if (g === "X" || g === "Y") ga = [xy];
  if (g === "Z") ga = [Z];
  if (g === "H") ga = ["H" + k + " = (Z" + k + " + X" + k + ") / √2", xy, Z];
  if (g === "S" || g === "T")
    ga = [g + k + " = " + fx + ft + " + " + (g === "S" ? "j" : "(1 + j)/√2") + " · " + ft + fx];
  if (c) ga = [g + w + "→" + k + " = " + p0 + " + " + p1 + " · " + g[1] + k, g === "CX" ? xy : Z];
  if (g.startsWith("R")) {
    ga = [g + k + "(λ) = cos(λ/2) − j sin(λ/2) " + axis, A === "Z" ? Z : xy];
    legend = "c = cos(λ/2), s = sin(λ/2)\nλ = " + a + "° = " + smallNum(a * rad) + " rad";
  }
  if (needs)
    note = parity + " is a Jordan–Wigner parity string. It cancels the sign from preceding occupied modes.";
  return { rows: config[g], legend, ga, note, embed: tensor, parity: factor };
}
