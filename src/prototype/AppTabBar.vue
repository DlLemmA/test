<script setup lang="ts">
import { Package, Plus, Users } from "@lucide/vue";
import { nav, openAdd, switchTab } from "./store";
</script>

<template>
  <div class="tabbar-wrap">
    <nav class="tabbar" aria-label="Основная навигация">
      <button
        type="button"
        class="tab"
        :class="{ active: nav.activeTab === 'parcels' }"
        :aria-current="nav.activeTab === 'parcels' ? 'page' : undefined"
        @click="switchTab('parcels')"
      >
        <Package :size="22" :stroke-width="2" aria-hidden="true" />
        <span>Посылки</span>
      </button>
      <button type="button" class="tab tab-create" aria-label="Создать партию" @click="openAdd">
        <Plus :size="22" :stroke-width="2" aria-hidden="true" />
        <span>Создать</span>
      </button>
      <button
        type="button"
        class="tab"
        :class="{ active: nav.activeTab === 'people' }"
        :aria-current="nav.activeTab === 'people' ? 'page' : undefined"
        @click="switchTab('people')"
      >
        <Users :size="22" :stroke-width="2" aria-hidden="true" />
        <span>Заказчики</span>
      </button>
    </nav>
  </div>
</template>
