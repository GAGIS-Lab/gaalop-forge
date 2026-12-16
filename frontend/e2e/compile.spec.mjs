import { fileURLToPath } from "node:url";
import { test, expect, button, design, downloadJSON, visual } from "./workbench.mjs";

const api = "**/api/v1/compile";
const s = Math.SQRT1_2;
function bellState(real) {
  return {
    nqubits: 2,
    labels: ["00", "01", "10", "11"],
    real,
    imaginary: [0, 0, 0, 0],
    probabilities: real.map((x) => x * x),
    residualNorm: 0,
    totalProbability: 1,
  };
}

// Known amplitudes keep the UI error paths deterministic without a running compiler.
function bellResponse(sign = 1) {
  return {
    statusCode: "200",
    optimizeResult: "/* Bell fixture */",
    quantumResults: {
      psiIn: bellState([1, 0, 0, 0]),
      psi1: bellState([sign * s, 0, sign * s, 0]),
      psi2: bellState([s, 0, 0, s]),
    },
  };
}

test("a correct final state cannot hide an intermediate mismatch or a failed rerun", async ({ page }) => {
  let run = 0;
  await page.route(api, (route) => {
    run++;
    if (run === 2) return route.fulfill({ status: 500, json: { message: "Test compilation failed" } });
    return route.fulfill({ json: bellResponse(run === 1 ? -1 : 1) });
  });
  await visual(page, "bell");
  await page.locator(".status-check").click();
  const dialog = page.getByRole("dialog");
  const runAll = button(dialog, "Run all steps in GAALOP");
  await runAll.click();
  await expect(dialog).toContainText("First difference at step 1");
  await expect(dialog.locator("select")).toHaveValue("1");
  await expect(dialog).toContainText("Global phase only");
  await button(dialog, "Close").click();
  await button(page, "GAALOP mismatch at step 1").click();
  await expect(dialog.locator("select")).toHaveValue("1");
  await runAll.click();
  await expect(dialog).toContainText("Test compilation failed");
  await expect(button(dialog, "Export report")).toBeDisabled();
  await expect(page.locator(".origin")).toHaveText("Browser preview");
  await runAll.click();
  await expect(dialog).toContainText("3 of 3 steps returned and consistent");
});

test("editing invalidates Copied, including a late clipboard completion", async ({ page }) => {
  await page.route(api, (route) => route.fulfill({ json: bellResponse() }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copiedText = text;
        },
      },
    });
  });
  await visual(page, "bell");
  await button(page, "▶ Run").click();
  await expect(page.locator(".origin")).toHaveText("GAALOP verified");
  await button(page, "Generated Code").click();
  const copy = page.locator(".code-actions button").first();
  await copy.click();
  await expect(copy).toHaveText("Copied");
  expect(await page.evaluate(() => window.copiedText)).toBe("/* Bell fixture */");
  await page.getByTitle("Previous step").click();
  await button(page, "Generated Code").click();
  await expect(copy).toHaveText("Copied");
  const name = page.locator(".q-toolbar input.ant-input");
  const original = await name.inputValue();
  await name.fill(original + "2");
  await expect(copy).toHaveText("Copy");
  await expect(copy).toBeDisabled();
  await name.fill(original);
  await expect(copy).toBeEnabled();
  await page.evaluate(() => {
    navigator.clipboard.writeText = () =>
      new Promise((resolve) => {
        window.completeCopy = resolve;
      });
  });
  await copy.click();
  await page.waitForFunction(() => !!window.completeCopy);
  await page.getByTitle("Delete gate").click();
  await page.evaluate(() => window.completeCopy());
  await button(page, "Generated Code").click();
  await expect(copy).toBeDisabled();
  await expect(copy).toHaveText("Copy");
});

if (process.env.QCA_TEST_URL) {
  test("a standalone QCA file compiles in Script Workbench without changing the circuit", async ({ page }) => {
    await visual(page, "single");
    const original = await design(page);
    const file = fileURLToPath(new URL("../../examples/qca/qca_battle_of_the_sexes.gs", import.meta.url));
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator('input[accept*=".gs"]').setInputFiles(file);
    await expect(page.locator(".q-message").first()).toContainText("Script opened");
    await button(page, "▶ Run").click();
    await expect(page.locator(".q-message").first()).toContainText("Run completed", { timeout: 30000 });
    await expect(page.locator(".q-charts")).toContainText("psi_final");
    await expect(button(page, "Copy code")).toBeEnabled();
    await page.getByText("Visual Workbench", { exact: true }).click();
    expect(await design(page)).toEqual(original);
  });

  test("local GAALOP verifies selected and full Bell states and generates code", async ({ page }) => {
    test.setTimeout(270_000);
    await visual(page, "bell");
    const origin = page.locator(".origin");
    await button(page, "▶ Run").click();
    await expect(origin).toHaveText("GAALOP verified", { timeout: 125_000 });
    await origin.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("1 of 3 steps returned and consistent");
    await button(dialog, "Run all steps in GAALOP").click();
    await expect(dialog).toContainText("3 of 3 steps returned and consistent", { timeout: 125_000 });
    const report = await downloadJSON(page, button(dialog, "Export report"));
    expect(report.complete && report.passed).toBe(true);
    expect(report.checks).toHaveLength(3);
    expect(report.script.multivectorsVisualized).toBe(":psiIn;\n:psi1;\n:psi2;");
    await button(dialog, "Close").click();
    await button(page, "Generated Code").click();
    await expect(page.locator(".source pre")).toContainText("class qca_state");
    await page.getByTitle("Previous step").click();
    await expect(origin).toHaveText("GAALOP verified");
    await page.getByTitle("Delete gate").click();
    await expect(page.locator(".rail")).toContainText("Inputs changed");
    await expect(origin).toHaveText("Browser preview");
  });
}
