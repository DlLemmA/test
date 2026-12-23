<script setup lang="ts">
import { useId } from "vue";
import { LogOut } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import { ui } from "./ui";

const titleId = useId();

function requestSignOut(): void {
  ui.accountOpen = false;
  ui.signOutConfirmOpen = true;
}
</script>

<template>
  <AppSheet :open="ui.accountOpen" :labelledby="titleId" @close="ui.accountOpen = false">
    <h1 :id="titleId" class="sheet-title">Аккаунт</h1>
    <p class="sheet-desc">Вы вошли как «Я». Доступ только у приглашённых.</p>
    <div class="menu-list">
      <button type="button" class="menu-row danger" @click="requestSignOut">
        <LogOut :size="20" :stroke-width="2" aria-hidden="true" />
        Выйти из аккаунта
      </button>
    </div>
    <div class="sheet-actions">
      <button type="button" class="sheet-btn" autofocus @click="ui.accountOpen = false">
        Закрыть
      </button>
    </div>
  </AppSheet>
</template>
