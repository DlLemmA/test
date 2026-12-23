import { expect, test, type Page } from "@playwright/test";
import { seedPaidDraftFixture, seedSmokeData, seedUnweighedFixture, type AppCache } from "./seed";

/** Resolve a token-based CSS value the same way the browser does. */
async function cssValue(
  page: Page,
  property: "color" | "backgroundColor",
  value: string,
): Promise<string> {
  return page.evaluate(
    ({ property: target, value: token }) => {
      const cssProperty = target === "color" ? "color" : "background-color";
      const probe = document.createElement("span");
      probe.style.setProperty(cssProperty, token);
      document.body.appendChild(probe);
      const resolved = getComputedStyle(probe).getPropertyValue(cssProperty);
      probe.remove();
      return resolved;
    },
    { property, value },
  );
}

test.beforeEach(async ({ page }) => {
  await seedSmokeData(page);
});

test("opens a parcel from the list", async ({ page }) => {
  await page.goto("/#/parcels");
  await expect(page.locator(".page-parcels")).toBeVisible();

  await page.locator('[data-open="2"]').click();

  await expect(page).toHaveURL(/#\/parcel\/2$/);
  await expect(
    page.locator(".page-parcel-detail").getByText("Товар Кати", { exact: true }),
  ).toBeVisible();
});

test("brand returns to the parcel index", async ({ page }) => {
  await page.goto("/#/people");
  await page.locator(".brand-mark").click();
  await expect(page).toHaveURL(/#\/parcels$/);

  await page.goto("/#/customer/2");
  await page.locator("#backToCustomers").click();
  await expect(page).toHaveURL(/#\/people$/);
  await expect(page.locator(".page-customers")).toBeVisible();
});

test("goods stay visible when the customer heading is clicked", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const group = page.locator('[data-item-group][data-customer="2"]');
  const fold = group.locator("[data-customer-fold]");
  const goods = group.locator(".item-entry");
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(goods).toBeVisible();

  await group.locator(".item-group__head b").first().click();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(goods).toBeVisible();
  await expect(goods).toHaveCount(1);
});

test("settlement footer is detached from the goods rows", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const group = page.locator('[data-item-group][data-customer="2"]');
  const header = group.locator(".receipt-card__head");
  const footer = group.locator(".receipt-card__footer");
  const rows = footer.locator(".settle-entry__checks .pay-summary");
  expect(await group.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    await cssValue(page, "backgroundColor", "var(--color-canvas)"),
  );
  await expect(rows).toHaveCount(2);
  expect(await rows.first().evaluate((el) => getComputedStyle(el).marginBottom)).toBe("0px");
  expect(await footer.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");

  const groupBox = await group.boundingBox();
  const headerBox = await header.boundingBox();
  const footerBox = await footer.boundingBox();
  expect(headerBox!.x).toBeGreaterThanOrEqual(groupBox!.x);
  expect(Math.abs(headerBox!.width - footerBox!.width)).toBeLessThan(1);
  expect(Math.abs(footerBox!.x - headerBox!.x)).toBeLessThan(1);

  const goodsRow = await group.locator(".item-entry").first().boundingBox();
  expect(footerBox!.y).toBeGreaterThanOrEqual(goodsRow!.y + goodsRow!.height - 1);

  const goods = await rows.nth(0).boundingBox();
  const delivery = await rows.nth(1).boundingBox();
  expect(delivery!.y).toBeGreaterThan(goods!.y);
});

test("items fold collapses without removing the rows", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const group = page.locator('[data-item-group][data-customer="2"]');
  const fold = group.locator("[data-customer-fold]");
  const goods = group.locator(".item-entry");
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(goods).toHaveCount(1);

  await fold.click();
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  await expect(goods).toBeHidden();
  await expect(goods).toHaveCount(1);
  await expect(group.locator(".item-paid-all")).toBeVisible();

  await fold.click();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(goods).toBeVisible();
});

test("presentation vocabulary stays consistent across screens", async ({ page }) => {
  await page.goto("/#/people");
  await expect(page.locator(".customer-row__name").first()).toHaveText("Я автооплата");
  await expect(page.locator(".customer-row__meta").nth(1)).toHaveText(
    "1 товар · 1 посылка · привезено 0.200 кг",
  );

  await page.goto("/#/parcel/2");
  const row = page.locator(".item-entry").filter({ hasText: "Товар Кати" });
  await expect(row.locator(".item-entry__meta")).not.toContainText("1 шт");
  await expect(row.locator(".item-entry__meta")).toContainText("без доставки 2,60 BYN");
});

test("amounts agree between the parcel and customer screens", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const parcelRemaining = await page
    .locator(".parcel-calc__item")
    .filter({ hasText: "Должны" })
    .locator("b")
    .innerText();
  const groupDebt = page.locator(
    '[data-item-group][data-customer="2"] .item-group__head .parcel-debt',
  );
  await expect(groupDebt).toHaveText(`Долг ${parcelRemaining}`);
  await expect(groupDebt).toHaveClass(/is-debt/);

  await page.goto("/#/customer/2");
  await expect(page.locator(".detail-hero__facts")).toContainText("привезено 0.200 кг");
  await expect(
    page.locator(".item-check", { hasText: "Товар Кати" }).locator(".item-check__weight"),
  ).toHaveText("200 г");
  const customerDebt = await page.locator(".check-row--total b").innerText();
  await expect(page.locator(".customer-statement .parcel-debt")).toHaveText(`Долг ${customerDebt}`);

  expect(customerDebt).toBe(parcelRemaining);
});

