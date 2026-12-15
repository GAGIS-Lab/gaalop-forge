import { algebraModes } from "./quantum/model.js";

export const MAX_WORKSPACE_BYTES = 1024 * 1024;
const traditional = ["2D", "3D", "2D_PGA", "3D_PGA", "CRA", "STA", "CGA", "GAC", "DCGA", "CCGA"];
const fields = ["optimizeCode", "variableAssignments", "multivectorsVisualized"];
const fail = message => { throw new Error(message); };

export function validateWorkspaceUrl(value) {
  let url;
  try { url = new URL(value); } catch { fail("Invalid Hub export URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) fail("Use an HTTP or HTTPS Hub URL without credentials or a URL fragment.");
  const match = url.pathname.match(/^\/api\/v1\/examples\/([A-Za-z0-9_-]{1,128})\/workspace$/);
  if (!match || [...url.searchParams.keys()].some(key => key !== "revision")
      || url.searchParams.getAll("revision").length > 1) fail("Use the workspace export URL for a Hub example.");
  const revision = url.searchParams.get("revision");
  if (revision !== null && !/^[1-9]\d{0,17}$/.test(revision)) fail("Invalid Hub revision number.");
  return { url, id: match[1], revision };
}

export function validateWorkspace(data, requested) {
  if (!data || data.schemaVersion !== 1) fail("This workspace requires schemaVersion 1.");
  for (const key of ["id", "revision", "title", "algebra", "algebraPlugins"]) {
    if (typeof data[key] !== "string" || !data[key].trim() || data[key].length > 300) fail(`Invalid workspace field '${key}'.`);
  }
  if (data.id !== requested.id || (requested.revision !== null && data.revision !== requested.revision)) {
    fail("The example ID or revision does not match the link. Reopen the example from the Hub.");
  }
  const mode = Object.hasOwn(algebraModes, data.algebra) ? algebraModes[data.algebra] : null;
  if ((!mode && !traditional.includes(data.algebra)) || data.algebraPlugins !== `ALGEBRA_${data.algebra}`) fail("Unsupported algebra or mismatched algebra plugin.");
  if (data.workspace !== (mode ? "quantum" : "traditional")) fail("The algebra does not match the workspace type.");
  if (mode?.dimensions.length) {
    if (!Number.isInteger(data.qubits) || !mode.dimensions.includes(data.qubits)) fail(`${data.algebra} does not support this qubit count.`);
  } else if (data.qubits !== undefined) fail("This algebra does not accept a qubit count.");
  if (!data.script || fields.some(key => typeof data.script[key] !== "string")) fail("Provide all three script sections as strings. Use an empty string for any unused section.");
  if (!data.script.optimizeCode.trim()) fail("The main script cannot be empty.");
  if (fields.reduce((total, key) => total + new TextEncoder().encode(data.script[key]).length, 0) > MAX_WORKSPACE_BYTES) fail("The workspace script exceeds the 1 MiB limit.");
  if (data.algebra === "QGA" && (data.script.variableAssignments.trim() || data.script.multivectorsVisualized.trim())) {
    fail("QGA (quantum bit geometric algebra) supports code generation only. Leave assignments and visualization instructions empty.");
  }
  return {
    schemaVersion: 1, id: data.id, revision: data.revision, title: data.title,
    workspace: data.workspace, algebra: data.algebra, algebraPlugins: data.algebraPlugins,
    ...(data.qubits === undefined ? {} : { qubits: data.qubits }),
    script: Object.fromEntries(fields.map(key => [key, data.script[key]])),
    sourceUrl: requested.url.href
  };
}

export async function fetchWorkspace(value, { signal, fetcher = fetch, pageUrl = globalThis.location?.href || "http://localhost/" } = {}) {
  const requested = validateWorkspaceUrl(value);
  const proxy = new URL("api/hub/examples/" + encodeURIComponent(requested.id) + "/workspace", new URL("./", pageUrl));
  if (requested.revision !== null) proxy.searchParams.set("revision", requested.revision);
  const response = await fetcher(proxy.href, {
    credentials: "same-origin", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { Accept: "application/json" }, signal
  });
  const errors = {
    404: "This example is unavailable. Return to the Hub to choose another example.",
    409: "The revision conflicts with the current version or the algebra needs review. Reopen the example from the Hub.",
    422: "Invalid Hub request. Check the export link.",
    502: "The Hub proxy received an invalid response. Check the server connection to the Hub.",
    503: "The Hub proxy is not configured correctly. Check GAALOP_HUB_BASE_URL.",
    504: "The Hub proxy timed out. Try again later."
  };
  if (response.status !== 200) fail(errors[response.status] || `Hub request failed (HTTP ${response.status}).`);
  if (!response.headers.get("content-type")?.includes("application/json")) fail("The Hub did not return a JSON workspace.");
  if (Number(response.headers.get("content-length")) > MAX_WORKSPACE_BYTES) fail("The workspace response exceeds the 1 MiB limit.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_WORKSPACE_BYTES) { await reader.cancel(); fail("The workspace response exceeds the 1 MiB limit."); }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  let data;
  try { data = JSON.parse(text); } catch { fail("The Hub returned invalid workspace JSON."); }
  return validateWorkspace(data, requested);
}
