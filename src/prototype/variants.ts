import { computed } from "vue";
import { currentScreen, nav, type Screen } from "./store";
import { setVariantValue, ui, type Variant, type VariantKey } from "./ui";

export type VariantInfo = {
  label: string;
  names: Record<Variant, string>;
  hints: Record<Variant, string>;
};

export const VARIANT_INFO: Record<VariantKey, VariantInfo> = {
  detail: {
    label: "Деталь посылки",
    names: { A: "Компактная сводка", B: "Реестр оплат", C: "Панель и вкладки" },
    hints: {
      A: "Компактный верх, заметка/документы, оплаты и товары группами",
      B: "Оплаты по заказчикам сверху, товары общим списком с фильтром",
      C: "Рабочая панель и вкладки: оплаты, расчёт, история",
    },
  },
  wizard: {
    label: "Новая партия",
    names: { A: "Шаги", B: "Одной формой", C: "Лист" },
    hints: {
      A: "Полноэкранный мастер с прогресс-барами",
      B: "Один длинный экран с липким итогом",
      C: "Bottom-sheet с вкладками шагов",
    },
  },
  tracks: {
    label: "Треки",
    names: { A: "По одному", B: "Списком", C: "По товарам" },
    hints: {
      A: "Поля по каждому треку и вставка из буфера",
      B: "Один textarea: строки = треки, раскладка по товарам",
      C: "Карточки товаров с полями «Трек-номер 1…N»",
    },
  },
  process: {
    label: "Взвешивание",
    names: { A: "Билет", B: "Пакетно", C: "Камера и вес" },
    hints: {
      A: "Один трек за раз, крупное поле веса",
      B: "Все треки на одном экране, сохранить одной кнопкой",
      C: "Камера-сканер сверху и крупная шкала веса",
    },
  },
  customer: {
    label: "Заказчик",
    names: { A: "Выписка", B: "Таблица", C: "Долг и посылки" },
    hints: {
      A: "Карточка баланса и раскрывающиеся посылки",
      B: "Плоская финансовая таблица без карточек",
      C: "Отдельные вкладки долга и истории посылок",
    },
  },
};

export const VARIANT_ORDER: Variant[] = ["A", "B", "C"];

export function variantKeyFor(screen: Screen, addOpen: boolean): VariantKey | null {
  if (addOpen) return "wizard";
  switch (screen.kind) {
    case "parcel":
      return "detail";
    case "tracks":
      return "tracks";
    case "process":
      return "process";
    case "customer":
      return "customer";
    default:
      return null;
  }
}

export const activeVariantKey = computed<VariantKey | null>(() =>
  variantKeyFor(currentScreen.value, nav.addOpen),
);

export const activeVariant = computed<Variant>(() => {
  const key = activeVariantKey.value;
  return key ? ui.variants[key] : "A";
});

export function setActiveVariant(value: Variant): void {
  const key = activeVariantKey.value;
  if (!key) return;
  setVariantValue(key, value);
  nav.direction = "fade";
}

export function cycleVariant(delta: number): void {
  const key = activeVariantKey.value;
  if (!key) return;
  const index = VARIANT_ORDER.indexOf(ui.variants[key]);
  const next = VARIANT_ORDER[(index + delta + VARIANT_ORDER.length) % VARIANT_ORDER.length] ?? "A";
  setActiveVariant(next);
}