test("unpaid items warn without blocking finish", async ({ page }) => {
  await page.goto("/#/parcel/2");
  await expect(page.locator(".detail-action__hint")).toContainText("Не оплачено: 1 товар");

  await page.locator("#markAsDone").click();
  await expect(page.locator('.detail-hero[data-status="done"]')).toBeVisible();
  await expect(page.locator("#exportParcel")).toBeVisible();
});

test("received rows show weight; draft rows keep tracks on the tracks page", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const receivedRow = page.locator('.item-entry:has([data-edit="11"])');
  await expect(receivedRow.locator('[data-add-track="11"]')).toHaveCount(0);
  await expect(receivedRow.locator(".track-weight")).toHaveText("200 г");
  await expect(receivedRow.locator(".track-code")).toHaveText("KAT-1");
  await expect(receivedRow.locator('[data-toggle-payment="11"]')).toBeVisible();
  await expect(receivedRow.locator('[data-toggle-lost="11"]')).toHaveCount(0);
  await expect(receivedRow.locator('[data-toggle-tracks="11"]')).toHaveCount(0);
  await expect(receivedRow.locator(".item-entry__index")).toHaveCount(0);
  await expect(receivedRow.locator(".parcel-entry__state")).toHaveCount(0);
  await expect(receivedRow.locator(".entry-menu__trigger")).toHaveCount(0);
  await expect(receivedRow.locator(".item-entry__actions [data-edit]")).toBeVisible();

  await receivedRow.locator("[data-edit]").click();
  await expect(page.locator("[data-panel='weights']")).toBeVisible();
  await expect(page.locator("[data-panel='tracks']")).toBeHidden();
  await expect(page.locator('[data-step="tracks"]')).toBeEnabled();
  await expect(page.locator("[data-goto='tracks']")).toHaveText("Посмотреть треки");
  await expect(page.locator("#itemTrack0")).toBeDisabled();
  await page.locator('[data-step="tracks"]').click();
  await expect(page.locator("[data-panel='tracks']")).toBeVisible();
  await expect(page.locator("input[name='tracksCompleted']")).toBeDisabled();
  await page.locator(".drawer-close").click();

  await page.evaluate(async () => {
    const cache = (window as unknown as { appCache: AppCache }).appCache;
    await cache.parcels.update(2, { status: "draft" });
  });
  await page.reload();
  const draftRow = page.locator('.item-entry:has([data-edit="11"])');
  await expect(draftRow.locator(".item-entry__tracks")).toHaveCount(0);
  await expect(draftRow.locator(".track-value-row")).toHaveCount(0);
  await expect(draftRow.locator('[data-toggle-payment="11"]')).toBeVisible();
  await expect(draftRow.locator('[data-toggle-lost="11"]')).toHaveCount(0);
  await expect(draftRow.locator('[data-toggle-tracks="11"]')).toHaveCount(0);
  await expect(draftRow.locator(".entry-menu__trigger")).toBeVisible();

  await draftRow.locator('[data-toggle-payment="11"]').check();
  await expect(draftRow.locator('[data-toggle-payment="11"]')).toBeChecked();

  await draftRow.locator("[data-edit]").click();
  await expect(page.locator("[data-panel='main']")).toBeVisible();
  await page.locator('[data-step="tracks"]').click();
  await expect(page.locator("[data-panel='tracks']")).toBeVisible();
  await expect(page.locator("#itemTrack0")).toBeEnabled();
  await expect(page.locator('[data-step="weights"]')).toBeDisabled();
  await expect(page.locator("#itemWeight0")).toBeDisabled();
  await page.locator(".drawer-close").click();

  await page.evaluate(async () => {
    const cache = (window as unknown as { appCache: AppCache }).appCache;
    await cache.parcels.update(2, { status: "shipped" });
  });
  await page.reload();
  const shippedRow = page.locator('.item-entry:has([data-edit="11"])');
  await expect(shippedRow.locator(".item-entry__tracks")).toHaveCount(0);
  await expect(shippedRow.locator('[data-toggle-payment="11"]')).toBeVisible();
  await expect(shippedRow.locator('[data-toggle-lost="11"]')).toHaveCount(0);
  await expect(shippedRow.locator(".entry-menu__trigger")).toHaveCount(0);
  await shippedRow.locator("[data-edit]").click();
  await expect(page.locator("[data-panel='main']")).toBeVisible();
  await page.locator('[data-step="tracks"]').click();
  await expect(page.locator("[data-panel='tracks']")).toBeVisible();
  await expect(page.locator("#itemTrack0")).toBeEnabled();
  await expect(page.locator("input[name='tracksCompleted']")).toBeEnabled();
});

