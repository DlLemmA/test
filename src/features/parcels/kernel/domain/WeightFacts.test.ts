import { describe, expect, it } from "vitest";
import { Parcel } from "./Parcel";
import { ParcelItem } from "./ParcelItem";
import { deliveryShares, itemWeightG, itemsWeightG, sumWeightG } from "./WeightFacts";

function parcel(status: "draft" | "received" = "received", shippingCostBYN = 30) {
  return Parcel.fromPersistence({
    id: 1,
    name: "Тестовая посылка",
    status,
    boxWeightG: 1000,
    shippingCostBYN,
    createdAt: "2026-11-23T00:00:00.000Z",
  });
}

function item(id: number, customerId: number, weightsG: number[]) {
  return ParcelItem.fromPersistence({
    id,
    parcelId: 1,
    name: `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 10,
    quantity: 1,
    unit: "pcs",
    customerId,
    trackNumbers: "[]",
    weightsG: JSON.stringify(weightsG),
    status: "received",
    createdAt: "2026-11-23T00:00:00.000Z",
  });
}

describe("weight facts", () => {
  it("sums item and group weights in grams", () => {
    expect(
      sumWeightG(
        new Map([
          ["10:0", 300],
          ["10:1", 150],
        ]).values(),
      ),
    ).toBe(450);
    expect(itemWeightG({ weightsG: [300, 0, 150] })).toBe(450);
    expect(itemWeightG({ weightsG: [] })).toBe(0);
    expect(itemsWeightG([{ weightsG: [300] }, { weightsG: [200, 100] }, { weightsG: [] }])).toBe(
      600,
    );
  });

  it("allocates invoiced delivery by item weight", () => {
    const shares = deliveryShares(parcel(), [item(1, 1, [300]), item(2, 2, [700])]);

    expect(shares.get(1)).toBeCloseTo(9);
    expect(shares.get(2)).toBeCloseTo(21);
    expect([...shares.values()].reduce((sum, share) => sum + share, 0)).toBeCloseTo(30);
  });

  it("leaves delivery unallocated without invoicing or known weight", () => {
    const items = [item(1, 1, [300]), item(2, 2, [700])];

    expect(deliveryShares(parcel("draft"), items).size).toBe(0);
    expect(deliveryShares(parcel(), [item(3, 1, [0]), item(4, 2, [])]).size).toBe(0);
  });

  it("does not allocate delivery when the invoice amount is unknown", () => {
    const shares = deliveryShares(parcel("received", 0), [item(1, 1, [300])]);

    expect(shares.size).toBe(0);
  });
});
