<script setup lang="ts">
import { ToastProvider } from "reka-ui";
import { computed, onScopeDispose, useTemplateRef, watch } from "vue";
import { RouterView, useRoute, useRouter } from "vue-router";
import { authReady, authSession, signOut } from "@/core/auth";
import { toastManager, toastState } from "@/core/state";
import AppNavbar from "./AppNavbar.vue";
import RootTopbar from "./RootTopbar.vue";
import { rememberMainScroll } from "./scroll";
import SignInView from "./SignInView.vue";
import { bootApp, bootBusy, bootError, dbReady } from "./startup";
import Toaster from "./Toaster.vue";

const router = useRouter();
const route = useRoute();
const mainContent = useTemplateRef<HTMLElement>("mainContent");

// Root tabs own the brand topbar; nested screens carry their own nav bar.
const hideNavbar = computed(() => route.name === "add");
const showRootTopbar = computed(() => route.name === "parcels" || route.name === "people");

function onMainScroll(): void {
  if (mainContent.value) rememberMainScroll(route.fullPath, mainContent.value.scrollTop);
}

watch(
  mainContent,
  (element, previous) => {
    previous?.removeEventListener("scroll", onMainScroll);
    element?.addEventListener("scroll", onMainScroll, { passive: true });
  },
  { immediate: true },
);
onScopeDispose(() => mainContent.value?.removeEventListener("scroll", onMainScroll));

async function signOutFromBoot(): Promise<void> {
  try {
    await signOut();
  } catch (err) {
    toastState.add({
      message: "Не удалось выйти: " + (err instanceof Error ? err.message : String(err)),
      type: "error",
    });
  }
}

watch(authSession, (session) => {
  if (!session && route.name !== "sign-in") {
    void router.replace({ name: "sign-in" });
  } else if (session && route.name === "sign-in") {
    const next = route.query.next;
    const target =
      typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
        ? next
        : "/parcels";
    void router.replace(target);
  }
});
</script>

<template>
  <ToastProvider label="Уведомления" :toast-manager="toastManager">
    <div v-if="!authReady" class="boot-state" role="status" aria-live="polite">
      <span class="boot-state__pulse" aria-hidden="true"></span>
      <span>Проверяем доступ…</span>
    </div>
    <SignInView v-else-if="!authSession" />
    <div
      v-else-if="!dbReady"
      class="boot-state"
      :role="bootError ? 'alert' : 'status'"
      :aria-live="bootError ? 'assertive' : 'polite'"
    >
      <template v-if="bootError">
        <strong class="boot-state__title">Не удалось подключиться к данным</strong>
        <p class="boot-state__message">
          {{ bootError }} Данные не потеряны — можно попробовать ещё раз или выйти из аккаунта.
        </p>
        <div class="boot-state__actions">
          <button type="button" class="btn-primary" :disabled="bootBusy" @click="bootApp()">
            {{ bootBusy ? "Подключаемся…" : "Повторить" }}
          </button>
          <button type="button" class="text-btn" @click="signOutFromBoot()">Выйти</button>
        </div>
      </template>
      <template v-else>
        <span class="boot-state__pulse" aria-hidden="true"></span>
        <span>Загружаем данные…</span>
      </template>
    </div>

    <div v-else class="mx-auto flex h-dvh max-w-[42rem] flex-col overflow-hidden bg-canvas">
      <RootTopbar v-if="showRootTopbar" />

      <main
        id="main-content"
        ref="mainContent"
        class="app-main min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-28"
      >
        <div id="panel-container" class="view-panel" tabindex="-1">
          <RouterView />
        </div>
      </main>

      <AppNavbar v-if="!hideNavbar" />
    </div>

    <!-- Reka's viewport owns the live region; adding one here announces twice. -->
    <div id="toastContainer">
      <Toaster />
    </div>
  </ToastProvider>
</template>

<style scoped>
.boot-state {
  display: grid;
  min-block-size: 100dvh;
  place-content: center;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-6);
  background: var(--color-canvas);
  color: var(--color-muted);
  font-size: var(--text-sm);
  text-align: center;
}
.boot-state__pulse {
  inline-size: 32px;
  block-size: 32px;
  border: 3px solid var(--color-accent-line);
  border-top-color: var(--color-accent);
  border-radius: var(--radius-pill);
  animation: boot-spin 800ms linear infinite;
}
.boot-state__title {
  color: var(--color-ink);
  font-size: var(--text-lg);
}
.boot-state__message {
  max-inline-size: 24rem;
  margin: 0;
  font-size: var(--text-sm);
}
.boot-state__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
}
@keyframes boot-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .boot-state__pulse {
    animation: none;
    border-color: var(--color-accent);
  }
}
/* Programmatic focus after a kept route transition is for screen readers.
   The panel is not in the tab order, so it must not paint a focus ring. */
.view-panel:focus,
.view-panel:focus-visible {
  outline: none;
}
/* The routed screens never scroll the body. Keeping one scroller lets the
   router restore a deliberate position and keeps the dock out of focused inputs. */
.app-main {
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  scroll-padding-top: calc(3.5rem + env(safe-area-inset-top, 0px));
  scroll-padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px));
}
</style>
