import { expect, test } from "@playwright/test";
import { seedSmokeData } from "./seed";

test("saves an edited parcel weight", async ({ page }) => {
  await seedSmokeData(page);
  await page.goto("/#/parcel/2");
  await page.locator("#editParcel").click();

  await page.locator("#parcelBoxWeight").fill("750");
  await page.locator("#parcelCost").fill("12.5");
  await page.locator("#parcelForm button[type='submit']").click();

  await expect(page.locator("#toastContainer .toast__message")).toHaveText("Посылка сохранена");
  await expect(page.locator(".app-drawer-content[data-state='open']")).toHaveCount(0);

  await page.locator("#editParcel").click();
  await expect(page.locator("#parcelBoxWeight")).toHaveValue("750");
  await expect(page.locator("#parcelCost")).toHaveValue("12.5");
});
