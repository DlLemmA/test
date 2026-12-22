import { describe, expect, it } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import { parcelReadModel } from "@/features/parcels/kernel/presentation/ParcelReadModel";
import { buildItemGroups, itemSearchCountText } from "./ItemGroups";

function item(
  id: number,
  overrides: {
    trackNumbers?: string[];
    weightsG?: number[];
    status?: "ordered" | "shipped" | "received" | "lost";
    tracksCompletedAt?: string;
    customerId?: number;
  } = {},
) {
  const trackNumbers = overrides.trackNumbers ?? [];
  return ParcelItem.fromPersistence({
    id,
    parcelId: 1,
    name: `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 1.3,
    quantity: 1,
    unit: "pcs",
    customerId: overrides.customerId ?? 1,
    trackNumbers: JSON.stringify(trackNumbers),
    weightsG: JSON.stringify(overrides.weightsG ?? trackNumbers.map(() => 100)),
    status: overrides.status ?? "shipped",
    tracksCompletedAt: overrides.tracksCompletedAt,
    createdAt: "2026-11-23T00:00:00.000Z",
  });
}

function readiness(items: ParcelItem[], status: Parcel["status"]) {
  const parcel = Parcel.fromPersistence({
    id: 1,
    status,
    boxWeightG: 300,
    shippingCostBYN: 30,
    createdAt: "2026-11-23T00:00:00.000Z",
  });
  const model = parcelReadModel(parcel, items);
  return {
    unconfirmedItemIds: model.unconfirmedItemIds,
    missingWeightItemIds: model.missingWeightItemIds,
  };
}

function visibleIds(view: ReturnType<typeof buildItemGroups>): number[] {
  return view.groups.flatMap((group) => group.visibleRows.map((row) => row.item.id));
}

describe("buildItemGroups", () => {
  it("does not mark draft rows as missing track confirmation on the parcel dashboard", () => {
    const items = [
      item(1, { trackNumbers: [] }),
      item(2, { trackNumbers: ["A"] }),
      item(3, { trackNumbers: ["B"], tracksCompletedAt: "2026-11-23T00:00:00.000Z" }),
    ];
    const view = buildItemGroups(items, [], "draft", readiness(items, "draft"), "", null);

    expect(visibleIds(view)).toEqual([1, 2, 3]);
    expect(view.groups.flatMap((g) => g.rows.map((r) => r.needsTrackConfirmation))).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("filters received items by missing weight, ignoring lost and trackless goods", () => {
    const items = [
      item(1, { trackNumbers: [], weightsG: [] }),
      item(2, { status: "lost", trackNumbers: ["B"], weightsG: [] }),
      item(3, { trackNumbers: ["C"], weightsG: [0] }),
      item(4, { trackNumbers: ["D"], weightsG: [100] }),
    ];
    const view = buildItemGroups(
      items,
      [],
      "received",
      readiness(items, "received"),
      "",
      "weights",
    );

    expect(visibleIds(view)).toEqual([3]);
    expect(view.result).toMatchObject({ visible: 1, total: 4, filter: "weights" });
    expect(itemSearchCountText(view.result)).toBe("1 товар без веса из 4");
  });

  it("filters rows to the customer selected in the combobox", () => {
    const customers = [
      Customer.fromPersistence({ id: 1, name: "Я", autoPaid: true }),
      Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false }),
    ];
    const katyaItem = item(2, { customerId: 2 });
    const other = ParcelItem.fromPersistence({
      id: 1,
      parcelId: 1,
      name: "Товар 1",
      priceCNY: 10,
      priceBYN: 1.3,
      quantity: 1,
      unit: "pcs",
      customerId: 1,
      trackNumbers: "[]",
      weightsG: "[]",
      status: "shipped",
      createdAt: "2026-11-23T00:00:00.000Z",
    });
    const items = [other, katyaItem];
    const view = buildItemGroups(
      items,
      customers,
      "shipped",
      readiness(items, "shipped"),
      "",
      null,
      2,
    );

    expect(visibleIds(view)).toEqual([2]);
    expect(view.result).toMatchObject({ visible: 1, total: 2, customerId: 2 });
    expect(itemSearchCountText(view.result)).toBe("1 товар из 2");
  });
});
