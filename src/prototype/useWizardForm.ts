/* oxlint-disable unicorn/consistent-function-scoping */
import { computed, reactive, ref } from "vue";
import { money, type Customer } from "./data";
import {
  addWizardItem,
  customerById,
  db,
  removeWizardItem,
  round2,
  saveWizard,
  showToast,
  wizard,
} from "./store";

export function useWizardForm() {
  const errors = reactive<Record<string, string>>({});
  const batchError = ref("");
  const itemsError = ref("");
  const formError = ref("");
  const saving = ref(false);
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  const customers = computed<Customer[]>(() => db.customers);
  const customer = computed(() => customerById(wizard.customerId));

  const orderCNY = computed(() => Number(wizard.orderCNY.replace(",", ".")));
  const orderBYN = computed(() => Number(wizard.orderBYN.replace(",", ".")));
  const expectedQty = computed(() => Number(wizard.expectedQty));
  const rate = computed(() =>
    Number.isFinite(orderCNY.value) && Number.isFinite(orderBYN.value) && orderCNY.value > 0
      ? orderBYN.value / orderCNY.value
      : 0,
  );

  const totalQty = computed(() => wizard.items.reduce((sum, item) => sum + item.quantity, 0));
  const goodsCNY = computed(() =>
    round2(wizard.items.reduce((sum, item) => sum + item.priceCNY * item.quantity, 0)),
  );
  const goodsBYN = computed(() => round2(goodsCNY.value * rate.value));
  const mismatch = computed(
    () =>
      Number.isFinite(expectedQty.value) &&
      expectedQty.value > 0 &&
      totalQty.value !== expectedQty.value,
  );
  const differenceBYN = computed(() =>
    round2(
      (Number.isFinite(orderBYN.value) ? orderBYN.value : 0) - goodsBYN.value,
    ),
  );

  const dirty = computed(
    () =>
      wizard.items.length > 0 ||
      wizard.batchText.trim().length > 0 ||
      wizard.orderCNY.trim().length > 0 ||
      wizard.orderBYN.trim().length > 0 ||
      wizard.expectedQty.trim().length > 0,
  );

  function clearError(key: string): void {
    if (errors[key]) errors[key] = "";
    formError.value = "";
  }

  function validateStep1(): boolean {
    let firstId: string | null = null;
    if (!Number.isFinite(orderCNY.value) || orderCNY.value <= 0) {
      errors.cny = "Укажите сумму в CNY больше нуля";
      firstId = firstId ?? "wizCny";
    }
    if (!Number.isFinite(orderBYN.value) || orderBYN.value <= 0) {
      errors.byn = "Укажите сумму в BYN больше нуля";
      firstId = firstId ?? "wizByn";
    }
    const qtyText = wizard.expectedQty.trim();
    if (!/^\d+$/.test(qtyText) || Number(qtyText) <= 0) {
      errors.qty = "Укажите целое число товаров";
      firstId = firstId ?? "wizQty";
    }
    if (firstId) {
      document.getElementById(firstId)?.focus();
      return false;
    }
    formError.value = "";
    return true;
  }

  function parseBatch(): Array<{ name: string; priceCNY: number; quantity: number }> {
    const lines = wizard.batchText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) {
      batchError.value = "Вставьте хотя бы одну строку товара";
      return [];
    }
    const parsed: Array<{ name: string; priceCNY: number; quantity: number }> = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? "";
      const parts = line.split(/[;\t]/).map((part) => part.trim());
      if (parts.length < 3) {
        batchError.value = `Строка ${i + 1}: нужен формат «Название; цена; количество»`;
        return [];
      }
      const name = parts[0] ?? "";
      const price = Number((parts[1] ?? "").replace(",", "."));
      const quantity = Number(parts[2] ?? "");
      if (!name) {
        batchError.value = `Строка ${i + 1}: укажите название товара`;
        return [];
      }
      if (!Number.isFinite(price) || price <= 0) {
        batchError.value = `Строка ${i + 1}: цена должна быть больше нуля`;
        return [];
      }
      if (!Number.isInteger(quantity) || quantity <= 0) {
        batchError.value = `Строка ${i + 1}: количество должно быть целым числом`;
        return [];
      }
      parsed.push({ name, priceCNY: round2(price), quantity });
    }
    return parsed;
  }

  function addBatch(): void {
    batchError.value = "";
    itemsError.value = "";
    formError.value = "";
    const parsed = parseBatch();
    if (!parsed.length) return;
    for (const row of parsed) addWizardItem(row.name, row.priceCNY, row.quantity);
    wizard.batchText = "";
  }

  function fillExample(): void {
    batchError.value = "";
    wizard.batchText = "Кроссовки New Balance 574; 150; 2\nХуди серое; 120; 1";
  }

  function changeQty(index: number, delta: number): void {
    const item = wizard.items[index];
    if (!item) return;
    item.quantity = Math.min(999, Math.max(1, item.quantity + delta));
  }

  function removeItem(id: number): void {
    removeWizardItem(id);
  }

  function validateGoods(): boolean {
    if (!wizard.items.length) {
      itemsError.value = "Добавьте хотя бы один товар: вставьте строки и нажмите «Добавить товары»";
      document.getElementById("wizBatch")?.focus();
      return false;
    }
    itemsError.value = "";
    return true;
  }

  function submit(): void {
    if (saving.value) return;
    formError.value = "";
    if (!validateStep1() || !validateGoods()) return;
    saving.value = true;
    saveTimer = setTimeout(() => {
      const id = saveWizard();
      saving.value = false;
      if (id == null) {
        formError.value = "Не удалось сохранить партию — проверьте данные";
        showToast(formError.value);
      }
    }, 450);
  }

  function dispose(): void {
    if (saveTimer) clearTimeout(saveTimer);
  }

  function livePriceBYN(priceCNY: number, quantity: number): string {
    return money(round2(priceCNY * quantity * rate.value));
  }

  return {
    wizard,
    errors,
    batchError,
    itemsError,
    formError,
    saving,
    customers,
    customer,
    orderCNY,
    orderBYN,
    expectedQty,
    rate,
    totalQty,
    goodsCNY,
    goodsBYN,
    mismatch,
    differenceBYN,
    dirty,
    clearError,
    validateStep1,
    validateGoods,
    addBatch,
    fillExample,
    changeQty,
    removeItem,
    submit,
    dispose,
    livePriceBYN,
  };
}
