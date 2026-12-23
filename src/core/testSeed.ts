// ============================================
// DEV-only demo fixture for the sign-in "Войти в тестовом режиме" shortcut.
// Seeded once when test mode starts with an empty in-memory store so the app
// opens with a populated ledger instead of empty states. Production imports
// this module only through dead-code-eliminated DEV branches.
// ============================================

import type { DbSnapshot } from "./dbSchema";
import { getTestSnapshot, replaceTestStore } from "./testStore";

const CREATED = "2026-12-22T09:00:00.000Z";
const SHIPPED_CREATED = "2026-12-20T09:00:00.000Z";
const RECEIVED_CREATED = "2026-12-18T09:00:00.000Z";
const DONE_CREATED = "2026-12-12T09:00:00.000Z";

export function demoTestSnapshot(): DbSnapshot {
  // Done parcel 4 is deliberately rich: 15 line items (8 for Катя, 7 for Миша),
  // 13 units for Катя and 10 for Миша. Weights sum to 560 g and prices to
  // 300 CNY / 39 BYN; some items are paid individually, some are open.
  const doneExtraDefs = [
    {
      id: 18,
      name: "Футболка белая",
      customerId: 2,
      cny: 25,
      weight: 40,
      track: "TS-3002",
      paid: true,
    },
    {
      id: 19,
      name: "Худи оверсайз",
      customerId: 2,
      cny: 35,
      weight: 60,
      track: "HD-3003",
      paid: true,
    },
    {
      id: 20,
      name: "Носки, 3 пары",
      customerId: 2,
      cny: 15,
      weight: 20,
      track: "NS-3004",
      paid: true,
    },
    {
      id: 21,
      name: "Ремень кожаный",
      customerId: 2,
      cny: 20,
      weight: 40,
      track: "BL-3005",
      paid: false,
    },
    {
      id: 22,
      name: "Шарф вязаный",
      customerId: 2,
      cny: 20,
      weight: 50,
      track: "SC-3006",
      paid: false,
    },
    { id: 23, name: "Перчатки", customerId: 2, cny: 15, weight: 25, track: "GL-3007", paid: false },
    { id: 24, name: "Кепка", customerId: 2, cny: 20, weight: 25, track: "CP-3008", paid: false },
    { id: 25, name: "Платок", customerId: 3, cny: 15, weight: 20, track: "PL-3010", paid: false },
    {
      id: 26,
      name: "Брюки спортивные",
      customerId: 3,
      cny: 15,
      weight: 50,
      track: "TR-3011",
      paid: true,
    },
    { id: 27, name: "Майка", customerId: 3, cny: 10, weight: 15, track: "MK-3012", paid: false },
    { id: 28, name: "Шорты", customerId: 3, cny: 10, weight: 15, track: "SH-3013", paid: false },
    { id: 29, name: "Свитшот", customerId: 3, cny: 10, weight: 10, track: "SW-3014", paid: false },
    {
      id: 30,
      name: "Шапка-бини",
      customerId: 3,
      cny: 10,
      weight: 10,
      track: "BN-3015",
      paid: false,
    },
  ];
  const doneExtraItems = doneExtraDefs.map((def) => ({
    id: def.id,
    parcelId: 4,
    name: def.name,
    priceCNY: def.cny,
    priceBYN: Number((def.cny * 0.13).toFixed(2)),
    quantity: 1,
    unit: "pcs" as const,
    customerId: def.customerId,
    trackNumbers: JSON.stringify([def.track]),
    weightsG: JSON.stringify([def.weight]),
    status: "received" as const,
    tracksCompletedAt: "2026-12-12T10:00:00.000Z",
    createdAt: DONE_CREATED,
  }));
  const doneExtraPayments = doneExtraDefs.map((def) => ({
    parcelId: 4,
    customerId: def.customerId,
    itemId: def.id,
    type: "item" as const,
    paid: def.paid,
    paidAt: def.paid ? "2026-12-18T13:00:00.000Z" : undefined,
    createdAt: DONE_CREATED,
  }));
  return {
    customers: [
      { id: 1, name: "Я", autoPaid: true },
      { id: 2, name: "Катя", autoPaid: false },
      { id: 3, name: "Миша", autoPaid: false },
    ],
    parcels: [
      {
        id: 1,
        status: "draft",
        comment: "Заказ с Taobao, доставка до склада",
        createdAt: CREATED,
      },
      {
        id: 2,
        status: "shipped",
        comment: "Отправлена карго, трек у перевозчика",
        shippedAt: "2026-12-21T10:00:00.000Z",
        createdAt: SHIPPED_CREATED,
      },
      {
        id: 3,
        status: "received",
        comment: "Коробка вскрыта, всё на месте",
        shippedAt: "2026-12-19T10:00:00.000Z",
        receivedAt: "2026-12-22T11:00:00.000Z",
        boxWeightG: 860,
        shippingCostBYN: 17.4,
        createdAt: RECEIVED_CREATED,
      },
      {
        id: 4,
        status: "done",
        shippedAt: "2026-12-13T10:00:00.000Z",
        receivedAt: "2026-12-18T11:00:00.000Z",
        completedAt: "2026-12-18T12:00:00.000Z",
        boxWeightG: 620,
        shippingCostBYN: 15,
        createdAt: DONE_CREATED,
      },
    ],
    parcelItems: [
      {
        id: 10,
        parcelId: 1,
        name: "Куртка пуховая",
        priceCNY: 260,
        priceBYN: 33.8,
        quantity: 1,
        unit: "pcs",
        customerId: 2,
        trackNumbers: "[]",
        weightsG: "[]",
        status: "ordered",
        createdAt: CREATED,
      },
      {
        id: 11,
        parcelId: 1,
        name: "Термобельё",
        priceCNY: 170,
        priceBYN: 22.1,
        quantity: 2,
        unit: "pcs",
        customerId: 3,
        trackNumbers: "[]",
        weightsG: "[]",
        status: "ordered",
        createdAt: CREATED,
      },
      {
        id: 31,
        parcelId: 1,
        name: "Перчатки",
        priceCNY: 80,
        priceBYN: 10.4,
        quantity: 1,
        unit: "pcs",
        customerId: 3,
        trackNumbers: "[]",
        weightsG: "[]",
        status: "ordered",
        createdAt: CREATED,
      },
      {
        id: 12,
        parcelId: 2,
        name: "Кроссовки New Balance 574",
        priceCNY: 150,
        priceBYN: 19.5,
        quantity: 2,
        unit: "pcs",
        customerId: 2,
        trackNumbers: JSON.stringify(["NB-88421", "NB-88422"]),
        weightsG: "[]",
        status: "shipped",
        tracksCompletedAt: "2026-12-20T10:00:00.000Z",
        createdAt: SHIPPED_CREATED,
      },
      {
        id: 13,
        parcelId: 2,
        name: "Худи серое",
        priceCNY: 120,
        priceBYN: 15.6,
        quantity: 1,
        unit: "pcs",
        customerId: 3,
        trackNumbers: JSON.stringify(["HD-55120"]),
        weightsG: "[]",
        status: "shipped",
        tracksCompletedAt: "2026-12-20T10:00:00.000Z",
        createdAt: SHIPPED_CREATED,
      },
      {
        id: 14,
        parcelId: 3,
        name: "Свитер вязаный",
        priceCNY: 160,
        priceBYN: 20.8,
        quantity: 2,
        unit: "pcs",
        customerId: 2,
        trackNumbers: JSON.stringify(["SV-101", "SV-102"]),
        weightsG: "[]",
        status: "shipped",
        tracksCompletedAt: "2026-12-18T10:00:00.000Z",
        createdAt: RECEIVED_CREATED,
      },
      {
        id: 15,
        parcelId: 3,
        name: "Шапка",
        priceCNY: 105,
        priceBYN: 13.65,
        quantity: 1,
        unit: "pcs",
        customerId: 1,
        trackNumbers: JSON.stringify(["SH-77"]),
        weightsG: "[]",
        status: "shipped",
        tracksCompletedAt: "2026-12-18T10:00:00.000Z",
        createdAt: RECEIVED_CREATED,
      },
      {
        id: 16,
        parcelId: 4,
        name: "Джинсы прямые",
        priceCNY: 60,
        priceBYN: 7.8,
        quantity: 1,
        unit: "pcs",
        customerId: 2,
        trackNumbers: JSON.stringify(["DN-3001"]),
        weightsG: JSON.stringify([110]),
        status: "received",
        tracksCompletedAt: "2026-12-12T10:00:00.000Z",
        createdAt: DONE_CREATED,
      },
      {
        id: 17,
        parcelId: 4,
        name: "Носки, упаковка",
        priceCNY: 20,
        priceBYN: 2.6,
        quantity: 1,
        unit: "pcs",
        customerId: 3,
        trackNumbers: JSON.stringify(["NS-9021"]),
        weightsG: JSON.stringify([70]),
        status: "received",
        tracksCompletedAt: "2026-12-12T10:00:00.000Z",
        createdAt: DONE_CREATED,
      },
      ...doneExtraItems,
    ],
    payments: [
      // Draft parcel 1 — nothing paid yet.
      { parcelId: 1, customerId: 2, itemId: 10, type: "item", paid: false, createdAt: CREATED },
      { parcelId: 1, customerId: 3, itemId: 11, type: "item", paid: false, createdAt: CREATED },
      { parcelId: 1, customerId: 3, itemId: 31, type: "item", paid: false, createdAt: CREATED },
      // In transit parcel 2 — Миша paid for the hoodie, the rest is open.
      {
        parcelId: 2,
        customerId: 2,
        itemId: 12,
        type: "item",
        paid: false,
        createdAt: SHIPPED_CREATED,
      },
      {
        parcelId: 2,
        customerId: 3,
        itemId: 13,
        type: "item",
        paid: true,
        paidAt: "2026-12-21T10:00:00.000Z",
        createdAt: SHIPPED_CREATED,
      },
      // Received parcel 3 — awaiting weighing, payments open.
      {
        parcelId: 3,
        customerId: 2,
        itemId: 14,
        type: "item",
        paid: false,
        createdAt: RECEIVED_CREATED,
      },
      { parcelId: 3, customerId: 2, type: "shipping", paid: false, createdAt: RECEIVED_CREATED },
      // Done parcel 4 — Катя settled in full; Миша paid for goods, delivery open.
      {
        parcelId: 4,
        customerId: 2,
        itemId: 16,
        type: "item",
        paid: true,
        paidAt: "2026-12-18T13:00:00.000Z",
        createdAt: DONE_CREATED,
      },
      {
        parcelId: 4,
        customerId: 2,
        type: "shipping",
        paid: true,
        paidAt: "2026-12-18T13:00:00.000Z",
        createdAt: DONE_CREATED,
      },
      {
        parcelId: 4,
        customerId: 3,
        itemId: 17,
        type: "item",
        paid: true,
        paidAt: "2026-12-18T13:00:00.000Z",
        createdAt: DONE_CREATED,
      },
      { parcelId: 4, customerId: 3, type: "shipping", paid: false, createdAt: DONE_CREATED },
      ...doneExtraPayments,
    ],
  };
}

export function seedDemoTestStoreIfEmpty(): void {
  if (!import.meta.env.DEV) return;
  const current = getTestSnapshot();
  const empty =
    current.customers.length === 0 &&
    current.parcels.length === 0 &&
    current.parcelItems.length === 0 &&
    current.payments.length === 0;
  if (!empty) return;
  replaceTestStore(demoTestSnapshot());
}
