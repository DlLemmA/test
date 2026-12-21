import { describe, expect, it } from "vitest";
import { parcelDebtClass, parcelDebtLabel } from "./ParcelDebt";

const NBSP = "\u00a0";

describe("parcel debt tag", () => {
  it("shows another customer's debt", () => {
    const facts = { remaining: 2.6, autoPaid: false, deliveryInvoiced: true };
    expect(parcelDebtLabel(facts)).toBe(`Долг 2,60${NBSP}BYN`);
    expect(parcelDebtClass(facts)).toBe("is-debt");
  });

  it("shows the self customer's remaining amount", () => {
    const facts = { remaining: 1.3, autoPaid: true, deliveryInvoiced: true };
    expect(parcelDebtLabel(facts)).toBe(`Остаток 1,30${NBSP}BYN`);
  });

  it("does not call covered goods paid before delivery is known", () => {
    const facts = { remaining: 0, autoPaid: false, deliveryInvoiced: false };
    expect(parcelDebtLabel(facts)).toBe("без доставки");
    expect(parcelDebtClass(facts)).toBe("is-pending");
  });

  it("shows paid once delivery is invoiced", () => {
    const facts = { remaining: 0, autoPaid: false, deliveryInvoiced: true };
    expect(parcelDebtLabel(facts)).toBe("Оплачено");
    expect(parcelDebtClass(facts)).toBe("is-paid");
  });
});
