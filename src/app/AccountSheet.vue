<script setup lang="ts">
import { ref } from "vue";
import { signOut } from "@/core/auth";
import { toastState } from "@/core/state";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ConfirmDrawer from "@/features/shared/ui/ConfirmDrawer.vue";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const confirmOpen = ref(false);

function close(): void {
  emit("update:open", false);
}

function requestSignOut(): void {
  close();
  confirmOpen.value = true;
}

async function confirmSignOut(): Promise<void> {
  confirmOpen.value = false;
  try {
    await signOut();
    toastState.add({ message: "Вы вышли", type: "success" });
  } catch (err) {
    toastState.add({
      message: `Не удалось выйти: ${err instanceof Error ? err.message : String(err)}`,
      type: "error",
    });
  }
}
</script>

<template>
  <AppDrawer :open="props.open" title="Аккаунт" @update:open="emit('update:open', $event)">
    <p class="m-0 text-sm text-muted">Вы вошли как «Я». Доступ только у приглашённых.</p>
    <button
      type="button"
      id="accountSignOutBtn"
      class="account-signout flex min-h-12 w-full items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-2 text-left text-base font-semibold text-negative active:bg-negative-wash"
      @click="requestSignOut"
    >
      <AppIcon name="logOut" /> Выйти из аккаунта
    </button>
    <template #footer>
      <button type="button" class="btn-secondary min-h-11 w-full" @click="close">Закрыть</button>
    </template>
  </AppDrawer>
  <ConfirmDrawer
    :open="confirmOpen"
    title="Выйти из аккаунта?"
    message="Данные останутся в журнале. Чтобы вернуться, понадобится снова получить ссылку на почту."
    confirm-text="Выйти"
    cancel-text="Остаться"
    @update:open="confirmOpen = $event"
    @confirm="confirmSignOut()"
  />
</template>

<style scoped>
.account-signout :deep(.icon) {
  inline-size: 20px;
  block-size: 20px;
  flex: none;
}
</style>
