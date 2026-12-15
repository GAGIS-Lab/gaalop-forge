import { test, expect, button, design, downloadJSON, visual, example } from "./workbench.mjs";

test("five-qubit matrix, sparse basis columns and script source match the selected CX", async ({ page }) => {
  await visual(page, "phase");
  await expect(page.locator(".status-check")).toContainText("7/7");
  await button(page, "All").click();
  await expect(page.locator("tbody tr")).toHaveCount(32);
  await page.getByTitle("Expand gate matrix").click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("All 32 basis inputs agree");
  await expect(modal.locator("tbody tr")).toHaveCount(32);
  await button(modal, "Sparse").click();
  const standard = await modal.locator("tbody").innerText();
  await button(modal, "QCA on basis states").click();
  await expect(modal.locator("tbody tr")).toHaveCount(32);
  expect(await modal.locator("tbody").innerText()).toBe(standard);
  await modal.getByRole("button", { name: /^Lines / }).click();
  const highlighted = page.locator(".source .highlight");
  await expect(highlighted).toHaveCount(2);
  await expect(highlighted.first()).toContainText("CX25 =");
  await expect(highlighted.last()).toContainText("CX25*psi5");
});

test("an older real Worker response cannot overwrite a newer circuit", async ({ page }) => {
  // Hold only the first computed Bell response. Keep the production worker and its calculations intact.
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", (event) => {
          if (window.releaseBell || event.data?.result?.checks?.length !== 3) return;
          event.stopImmediatePropagation();
          window.releaseBell = () => this.dispatchEvent(new MessageEvent("message", { data: event.data }));
        });
      }
    };
  });
  await visual(page);
  await page.waitForFunction(() => !!window.releaseBell);
  await example(page, "phase");
  const summary = page.locator(".status-check");
  await expect(summary).toContainText("7/7");
  await page.evaluate(() => window.releaseBell());
  await summary.click();
  await expect(page.getByRole("dialog")).toContainText("All 7 states agree");
});

test("Bell sign, global phase and leakage tests leave the original circuit intact", async ({ page }) => {
  await visual(page, "phase");
  const before = await design(page);
  await button(page, "Bell sign test").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("State mismatch");
  await expect(dialog).toContainText("Probabilities agree");
  await button(dialog, "Global −1").click();
  await expect(dialog).toContainText("Global phase only");
  await button(dialog, "Add leakage").click();
  await expect(dialog).toContainText("outside the ket subspace");
  await button(dialog, "As generated").click();
  await expect(dialog).toContainText("All 3 states agree");
  await button(dialog, "Close").click();
  expect(await design(page)).toEqual(before);
  await expect(page.locator(".status-check")).toContainText("7/7");
});

test("game diagnostics recompute payoffs and export only the intended change", async ({ page }) => {
  await visual(page, "qbos");
  const summary = page.locator(".status-check");
  await expect(summary).toContainText("5/5");
  await summary.click();
  const dialog = page.getByRole("dialog");
  await button(dialog, "Flip q₁").click();
  await expect(dialog).toContainText(/Alice 1\.419507.*Bob 1\.080493/);
  const report = await downloadJSON(page, button(dialog, "Export report"));
  expect(report.passed).toBe(false);
  expect(report.payoffError).toBeCloseTo(0.394278, 5);
  expect(report.changed).toHaveLength(1);
  expect(report.checkedMain).toContain(report.changed[0]);
  expect(report.checkedMain.indexOf(report.changed[0])).toBeLessThan(report.checkedMain.indexOf("vac00 ="));
  expect(report.script.optimizeCode).not.toContain(report.changed[0]);
  for (const trial of ["Global −1", "Add leakage"]) {
    await button(dialog, trial).click();
    await expect(dialog).toContainText(/Alice 1\.025229.*Bob 1\.474771/);
  }
  await button(dialog, "Close").click();
  await button(page, "Game parameters").click();
  await dialog.locator("input").first().press("Home");
  await button(dialog, "Done").click();
  await page.reload();
  await page.getByText("Visual Workbench", { exact: true }).click();
  expect((await design(page)).gameAngles[0]).toBe(0);
  await expect(summary).toContainText("5/5");
});