test("toggling item payment keeps the detail scroll position", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.goto("/#/parcel/2");
  await page.evaluate(async () => {
    const cache = (window as unknown as { appCache: AppCache }).appCache;
    await cache.parcels.update(2, { status: "draft" });
  });
  await page.reload();

  const checkbox = page.locator('[data-toggle-payment="11"]');
  await expect(checkbox).not.toBeChecked();

  const main = page.locator("#main-content");
  await checkbox.scrollIntoViewIfNeeded();
  const scrollTop = await main.evaluate((element) => element.scrollTop);
  expect(scrollTop, "detail must be scrollable before the toggle").toBeGreaterThan(0);

  await page.evaluate(() => {
    const seen = window as unknown as { refreshBarSeen?: boolean };
    seen.refreshBarSeen = false;
    const panel = document.querySelector("#panel-container");
    if (!panel) return;
    new MutationObserver(() => {
      if (document.querySelector(".detail-refresh-bar")) seen.refreshBarSeen = true;
    }).observe(panel, { childList: true, subtree: true });
  });

  await checkbox.check();
  await expect(checkbox).toBeChecked();

  expect(await main.evaluate((element) => element.scrollTop)).toBe(scrollTop);
  expect(
    await page.evaluate(() => (window as unknown as { refreshBarSeen?: boolean }).refreshBarSeen),
  ).toBe(true);
});

test("changing a payment keeps the detail scroll position", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.goto("/#/parcel/2");

  // Delivery uses the same optimistic overlay without removing the unpaid hint,
  // so any scroll change can only come from a view swap, not from layout.
  const checkbox = page.locator('.shipping-paid[data-customer="2"]');
  await expect(checkbox).not.toBeChecked();

  const main = page.locator("#main-content");
  await main.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const scrollTop = await main.evaluate((element) => element.scrollTop);
  expect(scrollTop, "detail must be scrollable before the toggle").toBeGreaterThan(0);

  await page.evaluate(() => {
    const seen = window as unknown as { paymentRefreshBarSeen?: boolean };
    seen.paymentRefreshBarSeen = false;
    const panel = document.querySelector("#panel-container");
    if (!panel) return;
    new MutationObserver(() => {
      if (document.querySelector(".detail-refresh-bar")) seen.paymentRefreshBarSeen = true;
    }).observe(panel, { childList: true, subtree: true });
  });

  await checkbox.check();
  await expect(checkbox).toBeChecked();

  expect(await main.evaluate((element) => element.scrollTop)).toBe(scrollTop);
  expect(
    await page.evaluate(
      () => (window as unknown as { paymentRefreshBarSeen?: boolean }).paymentRefreshBarSeen,
    ),
  ).toBe(true);
});

test("received parcels filter items without weight", async ({ page }) => {
  await seedUnweighedFixture(page);
  await page.goto("/#/parcel/2");

  const pill = page.locator("#missingWeightFilter");
  await expect(pill).toBeVisible();
  await expect(pill.locator("b")).toHaveText("1");
  await expect(pill).toHaveAttribute("aria-pressed", "false");

  await pill.click();
  await expect(pill).toHaveAttribute("aria-pressed", "true");
  const rows = page.locator("#parcelItemsList .item-entry");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Товар Кати");
  await expect(page.locator("#parcelItemSearchCount")).toContainText("1 товар без веса из 2");

  await pill.click();
  await expect(rows).toHaveCount(2);
  await expect(page.locator("#parcelItemSearchCount")).toBeHidden();
});

test("goods rows fit a narrow card", async ({ page }) => {
  await page.goto("/#/parcel/2");
  await page.evaluate(async () => {
    const cache = (window as unknown as { appCache: AppCache }).appCache;
    await cache.parcels.update(2, { status: "shipped" });
  });
  await page.reload();
  const row = page.locator('.item-entry:has([data-edit="11"])');
  await expect(row.locator('[data-toggle-payment="11"]')).toBeVisible();
  await expect(row.locator(".item-entry__actions [data-edit]")).toBeVisible();
  await expect(page.locator("[data-toggle-lost]")).toHaveCount(0);

  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await overflow(), "horizontal overflow at 360px").toBe(0);
  await page.setViewportSize({ width: 320, height: 780 });
  expect(await overflow(), "horizontal overflow at 320px").toBe(0);
});

