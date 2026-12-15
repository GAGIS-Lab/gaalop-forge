// Coefficients are always [b0, c0, b1, c1]. Keep the spinor, not just its direction.
const tau = 2 * Math.PI;
export const slots = ["b0", "c0", "b1", "c1"];
export const rad = Math.PI / 180;
export const phase = x => x < 0 || x >= tau ? ((x % tau) + tau) % tau : x;

// A direction edit must not turn the previous meridian into a global phase.
// At either pole the nonzero coefficient's entire phase lives in chi.
export function direction(theta, phi, chi) {
  return { theta, phi: theta === 0 || theta === Math.PI ? 0 : phi, chi };
}

export function realState(alpha) {
  const theta = 2 * Math.abs(alpha);
  return direction(theta, alpha < 0 ? Math.PI : 0, alpha === -Math.PI / 2 ? Math.PI : 0);
}

export function amplitudes(state) {
  const { theta, phi, chi } = direction(state.theta, state.phi, state.chi);
  const u = theta === Math.PI ? 0 : Math.cos(theta / 2);
  const v = Math.sin(theta / 2);
  function pair(r, a) {
    if (r === 0) return [0, 0];
    const p = phase(a);
    if (p === 0) return [r, 0];
    if (p === Math.PI) return [-r, 0];
    if (p === Math.PI / 2) return [0, r];
    if (p === 3 * Math.PI / 2) return [0, -r];
    return [r * Math.cos(p), r * Math.sin(p)];
  }
  return [...pair(u, chi), ...pair(v, chi + phi)];
}

export function angles([b, c, d, e]) {
  const u = Math.hypot(b, c), v = Math.hypot(d, e);
  const chi = u ? Math.atan2(c, b) : Math.atan2(e, d);
  return { theta: 2 * Math.atan2(v, u), phi: u && v ? phase(Math.atan2(e, d) - chi) : 0, chi };
}

export function realAngle([b, c, d, e]) {
  if (c || e || b < 0) return null;
  return Math.atan2(d, b);
}

export function literal(x) {
  if (!Number.isFinite(x)) throw new Error("Use finite numbers for all four coefficients.");
  return String(x).replace("e+", "e");
}

export function stateScript(state, hadamard) {
  const { theta, phi, chi } = direction(state.theta, state.phi, state.chi);
  const code = ["j=ei1*ei2;", "ket0=f1*f1T;", "ket1=f1T*ket0;"];
  const values = ["theta=" + literal(theta) + ";", "phi=" + literal(phi) + ";"];
  if (chi !== 0) {
    code.push("globalPhase=cos(chi)+j*sin(chi);");
    values.push("chi=" + literal(chi) + ";");
  }
  code.push("a0=cos(theta/2);", "a1=(cos(phi)+j*sin(phi))*sin(theta/2);");
  const input = chi ? "globalPhase*(a0*ket0+a1*ket1)" : "a0*ket0+a1*ket1";
  code.push((hadamard ? "" : "?") + "psiIn=" + input + ";");
  if (hadamard) code.push("hOne=(f1*f1T-f1T*f1+f1+f1T)/sqrt(2);", "?psiOut=hOne*psiIn;");
  return {
    optimizeCode: code.join("\n"), variableAssignments: values.join("\n"),
    multivectorsVisualized: hadamard ? ":psiIn;\n:psiOut;" : ":psiIn;"
  };
}

// Replace comments with spaces to preserve UTF-16 offsets, including CRLF.
function mask(source, assignments = false) {
  return source.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|"[^"]*(?:"|$)/g, part => {
    if (part.startsWith("/*") && !part.endsWith("*/")) throw new Error("Close the block comment before continuing.");
    if (assignments && (part.startsWith('"') || /^\/\/#pragma\b/.test(part)))
      throw new Error("Use a plain assignment list without strings or directives.");
    return part.replace(/[^\r\n]/g, " ");
  });
}

export function bindValues(source, names) {
  if (new Set(names).size !== 4 || names.some(name => !/^[A-Za-z_][A-Za-z_0-9]*$/.test(name)))
    throw new Error("Choose four distinct variable names.");
  const clean = mask(source, true);
  if (/[{}#]/.test(clean))
    throw new Error("Use a plain assignment list without macros, strings or directives.");
  const fields = new Map();
  for (const statement of clean.matchAll(/[^;]+(?:;|$)/g)) {
    const [line] = statement;
    if (!line.trim()) continue;
    const match = /^\s*([A-Za-z_]\w*)\s*=(?!=)/.exec(line);
    const where = () => "line " + source.slice(0, statement.index + line.search(/\S/)).split("\n").length;
    if (!match || !line.endsWith(";") || line.includes("=", match[0].length))
      throw new Error("Expected a simple assignment on " + where() + ".");
    const name = match[1];
    if (!names.includes(name)) continue;
    if (fields.has(name)) throw new Error("Duplicate assignment to " + name + " on " + where() + ".");
    const rhs = line.slice(match[0].length, -1).trim();
    if (!/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(rhs) || !Number.isFinite(Number(rhs)))
      throw new Error("Expected a numeric literal for " + name + " on " + where() + ".");
    const start = statement.index + line.indexOf(rhs, match[0].length);
    fields.set(name, { start, end: start + rhs.length, value: Number(rhs) });
  }
  const ordered = names.map(name => {
    if (!fields.has(name)) throw new Error("Missing assignment for " + name + ".");
    return fields.get(name);
  });
  return {
    values: ordered.map(f => f.value),
    replace(values) {
      const edits = ordered.map((f, i) => ({ ...f, next: values[i] })).sort((a, b) => b.start - a.start);
      return edits.reduce((s, f) => f.next === f.value ? s :
        s.slice(0, f.start) + literal(f.next) + s.slice(f.end), source);
    }
  };
}

export function outputError(form) {
  try {
    const main = mask(form.optimizeCode);
    if (form.outputMode !== "VISUALIZATION_ONLY" && !main.includes("?"))
      return "Mark a code output with ? or choose Visualization Only.";
    if (form.outputMode === "VISUALIZATION_ONLY" && !/(?:^|[;\s]):\s*[A-Za-z_$][\w$]*\s*[;=]/.test(
      [main, mask(form.variableAssignments), mask(form.multivectorsVisualized)].join("\n")))
      return "Select a state with :variable; or choose Code Only.";
    return "";
  } catch (error) { return error.message; }
}
