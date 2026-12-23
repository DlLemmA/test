export type ParcelStatus = "draft" | "requested" | "shipped" | "received" | "done";

export type Customer = {
  id: number;
  name: string;
  autoPaid: boolean;
};

export type Item = {
  id: number;
  parcelId: number;
  name: string;
  customerId: number;
  quantity: number;
  priceCNY: number;
  priceBYN: number;
  trackNumbers: string[];
  weightsG: number[];
  /** Parallel to trackNumbers: true when that track is missing from the parcel. */
  lostTracks?: boolean[];
};

export type Payment = {
  paidItemIds: number[];
  shippingPaid: boolean;
};

export type Parcel = {
  id: number;
  status: ParcelStatus;
  createdAt: string;
  shippingRequestedAt?: string;
  shippedAt?: string;
  receivedAt?: string;
  completedAt?: string;
  orderCNY: number;
  orderBYN: number;
  expectedQty: number;
  /** One parcel weight value; the source says how it was obtained. */
  weightG?: number;
  weightSource?: "invoice" | "home";
  shippingCostBYN?: number;
  note: string;
  orderPhoto?: string;
  waybillPhoto?: string;
  inventoryPhotos?: string[];
};

export type Db = {
  customers: Customer[];
  parcels: Parcel[];
  items: Item[];
  payments: Record<string, Payment>;
};

export const TODAY = "2026-12-23";

const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "мая",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function pieces(n: number): string {
  return tracksCount(n);
}

export function tracksCount(n: number): string {
  return `${n} ${plural(n, "трек", "трека", "треков")}`;
}

export function itemsWord(n: number): string {
  return `${n} ${plural(n, "товар", "товара", "товаров")}`;
}

export function parcelsWord(n: number): string {
  return `${n} ${plural(n, "посылка", "посылки", "посылок")}`;
}

export const moneyFormat = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function money(n: number): string {
  return `${moneyFormat.format(Math.round(n * 100) / 100)} BYN`;
}

export function cny(n: number): string {
  return `${moneyFormat.format(Math.round(n * 100) / 100)} CNY`;
}

export function formatWeight(grams: number): string {
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(2).replace(".", ",")} кг`;
  }
  return `${grams} г`;
}

export function dateParts(iso: string): { day: string; month: string } {
  const [, m, d] = iso.split("-");
  return { day: String(Number(d)), month: MONTHS_SHORT[Number(m) - 1] ?? "" };
}

export function dateLong(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS_SHORT[Number(m) - 1]} ${y}`;
}

export type ParcelListDate = {
  iso: string;
  day: string;
  month: string;
  shipped: boolean;
  title: string;
};

/** The list follows the shipping date; unsent parcels fall back to creation. */
export function parcelListDate(parcel: { createdAt: string; shippedAt?: string }): ParcelListDate {
  const iso = parcel.shippedAt ?? parcel.createdAt;
  const parts = dateParts(iso);
  return {
    iso,
    day: parts.day,
    month: parts.month,
    shipped: Boolean(parcel.shippedAt),
    title: `${parcel.shippedAt ? "Отправлена" : "Создана"} ${dateLong(iso)}`,
  };
}

export function statusLabel(status: ParcelStatus): string {
  switch (status) {
    case "draft":
      return "Черновик";
    case "requested":
      return "Ждём накладную";
    case "shipped":
      return "Отправлена";
    case "received":
      return "Получена";
    case "done":
      return "Готова";
  }
}

export const parcelStatusLabel = statusLabel;

export const STATUS_FILTERS = [
  { id: "all", label: "Все" },
  { id: "draft", label: "Черновики" },
  { id: "requested", label: "Ждут накладную" },
  { id: "shipped", label: "Отправлены" },
  { id: "received", label: "Получены" },
  { id: "done", label: "Готовы" },
] as const;

export type StatusFilter = (typeof STATUS_FILTERS)[number]["id"];