test("item rows use the bounded card row layout", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const group = page.locator('[data-item-group][data-customer="2"]');
  const row = group.locator('.item-entry:has([data-edit="11"])');
  await expect(row.locator('[data-toggle-payment="11"]')).toBeVisible();
  await expect(row.locator(".item-entry__price")).toHaveText(/9,27\s+BYN/);
  await expect(row.locator(".track-value-row")).toHaveCount(1);
  await expect(row.locator(".item-entry__meta")).not.toContainText("1 шт");
  await expect(row.locator(".item-entry__meta")).toContainText("без доставки 2,60 BYN");

  const checkBox = await row.locator(".item-entry__check").boundingBox();
  const mainBox = await row.locator(".item-entry__main").boundingBox();
  const metaBox = await row.locator(".item-entry__meta").boundingBox();
  const tracksBox = await row.locator(".item-entry__tracks").boundingBox();
  const sideBox = await row.locator(".item-entry__side").boundingBox();
  expect(checkBox!.x + checkBox!.width).toBeLessThanOrEqual(mainBox!.x + 1);
  expect(Math.abs(metaBox!.x - mainBox!.x)).toBeLessThan(1);
  expect(Math.abs(tracksBox!.x - mainBox!.x)).toBeLessThan(1);
  expect(sideBox!.x).toBeGreaterThanOrEqual(mainBox!.x + mainBox!.width - 1);

  await expect(row.locator(".item-entry__actions [data-edit]")).toBeVisible();
  await expect(row.locator(".entry-menu__trigger")).toHaveCount(0);
  await expect(page.locator(".item-entry__owner")).toHaveCount(0);
  await expect(group.locator(".user-receipt__who small")).toContainText("1 товар");
  await expect(group.locator(".user-receipt__tag")).toHaveCount(0);
  await expect(page.locator('[data-item-group][data-customer="1"] .user-receipt__tag')).toHaveText(
    "автооплата",
  );
  await expect(page.locator("[data-toggle-lost]")).toHaveCount(0);

  await page.locator("#markAsDone").click();
  await expect(page.locator('.detail-hero[data-status="done"]')).toBeVisible();
  const doneRow = page.locator(".item-entry", { hasText: "Товар Кати" });
  await expect(doneRow.locator(".item-entry__weight")).toHaveText("вес 200 г");
  await expect(doneRow.locator(".item-entry__price")).toHaveText(/9,27\s+BYN/);
  await expect(doneRow.locator(".track-value-row")).toHaveCount(0);
  await expect(doneRow.locator(".item-entry__actions")).toHaveCount(0);

  // Lost is display-only on the parcel detail; the toggle lives in receiving.
  await page.evaluate(async () => {
    const cache = (window as unknown as { appCache: AppCache }).appCache;
    await cache.parcelItems.update(11, { status: "lost" });
  });
  await page.reload();
  const lostRow = page.locator(".item-entry", { hasText: "Товар Кати" });
  await expect(lostRow.locator(".parcel-entry__state")).toHaveText("Потерян");
  await expect(lostRow).toHaveClass(/is-lost/);
  await expect(lostRow.locator(".item-entry__name")).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  await expect(page.locator("[data-toggle-lost]")).toHaveCount(0);
});

test("delivery follows one fact on both screens when weight is missing", async ({ page }) => {
  await page.goto("/#/customer/2");
  await expect(page.locator("[data-toggle-shipping]")).toBeEnabled();
  const withWeight = await page.locator(".check-row--total b").innerText();

  await page.evaluate(async () => {
    const cache = (window as unknown as { appCache: AppCache }).appCache;
    await cache.parcels.update(2, { boxWeightG: null });
  });
  await page.reload();

  await page.goto("/#/customer/2");
  await expect(page.locator("[data-toggle-shipping]")).toBeDisabled();
  await expect(page.locator(".pay-summary--delivery .pay-summary__note")).toContainText(
    "цена не задана",
  );
  const withoutWeight = await page.locator(".check-row--total b").innerText();
  expect(withoutWeight).not.toBe(withWeight);

  await page.goto("/#/parcel/2");
  await expect(page.locator(".shipping-paid")).toHaveCount(0);
});

test("a zero delivery share cannot be paid on either screen", async ({ page }) => {
  await page.evaluate(async () => {
    const cache = (window as unknown as { appCache: AppCache }).appCache;
    await cache.parcelItems.update(11, { weightsG: "[]" });
  });

  await page.goto("/#/parcel/2");
  const katya = page.locator('[data-item-group][data-customer="2"]');
  await expect(katya.locator(".shipping-paid")).toHaveCount(0);
  await expect(katya.locator(".payment-bullet").last().locator(".pay-summary__label")).toHaveText(
    "Доставка —",
  );
  await expect(katya.locator(".payment-bullet").last()).toContainText("цена не задана");

  await page.goto("/#/customer/2");
  await expect(page.locator("[data-toggle-shipping]")).toBeDisabled();

  await page.locator("[data-parcel-fold]").click();
  await page.locator('[data-toggle-payment="11"]').check();
  await expect(page.locator('[data-toggle-goods="2"]')).toBeChecked();

  const shippingRows = await page.evaluate(async () => {
    const payments = await (
      window as unknown as { appCache: AppCache }
    ).appCache.payments.toArray();
    return payments.filter((payment) => payment.type === "shipping" && payment.paid).length;
  });
  expect(shippingRows).toBe(0);
});

