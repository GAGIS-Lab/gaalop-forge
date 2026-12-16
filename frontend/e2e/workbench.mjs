import { test as base, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

export { expect };
export const test = base.extend({
  baseURL: async ({}, use) => use(process.env.WORKBENCH_TEST_ORIGIN),
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await use(page);
    expect(errors, "Uncaught browser errors").toEqual([]);
  },
});

export const button = (scope, name) => scope.getByRole("button", { name, exact: true });
export const example = (page, name) => page.getByLabel("Example circuit").selectOption(name);
export const design = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("quantum-gaalop-visual-v3")).design);
export const script = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("quantum-gaalop-workspace-v1-QCA")));

export async function visual(page, name) {
  await page.goto("/quantumgaalop/");
  await page.getByText("Visual Workbench", { exact: true }).click();
  if (name) await example(page, name);
}

export async function downloadJSON(page, trigger) {
  const pending = page.waitForEvent("download");
  await trigger.click();
  const file = await pending;
  return JSON.parse(await readFile(await file.path(), "utf8"));
}