export function paymentKey(parcelId: number, customerId: number): string {
  return `${parcelId}:${customerId}`;
}

export function createSeedDb(): Db {
  const customers: Customer[] = [
    { id: 1, name: "Я", autoPaid: true },
    { id: 2, name: "Катя", autoPaid: false },
    { id: 3, name: "Миша", autoPaid: false },
  ];

  const parcels: Parcel[] = [
    {
      id: 105,
      status: "requested",
      createdAt: "2026-12-22",
      shippingRequestedAt: "2026-12-22",
      orderCNY: 240,
      orderBYN: 31.2,
      expectedQty: 1,
      note: "Ботинки — запросили отправку, ждём накладную",
    },
    {
      id: 104,
      status: "draft",
      createdAt: "2026-12-22",
      orderCNY: 600,
      orderBYN: 78,
      expectedQty: 3,
      note: "Заказ с Taobao, доставка до склада",
    },
    {
      id: 103,
      status: "shipped",
      createdAt: "2026-12-20",
      shippingRequestedAt: "2026-12-20",
      shippedAt: "2026-12-21",
      orderCNY: 420,
      orderBYN: 54.6,
      expectedQty: 3,
      weightG: 1240,
      weightSource: "invoice",
      shippingCostBYN: 24.6,
      note: "Отправлена карго, трек у перевозчика",
    },
    {
      id: 102,
      status: "received",
      createdAt: "2026-12-18",
      shippingRequestedAt: "2026-12-18",
      shippedAt: "2026-12-19",
      receivedAt: "2026-12-22",
      orderCNY: 425,
      orderBYN: 55.25,
      expectedQty: 3,
      weightG: 860,
      weightSource: "invoice",
      shippingCostBYN: 17.4,
      note: "Коробка вскрыта, всё на месте",
    },
    {
      id: 101,
      status: "done",
      createdAt: "2026-12-12",
      shippingRequestedAt: "2026-12-12",
      shippedAt: "2026-12-13",
      receivedAt: "2026-12-18",
      completedAt: "2026-12-18",
      orderCNY: 300,
      orderBYN: 39,
      expectedQty: 15,
      weightG: 620,
      weightSource: "invoice",
      shippingCostBYN: 15,
      note: "",
    },
  ];

  const items: Item[] = [
    {
      id: 1009,
      parcelId: 105,
      name: "Ботинки зимние",
      customerId: 2,
      quantity: 1,
      priceCNY: 240,
      priceBYN: 31.2,
      trackNumbers: ["BT-512"],
      weightsG: [],
    },
    {
      id: 1001,
      parcelId: 104,
      name: "Куртка пуховая",
      customerId: 2,
      quantity: 1,
      priceCNY: 260,
      priceBYN: 33.8,
      trackNumbers: [],
      weightsG: [],
    },
    {
      id: 1002,
      parcelId: 104,
      name: "Термобельё",
      customerId: 3,
      quantity: 2,
      priceCNY: 170,
      priceBYN: 22.1,
      trackNumbers: [],
      weightsG: [],
    },
    {
      id: 1003,
      parcelId: 103,
      name: "Кроссовки New Balance 574",
      customerId: 2,
      quantity: 2,
      priceCNY: 150,
      priceBYN: 19.5,
      trackNumbers: ["NB-88421", "NB-88422"],
      weightsG: [],
    },
    {
      id: 1004,
      parcelId: 103,
      name: "Худи серое",
      customerId: 3,
      quantity: 1,
      priceCNY: 120,
      priceBYN: 15.6,
      trackNumbers: ["HD-55120"],
      weightsG: [],
    },
    {
      id: 1005,
      parcelId: 102,
      name: "Свитер вязаный",
      customerId: 2,
      quantity: 2,
      priceCNY: 160,
      priceBYN: 20.8,
      trackNumbers: ["SV-101", "SV-102"],
      weightsG: [],
    },
    {
      id: 1006,
      parcelId: 102,
      name: "Шапка",
      customerId: 1,
      quantity: 1,
      priceCNY: 105,
      priceBYN: 13.65,
      // Shared with the first sweater piece: weighing SV-101 splits across both goods.
      trackNumbers: ["SV-101"],
      weightsG: [],
    },
  ];

  // Done parcel 101 is deliberately rich: 15 line items, 14 for Катя and 10
  // units for Миша across the ledger. Weights sum to 560 g and prices to
  // 39 BYN, so the two delivery rates stay meaningful (15 BYN delivery).
  const doneItemDefs = [
    {
      id: 2001,
      name: "Джинсы прямые",
      customerId: 2,
      cny: 60,
      weight: 110,
      track: "DN-3001",
      paid: true,
    },
    {
      id: 2002,
      name: "Футболка белая",
      customerId: 2,
      cny: 25,
      weight: 40,
      track: "TS-3002",
      paid: true,
    },
    {
      id: 2003,
      name: "Худи оверсайз",
      customerId: 2,
      cny: 35,
      weight: 60,
      track: "HD-3003",
      paid: true,
    },
    {
      id: 2004,
      name: "Носки, 3 пары",
      customerId: 2,
      cny: 15,
      weight: 20,
      track: "NS-3004",
      paid: true,
    },
    {
      id: 2005,
      name: "Ремень кожаный",
      customerId: 2,
      cny: 20,
      weight: 40,
      track: "BL-3005",
      paid: false,
    },
    {
      id: 2006,
      name: "Шарф вязаный",
      customerId: 2,
      cny: 20,
      weight: 50,
      track: "SC-3006",
      paid: false,
    },
    {
      id: 2007,
      name: "Перчатки",
      customerId: 2,
      cny: 15,
      weight: 25,
      track: "GL-3007",
      paid: false,
    },
    { id: 2008, name: "Кепка", customerId: 2, cny: 20, weight: 25, track: "CP-3008", paid: false },
    {
      id: 2009,
      name: "Кофта на молнии",
      customerId: 3,
      cny: 20,
      weight: 70,
      track: "ZP-3009",
      paid: true,
    },
    { id: 2010, name: "Платок", customerId: 3, cny: 15, weight: 20, track: "PL-3010", paid: false },
    {
      id: 2011,
      name: "Брюки спортивные",
      customerId: 3,
      cny: 15,
      weight: 50,
      track: "TR-3011",
      paid: true,
    },
    { id: 2012, name: "Майка", customerId: 3, cny: 10, weight: 15, track: "MK-3012", paid: false },
    { id: 2013, name: "Шорты", customerId: 3, cny: 10, weight: 15, track: "SH-3013", paid: false },
    {
      id: 2014,
      name: "Свитшот",
      customerId: 3,
      cny: 10,
      weight: 10,
      track: "SW-3014",
      paid: false,
    },
    {
      id: 2015,
      name: "Шапка-бини",
      customerId: 3,
      cny: 10,
      weight: 10,
      track: "BN-3015",
      paid: false,
    },
  ];
  for (const def of doneItemDefs) {
    items.push({
      id: def.id,
      parcelId: 101,
      name: def.name,
      customerId: def.customerId,
      quantity: 1,
      priceCNY: def.cny,
      priceBYN: Number((def.cny * 0.13).toFixed(2)),
      trackNumbers: [def.track],
      weightsG: [def.weight],
    });
  }

  const payments: Record<string, Payment> = {
    "105:2": { paidItemIds: [], shippingPaid: false },
    "102:2": { paidItemIds: [], shippingPaid: false },
    "103:2": { paidItemIds: [], shippingPaid: false },
    "103:3": { paidItemIds: [], shippingPaid: false },
    "101:2": { paidItemIds: [2001, 2002, 2003, 2004], shippingPaid: true },
    "101:3": { paidItemIds: [2009, 2011], shippingPaid: false },
  };

  return { customers, parcels, items, payments };
}
