import { z } from "zod";
import type { ParcelItemRow, ParcelStatus, ParcelItemStatus } from "@/core/dbSchema";

export const DUPLICATE_TRACK_MESSAGE = "Этот трек-номер уже есть у этого товара";

export const parcelItemNameSchema = z
  .string({ error: "Укажите название товара" })
  .trim()
  .min(1, "Укажите название товара")
  .max(200, "Название слишком длинное");

export const parcelItemPriceCNYSchema = z
  .number({ error: "Укажите цену в CNY" })
  .min(0, "Укажите цену в CNY");

export const parcelItemPriceBYNSchema = z
  .number({ error: "Укажите цену в BYN" })
  .min(0, "Укажите цену в BYN");

export const parcelItemQuantitySchema = z
  .number({ error: "Укажите количество от 1" })
  .int("Укажите количество от 1")
  .min(1, "Укажите количество от 1");

export const parcelItemUnitSchema = z.enum(["pcs", "packs", "pairs"], {
  error: "Выберите единицу",
});

export const parcelItemCustomerIdSchema = z
  .number({ error: "Выберите заказчика" })
  .int("Выберите заказчика")
  .positive("Выберите заказчика");

export const parcelItemParcelIdSchema = z
  .number({ error: "Посылка не выбрана" })
  .int("Посылка не выбрана")
  .positive("Посылка не выбрана");

export const parcelItemTrackNumbersSchema = z
  .array(z.string({ error: "Трек-номер должен быть строкой" }).trim())
  .superRefine((tracks, ctx) => {
    const seen = new Set<string>();
    for (const code of tracks) {
      const key = code.toLocaleLowerCase("ru-RU");
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", message: DUPLICATE_TRACK_MESSAGE });
        return;
      }
      seen.add(key);
    }
  });

export const parcelItemWeightsSchema = z.array(
  z.number({ error: "Вес должен быть числом" }).min(0, "Вес не может быть отрицательным"),
);

export const parcelItemLostTracksSchema = z.array(z.boolean());

export const ParcelItemCreateSchema = z.object({
  parcelId: parcelItemParcelIdSchema,
  name: parcelItemNameSchema,
  priceCNY: parcelItemPriceCNYSchema,
  priceBYN: parcelItemPriceBYNSchema,
  quantity: parcelItemQuantitySchema,
  unit: parcelItemUnitSchema,
  customerId: parcelItemCustomerIdSchema,
});

/** The batch wizard creates its parcel and items together, so no parcel id yet. */
export const ParcelItemBatchCreateSchema = ParcelItemCreateSchema.omit({ parcelId: true });
export type ParcelItemBatchCreateInput = z.infer<typeof ParcelItemBatchCreateSchema>;

export const ParcelItemUpdateSchema = z.object({
  parcelId: parcelItemParcelIdSchema.optional(),
  name: parcelItemNameSchema.optional(),
  priceCNY: parcelItemPriceCNYSchema.optional(),
  priceBYN: parcelItemPriceBYNSchema.optional(),
  quantity: parcelItemQuantitySchema.optional(),
  unit: parcelItemUnitSchema.optional(),
  customerId: parcelItemCustomerIdSchema.optional(),
  trackNumbers: parcelItemTrackNumbersSchema.optional(),
  weightsG: parcelItemWeightsSchema.optional(),
  lostTracks: parcelItemLostTracksSchema.optional(),
  status: z
    .enum(["ordered", "shipped", "received", "lost"], { error: "Неверный статус" })
    .optional(),
  tracksCompletedAt: z.string().optional(),
});

export type ParcelItemCreateInput = z.infer<typeof ParcelItemCreateSchema>;
export type ParcelItemUpdateInput = z.infer<typeof ParcelItemUpdateSchema>;

export class ParcelItem {
  readonly id: number;
  readonly parcelId: number;
  readonly name: string;
  // priceCNY/priceBYN are the total for the whole line (quantity included),
  // not the price of a single unit.
  readonly priceCNY: number;
  readonly priceBYN: number;
  readonly quantity: number;
  readonly unit: "pcs" | "packs" | "pairs";
  readonly customerId: number;
  readonly trackNumbers: string[];
  readonly weightsG: number[];
  /** Parallel to trackNumbers: a lost track is absent from the parcel. */
  readonly lostTracks: boolean[];
  readonly status: ParcelItemStatus;
  readonly tracksCompletedAt?: string; // when all tracks filled (timestamp)
  readonly createdAt: string;

