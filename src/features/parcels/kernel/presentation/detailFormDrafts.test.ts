import { describe, expect, it } from "vitest";
import {
  batchTotalsDraft,
  batchUiItemDraft,
  draftText,
  itemMainDraft,
  itemSaveDraft,
  itemTracksFailure,
  itemWeightsFailure,
  parcelEditDraft,
  parcelShipDraft,
} from "./detailFormDrafts";

describe("detailFormDrafts", () => {
  it("reads numeric v-model values as text", () => {
    expect(draftText(null)).toBe("");
    expect(draftText(undefined)).toBe("");
    expect(draftText(0)).toBe("0");
    expect(draftText(12.5)).toBe("12.5");
  });

  it("turns empty optional parcel fields into null and trims the rest", () => {
    const result = parcelEditDraft({
      name: "  Посылка  ",
      comment: "  Заметка  ",
      boxWeightG: "",
      shippingCostBYN: null,
    });
    expect(result).toEqual({
      ok: true,
      value: { name: "Посылка", comment: "Заметка", boxWeightG: null, shippingCostBYN: null },
    });
  });

  it("reports negative box weight and delivery cost with field-keyed messages", () => {
    expect(
      parcelEditDraft({ name: "", comment: "", boxWeightG: "-1", shippingCostBYN: "-2" }),
    ).toEqual({
      ok: false,
      fields: ["boxWeightG", "shippingCostBYN"],
      fieldErrors: {
        boxWeightG: "Вес посылки — число от 0 граммов.",
        shippingCostBYN: "Стоимость доставки — число от 0 BYN.",
      },
      message: "Вес посылки — число от 0 граммов.",
    });
  });

  it("rejects a fractional parcel weight that the domain schema rejects", () => {
    expect(
      parcelEditDraft({ name: "", comment: "", boxWeightG: "1.5", shippingCostBYN: "" }),
    ).toEqual({
      ok: false,
      fields: ["boxWeightG"],
      fieldErrors: { boxWeightG: "Вес посылки — целое число от 0 граммов." },
      message: "Вес посылки — целое число от 0 граммов.",
    });
  });

  it("reports a negative delivery cost on its own field", () => {
    expect(
      parcelEditDraft({ name: "", comment: "", boxWeightG: "", shippingCostBYN: "-2" }),
    ).toEqual({
      ok: false,
      fields: ["shippingCostBYN"],
      fieldErrors: { shippingCostBYN: "Стоимость доставки — число от 0 BYN." },
      message: "Стоимость доставки — число от 0 BYN.",
    });
  });

  it("requires positive weight and amount when shipping a parcel", () => {
    expect(parcelShipDraft({ boxWeightG: "", shippingCostBYN: "0" })).toEqual({
      ok: false,
      fields: ["boxWeightG", "shippingCostBYN"],
      fieldErrors: {
        boxWeightG: "Укажите вес посылки",
        shippingCostBYN: "Укажите сумму доставки",
      },
      message: "Укажите вес посылки",
    });
    expect(parcelShipDraft({ boxWeightG: 700, shippingCostBYN: 0 })).toEqual({
      ok: false,
      fields: ["shippingCostBYN"],
      fieldErrors: { shippingCostBYN: "Укажите сумму доставки" },
      message: "Укажите сумму доставки",
    });
    expect(parcelShipDraft({ boxWeightG: "700", shippingCostBYN: "12.5" })).toEqual({
      ok: true,
      value: { boxWeightG: 700, shippingCostBYN: 12.5 },
    });
  });

  it("aggregates item main-field issues in one message", () => {
    const result = itemMainDraft({
      name: " ",
      customerId: 0,
      priceCNY: "",
      priceBYN: 0,
      quantity: 0,
      unit: "pcs",
    });
    expect(result).toEqual({
      ok: false,
      fields: ["name", "customerId", "priceCNY", "priceBYN", "quantity"],
      fieldErrors: {
        name: "Укажите название товара",
        customerId: "Выберите заказчика",
        priceCNY: "Укажите цену в CNY",
        priceBYN: "Укажите цену в BYN",
        quantity: "Укажите количество от 1",
      },
      message:
        "Укажите название товара. Выберите заказчика. Укажите цену в CNY. Укажите цену в BYN. Укажите количество от 1.",
    });
  });

  it("rejects fractional quantity that the domain schema rejects", () => {
    expect(
      itemMainDraft({
        name: "Товар",
        customerId: 2,
        priceCNY: "10",
        priceBYN: "3",
        quantity: "1.5",
        unit: "pcs",
      }),
    ).toEqual({
      ok: false,
      fields: ["quantity"],
      fieldErrors: { quantity: "Укажите количество от 1" },
      message: "Укажите количество от 1.",
    });
  });

  it("builds typed item fields from valid main input", () => {
    expect(
      itemMainDraft({
        name: "  Товар ",
        customerId: 2,
        priceCNY: "10",
        priceBYN: "3",
        quantity: "2",
        unit: "packs",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Товар",
        customerId: 2,
        priceCNY: 10,
        priceBYN: 3,
        quantity: 2,
        unit: "packs",
      },
    });
  });

  it("only validates tracks when they can be edited and are marked complete", () => {
    const tracks = ["A1", "  "];
    expect(itemTracksFailure({ canEditTracks: true, tracksCompleted: false, tracks })).toBeNull();
    expect(itemTracksFailure({ canEditTracks: true, tracksCompleted: true, tracks })).toEqual({
      ok: false,
      fields: ["tracks.1"],
      fieldErrors: { "tracks.1": "Заполните трек-номер 2." },
      message: "Заполните трек-номер 2.",
    });
  });

  it("rejects a non-numeric track weight but accepts an empty one", () => {
    expect(itemWeightsFailure({ canEditWeights: true, weights: { A1: "", A2: "x" } })).toEqual({
      ok: false,
      fields: ["weights.A2"],
      fieldErrors: { "weights.A2": "Вес трека — число от 0 граммов." },
      message: "Вес трека — число от 0 граммов.",
    });
    expect(itemWeightsFailure({ canEditWeights: true, weights: { A1: "", A2: "120" } })).toBeNull();
  });

  it("sends track and weight facts only for the item's stage", () => {
    const fields = {
      name: "Товар",
      customerId: 2,
      priceCNY: 10,
      priceBYN: 3,
      quantity: 1,
      unit: "pcs" as const,
    };
    expect(
      itemSaveDraft({
        ...fields,
        itemId: null,
        canEditTracks: true,
        canEditWeights: true,
        tracksCompleted: true,
        tracks: ["A1"],
        weights: { A1: "120" },
        existingTracks: [],
      }),
    ).toEqual({ ok: true, value: { itemId: null, fields, trackNumbers: ["A1"] } });

    const saved = itemSaveDraft({
      ...fields,
      itemId: 10,
      canEditTracks: true,
      canEditWeights: true,
      tracksCompleted: true,
      tracks: ["A1", " A2 "],
      weights: { A1: "120", A2: "" },
      existingTracks: ["A1", "A2"],
    });
    expect(saved).toEqual({
      ok: true,
      value: {
        itemId: 10,
        fields,
        trackNumbers: ["A1", "A2"],
        weightsG: [120, 0],
        tracksCompleted: true,
      },
    });
  });

  it("validates batch totals and UI item rows with the same coercion", () => {
    expect(batchTotalsDraft({ expected: "2", cny: "100", byn: "30" })).toEqual({
      ok: true,
      value: { expectedCount: 2, totalCNY: 100, totalBYN: 30 },
    });
    expect(batchTotalsDraft({ expected: "1.5", cny: "", byn: "0" })).toEqual({
      ok: false,
      fields: ["expected", "cny", "byn"],
      fieldErrors: {
        expected: "Укажите количество товаров целым числом от 1",
        cny: "Укажите сумму заказа в CNY",
        byn: "Укажите сумму заказа в BYN",
      },
      message: "Проверьте выделенные поля",
    });
    expect(batchUiItemDraft({ name: " Товар ", priceCNY: "10", quantity: "2" })).toEqual({
      ok: true,
      value: { name: "Товар", priceCNY: 10, quantity: 2 },
    });
    expect(batchUiItemDraft({ name: "", priceCNY: "0", quantity: "1.5" })).toEqual({
      ok: false,
      fields: ["name", "priceCNY", "quantity"],
      fieldErrors: {
        name: "Укажите название товара",
        priceCNY: "Укажите цену в CNY",
        quantity: "Укажите количество от 1",
      },
      message: "Проверьте выделенные поля",
    });
  });
});
