<script setup lang="ts">
import { computed, nextTick, ref, useId } from "vue";
import { ChevronRight, Plus, Search, Users, X } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import RootTopbar from "./RootTopbar.vue";
import { formatWeight, itemsWord, money, parcelsWord } from "./data";
import { addCustomer, customerBalance, db, push, type CustomerBalance } from "./store";

type PeopleFilter = "all" | "debt" | "paid" | "auto";
type PeopleSort = "debt" | "name";

const query = ref("");
const filter = ref<PeopleFilter>("all");
const sort = ref<PeopleSort>("debt");

function hasPurchases(id: number): boolean {
  const balance = customerBalance(id);
  return balance.units > 0 || balance.parcelsCount > 0;
}

function debtCount(id: number): number {
  const customer = db.customers.find((c) => c.id === id);
  if (!customer || customer.autoPaid) return 0;
  return customerBalance(id).debt;
}

const counts = computed<Record<PeopleFilter, number>>(() => {
  let debt = 0;
  let paid = 0;
  let auto = 0;
  for (const customer of db.customers) {
    if (customer.autoPaid) {
      auto += 1;
      continue;
    }
    if (debtCount(customer.id) > 0) debt += 1;
    else if (hasPurchases(customer.id)) paid += 1;
  }
  return { all: db.customers.length, debt, paid, auto };
});

const FILTERS: Array<{ id: PeopleFilter; label: string }> = [
  { id: "all", label: "Все" },
  { id: "debt", label: "С долгом" },
  { id: "paid", label: "Оплачено" },
  { id: "auto", label: "Автооплата" },
];

const visible = computed(() => {
  const q = query.value.trim().toLowerCase();
  let result = db.customers.filter((customer) => {
    if (q && !customer.name.toLowerCase().includes(q)) return false;
    if (filter.value === "auto") return customer.autoPaid;
    if (filter.value === "debt") return !customer.autoPaid && debtCount(customer.id) > 0;
    if (filter.value === "paid") {
      return !customer.autoPaid && debtCount(customer.id) === 0 && hasPurchases(customer.id);
    }
    return true;
  });
  if (sort.value === "debt") {
    // oxlint-disable-next-line unicorn/no-array-sort
    result = [...result].sort((a, b) => {
      const diff = debtCount(b.id) - debtCount(a.id);
      return diff !== 0 ? diff : a.name.localeCompare(b.name, "ru");
    });
  } else {
    // oxlint-disable-next-line unicorn/no-array-sort
    result = [...result].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }
  return result;
});

function resetFilters(): void {
  query.value = "";
  filter.value = "all";
}

function balanceOf(id: number): CustomerBalance {
  return customerBalance(id);
}

function openCustomer(id: number): void {
  push({ kind: "customer", id });
}

function initial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase();
}

const formOpen = ref(false);
const formTitleId = useId();
const nameInput = ref<HTMLInputElement | null>(null);
const newName = ref("");
const newAutoPaid = ref(false);
const nameError = ref("");

function openForm(): void {
  newName.value = "";
  newAutoPaid.value = false;
  nameError.value = "";
  formOpen.value = true;
}

function submitForm(): void {
  const name = newName.value.trim();
  if (!name) {
    nameError.value = "Введите имя заказчика";
    nameInput.value?.focus();
    return;
  }
  if (db.customers.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    nameError.value = "Заказчик с таким именем уже есть";
    nameInput.value?.focus();
    return;
  }
  addCustomer(name, newAutoPaid.value);
  formOpen.value = false;
  void nextTick(() => {
    query.value = "";
    filter.value = "all";
    sort.value = "debt";
  });
}
</script>

