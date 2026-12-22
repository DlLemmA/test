// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import type { ParcelItemUpdateInput } from "@/features/parcels/kernel/domain";
import type { ParcelTracksDeps } from "./useParcelTracks";
import { useParcelTracks } from "./useParcelTracks";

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

const parcel = Parcel.fromPersistence({
  id: 1,
  status: "draft",
  createdAt: CREATED_AT,
});

const customers = [
  Customer.fromPersistence({ id: 1, name: "Я", autoPaid: true }),
  Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false }),
];

function setup(initial: ParcelItem[]) {
  let items = [...initial];
  const calls: { itemId: number; input: ParcelItemUpdateInput }[] = [];
  const failNext = { value: false };
  const notify = vi.fn<ParcelTracksDeps["notify"]>();
  const deps: ParcelTracksDeps = {
    async load() {
      return { parcel, items, customers };
    },
    async updateItem(itemId, input) {
      calls.push({ itemId, input });
      if (failNext.value) {
        failNext.value = false;
        throw new Error("network");
      }
      const current = items.find((candidate) => candidate.id === itemId);
      if (!current) throw new Error("missing item");
      const updated = current.update(input);
      items = items.map((candidate) => (candidate.id === itemId ? updated : candidate));
      return updated;
    },
    notify,
  };
  return { deps, calls, failNext, notify, currentItems: () => items };
}

describe("useParcelTracks", () => {
  it("loads the parcel and builds one flat work queue", async () => {
    const { deps } = setup([
      item(1, { quantity: 3, trackNumbers: ["A"], customerId: 2 }),
      item(2, { quantity: 2, trackNumbers: ["B", "C"] }),
      item(3, { trackNumbers: ["D"], tracksCompletedAt: CREATED_AT }),
    ]);
    const flow = useParcelTracks(1, deps);

    await flow.refresh();

    expect(flow.phase.value).toBe("ready");
    expect(flow.screen.value.parcel?.id).toBe(1);
    expect(flow.screen.value.queue.rows.map((row) => row.item.id)).toEqual([1, 2]);
    expect(flow.screen.value.queue.counts).toEqual({ unconfirmed: 2, confirmed: 1, total: 3 });
    expect(flow.unconfirmedOnly.value).toBe(true);
  });

  it("saves trimmed tags and keeps the row editable after 1/1", async () => {
    const { deps, calls, currentItems } = setup([item(1, { quantity: 3 })]);
    const flow = useParcelTracks(1, deps);
    await flow.refresh();

    expect(await flow.setTracks(1, ["  SF-123  "])).toEqual({ ok: true });
    expect(calls).toEqual([{ itemId: 1, input: { trackNumbers: ["SF-123"] } }]);
    expect(currentItems()[0]!.trackNumbers).toEqual(["SF-123"]);
    expect(flow.screen.value.queue.rows[0]!.item.trackNumbers).toEqual(["SF-123"]);

    expect(await flow.setTracks(1, ["SF-123", "SF-124"])).toEqual({ ok: true });
    expect(calls.at(-1)).toEqual({
      itemId: 1,
      input: { trackNumbers: ["SF-123", "SF-124"] },
    });
    expect(flow.screen.value.queue.rows[0]!.action).toBe("input");
    expect(flow.errors[1]).toBeUndefined();
  });

  it("ignores blank input without writing or showing an error", async () => {
    const { deps, calls } = setup([item(1)]);
    const flow = useParcelTracks(1, deps);
    await flow.refresh();

    expect(await flow.setTracks(1, ["   "])).toEqual({ ok: true });
    expect(calls).toEqual([]);
    expect(flow.errors[1]).toBeUndefined();
  });

  it("blocks a repeated code inside the same item and keeps the attempted list", async () => {
    const { deps, calls } = setup([item(1, { quantity: 3, trackNumbers: [" A-1 ", "B-2"] })]);
    const flow = useParcelTracks(1, deps);
    await flow.refresh();

    expect(await flow.setTracks(1, ["A-1", "B-2", " a-1 "])).toEqual({
      ok: false,
      reason: "duplicate",
    });
    expect(calls).toEqual([]);
    expect(flow.errors[1]).toContain("уже есть");
    expect(flow.screen.value.queue.rows[0]!.item.trackNumbers).toEqual([" A-1 ", "B-2"]);
  });

  it("rolls an optimistic tag back and shows a row error when the save fails", async () => {
    const { deps, failNext } = setup([item(1)]);
    const flow = useParcelTracks(1, deps);
    await flow.refresh();
    failNext.value = true;

    expect(await flow.setTracks(1, ["A-1"])).toEqual({ ok: false, reason: "failed" });
    expect(flow.errors[1]).toContain("Не удалось сохранить");
    expect(flow.screen.value.queue.rows[0]!.item.trackNumbers).toEqual([]);
  });

  it("deletes a tag and clears the manual confirmation through the write seam", async () => {
    const { deps, calls } = setup([
      item(1, { trackNumbers: ["A-1", "B-2"], tracksCompletedAt: CREATED_AT }),
    ]);
    const flow = useParcelTracks(1, deps);
    await flow.refresh();

    await flow.setTracks(1, ["B-2"]);
    expect(calls.at(-1)).toEqual({ itemId: 1, input: { trackNumbers: ["B-2"] } });
    expect(flow.screen.value.queue.rows[0]!.item.tracksCompleted).toBe(false);

    await flow.toggleComplete(1);
    expect(calls.at(-1)?.input).toHaveProperty("tracksCompletedAt");
    expect(flow.screen.value.queue.counts.confirmed).toBe(1);
  });

  it("filters by customer and lists only customers present in the parcel", async () => {
    const { deps } = setup([
      item(1, { name: "Платье", customerId: 2 }),
      item(2, { name: "Сумка", customerId: 1 }),
      item(3, { name: "Очки", customerId: 2 }),
    ]);
    const flow = useParcelTracks(1, deps);
    await flow.refresh();

    expect(flow.customerOptions.value.map((customer) => customer.id)).toEqual([1, 2]);
    flow.customerFilter.value = 2;
    expect(flow.screen.value.queue.rows.map((row) => row.item.id)).toEqual([1, 3]);

    flow.customerFilter.value = null;
    expect(flow.screen.value.queue.rows.map((row) => row.item.id)).toEqual([1, 3, 2]);
  });

  it("filters by search and only reveals confirmed goods when the chip is off", async () => {
    const { deps } = setup([
      item(1, { name: "Платье", quantity: 2, trackNumbers: ["XYZ-1"], customerId: 2 }),
      item(2, { name: "Сумка", quantity: 2, trackNumbers: ["ABC-2"] }),
      item(3, { name: "Очки", trackNumbers: ["D"], tracksCompletedAt: CREATED_AT }),
    ]);
    const flow = useParcelTracks(1, deps);
    await flow.refresh();

    flow.query.value = "катя xyz";
    expect(flow.screen.value.queue.rows.map((row) => row.item.id)).toEqual([1]);

    flow.query.value = "";
    expect(flow.screen.value.queue.rows.map((row) => row.item.id)).toEqual([1, 2]);
    flow.unconfirmedOnly.value = false;
    expect(flow.screen.value.queue.rows.map((row) => row.item.id)).toEqual([1, 2, 3]);
  });
});
