import { expect, test } from "@playwright/test";
import { seedSmokeData } from "./seed";

// 1×1 transparent PNG — enough for Storage/test-mode preview and upload rules.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await seedSmokeData(page);
});

test("documents strip uploads and removes order and waybill photos", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const docs = page.locator(".parcel-attachments");
  await expect(docs).toBeVisible();
  await expect(docs.locator(".compact-tile")).toHaveCount(2);
  await expect(docs.locator(".compact-tile").nth(0)).toContainText("Фото заказа");
  await expect(docs.locator(".compact-tile").nth(1)).toContainText("Накладная");

  // History is reference material at the bottom, after the goods list.
  const itemsBox = await page.locator("#parcelItemsList").boundingBox();
  const timelineBox = await page.locator(".status-rail").boundingBox();
  expect(timelineBox!.y).toBeGreaterThan(itemsBox!.y);

  // Empty tile opens the picker and shows the uploaded thumbnail.
  let chooser = page.waitForEvent("filechooser");
  await docs.locator(".compact-tile").nth(0).click();
  await (await chooser).setFiles({ name: "order.png", mimeType: "image/png", buffer: PNG });
  const orderTile = docs.locator(".compact-tile").nth(0);
  await expect(orderTile.locator("img")).toBeVisible();
  await expect(page.locator("#toastContainer .toast__message").last()).toContainText(
    "Фото сохранено",
  );

  // The uploaded object survives a reload.
  await page.reload();
  await expect(docs.locator(".compact-tile").nth(0).locator("img")).toBeVisible();

  // Filled tile opens the actions sheet; delete clears the slot.
  await docs.locator(".compact-tile").nth(0).click();
  await expect(page.getByRole("button", { name: "Заменить" })).toBeVisible();
  await page.getByRole("button", { name: "Удалить" }).click();
  await expect(docs.locator(".compact-tile").nth(0).locator("img")).toHaveCount(0);
  await expect(page.locator("#toastContainer .toast__message").last()).toContainText(
    "Фото удалено",
  );

  // The waybill slot has its own upload target and message.
  chooser = page.waitForEvent("filechooser");
  await docs.locator(".compact-tile").nth(1).click();
  await (await chooser).setFiles({ name: "waybill.png", mimeType: "image/png", buffer: PNG });
  await expect(docs.locator(".compact-tile").nth(1).locator("img")).toBeVisible();
  await expect(page.locator("#toastContainer .toast__message").last()).toContainText(
    "Накладная сохранена",
  );
});
