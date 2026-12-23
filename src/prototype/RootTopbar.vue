<script setup lang="ts">
import { FlaskConical, Package } from "@lucide/vue";
import { ui } from "./ui";
</script>

<template>
  <header class="root-topbar">
    <div class="brand" aria-label="Pindoчет">
      <span class="brand-mark" aria-hidden="true">
        <Package :size="18" :stroke-width="2" />
      </span>
      <span class="brand-name">Pindoчет</span>
    </div>
    <div class="root-topbar__actions">
      <button
        type="button"
        class="proto-pill"
        aria-label="Панель прототипа"
        @click="ui.protoOpen = true"
      >
        <FlaskConical :size="14" :stroke-width="2" aria-hidden="true" />
        <span>Прототип</span>
      </button>
      <button type="button" class="avatar-btn" aria-label="Аккаунт" @click="ui.accountOpen = true">
        <span class="avatar-circle" aria-hidden="true">Я</span>
      </button>
    </div>
  </header>
</template>
