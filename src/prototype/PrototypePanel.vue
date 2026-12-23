<script setup lang="ts">
import { ref, useId } from "vue";
import AppSheet from "./AppSheet.vue";
import { closeAdd, nav, openAdd, resetPrototype, resetWizard, signOut } from "./store";
import { ui, VARIANT_KEYS, setVariantValue, type Variant } from "./ui";
import { VARIANT_INFO, VARIANT_ORDER } from "./variants";

const titleId = useId();
const theme = ref<"system" | "light" | "dark">("system");

function setTheme(value: "system" | "light" | "dark"): void {
  theme.value = value;
  if (value === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
}

function close(): void {
  ui.protoOpen = false;
}

function prepareTab(tab: "parcels" | "people"): void {
  ui.protoOpen = false;
  ui.accountOpen = false;
  ui.signOutConfirmOpen = false;
  nav.signedIn = true;
  nav.addOpen = false;
  nav.activeTab = tab;
  nav.direction = "fade";
  resetWizard();
}

function goParcels(): void {
  prepareTab("parcels");
  nav.stacks.parcels = [{ kind: "parcels" }];
}

function goParcel(id: number): void {
  prepareTab("parcels");
  nav.stacks.parcels = [{ kind: "parcels" }, { kind: "parcel", id }];
}

function goProcess(): void {
  prepareTab("parcels");
  nav.stacks.parcels = [
    { kind: "parcels" },
    { kind: "parcel", id: 102 },
    { kind: "process", id: 102 },
  ];
}

function goPeople(): void {
  prepareTab("people");
  nav.stacks.people = [{ kind: "people" }];
}

function goCustomer(id: number): void {
  prepareTab("people");
  nav.stacks.people = [{ kind: "people" }, { kind: "customer", id }];
}

function goAdd(): void {
  ui.protoOpen = false;
  ui.accountOpen = false;
  ui.signOutConfirmOpen = false;
  nav.signedIn = true;
  closeAdd();
  openAdd();
}

function goSignIn(): void {
  ui.protoOpen = false;
  ui.accountOpen = false;
  ui.signOutConfirmOpen = false;
  nav.addOpen = false;
  signOut();
}

function resetAll(): void {
  ui.protoOpen = false;
  ui.accountOpen = false;
  ui.signOutConfirmOpen = false;
  setTheme("system");
  resetPrototype();
}
</script>

<template>
  <AppSheet :open="ui.protoOpen" :labelledby="titleId" @close="close">
    <h1 :id="titleId" class="sheet-title">Панель прототипа</h1>
    <p class="sheet-desc">
      Одноразовый прототип нового UI. Данные живут в памяти и сбрасываются при перезагрузке.
    </p>

    <div class="proto-section">
      <p class="section-label">Экраны</p>
      <div class="proto-grid">
        <button type="button" class="sheet-btn proto-btn" @click="goParcels">Посылки</button>
        <button type="button" class="sheet-btn proto-btn" @click="goParcel(104)">
          Черновик №104
        </button>
        <button type="button" class="sheet-btn proto-btn" @click="goParcel(105)">
          Ждёт накладную №105
        </button>
        <button type="button" class="sheet-btn proto-btn" @click="goParcel(102)">
          Получена №102
        </button>
        <button type="button" class="sheet-btn proto-btn" @click="goProcess">Обработка №102</button>
        <button type="button" class="sheet-btn proto-btn" @click="goPeople">Заказчики</button>
        <button type="button" class="sheet-btn proto-btn" @click="goCustomer(2)">
          Катя · баланс
        </button>
        <button type="button" class="sheet-btn proto-btn" @click="goAdd">Новая партия</button>
        <button type="button" class="sheet-btn proto-btn" @click="goSignIn">Экран входа</button>
      </div>
    </div>

    <div class="proto-section">
      <p class="section-label">Варианты экранов</p>
      <p class="field-hint variant-note">
        У каждого экрана свой вариант A / B / C. Стрелки ← → переключают вариант активного
        экрана; выбор пишется в URL.
      </p>
      <div class="variant-list">
        <div v-for="key in VARIANT_KEYS" :key="key" class="variant-row">
          <div class="variant-row__head">
            <span class="variant-row__label">{{ VARIANT_INFO[key].label }}</span>
            <span class="variant-row__current">
              {{ VARIANT_INFO[key].names[ui.variants[key]] }}
            </span>
          </div>
          <div class="segmented" role="group" :aria-label="`Вариант: ${VARIANT_INFO[key].label}`">
            <button
              v-for="variant in VARIANT_ORDER"
              :key="variant"
              type="button"
              :class="{ active: ui.variants[key] === variant }"
              :aria-pressed="ui.variants[key] === variant"
              :aria-label="`Вариант ${variant}: ${VARIANT_INFO[key].names[variant]}`"
              @click="setVariantValue(key, variant as Variant)"
            >
              {{ variant }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="proto-section">
      <p class="section-label">Оформление</p>
      <div class="segmented" role="group" aria-label="Тема оформления">
        <button
          type="button"
          :class="{ active: theme === 'system' }"
          :aria-pressed="theme === 'system'"
          @click="setTheme('system')"
        >
          Система
        </button>
        <button
          type="button"
          :class="{ active: theme === 'light' }"
          :aria-pressed="theme === 'light'"
          @click="setTheme('light')"
        >
          Светлая
        </button>
        <button
          type="button"
          :class="{ active: theme === 'dark' }"
          :aria-pressed="theme === 'dark'"
          @click="setTheme('dark')"
        >
          Тёмная
        </button>
      </div>
    </div>

    <div class="sheet-actions">
      <button type="button" class="sheet-btn danger" @click="resetAll">Сбросить данные</button>
      <button type="button" class="sheet-btn" @click="close">Закрыть</button>
    </div>
  </AppSheet>
</template>

<style scoped>
.proto-section {
  margin-top: var(--sp-5);
}
.variant-note {
  margin: 0 0 var(--sp-3);
}
.variant-list {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.variant-row__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-2);
  margin-bottom: var(--sp-1);
}
.variant-row__label {
  font-size: 15px;
  font-weight: 600;
}
.variant-row__current {
  font-size: 13px;
  color: var(--text-2);
}
.variant-row .segmented button {
  min-height: 44px;
}
.proto-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}
.proto-btn {
  min-height: 44px;
  padding: 0 var(--sp-2);
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
}
.segmented {
  display: flex;
  gap: var(--sp-1);
  padding: var(--sp-1);
  border-radius: 14px;
  background: var(--fill);
}
.segmented button {
  flex: 1;
  min-height: 44px;
  padding: 0 var(--sp-2);
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-2);
  font-size: 15px;
  font-weight: 600;
}
.segmented button.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 4px rgba(20, 16, 12, 0.12);
}
</style>
