export function localCompileUrl() {
  const url = new URL(process.env.QCA_TEST_URL ?? "http://127.0.0.1:8080/gaalop/api/v1/compile");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.endsWith("/api/v1/compile")
  ) {
    throw new Error("QCA_TEST_URL must point to a local GAALOP /api/v1/compile endpoint.");
  }
  return url;
}

export async function compile(request, label) {
  const url = localCompileUrl();
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      redirect: "error",
      signal: AbortSignal.timeout(120_000),
    });
  } catch (cause) {
    throw new Error(`${label} could not reach ${url}. Start local GAALOP and check QCA_TEST_URL.`, { cause });
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || String(payload?.statusCode) !== "200") {
    throw new Error(
      `${label} failed at ${url} (HTTP ${response.status}). ${payload?.message || "Invalid compile response."}`
    );
  }
  return payload;
}
