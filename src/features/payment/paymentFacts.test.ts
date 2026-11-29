import { describe, expect, it } from "vitest";
import { Parcel } from "@/features/parcels/kernel/domain/Parcel";
import { paymentFacts } from "./paymentFacts";

const CREATED_AT = "2026-11-23T00:00:00.000Z";

function parcel(status: Parcel["status"] = "received"): Parcel {
  return Parcel.fromPersistence({
    id: 1,
    status,
    boxWeightG: 300,
    shippingCostBYN: 30,
    createdAt: CREATED_AT,
  });
}

function facts(overrides: Partial<Parameters<typeof paymentFacts>[0]> = {}) {
  return paymentFacts({
    parcel: parcel(),
    customerId: 2,
    isSelf: false,
    itemIds: [10, 11],
    paidItems: new Set([10]),
    paidDelivery: new Set([2]),
    deliveryOwed: 12,
    ...overrides,
  });
}

describe("paymentFacts", () => {
  it("derives goods and delivery flags from one settlement slice", () => {
    expect(facts()).toMatchObject({
      goodsPaid: false,
      goodsIndeterminate: true,
      hasDelivery: true,
      deliveryPaid: true,
      canPayShipping: true,
      canToggleGoods: true,
    });
  });

  it("locks the self customer out of both toggles", () => {
    expect(
      facts({ isSelf: true, paidItems: new Set([10, 11]), paidDelivery: new Set([2]) }),
    ).toMatchObject({ goodsPaid: true, canToggleGoods: false, canPayShipping: false });
  });

  it("hides delivery before the invoice exists", () => {
    expect(facts({ parcel: parcel("draft"), deliveryOwed: 12 })).toMatchObject({
      hasDelivery: false,
      canPayShipping: false,
    });
    expect(facts({ deliveryOwed: 0 })).toMatchObject({
      hasDelivery: false,
      canPayShipping: false,
    });
  });
});
