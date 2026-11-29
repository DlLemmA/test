// ============================================
// detailFormDrafts — the one in-process coercion and validation seam for the
// four parcel forms. Views bind fields and move focus; the rules and the typed
// save inputs live here so a weight rule is fixed in one place.
// ============================================

import type { ParcelItemBatchCreateInput, ParcelUpdateInput } from "../domain";
import type { UnitValue } from "./ParcelPresentation";

export type DraftFailure = {
  ok: false;
  /** Invalid fields in DOM order; views decide how to mark and focus them. */
  fields: readonly string[];
  message: string;
};

export type DraftResult<T> = { ok: true; value: T } | DraftFailure;

/** Vue coerces v-model on number inputs once the user types; rules need text. */
export function draftText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

export type ParcelEditDraftRaw = {
  name: string;
  comment: string;
  boxWeightG: unknown;
  shippingCostBYN: unknown;
};

export function parcelEditDraft(raw: ParcelEditDraftRaw): DraftResult<ParcelUpdateInput> {
  const weight = draftText(raw.boxWeightG).trim();
  const cost = draftText(raw.shippingCostBYN).trim();
  if (weight !== "" && (!Number.isFinite(Number(weight)) || Number(weight) < 0)) {
    return { ok: false, fields: ["boxWeightG"], message: "Вес посылки — число от 0 граммов." };
  }
  if (cost !== "" && (!Number.isFinite(Number(cost)) || Number(cost) < 0)) {
    return {
      ok: false,
      fields: ["shippingCostBYN"],
      message: "Стоимость доставки — число от 0 BYN.",
    };
  }
  return {
    ok: true,
    value: {
      name: draftText(raw.name).trim() || null,
      comment: draftText(raw.comment).trim() || null,
      boxWeightG: weight === "" ? null : Number(weight),
      shippingCostBYN: cost === "" ? null : Number(cost),
    },
  };
}

export type ParcelShipDraftRaw = { boxWeightG: unknown; shippingCostBYN: unknown };
export type ParcelShipInput = { boxWeightG: number; shippingCostBYN: number };

export function parcelShipDraft(raw: ParcelShipDraftRaw): DraftResult<ParcelShipInput> {
  const weight = draftText(raw.boxWeightG).trim();
  const amount = draftText(raw.shippingCostBYN).trim();
  const fields: string[] = [];
  if (weight === "" || !Number.isFinite(Number(weight)) || Number(weight) <= 0) {
    fields.push("boxWeightG");
  }
  if (amount === "" || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    fields.push("shippingCostBYN");
  }
  if (fields.length > 0) {
    return {
      ok: false,
      fields,
      message: fields[0] === "boxWeightG" ? "Укажите вес посылки" : "Укажите сумму доставки",
    };
  }
  return { ok: true, value: { boxWeightG: Number(weight), shippingCostBYN: Number(amount) } };
}

export type ItemMainDraftRaw = {
  name: string;
  customerId: number;
  priceCNY: unknown;
  priceBYN: unknown;
  quantity: unknown;
  unit: UnitValue;
};

export function itemMainDraft(raw: ItemMainDraftRaw): DraftResult<ParcelItemBatchCreateInput> {
  const issues: string[] = [];
  if (!draftText(raw.name).trim()) issues.push("Укажите название товара");
  if (!raw.customerId) issues.push("Выберите заказчика");
  if (!(Number(raw.priceCNY) > 0)) issues.push("Укажите цену в CNY");
  if (!(Number(raw.priceBYN) > 0)) issues.push("Укажите цену в BYN");
  if (!(Number(raw.quantity) >= 1)) issues.push("Укажите количество от 1");
  if (issues.length > 0) {
    return { ok: false, fields: ["main"], message: `${issues.join(". ")}.` };
  }
  return {
    ok: true,
    value: {
      name: draftText(raw.name).trim(),
      customerId: Number(raw.customerId),
      priceCNY: Number(raw.priceCNY) || 0,
      priceBYN: Number(raw.priceBYN) || 0,
      quantity: Number(raw.quantity) || 1,
      unit: raw.unit,
    },
  };
}

export type ItemTracksDraftRaw = {
  canEditTracks: boolean;
  tracksCompleted: boolean;
  tracks: readonly string[];
};

export function itemTracksFailure(raw: ItemTracksDraftRaw): DraftFailure | null {
  if (!raw.canEditTracks || !raw.tracksCompleted) return null;
  const emptyIndex = raw.tracks.findIndex((track) => !track.trim());
  if (emptyIndex < 0) return null;
  return {
    ok: false,
    fields: [`track:${emptyIndex}`],
    message: `Заполните трек-номер ${emptyIndex + 1}.`,
  };
}

