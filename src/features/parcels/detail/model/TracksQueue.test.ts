import { describe, expect, it } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { ParcelItem } from "@/features/parcels/kernel/domain";
import { duplicateTrack, findTrackSection } from "./TracksQueue";

const CREATED_AT = "2026-12-16T00:00:00.000Z";

function item(
  id: number,
  overrides: {
    name?: string;
    quantity?: number;
    customerId?: number;
    trackNumbers?: string[];
    tracksCompletedAt?: string;
  } = {},
): ParcelItem {
  return ParcelItem.fromPersistence({
    id,
    parcelId: 1,
    name: overrides.name ?? `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 1.3,
    quantity: overrides.quantity ?? 1,
    unit: "pcs",
    customerId: overrides.customerId ?? 1,
    trackNumbers: JSON.stringify(overrides.trackNumbers ?? []),
    weightsG: "[]",
    status: "shipped",
    tracksCompletedAt: overrides.tracksCompletedAt,
    createdAt: CREATED_AT,
  });
}

const customers = [
  Customer.fromPersistence({ id: 1, name: "Я", autoPaid: true }),
  Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false }),
];

describe("findTrackSection", () => {
  it("builds one flat queue and keeps the flag authoritative for confirmation", () => {
    const items = [
      item(1, { name: "Платье", quantity: 3, trackNumbers: ["A"], customerId: 2 }),
      item(2, { name: "Сумка", quantity: 2, trackNumbers: ["B", "C"], customerId: 2 }),
      item(3, { name: "Кроссовки", trackNumbers: ["D"], tracksCompletedAt: CREATED_AT }),
      item(4, { name: "Очки", quantity: 1 }),
    ];

    const queue = findTrackSection(items, customers);

    expect(queue.rows.map((row) => row.item.id)).toEqual([1, 2, 4]);
    expect(
      queue.rows.map((row) => [row.item.id, row.action, row.showConfirm, row.confirmed]),
    ).toEqual([
      [1, "input", true, false],
      [2, "input", true, false],
      [4, "input", false, false],
    ]);
    expect(queue.counts).toEqual({ unconfirmed: 3, confirmed: 1, total: 4 });
    expect(queue.result).toMatchObject({ visible: 3, total: 4, queryLength: 0 });
  });

  it("hides confirmed rows while the chip is on and reveals them when it is off", () => {
    const items = [
      item(1, { trackNumbers: ["A"], tracksCompletedAt: CREATED_AT }),
      item(2, { quantity: 2, trackNumbers: ["B"] }),
    ];

    expect(findTrackSection(items, customers).rows.map((row) => row.item.id)).toEqual([2]);
    expect(findTrackSection(items, customers, "", false).rows.map((row) => row.item.id)).toEqual([
      1, 2,
    ]);
  });

  it("keeps a confirmed mismatch confirmed and returns a row with no codes to input", () => {
    const items = [
      item(1, { quantity: 2, trackNumbers: ["A"], tracksCompletedAt: CREATED_AT }),
      item(2, { quantity: 2, trackNumbers: [], tracksCompletedAt: CREATED_AT }),
    ];

    const queue = findTrackSection(items, customers, "", false);

    expect(queue.rows.map((row) => [row.item.id, row.action, row.confirmed])).toEqual([
      [1, "confirm", true],
      [2, "input", false],
    ]);
    expect(queue.counts).toEqual({ unconfirmed: 1, confirmed: 1, total: 2 });
  });

  it("groups rows by customer without interleaving them", () => {
    const items = [
      item(1, { customerId: 2 }),
      item(2, { customerId: 1 }),
      item(3, { customerId: 2 }),
      item(4, { customerId: 1 }),
    ];

    expect(findTrackSection(items, customers).rows.map((row) => row.item.id)).toEqual([1, 3, 2, 4]);
  });

  it("filters rows by the selected customer", () => {
    const items = [
      item(1, { name: "Платье", customerId: 2 }),
      item(2, { name: "Сумка", customerId: 1 }),
      item(3, {
        name: "Очки",
        customerId: 2,
        trackNumbers: ["C"],
        tracksCompletedAt: CREATED_AT,
      }),
    ];

    expect(findTrackSection(items, customers, "", false, 2).rows.map((row) => row.item.id)).toEqual(
      [1, 3],
    );
    expect(findTrackSection(items, customers, "очки", true, 2).rows).toHaveLength(0);
  });

  it("searches by item name, customer and track number", () => {
    const items = [
      item(1, { name: "Платье", quantity: 2, trackNumbers: ["XYZ-1"], customerId: 2 }),
      item(2, { name: "Сумка", quantity: 2, trackNumbers: ["ABC-2"], customerId: 1 }),
    ];

    expect(findTrackSection(items, customers, "катя").rows.map((row) => row.item.id)).toEqual([1]);
    expect(findTrackSection(items, customers, "xyz").rows.map((row) => row.item.id)).toEqual([1]);
    expect(findTrackSection(items, customers, "платье xyz").rows.map((row) => row.item.id)).toEqual(
      [1],
    );
  });
});

describe("duplicateTrack", () => {
  it("finds a repeated non-empty code inside the same item", () => {
    const entry = item(1, { quantity: 3, trackNumbers: [" A-1 ", "B-2", "A-1"] });

    expect(duplicateTrack(entry, "A-1")).toBe(true);
    expect(duplicateTrack(entry, " a-1 ")).toBe(false);
    expect(duplicateTrack(entry, "C-3")).toBe(false);
  });
});
