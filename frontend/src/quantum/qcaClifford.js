// Independently evaluate the subset emitted by generate(). Each real Clifford
// blade is a bit mask in an orthogonal basis (++...+, --...-, ei1, ei2).
// Coefficients are not rescaled. j is an actual bivector, not JS complex i.

function clifford(size) {
  const scalar = (x) => new Map([[0, x]]);
  const basis = new Map();
  const negative = ((1 << size) - 1) << size;
  const parity = (x) => {
    x ^= x >> 8;
    x ^= x >> 4;
    return (0x6996 >> (x & 15)) & 1;
  };
  const signs = new Map();
  function signedMask(a) {
    if (signs.has(a)) return signs.get(a);
    let m = a & negative;
    for (let k = a; k; k &= k - 1) m ^= (k & -k) - 1;
    signs.set(a, m);
    return m;
  }
  const accumulate = (out, k, v) => {
    const x = (out.get(k) ?? 0) + v;
    if (x === 0) out.delete(k);
    else out.set(k, x);
  };
  function sum(a, b, s = 1) {
    const out = new Map(a);
    for (const [k, y] of b) accumulate(out, k, s * y);
    return out;
  }
  function product(a, b, dot = false) {
    const out = new Map();
    for (const [i, x] of a) {
      const m = signedMask(i);
      for (const [j, y] of b) {
        // A dot between a vector and a multivector denotes left contraction.
        if (dot && (i === 0 || i & (i - 1))) throw Error("Expected a vector on the left of a contraction.");
        if (dot && !(i & j)) continue;
        accumulate(out, i ^ j, parity(m & j) ? -x * y : x * y);
      }
    }
    return out;
  }
  function number(a) {
    if (a.size > 1 || (a.size && !a.has(0))) throw Error("A real scalar was expected.");
    return a.get(0) ?? 0;
  }
  basis.set("ei1", new Map([[1 << (2 * size), 1]]));
  basis.set("ei2", new Map([[2 << (2 * size), 1]]));
  let vacuum = scalar(1);
  for (let k = 1; k <= size; k++) {
    const p = 1 << (k - 1),
      m = p << size;
    const f = new Map([
        [p, 0.5],
        [m, 0.5],
      ]),
      ft = new Map([
        [p, 0.5],
        [m, -0.5],
      ]);
    basis.set("f" + k, f);
    basis.set("f" + k + "T", ft);
    vacuum = product(vacuum, product(f, ft));
  }
  const j = product(basis.get("ei1"), basis.get("ei2"));
  const kets = Array.from({ length: 1 << size }, (_, i) => {
    let b = vacuum;
    for (let k = size; k >= 1; k--) if (i & (1 << (size - k))) b = product(basis.get("f" + k + "T"), b);
    return [b, product(j, b)];
  });
  const norm2 = (b) => [...b.values()].reduce((s, x) => s + x * x, 0);
  const weights = kets.map((parts) => parts.map(norm2));
  function project(mv) {
    const remainder = new Map(mv);
    const v = kets.map((parts, i) =>
      parts.map((b, h) => {
        let x = 0;
        for (const [k, c] of b) x += c * (mv.get(k) ?? 0);
        x /= weights[i][h];
        for (const [k, c] of b) accumulate(remainder, k, -x * c);
        return x;
      })
    );
    return { v, residual: Math.sqrt(norm2(remainder)) };
  }
  // Restricted grammar. No eval(), Function(), or loading user code.
  function evaluate(lines, onAssign) {
    const env = new Map(basis);
    for (const statement of lines) {
      const line = statement.split("//")[0].trim();
      if (!line) continue;
      const match = line.match(/^\??(\w+)\s*=\s*(.+);$/);
      if (!match) throw Error("Unsupported statement: " + line);
      const ts = match[2].match(/\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|[a-zA-Z_]\w*|[^\s]/g);
      let pos = 0;
      function atom() {
        const t = ts[pos++];
        if (t === "-" || t === "+") return product(scalar(t === "-" ? -1 : 1), atom());
        if (t === "(") {
          const value = expr();
          if (ts[pos++] !== ")") throw Error("Unbalanced parentheses.");
          return value;
        }
        if (["sin", "cos", "sqrt"].includes(t)) return scalar(Math[t](number(atom())));
        if (Number.isFinite(Number(t))) return scalar(Number(t));
        if (!env.has(t)) throw Error("Missing symbol " + t);
        return env.get(t);
      }
      function expr(min = 0) {
        let a = atom();
        for (;;) {
          const op = ts[pos],
            p = { "+": 1, "-": 1, "*": 2, "/": 2, ".": 2 }[op];
          if (!(p > min)) break;
          pos++;
          const b = expr(p);
          a =
            op === "+"
              ? sum(a, b)
              : op === "-"
                ? sum(a, b, -1)
                : op === "/"
                  ? product(a, scalar(1 / number(b)))
                  : product(a, b, op === ".");
        }
        return a;
      }
      const result = expr();
      if (pos !== ts.length || ![...result.values()].every(Number.isFinite))
        throw Error("Invalid expression: " + line);
      env.set(match[1], result);
      onAssign?.(match[1], result, env);
    }
    return env;
  }
  return { evaluate, project, product, kets, number };
}
const algebras = new Map();
export function algebra(n) {
  if (!Number.isInteger(n) || n < 1 || n > 5) throw Error("Expected 1–5 QCA qubits.");
  if (!algebras.has(n)) algebras.set(n, clifford(n));
  return algebras.get(n);
}
