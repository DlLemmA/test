// ============================================
// detailFormDrafts — raw-input coercion and validation for the parcel forms.
// Rules live in Zod schemas; this module turns bound field values into the
// typed inputs the domain accepts and exposes field-keyed errors for views.
// ============================================

import { z } from "zod";
import {
  draftText,
  nullableNumberFormField,
  nullableTextFormField,
  numberFormField,
  parseForm,
  textFormField,
  type FormFailure,
  type FormResult,
} from "@/core/validation";
import {
  parcelBoxWeightSchema,
  parcelCommentSchema,
  parcelItemCustomerIdSchema,
  parcelItemNameSchema,
  parcelItemPriceBYNSchema,
  parcelItemPriceCNYSchema,
  parcelItemQuantitySchema,
  parcelItemUnitSchema,
  parcelNameSchema,
  parcelShippingCostSchema,
  type ParcelItemBatchCreateInput,
  type ParcelUpdateInput,
} from "../domain";
import type { UnitValue } from "./ParcelPresentation";

export { draftText };

export type DraftFailure = FormFailure;
export type DraftResult<T> = FormResult<T>;

const parcelEditDraftSchema = z.object({
  name: nullableTextFormField(parcelNameSchema),
  comment: nullableTextFormField(parcelCommentSchema),
  boxWeightG: nullableNumberFormField(parcelBoxWeightSchema),
  shippingCostBYN: nullableNumberFormField(parcelShippingCostSchema),
});

export type ParcelEditDraftRaw = {
  name: string;
  comment: string;
  boxWeightG: unknown;
  shippingCostBYN: unknown;
};

export function parcelEditDraft(raw: ParcelEditDraftRaw): DraftResult<ParcelUpdateInput> {
  return parseForm(parcelEditDraftSchema, raw);
}

const parcelShipDraftSchema = z.object({
  boxWeightG: numberFormField(
    z
      .number({ error: "Укажите вес посылки" })
      .int("Укажите вес посылки")
      .min(1, "Укажите вес посылки"),
  ),
  shippingCostBYN: numberFormField(
    z.number({ error: "Укажите сумму доставки" }).positive("Укажите сумму доставки"),
  ),
});

export type ParcelShipDraftRaw = { boxWeightG: unknown; shippingCostBYN: unknown };
export type ParcelShipInput = { boxWeightG: number; shippingCostBYN: number };

export function parcelShipDraft(raw: ParcelShipDraftRaw): DraftResult<ParcelShipInput> {
  return parseForm(parcelShipDraftSchema, raw);
}

const parcelItemFormPriceCNYSchema = parcelItemPriceCNYSchema.positive("Укажите цену в CNY");
const parcelItemFormPriceBYNSchema = parcelItemPriceBYNSchema.positive("Укажите цену в BYN");

const itemMainDraftSchema = z.object({
  name: textFormField(parcelItemNameSchema),
  customerId: numberFormField(parcelItemCustomerIdSchema),
  priceCNY: numberFormField(parcelItemFormPriceCNYSchema),
  priceBYN: numberFormField(parcelItemFormPriceBYNSchema),
  quantity: numberFormField(parcelItemQuantitySchema),
  unit: parcelItemUnitSchema,
});

export type ItemMainDraftRaw = {
  name: string;
  customerId: number;
  priceCNY: unknown;
  priceBYN: unknown;
  quantity: unknown;
  unit: UnitValue;
};

export function itemMainDraft(raw: ItemMainDraftRaw): DraftResult<ParcelItemBatchCreateInput> {
  const result = parseForm(itemMainDraftSchema, raw);
  if (result.ok) return result;
  return {
    ...result,
    message: `${Object.values(result.fieldErrors).join(". ")}.`,
  };
}

const itemTracksDraftSchema = z
  .object({
    canEditTracks: z.boolean(),
    tracksCompleted: z.boolean(),
    tracks: z.array(z.string()),
  })
  .superRefine((raw, ctx) => {
    if (!raw.canEditTracks || !raw.tracksCompleted) return;
    const emptyIndex = raw.tracks.findIndex((track) => !track.trim());
    if (emptyIndex < 0) return;
    ctx.addIssue({
      code: "custom",
      path: ["tracks", emptyIndex],
      message: `Заполните трек-номер ${emptyIndex + 1}.`,
    });
  });

export type ItemTracksDraftRaw = {
  canEditTracks: boolean;
  tracksCompleted: boolean;
  tracks: readonly string[];
};

export function itemTracksFailure(raw: ItemTracksDraftRaw): DraftFailure | null {
  const result = parseForm(itemTracksDraftSchema, raw);
  return result.ok ? null : result;
}

const itemWeightValueSchema = z
  .number({ error: "Вес трека — число от 0 граммов." })
  .min(0, "Вес трека — число от 0 граммов.");

const itemWeightsDraftSchema = z
  .object({
    canEditWeights: z.boolean(),
    weights: z.record(z.string(), z.unknown()),
  })
  .superRefine((raw, ctx) => {
    if (!raw.canEditWeights) return;
    for (const [track, value] of Object.entries(raw.weights)) {
      const parsed = nullableNumberFormField(itemWeightValueSchema).safeParse(value);
      if (!parsed.success) {
        ctx.addIssue({
          code: "custom",
          path: ["weights", track],
          message: parsed.error.issues[0]?.message ?? "Вес трека — число от 0 граммов.",
        });
      }
    }
  });

export type ItemWeightsDraftRaw = {
  canEditWeights: boolean;
  weights: Readonly<Record<string, string>>;
};

export function itemWeightsFailure(raw: ItemWeightsDraftRaw): DraftFailure | null {
  const result = parseForm(itemWeightsDraftSchema, raw);
  return result.ok ? null : result;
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

const batchTotalsSchema = z
  .object({
    expected: nullableNumberFormField(
      z
        .number({ error: "Укажите количество товаров целым числом от 1" })
        .int("Укажите количество товаров целым числом от 1")
        .min(1, "Укажите количество товаров целым числом от 1"),
    ),
    cny: numberFormField(
      z.number({ error: "Укажите сумму заказа в CNY" }).positive("Укажите сумму заказа в CNY"),
    ),
    byn: numberFormField(
      z.number({ error: "Укажите сумму заказа в BYN" }).positive("Укажите сумму заказа в BYN"),
    ),
  })
  .transform((value) => ({
    expectedCount: value.expected,
    totalCNY: value.cny,
    totalBYN: value.byn,
  }));

export type BatchTotalsDraftRaw = { expected: unknown; cny: unknown; byn: unknown };
export type BatchTotalsInput = { expectedCount: number | null; totalCNY: number; totalBYN: number };

export function batchTotalsDraft(raw: BatchTotalsDraftRaw): DraftResult<BatchTotalsInput> {
  const result = parseForm(batchTotalsSchema, raw);
  if (result.ok) return result;
  return { ...result, message: "Проверьте выделенные поля" };
}

const batchUiItemSchema = z.object({
  name: textFormField(parcelItemNameSchema),
  priceCNY: numberFormField(parcelItemFormPriceCNYSchema),
  quantity: numberFormField(parcelItemQuantitySchema),
});

export type BatchUiItemDraftRaw = { name: string; priceCNY: unknown; quantity: unknown };
export type BatchUiItemInput = { name: string; priceCNY: number; quantity: number };

export function batchUiItemDraft(raw: BatchUiItemDraftRaw): DraftResult<BatchUiItemInput> {
  const result = parseForm(batchUiItemSchema, raw);
  if (result.ok) return result;
  return { ...result, message: "Проверьте выделенные поля" };
}
