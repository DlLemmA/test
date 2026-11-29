import { expect, test } from "@playwright/test";
import { seedSmokeData } from "../seed";

test("keeps the edit drawer save action above the iPhone keyboard", async ({ page }) => {
  await seedSmokeData(page);
  await page.goto("/#/parcel/2");
  await page.locator("#editParcel").click();
  await expect(page.locator("#parcelName")).toBeFocused();
  await page
    .locator(".app-drawer-content[data-state='open']")
    .evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
      ),
    );

  // Headless WebKit has no software keyboard; emulate the visual viewport
  // shrinking while the layout viewport stays put (iOS overlay keyboard).
  await page.evaluate(() => {
    const viewport = window.visualViewport;
    if (!viewport) throw new Error("missing visual viewport");
    Object.defineProperty(viewport, "height", {
      configurable: true,
      value: window.innerHeight - 300,
    });
    viewport.dispatchEvent(new Event("resize"));
  });

  const geometry = () =>
    page.evaluate(() => {
      const sheet = document.querySelector<HTMLElement>(".app-drawer-content[data-state='open']");
      const viewport = sheet?.closest<HTMLElement>("[data-drawer-viewport]");
      const body = document.querySelector<HTMLElement>(".drawer-content");
      const save = document.getElementById("parcelFormSubmit");
      if (!sheet || !viewport || !body || !save || !window.visualViewport) return null;
      const saveRect = save.getBoundingClientRect();
      return {
        inset: getComputedStyle(viewport).getPropertyValue("--drawer-keyboard-inset").trim(),
        visibleBottom: window.visualViewport.offsetTop + window.visualViewport.height,
        sheetBottom: sheet.getBoundingClientRect().bottom,
        scrollable: body.scrollHeight > body.clientHeight,
        saveTop: saveRect.top,
        saveBottom: saveRect.bottom,
      };
    });

  await expect.poll(geometry).toMatchObject({ inset: "300px" });
  const state = await geometry();
  expect(state).not.toBeNull();
  if (!state) return;
  expect(state.scrollable).toBe(true);
  expect(state.sheetBottom).toBeLessThanOrEqual(await page.evaluate(() => window.innerHeight));
  expect(state.saveTop).toBeGreaterThanOrEqual(0);
  expect(state.saveBottom).toBeLessThanOrEqual(state.visibleBottom);

  // Focusing a lower field still scrolls the body, and the pinned action stays put.
  await page.locator("#parcelBoxWeight").click();
  await expect
    .poll(() =>
      page.evaluate(() => document.querySelector<HTMLElement>(".drawer-content")!.scrollTop),
    )
    .toBeGreaterThan(0);
  const afterFocus = await geometry();
  expect(afterFocus).not.toBeNull();
  if (!afterFocus) return;
  expect(afterFocus.saveBottom).toBeLessThanOrEqual(afterFocus.visibleBottom);
});
