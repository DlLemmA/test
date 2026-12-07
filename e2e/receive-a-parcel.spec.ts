import { expect, test, type Page } from "@playwright/test";
import { seedReceiveFixture, seedUnweighedFixture } from "./seed";

async function openReceiveDialog(page: Page): Promise<void> {
  await page.goto("/#/parcel/3");
  await page.locator("#receiveParcel").click();
  await expect(page).toHaveURL(/#\/parcel\/3\/receive$/);
  await expect(page.locator("#receiveFlow")).toBeVisible();
}

test.describe("ReceiveParcel", () => {
  test("opens the receiving screen from a direct link", async ({ page }) => {
    await seedReceiveFixture(page);
    await page.goto("/#/parcel/3/receive");

    await expect(page.locator("#receiveFlow")).toBeVisible();
    await expect(page.locator("#rfTitle")).toHaveText("Посылка №3");
    await page.locator("#rfClose").click();
    await expect(page).toHaveURL(/#\/parcel\/3$/);
  });

  test("accepts weights and commits items", async ({ page }) => {
    await seedReceiveFixture(page);
    await openReceiveDialog(page);
    await expect(page.locator("#rfTitle")).toHaveText("Посылка №3");
    await expect(page.locator("#rfVideo")).toBeHidden();

    await page.locator("#rfManualStart").click();
    await expect(page.locator("#rfVideo")).toBeHidden();
    await page.locator('[data-weight-key="30:0"]').fill("150");
    await page.locator("#rfSaveAll").click();
    await expect(page.locator("#rfConfirm")).toBeVisible();
    await page.locator("#rfConfirm").click();

    await expect(page.locator("#receiveFlow")).toHaveCount(0);
    await expect(page.locator("#toastContainer")).toContainText("Веса обновлены");

    await page.reload();
    await expect(page.locator(".detail-hero__next")).toHaveText("Ждёт распределения");
    const row = page.locator(".item-entry").filter({ hasText: "Товар на приёмку" });
    await expect(row).toContainText("150 г");
    await expect(row.locator(".parcel-entry__state")).toHaveCount(0);
  });

  test("focuses the weight field after a scan and saves the typed weight", async ({ page }) => {
    await seedReceiveFixture(page);
    await openReceiveDialog(page);

    await page.locator("#rfStart").click();
    await expect(page.locator("#rfVideo")).toBeVisible();
    await expect(page.locator("#rfScanWeight")).toBeFocused();
    await page.locator("#rfCodeInput").fill("RCV-1");
    await page.locator('#rfScanForm button[type="submit"]').click();

    await expect(page.locator("#rfWeight")).toBeVisible();
    await expect(page.locator("#rfWeight")).toBeFocused();
    await expect(page.locator("#rfCarriedWeight")).toHaveCount(0);

    await page.locator("#rfWeight").fill("150");
    await expect(page.locator("#rfWeight")).toHaveValue("150");
    await page.locator("#rfSaveWeight").click();

    await expect(page.locator("#rfConfirm")).toBeVisible();
    await expect(page.locator("#toastContainer")).toContainText("150 г сохранено");
    await expect(page.locator("#rfInlineNotice")).toContainText("150 г сохранено");

    await page.locator("#rfBackTracks").click();
    await page.locator("#rfCodeInput").fill("RCV-1");
    await page.locator("#rfCodeInput").press("Enter");
    await expect(page.locator("#rfWeight")).toBeFocused();
    await expect(page.locator("#rfWeight")).toHaveValue("150");
  });

  test("focuses the weight field on start and prefills the scanned ticket", async ({ page }) => {
    await seedReceiveFixture(page);
    await openReceiveDialog(page);

    await page.locator("#rfStart").click();
    await expect(page.locator("#rfScanWeight")).toBeFocused();
    await page.locator("#rfScanWeight").fill("250");

    await page.locator("#rfCodeInput").fill("RCV-1");
    await page.locator('#rfScanForm button[type="submit"]').click();

    await expect(page.locator("#rfWeight")).toHaveValue("250");
    await expect(page.locator("#rfScanStatus")).toContainText("RCV-1");
    await expect(page.locator("#rfCarriedWeight")).toContainText("250 г");
    // The keyboard must not cover the confirmation; focus stays on the page.
    await expect(page.locator("#rfWeight")).not.toBeFocused();
    await page.locator("#rfSaveWeight").click();
    await expect(page.locator("#toastContainer")).toContainText("250 г сохранено");
    await expect(page.locator("#rfInlineNotice")).toContainText("250 г сохранено");
  });

  test("keeps a weight typed while scanning until a track is found", async ({ page }) => {
    await seedReceiveFixture(page);
    await openReceiveDialog(page);

    await page.locator("#rfStart").click();
    await expect(page.locator("#rfScanWeight")).toBeFocused();
    await page.keyboard.type("250");
    await page.locator("#rfCodeInput").fill("NO-SUCH-TRACK");
    await page.locator('#rfScanForm button[type="submit"]').click();

    await expect(page.locator("#rfSheet")).toContainText("Трек не найден");

    await page.locator("#rfUnknownRetry").click();
    await expect(page.locator("#rfScanWeight")).toBeFocused();
    await expect(page.locator("#rfScanWeight")).toHaveValue("250");
    await page.locator("#rfCodeInput").fill("RCV-1");
    await page.locator('#rfScanForm button[type="submit"]').click();

    await expect(page.locator("#rfWeight")).toHaveValue("250");
    await expect(page.locator("#rfScanStatus")).toContainText("RCV-1");
    await expect(page.locator("#rfCarriedWeight")).toContainText("250 г");
    await page.locator("#rfSaveWeight").click();
    await expect(page.locator("#toastContainer")).toContainText("250 г сохранено");
    await expect(page.locator("#rfInlineNotice")).toContainText("250 г сохранено");
  });

  test("explains why the camera cannot start", async ({ page }) => {
    await page.addInitScript(() => {
      if (!navigator.mediaDevices) return;
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("denied", "NotAllowedError"));
    });
    await seedReceiveFixture(page);
    await openReceiveDialog(page);

    await page.locator("#rfStart").click();

    await expect(page.locator("#rfFlowError")).toBeVisible();
    await expect(page.locator("#rfFlowError")).toContainText("Доступ к камере запрещён");
    await expect(page.locator("#rfHint")).toContainText("Камера недоступна");
  });

  test("marks a missing item as lost from the list without scanning", async ({ page }) => {
    await seedReceiveFixture(page);
    await openReceiveDialog(page);

    await page.locator("#rfManualStart").click();
    await expect(page.locator("#rfScanForm")).toHaveCount(0);
    const manualRow = page.locator(".rf-manual-item").filter({ hasText: "Товар на приёмку" });
    const lostToggle = manualRow.locator('[data-action="lostItem"]');
    await expect(lostToggle).not.toBeChecked();

    await lostToggle.click();
    await expect(page.locator("#toastContainer")).toContainText("Товар на приёмку — потерян");
    await expect(page.locator("#rfConfirm")).toBeVisible();
    await page.locator("#rfConfirm").click();
    await expect(page.locator("#receiveFlow")).toHaveCount(0);

    await page.reload();
    const itemRow = page.locator(".item-entry").filter({ hasText: "Товар на приёмку" });
    await expect(itemRow.locator(".parcel-entry__state")).toHaveText("Потерян");
    await page.locator("#markAsDone").click();
    await expect(
      page.locator("#toastContainer .toast__message", { hasText: "Посылка завершена" }),
    ).toBeVisible();
  });

  test("rejects an unknown track and returns to scanning", async ({ page }) => {
    await seedReceiveFixture(page);
    await openReceiveDialog(page);

    await page.locator("#rfStart").click();
    await page.locator("#rfCodeInput").fill("NO-SUCH-TRACK");
    await page.locator('#rfScanForm button[type="submit"]').click();

    await expect(page.locator("#rfSheet")).toContainText("Трек не найден");
    await expect(page.locator("#rfSheet .rf-track")).toHaveText("NO-SUCH-TRACK");
    await page.locator("#rfUnknownRetry").click();
    await expect(page.locator("#rfCodeInput")).toBeVisible();
  });

  test("keeps confirmation disabled without shipping facts", async ({ page }) => {
    await seedReceiveFixture(page, { withShipping: false });
    await openReceiveDialog(page);

    await page.locator("#rfManualStart").click();
    await page.locator('[data-weight-key="30:0"]').fill("150");
    await page.locator("#rfSaveAll").click();

    await expect(page.locator("#rfSheet")).toContainText(
      "Вес посылки и доставка вводятся при отправке",
    );
    await expect(page.locator("#rfConfirm")).toBeVisible();
    await expect(page.locator("#rfConfirm")).toBeDisabled();
  });

  test("blocks finishing while weights are missing", async ({ page }) => {
    await seedUnweighedFixture(page);
    await page.goto("/#/parcel/2");
    await expect(page.locator(".detail-action__hint").first()).toContainText("Взвесьте все треки");

    await page.locator("#markAsDone").click();
    await expect(page.locator(".inline-error")).toContainText("не взвешены");
  });
});

async function expectPinnedAboveSheet(page: Page, id: string): Promise<void> {
  const cta = page.locator(`#${id}`);
  await expect(cta).toBeVisible();
  await expect(page.locator(`.rf-sheet__footer #${id}`)).toHaveCount(1);
  const [ctaBox, sheetBox] = await Promise.all([
    cta.boundingBox(),
    page.locator("#rfSheet").boundingBox(),
  ]);
  expect(ctaBox).not.toBeNull();
  expect(sheetBox).not.toBeNull();
  const gap = sheetBox!.y + sheetBox!.height - (ctaBox!.y + ctaBox!.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(8);
}

test.describe("receive flow pinned action", () => {
  test.use({ viewport: { width: 390, height: 664 } });

  test("keeps the primary action at the bottom of the sheet on every step", async ({ page }) => {
    await seedReceiveFixture(page);
    await openReceiveDialog(page);

    await expectPinnedAboveSheet(page, "rfStart");

    await page.locator("#rfManualStart").click();
    await expectPinnedAboveSheet(page, "rfSaveAll");

    await page.locator("#rfBackScan").click();
    await page.locator("#rfCodeInput").fill("RCV-1");
    await page.locator('#rfScanForm button[type="submit"]').click();
    await expectPinnedAboveSheet(page, "rfSaveWeight");

    await page.locator("#rfWeight").fill("150");
    await page.locator("#rfSaveWeight").click();
    await expect(page.locator("#rfConfirm")).toBeVisible();
    await expectPinnedAboveSheet(page, "rfConfirm");
  });
});
