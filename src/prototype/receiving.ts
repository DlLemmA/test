import type { Customer, Item } from "./data";

/** Same normalization as the app: case, spaces, quotes and hyphens do not matter. */
export function normalizeTrack(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[\s'"]/g, "")
    .replace(/-/g, "");
}

export type TrackUnit = {
  key: string;
  item: Item;
  itemId: number;
  index: number;
  track: string;
  norm: string;
  weight: number | undefined;
  lost: boolean;
};

export type TrackItem = {
  /** Unit key (`itemId:index`) used by the per-good weight field. */
  key: string;
  item: Item;
  customerName: string;
  quantity: number;
};

export type TrackGroup = {
  norm: string;
  /** Canonical label from the first item that mentions this track. */
  track: string;
  units: TrackUnit[];
  /** Distinct goods that share this track, in parcel order. */
  items: TrackItem[];
  /** Sum of shares already saved for the units of this track. */
  weight: number | undefined;
  /** At least one unit with this track already carries a saved weight. */
  scanned: boolean;
  /** Every unit with this track is marked lost. */
  lost: boolean;
  /** Every unit is weighed or marked lost. */
  done: boolean;
};

/**
 * One group per distinct normalized track. A track shared by several goods is
 * a single weighing item: its weight is split across all matching units.
 */
export function parcelTrackGroups(
  items: readonly Item[],
  customers: readonly Customer[],
): TrackGroup[] {
  const groups = new Map<string, TrackGroup>();

  for (const item of items) {
    const customerName = customers.find((customer) => customer.id === item.customerId)?.name ?? "";
    item.trackNumbers.forEach((raw, index) => {
      const track = raw.trim();
      if (!track) return;
      const norm = normalizeTrack(track);
      let group = groups.get(norm);
      if (!group) {
        group = {
          norm,
          track,
          units: [],
          items: [],
          weight: undefined,
          scanned: false,
          lost: false,
          done: false,
        };
        groups.set(norm, group);
      }
      group.units.push({
        key: `${item.id}:${index}`,
        item,
        itemId: item.id,
        index,
        track,
        norm,
        weight: item.weightsG[index],
        lost: item.lostTracks?.[index] === true,
      });
      if (!group.items.some((entry) => entry.item.id === item.id)) {
        group.items.push({
          key: `${item.id}:${index}`,
          item,
          customerName,
          quantity: item.quantity,
        });
      }
    });
  }

  for (const group of groups.values()) {
    const saved = group.units
      .map((unit) => unit.weight)
      .filter((weight): weight is number => weight !== undefined);
    group.weight = saved.length
      ? saved.reduce<number>((sum, weight) => sum + weight, 0)
      : undefined;
    group.scanned = saved.length > 0;
    group.lost = group.units.every((unit) => unit.lost);
    group.done = group.units.every((unit) => unit.lost || unit.weight !== undefined);
  }

  return [...groups.values()];
}

/** Integer grams split evenly; the remainder goes to the first unit in parcel order. */
export function splitGrams(grams: number, count: number): number[] {
  if (count <= 0) return [];
  const even = Math.floor(grams / count);
  const remainder = grams - even * count;
  return Array.from({ length: count }, (_, index) => even + (index === 0 ? remainder : 0));
}