test("paid goods without delivery are not shown as paid", async ({ page }) => {
  await seedPaidDraftFixture(page);
  await page.goto("/#/customer/2");
  const draft = page.locator(".customer-statement").filter({ hasText: "Посылка №1" });
  const pill = draft.locator(".parcel-debt");

  await expect(draft.locator(".parcel-entry__head .parcel-debt")).toHaveCount(0);
  await expect(pill).toHaveText("без доставки");
  await expect(pill).toHaveClass(/is-pending/);

  await page.goto("/#/parcel/1");
  await expect(page.locator(".parcel-calc__item--headline")).toContainText("Доставка не учтена");
  const groupPill = page.locator(
    '[data-item-group][data-customer="2"] .item-group__head .parcel-debt',
  );
  await expect(groupPill).toHaveText("без доставки");
  await expect(groupPill).toHaveClass(/is-pending/);
});

test("payment toggle sits with the price and self stays paid", async ({ page }) => {
  await page.goto("/#/parcel/2");
  await expect(page.locator('[data-toggle-payment="10"]')).toBeDisabled();

  const row = page.locator(".item-entry", { hasText: "Товар Кати" });
  const pay = page.locator('[data-toggle-payment="11"]');
  await expect(pay).not.toBeChecked();
  await expect(row.locator(".item-entry__price")).toContainText("BYN");
  await expect(row).not.toHaveClass(/is-paid/);

  await pay.check();
  await expect(pay).toBeChecked();
  await expect(row).toHaveClass(/is-paid/);

  // A mistaken payment can be unchecked from the same spot.
  await pay.uncheck();
  await expect(pay).not.toBeChecked();
  await expect(row).not.toHaveClass(/is-paid/);
  await pay.check();
  await expect(pay).toBeChecked();

  await page.reload();
  await expect(page.locator('[data-toggle-payment="11"]')).toBeChecked();

  const paid = await page.evaluate(async () => {
    const payments = await (
      window as unknown as { appCache: AppCache }
    ).appCache.payments.toArray();
    return payments.filter((p) => p.itemId === 11 && p.paid).length;
  });
  expect(paid).toBe(1);
});

test("goods payment checkbox flips immediately and stays in sync", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const check = page.locator('.item-paid-all[data-customer="2"]');
  const label = page.locator('[data-item-group][data-customer="2"] .payment-bullet', {
    hasText: "Товары",
  });
  await expect(label).toContainText(/2,60\s+BYN/);
  await expect(check).not.toBeChecked();
  await expect(label).toContainText("не оплачено");

  await check.check();
  await expect(check).toBeChecked();
  await expect(label).toContainText("оплачено");
  const positive = await cssValue(page, "color", "var(--color-positive)");
  await expect
    .poll(() => label.locator(".pay-summary__amount").evaluate((el) => getComputedStyle(el).color))
    .toBe(positive);
  await expect(page.locator("#toastContainer")).not.toContainText("Не удалось изменить оплату");
});

