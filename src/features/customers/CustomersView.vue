<script setup lang="ts">
import { computed, onMounted, shallowRef } from "vue";
import type { AsyncPhase } from "@/features/shared/useAsyncView";
import { RouterLink } from "vue-router";
import { toastState } from "@/core/state";
import { byn, t } from "@/core/utils";
import {
  ITEM_BARE_FORMS,
  PARCEL_FORMS,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { getCustomerStatements } from "@/features/statements/service";
import type { CustomerStatement } from "@/features/statements/service";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import RefreshBar from "@/features/shared/ui/RefreshBar.vue";
import { useCustomersQuery } from "./useCustomersQuery";
import CustomerForm from "./ui/CustomerForm.vue";
import {
  broughtWeight,
  SELF_SUFFIX,
} from "@/features/customers/kernel/presentation/CustomerPresentation";
import CustomerMark from "@/features/customers/kernel/presentation/CustomerMark.vue";
import { filterCustomerStatements } from "./ui/customerListFilter";

const { data, status, refresh } = useCustomersQuery();
const statements = computed(() => data.value ?? []);
const phase = computed<AsyncPhase>(() =>
  status.value === "pending" ? "loading" : status.value === "error" ? "error" : "ready",
);
const refreshing = shallowRef(false);
const formTarget = shallowRef<number | "new" | null>(null);
const query = shallowRef("");

const visible = computed(() => filterCustomerStatements(statements.value, query.value));
const formOpen = computed({
  get: () => formTarget.value !== null,
  set: (open: boolean) => {
    if (!open) formTarget.value = null;
  },
});
const formCustomer = computed(
  () => statements.value.find((statement) => statement.customer.id === formTarget.value)?.customer,
);

onMounted(() => void refresh());

async function onSaved(): Promise<void> {
  formTarget.value = null;
  await refresh();
  toastState.add({ message: "Заказчик сохранён", type: "success" });
}

function balanceAmount(statement: CustomerStatement): string {
  const { balance } = statement;
  return balance.remaining > 0 ? `долг ${byn(balance.remaining)}` : `оплачено ${byn(balance.paid)}`;
}

function onOpen(event: MouseEvent, customerId: number): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
}
</script>

<template>
  <div class="page page-customers pt-1">
    <RefreshBar v-if="refreshing && phase === 'ready'" />
    <header class="page-head">
      <div class="flex items-baseline gap-2">
        <h1>Заказчики</h1>
      </div>
      <p class="page-head__note">Товары, посылки и остатки по каждому человеку</p>
    </header>

    <ScreenState
      v-if="phase === 'loading'"
      kind="loading"
      skeleton="list"
      title="Загружаем заказчиков…"
    />
    <ScreenState
      v-else-if="phase === 'error'"
      kind="error"
      message="Не удалось загрузить заказчиков. Проверьте соединение и попробуйте ещё раз."
      action-label="Повторить"
      @action="refresh"
    />
    <search
      v-else
      class="customer-filters sticky top-0 z-[var(--z-sticky)] -mx-4 mt-2 block border-b border-line bg-canvas px-4 pb-2.5 pt-2"
    >
      <label class="visually-hidden" for="customerSearch">Найти заказчика</label>
      <input
        id="customerSearch"
        v-model="query"
        class="customer-filters__search min-h-12 w-full rounded-md border border-line-strong bg-paper px-3 py-2.5 text-base text-ink"
        type="search"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="search"
        placeholder="Имя заказчика"
      />
    </search>
    <ul
      v-if="visible.length"
      class="customer-index m-0 list-none divide-y divide-line border-t border-line-strong p-0"
    >
      <li v-for="statement in visible" :key="statement.customer.id">
        <div class="customer-line flex items-center gap-1.5">
          <div
            class="customer-row grid min-w-0 flex-1 grid-cols-[34px_minmax(0,1fr)] items-start gap-2.5 px-0.5 py-2.5 [@media(pointer:coarse)]:py-3"
          >
            <CustomerMark :customer="statement.customer" variant="list" />
            <div class="customer-row__body flex min-w-0 flex-col gap-[3px]">
              <span
                class="customer-row__name overflow-hidden text-ellipsis whitespace-nowrap text-base font-bold leading-5 text-ink"
              >
                {{ statement.customer.name }}
                <span
                  v-if="statement.customer.isSelf"
                  class="customer-row__self font-semibold text-muted"
                  >{{ SELF_SUFFIX }}</span
                >
              </span>
              <span class="customer-row__meta text-xs text-muted">
                {{ t(ITEM_BARE_FORMS, statement.items.length) }} ·
                {{ t(PARCEL_FORMS, statement.parcelCount) }}
                <template v-if="broughtWeight(statement.items)">
                  · привезено {{ broughtWeight(statement.items) }}
                </template>
              </span>
              <span
                class="customer-row__balance mt-px whitespace-nowrap text-sm font-bold tabular-nums"
                :class="
                  statement.balance.remaining > 0
                    ? 'is-debt text-negative'
                    : 'is-paid text-positive'
                "
                >{{ balanceAmount(statement) }}</span
              >
            </div>
          </div>
          <div class="customer-actions flex flex-none gap-1.5">
            <RouterLink
              class="btn-icon btn-primary border-accent-line bg-accent-soft text-accent-strong"
              :data-open-customer="statement.customer.id"
              :aria-label="`Открыть карточку ${statement.customer.name}`"
              :to="{ name: 'customer', params: { customerId: String(statement.customer.id) } }"
              @click.capture="onOpen($event, statement.customer.id)"
            >
              <AppIcon name="arrowRight" />
            </RouterLink>
            <button
              type="button"
              class="btn-icon btn-secondary customer-edit border-line bg-transparent text-ink-soft"
              :data-edit-customer="statement.customer.id"
              :aria-label="`Редактировать заказчика ${statement.customer.name}`"
              @click="formTarget = statement.customer.id"
            >
              <AppIcon name="pencil" />
            </button>
          </div>
        </div>
      </li>
    </ul>
    <ScreenState
      v-else-if="query.trim()"
      kind="empty"
      title="Ничего не найдено"
      message="Попробуйте другое имя заказчика."
      action-label="Сбросить поиск"
      @action="query = ''"
    />
    <ScreenState
      v-else
      kind="empty"
      title="Заказчиков пока нет"
      message="Добавьте первого заказчика, чтобы вести по нему товары и расчёты."
      action-label="Добавить заказчика"
      @action="formTarget = 'new'"
    />

    <div v-if="statements.length" class="form-actions form-actions--final">
      <button type="button" class="btn-primary w-full" id="addCustomer" @click="formTarget = 'new'">
        <AppIcon name="plus" /> Добавить заказчика
      </button>
    </div>

    <CustomerForm
      v-model:open="formOpen"
      :customer="formCustomer"
      :is-new="formTarget === 'new'"
      @saved="onSaved"
    />
  </div>
</template>