<template>
  <div class="screen">
    <RootTopbar />
    <div class="scroll-area">
      <div class="large-head people-head">
        <div>
          <h1 class="large-title">Заказчики</h1>
          <p class="large-sub">Товары, посылки и остатки по каждому человеку</p>
        </div>
        <button type="button" class="btn btn-tonal btn-sm people-add" @click="openForm">
          <Plus :size="18" :stroke-width="2" aria-hidden="true" />
          Добавить
        </button>
      </div>

      <div role="search" class="list-controls">
        <div class="search-box">
          <Search :size="18" :stroke-width="2" aria-hidden="true" />
          <input
            v-model="query"
            type="search"
            placeholder="Имя заказчика"
            aria-label="Поиск по заказчикам"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
          />
          <button
            v-if="query"
            type="button"
            class="search-clear"
            aria-label="Очистить поиск"
            @click="query = ''"
          >
            <X :size="16" :stroke-width="2.5" />
          </button>
        </div>
        <div class="chips-row" role="group" aria-label="Фильтр по заказчикам">
          <button
            v-for="chip in FILTERS"
            :key="chip.id"
            type="button"
            class="chip"
            :class="{ active: filter === chip.id }"
            :aria-pressed="filter === chip.id"
            @click="filter = chip.id"
          >
            {{ chip.label }}
            <span class="chip-count">{{ counts[chip.id] }}</span>
          </button>
        </div>
        <div class="people-meta-row">
          <span class="caption">Показано {{ visible.length }}</span>
          <button
            type="button"
            class="text-btn sort-btn"
            @click="sort = sort === 'debt' ? 'name' : 'debt'"
          >
            {{ sort === "debt" ? "Сначала должники" : "По имени" }}
          </button>
        </div>
      </div>

      <div class="page-gutter with-tabbar">
        <div v-if="visible.length" class="group people-list" role="list" aria-label="Заказчики">
          <div v-for="customer in visible" :key="customer.id" role="listitem">
            <button type="button" class="person-row" @click="openCustomer(customer.id)">
              <span class="avatar person-avatar" aria-hidden="true">{{
                initial(customer.name)
              }}</span>
              <span class="person-body">
                <span class="person-name">
                  {{ customer.name }}
                  <span v-if="customer.autoPaid" class="person-auto">автооплата</span>
                </span>
                <span v-if="hasPurchases(customer.id)" class="person-meta">
                  <span class="nowrap">{{ itemsWord(balanceOf(customer.id).units) }}</span>
                  <template v-if="balanceOf(customer.id).parcelsCount > 0">
                    <span aria-hidden="true"> · </span>
                    <span class="nowrap">{{
                      parcelsWord(balanceOf(customer.id).parcelsCount)
                    }}</span>
                  </template>
                  <template v-if="balanceOf(customer.id).weight > 0">
                    <span aria-hidden="true"> · </span>
                    <span class="nowrap">
                      привезено {{ formatWeight(balanceOf(customer.id).weight) }}
                    </span>
                  </template>
                </span>
                <span v-else class="person-meta">Пока нет покупок</span>
                <span
                  v-if="hasPurchases(customer.id)"
                  class="person-balance"
                  :class="{
                    accent: !customer.autoPaid && balanceOf(customer.id).debt > 0,
                    muted: customer.autoPaid,
                  }"
                >
                  {{
                    customer.autoPaid
                      ? "Покупки без долга"
                      : balanceOf(customer.id).debt > 0
                        ? `Долг ${money(balanceOf(customer.id).debt)}`
                        : `Оплачено ${money(balanceOf(customer.id).paid)}`
                  }}
                </span>
              </span>
              <ChevronRight
                :size="18"
                :stroke-width="2"
                class="person-chevron"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        <div v-else-if="db.customers.length" class="empty-state">
          <span class="empty-icon" aria-hidden="true">
            <Users :size="24" :stroke-width="1.8" />
          </span>
          <p class="empty-title">Никого не нашли</p>
          <p class="empty-text">
            {{ query ? `По запросу «${query}» заказчиков нет.` : "В этом фильтре заказчиков нет." }}
          </p>
          <button type="button" class="btn btn-tonal" @click="resetFilters">
            Сбросить фильтры
          </button>
        </div>

        <div v-else class="empty-state">
          <span class="empty-icon" aria-hidden="true">
            <Users :size="24" :stroke-width="1.8" />
          </span>
          <p class="empty-title">Заказчиков пока нет</p>
          <p class="empty-text">Добавьте первого заказчика — он появится в списках и расчётах.</p>
          <button type="button" class="btn btn-primary" @click="openForm">
            <Plus :size="20" :stroke-width="2" aria-hidden="true" />
            Добавить заказчика
          </button>
        </div>
      </div>
    </div>

    <AppSheet :open="formOpen" :labelledby="formTitleId" @close="formOpen = false">
      <h1 :id="formTitleId" class="sheet-title">Новый заказчик</h1>
      <p class="sheet-desc">Имя появится в посылках, оплатах и расчётах.</p>
      <form class="stack gap-4 mt-4" novalidate @submit.prevent="submitForm">
        <div class="field">
          <label class="field-label" for="newCustomerName">Имя</label>
          <input
            id="newCustomerName"
            ref="nameInput"
            v-model="newName"
            class="input"
            :class="{ invalid: nameError }"
            type="text"
            placeholder="Например, Оля"
            autocomplete="off"
            autofocus
            :aria-invalid="nameError ? 'true' : undefined"
            :aria-describedby="nameError ? 'newCustomerError' : undefined"
            @input="nameError = ''"
          />
          <p v-if="nameError" id="newCustomerError" class="field-error" role="alert">
            {{ nameError }}
          </p>
        </div>
        <label class="switch-row">
          <span class="switch-body">
            <span class="check-title">Автооплата</span>
            <span class="check-note">Покупки не образуют долг — оплата отмечается сама</span>
          </span>
          <input v-model="newAutoPaid" type="checkbox" class="switch" />
        </label>
        <div class="sheet-actions" style="margin-top: 0">
          <button type="submit" class="sheet-btn primary">Добавить заказчика</button>
          <button type="button" class="sheet-btn" @click="formOpen = false">Отмена</button>
        </div>
      </form>
    </AppSheet>
  </div>
</template>

<style scoped>
.people-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--sp-3);
}
.people-add {
  flex: none;
  margin-bottom: var(--sp-1);
  padding-inline: var(--sp-3);
}
.people-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  margin-top: var(--sp-1);
}
.sort-btn {
  min-height: 44px;
  padding-inline: var(--sp-2);
  font-size: 13px;
  color: var(--text-2);
}
.people-list {
  margin-top: 0;
}
.person-row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  width: 100%;
  min-height: 76px;
  padding: var(--sp-3) var(--sp-2) var(--sp-3) var(--sp-4);
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
}
.people-list > div + div .person-row {
  border-top: 1px solid var(--sep);
}
.person-row:active {
  background: var(--fill);
}
.person-avatar {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  font-size: 13px;
}
.person-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-1);
}
.person-name {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.person-auto {
  margin-left: var(--sp-1);
  font-size: 13px;
  font-weight: 500;
  color: var(--text-2);
}
.person-meta {
  font-size: 13px;
  line-height: 1.35;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.person-balance {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--ok);
}
.person-balance.accent {
  color: var(--tint-strong);
}
.person-balance.muted {
  color: var(--text-2);
  font-weight: 500;
}
.person-chevron {
  flex: none;
  color: var(--text-3);
  margin-right: var(--sp-2);
}
.nowrap {
  white-space: nowrap;
}
</style>
