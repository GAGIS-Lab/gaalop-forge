import { protocol } from "./circuitDesign.js";
import { rad } from "./stateDesign.js";
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Mathematical notation follows |q1...qn⟩, the same order as the generated file.
const sub = (k) =>
  String(k)
    .split("")
    .map((x) => "₀₁₂₃₄₅₆₇₈₉"[+x])
    .join("");
export const gateTitle = ([g, t, c]) =>
  protocol[g] || (c ? g + " · q" + sub(c) + " → q" + sub(t) : g + " · q" + sub(t));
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
export function detailFor({ qubits: n, gameAngles, gates, step }) {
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
    legend = c ? project : "q₁ is the most significant bit.",
    rows = config[g],
    embed = tensor;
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
  if (g === "J" || g === "J_dag") {
    const sign = g === "J" ? "+" : "−",
      back = g === "J" ? "−" : "+";
    rows = [
      ["c", "0", "0", sign + "is"],
      ["0", "c", back + "is", "0"],
      ["0", back + "is", "c", "0"],
      [sign + "is", "0", "0", "c"],
    ];
    embed = "c (I ⊗ I) " + back + " is (Y ⊗ Y)";
    legend = "c = cos(γ/2), s = sin(γ/2)\nγ = " + gameAngles[0] + "°";
    ga = [protocol[g] + " = c " + sign + " jsK", "K = (f₁ + f₁†)(f₂† − f₂)"];
  }
  if (g === "UA" || g === "UB") {
    const bob = g === "UB";
    rows = bob
      ? [
          ["u", "s", "0", "0"],
          ["−s", "u*", "0", "0"],
          ["0", "0", "u", "−s"],
          ["0", "0", "s", "u*"],
        ]
      : [
          ["u", "s"],
          ["−s", "u*"],
        ];
    embed = bob ? "I ⊗ diag(u, u*)\n+ Z ⊗ (isY)" : "Uₐ ⊗ I";
    legend =
      "u = cos(θ/2)exp(iφ), s = sin(θ/2)\nθ = " + gameAngles[2 * t - 1] + "°, φ = " + gameAngles[2 * t] + "°";
    ga = [protocol[g] + " = u" + fx + ft + " + u*" + ft + fx, "+ s(" + fx + " − " + ft + ")"];
    note = bob
      ? "The odd term on q₂ changes sign when q₁ is occupied. This follows the ordered product in the game script."
      : "u* denotes complex conjugation. The strategy acts on q₁.";
  }
  return { rows, legend, ga, note, embed, parity: factor };
}
