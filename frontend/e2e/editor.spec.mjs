import { test, expect, button, design, script, visual, example } from "./workbench.mjs";

test("drag gates across wires, edit a rotation and review the script before replacing it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await visual(page, "phase");
  await example(page, "empty");
  await button(page, "H").click();
  await page.getByTitle("Insert at step 1 on q1").click();
  await button(page, "CX").click();
  await page.getByTitle("Insert at step 2 on q1").click();
  await page.getByTitle("Insert at step 2 on q5").click();
  expect((await design(page)).gates).toEqual([
    ["H", 1],
    ["CX", 5, 1],
  ]);
  await page.getByTitle("Swap control and target").click();
  await page.locator(".node.target").dragTo(page.locator(".column").first().locator(".cell").first());
  await button(page, "Ry").dragTo(page.locator(".column").last().locator(".cell").nth(2));
  await page.getByLabel("Rotation angle").fill("0");
  await page.getByLabel("Rotation angle").blur();
  expect((await design(page)).gates).toEqual([
    ["CX", 1, 5],
    ["H", 1],
    ["Ry", 3, null, 0],
  ]);
  await button(page, "GAALOPScript").click();
  await button(page, "Apply to Script Workbench").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("section")).toHaveCount(3);
  await button(dialog, "Replace QCA draft").click();
  expect((await script(page)).algebraDimension).toBe(5);
  await button(page, "Undo changes").click();
  expect((await script(page)).algebraDimension).toBe(2);
});

test("drag the Bloch vector and round-trip the design through a file", async ({ page }) => {
  await visual(page, "single");
  await page.locator(".axis input").first().press("End");
  expect((await design(page)).initial[0].phi).toBe(0);
  await button(page, "+X").click();
  const tip = page.locator("[data-tip]");
  await expect(tip).toBeVisible();
  const { x, y, width, height } = await tip.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y - 10, { steps: 6 });
  await page.mouse.up();
  const edited = await design(page);
  expect(edited.initial[0].theta).not.toBeCloseTo(Math.PI / 2, 4);
  const pending = page.waitForEvent("download");
  await page.getByTitle("Export design").click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.qdesign\.json$/);
  await example(page, "ghz");
  await page.locator('.operations input[type="file"]').setInputFiles(await download.path());
  await expect.poll(() => design(page)).toEqual(edited);
});

test("Read values resets non-unit and incomplete drafts before normalization", async ({ page }) => {
  const original = "b0=0.7071; c0=0; b1=0.7071; c1=0; // preserve";
  await page.addInitScript((variableAssignments) => {
    localStorage.setItem("quantum-gaalop-workspace-v1-QCA", JSON.stringify({ variableAssignments }));
  }, original);
  await page.goto("/quantumgaalop/");
  await button(page, "Bind assignments").click();
  const dialog = page.getByRole("dialog");
  const inputs = dialog.getByRole("spinbutton");
  for (const value of ["0.9", ""]) {
    await inputs.first().fill(value);
    await button(dialog, "Read values").click();
    await expect(inputs.first()).toHaveValue("0.7071");
    await expect(dialog.locator(".diff pre").last()).toHaveText(original);
  }
  await button(dialog, "Normalize copy").click();
  for (const i of [0, 2]) expect(Number(await inputs.nth(i).inputValue())).toBeCloseTo(Math.SQRT1_2, 12);
  await button(dialog, "Apply values").click();
  expect((await script(page)).variableAssignments).toMatch(/0\.707106.*\/\/ preserve/);
  await button(page, "Undo changes").click();
  expect((await script(page)).variableAssignments).toBe(original);
});

test("English navigation and file errors in both desktop workspaces", async ({ page }) => {
  for (const site of ["gaalop", "quantumgaalop"]) {
    await page.goto("/" + site + "/");
    for (const name of ["Home", "GA-CodeAgent", "Online Editing"]) {
      await page.locator(".topbar-nav").getByText(name, { exact: true }).click();
      await expect(page.locator("body")).not.toContainText(/\p{Script=Han}/u);
    }
    await page.locator('input[accept*=".gs"]').setInputFiles({
      name: "incomplete.gs",
      mimeType: "text/plain",
      buffer: Buffer.from("// **Code to optimize:**\n?x=1;"),
    });
    await expect(page.getByText(/Invalid script format/)).toBeVisible();
    await page.goto("/" + site + "/?workspaceUrl=invalid");
    await expect(page.getByText("Invalid Hub export URL. Your edits are unchanged.")).toBeVisible();
  }
});