test("customer card toggles one item, all goods and shipping", async ({ page }) => {
  await page.goto("/#/customer/2");
  await expect(page.locator(".customer-items")).toBeHidden();
  await expect(page.getByText("Посылка оплачена")).toHaveCount(0);
  await page.locator("[data-parcel-fold]").click();
  await expect(page.locator('[data-toggle-payment="11"]')).toBeVisible();
  await expect(
    page.locator(".pay-summary:has([data-toggle-goods])").locator(".pay-summary__amount"),
  ).toHaveText(/2,60\s+BYN/);
  await expect(page.locator('[data-toggle-shipping="2"]')).not.toBeChecked();

  await page.locator('[data-toggle-payment="11"]').check();
  await expect(
    page.locator("#toastContainer .toast__message", { hasText: "Товар отмечен как оплаченный" }),
  ).toBeVisible();
  await expect(page.locator('[data-toggle-goods="2"]')).toBeChecked();
  const positive = await cssValue(page, "color", "var(--color-positive)");
  await expect
    .poll(() =>
      page
        .locator('.item-check:has([data-toggle-payment="11"]) .item-check__price')
        .evaluate((el) => getComputedStyle(el).color),
    )
    .toBe(positive);

  await page.locator('[data-toggle-shipping="2"]').check();
  await expect(
    page.locator("#toastContainer .toast__message", { hasText: "Доставка оплачена" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".pay-summary:has([data-toggle-shipping])")
        .locator(".pay-summary__amount")
        .evaluate((el) => getComputedStyle(el).color),
    )
    .toBe(positive);

  const state = await page.evaluate(async () => {
    const payments = await (
      window as unknown as { appCache: AppCache }
    ).appCache.payments.toArray();
    return {
      paidItems: payments.filter((p) => p.type === "item" && p.paid).length,
      paidShipping: payments.filter((p) => p.type === "shipping" && p.paid).length,
    };
  });
  expect(state.paidItems).toBe(1);
  expect(state.paidShipping).toBe(1);
});

test("goods checkbox pays goods only and turns pink", async ({ page }) => {
  await page.goto("/#/customer/2");
  await expect(page.locator(".customer-items")).toBeHidden();
  const goods = page.locator('[data-toggle-goods="2"]');
  await expect(goods).not.toBeChecked();

  await goods.check();
  await expect(page.locator('[data-toggle-payment="11"]')).toBeChecked();
  await expect(page.locator('[data-toggle-shipping="2"]')).not.toBeChecked();
  const accent = await cssValue(page, "backgroundColor", "var(--color-accent)");
  await expect
    .poll(() => goods.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe(accent);

  await goods.uncheck();
  await expect(page.locator('[data-toggle-payment="11"]')).not.toBeChecked();
  await expect(page.locator(".parcel-debt")).toHaveClass(/is-debt/);
});

test("a route change mounts its view exactly once", async ({ page }) => {
  await page.goto("/#/parcels");
  await expect(page.locator(".page-parcels")).toBeVisible();

  // Count root element insertions in the router outlet, not innerHTML writes:
  // two owners of the same route show up as 2+.
  await page.evaluate(() => {
    const target = window as unknown as { viewRenders: number };
    const host = document.getElementById("panel-container");
    if (!host) throw new Error("missing #panel-container");
    target.viewRenders = 0;
    new MutationObserver((records) => {
      for (const record of records) {
        if (Array.from(record.addedNodes).some((node) => node instanceof Element)) {
          target.viewRenders += 1;
        }
      }
    }).observe(host, { childList: true });
  });

  await page.locator('[data-open="2"]').click();
  await expect(page).toHaveURL(/#\/parcel\/2$/);
  await expect(page.locator(".page-parcel-detail")).toBeVisible();

  const renders = await page.evaluate(
    () => (window as unknown as { viewRenders: number }).viewRenders,
  );
  expect(renders).toBe(1);
  await expect(page.locator("#bottombar a")).toHaveCount(3);
});

test("parcel row parts morph into the detail hero", async ({ page }) => {
  await page.goto("/#/parcels");
  await expect(page.locator(".page-parcels")).toBeVisible();

  await page.locator('[data-open="2"]').click();
  await expect(page.locator(".page-parcel-detail")).toBeVisible();

  const names = await page.evaluate(() => ({
    title: getComputedStyle(document.querySelector(".detail-hero h1")!).getPropertyValue(
      "view-transition-name",
    ),
    date: getComputedStyle(document.querySelector(".detail-hero__date")!).getPropertyValue(
      "view-transition-name",
    ),
    next: getComputedStyle(document.querySelector(".detail-hero__next")!).getPropertyValue(
      "view-transition-name",
    ),
  }));
  expect(names).toEqual({
    title: "parcel-title",
    date: "parcel-date",
    next: "parcel-next",
  });
});

test("customer row parts morph into the detail hero", async ({ page }) => {
  await page.goto("/#/people");
  await expect(page.locator(".page-customers")).toBeVisible();

  await page.locator('[data-open-customer="2"]').click();
  await expect(page.locator(".page-customer-detail")).toBeVisible();

  const names = await page.evaluate(() => ({
    title: getComputedStyle(document.querySelector(".detail-hero h1")!).getPropertyValue(
      "view-transition-name",
    ),
    mark: getComputedStyle(document.querySelector(".detail-hero .customer-mark")!).getPropertyValue(
      "view-transition-name",
    ),
    facts: getComputedStyle(document.querySelector(".detail-hero__facts")!).getPropertyValue(
      "view-transition-name",
    ),
  }));
  expect(names).toEqual({
    title: "customer-title",
    mark: "customer-mark",
    facts: "customer-facts",
  });
});

test("bottom dock keeps its own compositing layer and a layered active pill", async ({ page }) => {
  await page.goto("/#/parcels");
  const wrap = page.locator(".bottombar-wrap");
  const indicator = page.locator(".bottombar-active");
  await expect(wrap).toBeVisible();
  expect(await wrap.evaluate((el) => getComputedStyle(el).willChange)).toBe("transform");
  expect(await indicator.evaluate((el) => getComputedStyle(el).zIndex)).toBe("0");
  expect(
    await indicator.evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--active-index").trim(),
    ),
  ).toBe("0");
  await expect(page.locator("#bottombar a")).toHaveCount(3);

  await page.locator('#bottombar a[href="#/add"]').click();
  await expect(page).toHaveURL(/#\/add$/);
  expect(
    await indicator.evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--active-index").trim(),
    ),
  ).toBe("1");
});

test("search filters items without toggling a group", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const group = page.locator('[data-item-group][data-customer="2"]');
  const fold = group.locator("[data-customer-fold]");
  await expect(group).toBeVisible();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(group.locator(".item-entry")).toHaveCount(1);

  await fold.click();
  await expect(fold).toHaveAttribute("aria-expanded", "false");

  await page.locator("#parcelItemSearch").fill("Катя");
  await expect(group).toBeVisible();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(group.locator(".item-entry")).toHaveCount(1);
  await expect(group.locator(".item-entry")).toContainText("Товар Кати");

  await page.locator("#parcelItemSearch").fill("нет такого товара");
  await expect(group).toHaveCount(0);
  await expect(page.locator("#parcelItemNoResults")).toBeVisible();
});

test("customer filter chip in the goods search filters one group", async ({ page }) => {
  await page.goto("/#/parcel/2");
  const chip = page.locator("[data-customer-chip]");
  await expect(chip).toBeVisible();
  await expect(chip.locator(".customer-filter-chip__value")).toHaveText("все");

  await chip.click();
  await expect(page.locator('[data-customer-option="2"]')).toBeVisible();
  await expect(page.locator('[data-customer-option="1"]')).toBeVisible();
  await page.locator('[data-customer-option="2"]').click();

  await expect(page.locator("[data-item-group]")).toHaveCount(1);
  await expect(page.locator('[data-item-group][data-customer="2"]')).toBeVisible();
  await expect(chip.locator(".customer-filter-chip__value")).toHaveText("Катя");
  await expect(page.locator("#parcelItemSearchCount")).toContainText("1 товар из 2");

  await page.locator("[data-customer-filter-clear]").click();
  await expect(page.locator("[data-item-group]")).toHaveCount(2);
  await expect(chip.locator(".customer-filter-chip__value")).toHaveText("все");
  await expect(page.locator("#parcelItemSearchCount")).toBeHidden();
});

test("drawer keeps its sheet chrome and action buttons", async ({ page }) => {
  await page.goto("/#/parcels");
  await expect(page.locator(".page-parcels")).toBeVisible();

  const entry = page.locator(".parcel-entry").filter({ hasText: "Посылка №1" });
  await entry.locator(".entry-menu__trigger").click();
  await page.locator(".entry-menu__list [data-del]").click();
  await expect(page.locator(".drawer-content .notice")).toBeVisible();

  const chrome = await page.evaluate(() => {
    const doc = document;
    const pick = (selector: string) => {
      const el = doc.querySelector<HTMLElement>(selector);
      if (!el) throw new Error(`missing ${selector}`);
      const style = getComputedStyle(el);
      return {
        display: style.display,
        position: style.position,
        background: style.backgroundColor,
        radius: style.borderTopLeftRadius,
        maxWidth: style.maxWidth,
        gap: style.gap,
      };
    };
    const handle = doc.querySelector<HTMLElement>(".drawer-handle");
    return {
      overlay: pick(".app-drawer-overlay"),
      sheet: pick(".app-drawer-content"),
      handle: pick(".drawer-handle"),
      handleBar: handle ? getComputedStyle(handle, "::after").width : "missing",
      close: pick(".drawer-close"),
      content: pick(".drawer-content"),
      actions: pick(".drawer-actions"),
    };
  });

  expect(chrome.overlay.position).toBe("fixed");
  expect(chrome.overlay.background).toBe(
    await cssValue(
      page,
      "backgroundColor",
      "color-mix(in oklab, var(--color-ink) 45%, transparent)",
    ),
  );
  expect(chrome.sheet.position).toBe("fixed");
  expect(chrome.sheet.maxWidth).toBe("620px");
  expect(chrome.sheet.background).toBe(
    await cssValue(page, "backgroundColor", "var(--color-paper)"),
  );
  expect(chrome.sheet.radius).toBe("20px");
  expect(chrome.handle.display).toBe("flex");
  expect(chrome.handleBar).toBe("40px");
  expect(chrome.close.background).toBe(
    await cssValue(page, "backgroundColor", "var(--color-accent-wash)"),
  );
  expect(chrome.close.radius).toBe("999px");
  expect(chrome.content.display).toBe("flex");
  expect(chrome.content.gap).toBe("12px");
  expect(chrome.actions.display).toBe("flex");
});

test("header opens the account sheet and confirms sign out", async ({ page }) => {
  await page.goto("/#/parcels");
  await expect(page.locator(".page-parcels")).toBeVisible();
  await expect(page.locator("#signOutBtn")).toHaveCount(0);
  await page.locator("#accountBtn").click();

  const sheet = page.locator(".app-drawer-content");
  await expect(sheet).toContainText("Аккаунт");
  await expect(sheet).toContainText("Вы вошли как «Я»");
  await page.locator("#accountSignOutBtn").click();
  await expect(page.locator(".drawer-content .notice")).toContainText("Данные останутся в журнале");
  await page.locator(".drawer-actions button").filter({ hasText: "Остаться" }).click();
  await expect(page.locator(".app-drawer-content")).toHaveCount(0);

  await page.locator("#accountBtn").click();
  await page.locator("#accountSignOutBtn").click();
  await page.locator(".drawer-actions button").filter({ hasText: "Выйти" }).click();
  await expect(page.locator("#signInTitle")).toHaveText("Pindoчет");
});

test("shared parcel-entry styles load on every route", async ({ page }) => {
  async function expectParcelEntryStyles(route: string): Promise<void> {
    await page.goto(route);
    await page.reload();

    const entry = page.locator(".parcel-entry:has(.parcel-entry__hint)").first();
    await expect(entry).toBeVisible();
    expect(await entry.evaluate((el) => getComputedStyle(el).display)).toBe("grid");

    const head = entry.locator(".parcel-entry__head").first();
    const headStyle = await head.evaluate((el) => {
      const style = getComputedStyle(el);
      return { display: style.display, justify: style.justifyContent, gap: style.gap };
    });
    expect(headStyle.display).toBe("flex");
    expect(headStyle.justify).toBe("space-between");
    expect(headStyle.gap).toBe("8px");

    const hint = entry.locator(".parcel-entry__hint").first();
    const hintStyle = await hint.evaluate((el) => {
      const style = getComputedStyle(el);
      return { overflow: style.overflow, ellipsis: style.textOverflow };
    });
    expect(hintStyle).toEqual({ overflow: "hidden", ellipsis: "ellipsis" });
  }

  await expectParcelEntryStyles("/#/customer/2");
  await expectParcelEntryStyles("/#/parcels");

  await page.goto("/#/customer/2");
  const arrow = page.locator(".page-customer-detail .parcel-receipt__open").first();
  await expect(arrow).toBeVisible();
  const arrowStyle = await arrow.evaluate((el) => {
    const style = getComputedStyle(el);
    return { bg: style.backgroundColor, color: style.color, width: style.width };
  });
  expect(arrowStyle).toEqual({
    bg: await cssValue(page, "backgroundColor", "var(--color-accent-soft)"),
    color: await cssValue(page, "color", "var(--color-accent-strong)"),
    width: "44px",
  });
});

test("parcel status is not repeated next to the next step", async ({ page }) => {
  await page.goto("/#/parcels");
  await expect(page.locator(".page-parcels .parcel-entry__state")).toHaveCount(0);

  await page.goto("/#/parcel/2");
  await expect(page.locator(".detail-state")).toHaveCount(0);
  await expect(page.locator(".detail-hero__next")).toHaveText("Ждёт распределения");
  await expect(page.locator(".item-group__head .parcel-entry__state")).toHaveCount(0);

  await page.goto("/#/customer/2");
  await expect(page.locator(".customer-statement .parcel-entry__state")).toHaveCount(0);
  await expect(page.locator(".parcel-receipt__next")).toHaveText("Ждёт распределения");
});

test("parcel deletion drawer cancels and confirms", async ({ page }) => {
  await page.goto("/#/parcels");
  await expect(page.locator(".page-parcels")).toBeVisible();

  async function openDeleteDrawer(): Promise<void> {
    const entry = page.locator(".parcel-entry").filter({ hasText: "Посылка №1" });
    await entry.locator(".entry-menu__trigger").click();
    await page.locator(".entry-menu__list [data-del]").click();
  }

  await openDeleteDrawer();
  await expect(page.locator(".drawer-content .notice")).toHaveText(
    "Посылка, товары и платежи по ней будут удалены. Это действие нельзя отменить.",
  );
  await page.locator(".drawer-actions button").filter({ hasText: "Отмена" }).click();
  await expect(page.locator(".drawer-actions")).toHaveCount(0);
  await expect(page.locator(".parcel-entry").filter({ hasText: "Посылка №1" })).toBeVisible();

  await openDeleteDrawer();
  await page.locator(".drawer-actions button").filter({ hasText: "Удалить" }).click();
  await expect(page.locator(".parcel-entry").filter({ hasText: "Посылка №1" })).toHaveCount(0);
  await expect(page.locator("#toastContainer")).toContainText("Посылка удалена");
});

test("customer drawer creates, validates and edits a customer", async ({ page }) => {
  await page.goto("/#/people");
  await expect(page.locator(".page-customers")).toBeVisible();

  await page.locator("#addCustomer").click();
  await expect(page.locator("#customerForm")).toBeVisible();

  await page.locator("#customerForm button[type='submit']").click();
  await expect(page.locator("#customerNameError")).toHaveText("Укажите имя заказчика");

  await page.locator("#customerName").fill("Проверка");
  await expect(page.locator("#customerNameError")).toBeHidden();
  await page.locator("#customerForm button[type='submit']").click();

  await expect(page.locator("#toastContainer")).toContainText("Заказчик сохранён");
  const row = page.locator(".customer-index li").filter({ hasText: "Проверка" });
  await expect(row).toBeVisible();

  await row.locator("[data-edit-customer]").click();
  await expect(page.locator("#customerName")).toHaveValue("Проверка");
  await page.locator("#customerName").fill("Проверка 2");
  await page.locator("#customerForm button[type='submit']").click();
  await expect(page.locator(".customer-index")).toContainText("Проверка 2");
});

test("sign-in is a public route for a signed-out user", async ({ page }) => {
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/#/sign-in");

  await expect(page.locator("#signInTitle")).toHaveText("Pindoчет");
  await expect(page.locator("#signInEmail")).toBeVisible();
  await expect(page.locator("#sendMagicLink")).toBeEnabled();
  await expect(page.locator(".app-shell")).toHaveCount(0);

  await page.goto("/#/parcels");
  await expect(page).toHaveURL(/\/#\/sign-in\?next=\/parcels$/);
});

test("dev sign-in can enter test mode without email", async ({ page }) => {
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/#/sign-in?next=/parcels");

  const entry = page.locator("#enterTestMode");
  await expect(entry).toBeVisible();
  await expect(entry).toContainText("Войти в тестовом режиме");

  await entry.click();

  await expect(page).toHaveURL(/#\/parcels$/);
  await expect(page.locator(".page-parcels")).toBeVisible();
});