export type ItemWeightsDraftRaw = {
  canEditWeights: boolean;
  weights: Readonly<Record<string, string>>;
};

export function itemWeightsFailure(raw: ItemWeightsDraftRaw): DraftFailure | null {
  if (!raw.canEditWeights) return null;
  const bad = Object.entries(raw.weights).find(
    ([, value]) => value.trim() !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0),
  );
  if (!bad) return null;
  return {
    ok: false,
    fields: [`weight:${bad[0]}`],
    message: "Вес трека — число от 0 граммов.",
  };
}

/** Structurally the controller's ItemFormSaveInput, owned here without a back-import. */
export type ItemSaveInput = {
  itemId: number | null;
  fields: ParcelItemBatchCreateInput;
  trackNumbers?: string[];
  weightsG?: number[];
  tracksCompleted?: boolean;
};

export type ItemSaveDraftRaw = ItemMainDraftRaw &
  ItemTracksDraftRaw &
  ItemWeightsDraftRaw & {
    itemId: number | null;
    existingTracks: readonly string[];
  };

export function itemSaveDraft(raw: ItemSaveDraftRaw): DraftResult<ItemSaveInput> {
  const main = itemMainDraft(raw);
  if (!main.ok) return main;
  const tracks = itemTracksFailure(raw);
  if (tracks) return tracks;
  const weights = itemWeightsFailure(raw);
  if (weights) return weights;

  const input: ItemSaveInput = { itemId: raw.itemId, fields: main.value };
  const cleanTracks = raw.tracks.map((track) => track.trim()).filter(Boolean);
  if (raw.canEditTracks && (cleanTracks.length > 0 || raw.existingTracks.length > 0)) {
    input.trackNumbers = cleanTracks;
  }
  if (raw.canEditWeights && raw.itemId !== null) {
    input.weightsG = raw.existingTracks.map((track) => Number(raw.weights[track] ?? 0) || 0);
  }
  if (raw.canEditTracks && raw.itemId !== null) input.tracksCompleted = raw.tracksCompleted;
  return { ok: true, value: input };
}

export type BatchTotalsDraftRaw = { expected: unknown; cny: unknown; byn: unknown };
export type BatchTotalsInput = { expectedCount: number | null; totalCNY: number; totalBYN: number };

export function batchTotalsDraft(raw: BatchTotalsDraftRaw): DraftResult<BatchTotalsInput> {
  const expectedText = draftText(raw.expected).trim();
  const expected = expectedText === "" ? null : Number(raw.expected);
  const cnyText = draftText(raw.cny).trim();
  const bynText = draftText(raw.byn).trim();
  const fields: string[] = [];
  if (expected !== null && (!Number.isInteger(expected) || expected < 1)) fields.push("expected");
  if (cnyText === "" || !Number.isFinite(Number(raw.cny)) || Number(raw.cny) <= 0) {
    fields.push("cny");
  }
  if (bynText === "" || !Number.isFinite(Number(raw.byn)) || Number(raw.byn) <= 0) {
    fields.push("byn");
  }
  if (fields.length > 0) {
    return { ok: false, fields, message: "Проверьте выделенные поля" };
  }
  return {
    ok: true,
    value: { expectedCount: expected, totalCNY: Number(raw.cny), totalBYN: Number(raw.byn) },
  };
}

export type BatchUiItemDraftRaw = { name: string; priceCNY: unknown; quantity: unknown };
export type BatchUiItemInput = { name: string; priceCNY: number; quantity: number };

export function batchUiItemDraft(raw: BatchUiItemDraftRaw): DraftResult<BatchUiItemInput> {
  const price = Number(raw.priceCNY);
  const quantity = Number(raw.quantity);
  const fields: string[] = [];
  if (!raw.name.trim()) fields.push("name");
  if (draftText(raw.priceCNY).trim() === "" || !Number.isFinite(price) || price <= 0) {
    fields.push("priceCNY");
  }
  if (draftText(raw.quantity).trim() === "" || !Number.isInteger(quantity) || quantity < 1) {
    fields.push("quantity");
  }
  if (fields.length > 0) {
    return { ok: false, fields, message: "Проверьте выделенные поля" };
  }
  return { ok: true, value: { name: raw.name.trim(), priceCNY: price, quantity: quantity } };
}
