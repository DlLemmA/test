// Pure presentation model for the tracks page: one flat queue plus the counts
// behind the filter chip. Confirmation is authoritative; track facts only say
// whether the confirmation checkbox may be offered.
import type { Customer } from "@/features/customers/kernel/domain";
import { itemTrackState, type ParcelItem } from "@/features/parcels/kernel/domain";

export type TrackAction = "input" | "confirm";

export interface TrackQueueRow {
  item: ParcelItem;
  customerId: number;
  customerName: string;
  confirmed: boolean;
  /** Whether the "Треки заполнены" checkbox should be rendered. */
  showConfirm: boolean;
  /** Confirmed rows only carry the checkbox; all other rows keep the input. */
  action: TrackAction;
  searchText: string;
}

export interface TrackQueueView {
  rows: TrackQueueRow[];
  counts: { unconfirmed: number; confirmed: number; total: number };
  result: {
    visible: number;
    total: number;
    queryLength: number;
  };
}

/** A repeated code in the same item is the one that breaks weight rows. */
export function duplicateTrack(item: ParcelItem, candidate: string): boolean {
  const code = candidate.trim();
  if (!code) return false;
  return item.trackNumbers.some((track) => track.trim() === code);
}

export function findTrackSection(
  items: readonly ParcelItem[],
  customers: readonly Customer[],
  query = "",
  unconfirmedOnly = true,
  customerId: number | null = null,
): TrackQueueView {
  const tokens = query.trim().toLocaleLowerCase("ru-RU").split(/\s+/).filter(Boolean);
  const customerMap = new Map(customers.map((customer) => [customer.id, customer]));

  // Keep each customer's goods together in first-appearance order, matching
  // the customer groups on the parcel dashboard.
  const grouped = new Map<number, ParcelItem[]>();
  for (const item of items) {
    const groupItems = grouped.get(item.customerId) ?? [];
    groupItems.push(item);
    grouped.set(item.customerId, groupItems);
  }

  const rows: TrackQueueRow[] = [];
  for (const groupItems of grouped.values()) {
    for (const item of groupItems) {
      const customer = customerMap.get(item.customerId);
      const customerName = customer?.name || "Без заказчика";
      const searchText = [
        item.name,
        customerName,
        customer?.autoPaid ? "автооплата я" : "",
        ...item.trackNumbers,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("ru-RU");
      const hasTracks = itemTrackState(item).filled > 0;
      // A stale flag on a row with no codes is not a confirmation: the row goes
      // back to the input queue until the user has something to confirm.
      const confirmed = item.tracksCompleted && hasTracks;
      rows.push({
        item,
        customerId: item.customerId,
        customerName,
        confirmed,
        showConfirm: confirmed || hasTracks,
        action: confirmed ? "confirm" : "input",
        searchText,
      });
    }
  }

  const visibleRows = rows.filter(
    (row) =>
      tokens.every((token) => row.searchText.includes(token)) &&
      (!unconfirmedOnly || !row.confirmed) &&
      (customerId === null || row.customerId === customerId),
  );
  const confirmed = rows.filter((row) => row.confirmed).length;

  return {
    rows: visibleRows,
    counts: { unconfirmed: rows.length - confirmed, confirmed, total: rows.length },
    result: { visible: visibleRows.length, total: items.length, queryLength: tokens.length },
  };
}