  private constructor(data: {
    id: number;
    parcelId: number;
    name: string;
    priceCNY: number;
    priceBYN: number;
    quantity: number;
    unit: "pcs" | "packs" | "pairs";
    customerId: number;
    trackNumbers: string[];
    weightsG: number[];
    lostTracks: boolean[];
    status: ParcelItemStatus;
    tracksCompletedAt?: string;
    createdAt: string;
  }) {
    this.id = data.id;
    this.parcelId = data.parcelId;
    this.name = data.name;
    this.priceCNY = data.priceCNY;
    this.priceBYN = data.priceBYN;
    this.quantity = data.quantity;
    this.unit = data.unit;
    this.customerId = data.customerId;
    this.trackNumbers = data.trackNumbers;
    this.weightsG = data.weightsG;
    this.lostTracks = data.lostTracks;
    this.status = data.status;
    this.tracksCompletedAt = data.tracksCompletedAt;
    this.createdAt = data.createdAt;
  }

  static create(input: ParcelItemCreateInput): ParcelItem {
    return new ParcelItem({
      id: 0,
      trackNumbers: [],
      weightsG: [],
      lostTracks: [],
      status: "ordered",
      ...input,
      createdAt: new Date().toISOString(),
    });
  }

  static fromPersistence(row: ParcelItemRow): ParcelItem {
    if (!row.id) throw new Error("ParcelItem must have ID from persistence");
    return new ParcelItem({
      id: row.id,
      parcelId: row.parcelId,
      name: row.name,
      priceCNY: row.priceCNY,
      priceBYN: row.priceBYN,
      quantity: row.quantity,
      unit: row.unit,
      customerId: row.customerId,
      trackNumbers: JSON.parse(row.trackNumbers || "[]"),
      weightsG: JSON.parse(row.weightsG || "[]"),
      lostTracks: JSON.parse(row.lostTracks || "[]"),
      status: row.status,
      tracksCompletedAt: row.tracksCompletedAt,
      createdAt: row.createdAt,
    });
  }

  toPersistence(): Omit<ParcelItemRow, "id"> {
    return {
      parcelId: this.parcelId,
      name: this.name,
      priceCNY: this.priceCNY,
      priceBYN: this.priceBYN,
      quantity: this.quantity,
      unit: this.unit,
      customerId: this.customerId,
      trackNumbers: JSON.stringify(this.trackNumbers),
      weightsG: JSON.stringify(this.weightsG),
      lostTracks: JSON.stringify(this.lostTracks),
      status: this.status,
      tracksCompletedAt: this.tracksCompletedAt,
      createdAt: this.createdAt,
    };
  }

  update(input: ParcelItemUpdateInput): ParcelItem {
    return new ParcelItem({
      id: this.id,
      parcelId: input.parcelId ?? this.parcelId,
      name: input.name ?? this.name,
      priceCNY: input.priceCNY ?? this.priceCNY,
      priceBYN: input.priceBYN ?? this.priceBYN,
      quantity: input.quantity ?? this.quantity,
      unit: input.unit ?? this.unit,
      customerId: input.customerId ?? this.customerId,
      trackNumbers: input.trackNumbers ?? this.trackNumbers,
      weightsG: input.weightsG ?? this.weightsG,
      lostTracks: input.lostTracks ?? this.lostTracks,
      tracksCompletedAt: input.trackNumbers
        ? undefined
        : "tracksCompletedAt" in input
          ? input.tracksCompletedAt
          : this.tracksCompletedAt,
      status: input.status ?? this.status,
      createdAt: this.createdAt,
    });
  }

  // Domain behavior
  get tracksCompleted(): boolean {
    return this.tracksCompletedAt !== undefined;
  }

  get totalPriceBYN(): number {
    return this.priceBYN;
  }

  get totalPriceCNY(): number {
    return this.priceCNY;
  }

  // Derived status based on parcel status and own data
  static deriveStatus(
    parcelStatus: ParcelStatus,
    item: Pick<ParcelItem, "trackNumbers" | "weightsG" | "status">,
  ): ParcelItemStatus {
    if (item.status === "lost") return "lost";
    if (parcelStatus === "received") return "received";
    if (parcelStatus === "shipped" || item.trackNumbers.length > 0) return "shipped";
    return "ordered";
  }
}

/** A lost track is absent from the parcel; legacy whole-item loss is kept. */
export function isTrackLost(item: Pick<ParcelItem, "status" | "lostTracks">, idx: number): boolean {
  return item.status === "lost" || item.lostTracks[idx] === true;
}
