import { expect, test } from "@playwright/test";

// Signed-out only, against the local dev stack configured in playwright.config.ts.
test("a visitor can switch interface languages on the landing page and retain the choice", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Change language" });
  await expect(picker).toBeVisible();
  await expect(picker.locator("option")).toHaveCount(7);
  await picker.selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(picker).toHaveValue("es");
  await expect(picker).toBeEnabled();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(picker).toHaveValue("es");
  await picker.selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(picker).toBeEnabled();
});
