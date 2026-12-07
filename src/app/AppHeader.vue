<script setup lang="ts">
import { RouterLink } from "vue-router";
import { signOut } from "@/core/auth";
import { toastState } from "@/core/state";
import AppIcon from "@/features/shared/ui/AppIcon.vue";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function signOutAndReset(): Promise<void> {
  try {
    await signOut();
    toastState.add({ message: "Вы вышли", type: "success" });
  } catch (err) {
    toastState.add({ message: "Не удалось выйти: " + errorMessage(err), type: "error" });
  }
}
</script>

<template>
  <header
    class="sticky top-0 z-[var(--z-header)] flex items-center justify-between gap-3 border-b border-line-strong bg-canvas px-4 pb-3 pt-[calc(var(--space-2-5)+env(safe-area-inset-top,0px))]"
  >
    <RouterLink
      class="brand -mx-1.5 flex min-h-11 min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-inherit no-underline active:bg-paper"
      :to="{ name: 'parcels' }"
      aria-label="На главную, посылки"
    >
      <span
        class="brand-mark grid size-6 flex-none place-items-center rounded-[var(--radius-mark)] border border-accent-line bg-paper text-accent"
        aria-hidden="true"
      >
        <svg
          class="size-[15px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" />
          <path d="m3 7.5 9 4.5 9-4.5M12 12v9" />
          <path d="M7.5 5.25 16.5 9.75" />
        </svg>
      </span>
      <span class="brand-text flex min-w-0 flex-col leading-[1.1]">
        <strong class="text-base font-bold tracking-tighter text-ink">Pindoчет</strong>
        <small class="text-xs tracking-wide text-muted">учёт посылок</small>
      </span>
    </RouterLink>
    <div class="flex gap-0.5">
      <button
        id="signOutBtn"
        class="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-transparent px-2.5 py-1.5 text-xs font-semibold text-ink-soft [&_.icon]:size-[15px] active:bg-slate-100 active:text-accent-strong"
        type="button"
        @click="signOutAndReset"
      >
        <AppIcon name="logOut" />
        <span>Выйти</span>
      </button>
    </div>
  </header>
</template>
