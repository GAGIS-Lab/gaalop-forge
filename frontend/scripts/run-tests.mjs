import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { localCompileUrl } from "./qca-test-api.mjs";

const integration = process.argv.includes("--integration");
const scripts = fileURLToPath(new URL("./", import.meta.url));
const env = { ...process.env };
const suites = integration
  ? ["test-circuit-design.mjs", "test-gate-math.mjs", "test-visual-workbench.mjs", "test-qca-script.mjs"]
  : readdirSync(scripts)
      .filter((name) => /^test-.*\.mjs$/.test(name))
      .sort();

if (!suites.length) throw new Error("No frontend test scripts found.");
if (integration) {
  env.QCA_TEST_URL = localCompileUrl().href;
  console.log("Testing GAALOP at " + env.QCA_TEST_URL);
} else {
  // A previous integration run in this shell must not turn unit tests into network requests.
  delete env.QCA_TEST_URL;
}

// Each script gets its own globals and a single turn on the local compiler.
for (const [index, suite] of suites.entries()) {
  console.log(`\n[${index + 1}/${suites.length}] ${suite}`);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(suite, import.meta.url))], {
    env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(`${suite} failed (${result.signal ?? result.status}).`);
    process.exit(result.status ?? 1);
  }
}
console.log(`\n${suites.length}/${suites.length} ${integration ? "integration" : "frontend"} suites passed.`);
