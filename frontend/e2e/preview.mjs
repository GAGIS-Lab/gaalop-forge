import { build, preview } from "vite";
import { localCompileUrl } from "../scripts/qca-test-api.mjs";

// Keep the server in this process so teardown never has to kill a shell tree on Windows.
export default async function startPreview() {
  const endpoint = localCompileUrl();
  process.env.VITE_WORKSPACE_ENTRY = "";
  process.env.VITE_API_BASE_URL = "";
  process.env.VITE_API_TARGET = endpoint.origin;
  const options = { build: { outDir: ".e2e-dist" }, logLevel: "warn" };
  await build(options);
  const server = await preview({
    ...options,
    preview: {
      host: "127.0.0.1",
      port: 0,
      // Use the normal Vite proxy unless a local server has a different context path.
      ...(endpoint.pathname === "/gaalop/api/v1/compile"
        ? {}
        : { proxy: { "/quantumgaalop/api": { target: endpoint.origin, rewrite: () => endpoint.pathname } } }),
    },
  });
  process.env.WORKBENCH_TEST_ORIGIN = "http://127.0.0.1:" + server.httpServer.address().port;
  return () => server.close();
}
