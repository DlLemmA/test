<script setup lang="ts">
import { computed } from "vue";
import { CheckCircle2 } from "@lucide/vue";
import { itemsOfParcel } from "./store";

const props = defineProps<{ id: number }>();

const summary = computed(() =>
  itemsOfParcel(props.id).map((item) => ({
    id: item.id,
    name: item.name,
    quantity: item.quantity,
    weights: item.weightsG.slice(0, item.quantity),
  })),
);

function summaryWeight(weights: number[]): string {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (weights.length > 1) return `${weights.join(" + ")} = ${total} г`;
  return `${total} г`;
}
</script>

<template>
  <div class="scroll-area">
    <div class="page-gutter with-footer">
      <div class="done-hero">
        <span class="done-icon" aria-hidden="true">
          <CheckCircle2 :size="34" :stroke-width="2" />
        </span>
        <h1 class="done-title">Посылка обработана</h1>
        <p class="done-text">
          Веса сохранены. Доставка распределилась между заказчиками в посылке №{{ id }}.
        </p>
      </div>

      <section class="section">
        <h2 class="section-label">Итоги взвешивания</h2>
        <div class="group">
          <div v-for="row in summary" :key="row.id" class="item-row">
            <div class="item-top">
              <span class="item-name">{{ row.name }}</span>
              <span class="item-amount">{{ summaryWeight(row.weights) }}</span>
            </div>
            <div class="item-meta">{{ row.quantity }} шт</div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
