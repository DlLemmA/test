<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef } from "vue";
import { useRouter } from "vue-router";
import { z } from "zod";
import { enableTestSession, sendMagicLink } from "@/core/auth";
import { parseForm } from "@/core/validation";
import AppIcon from "@/features/shared/ui/AppIcon.vue";

const router = useRouter();
const isDev = import.meta.env.DEV;

const signInSchema = z.object({
  email: z
    .string({ error: "Укажите email" })
    .trim()
    .min(1, "Укажите email")
    .email("Укажите корректный email"),
});

const email = shallowRef("");
const sending = shallowRef(false);
const message = shallowRef("");
const error = shallowRef("");
const emailInput = useTemplateRef<HTMLInputElement>("emailInput");

/** Dev-only shortcut through the same session seam the e2e suite uses. */
function enterTestMode(): void {
  enableTestSession();
  const next = router.currentRoute.value.query.next;
  const target =
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/parcels";
  window.location.hash = `#${target}`;
  window.location.reload();
}

async function submit(): Promise<void> {
  if (sending.value) return;
  const draft = parseForm(signInSchema, { email: email.value });
  if (!draft.ok) {
    error.value = draft.message;
    void nextTick(() => emailInput.value?.focus());
    return;
  }
  sending.value = true;
  message.value = "";
  error.value = "";
  try {
    await sendMagicLink(draft.value.email);
    message.value = "Отправили ссылку для входа. Откройте её на этом устройстве.";
  } catch {
    error.value = "Не удалось отправить ссылку. Проверьте адрес и попробуйте ещё раз.";
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <main class="grid min-h-dvh place-items-center bg-canvas p-6">
    <section
      class="w-[min(100%,420px)] rounded-lg border border-line-strong border-t-[3px] border-t-accent bg-paper p-7 shadow-none"
      aria-labelledby="signInTitle"
    >
      <span
        class="mb-3.5 grid size-10 place-items-center rounded-md border border-accent-line bg-accent-wash text-accent-strong [&_.icon]:size-5"
        aria-hidden="true"
      >
        <AppIcon name="package" />
      </span>
      <h1 id="signInTitle" class="m-0 text-3xl tracking-tighter">Pindoчет</h1>
      <p class="mb-5 mt-1.5 text-sm text-muted">
        Посылки, товары и расчёты — в одном журнале и без лишних полей.
      </p>

      <form class="flex flex-col gap-2" novalidate @submit.prevent="submit">
        <label for="signInEmail" class="font-semibold">Email</label>
        <input
          id="signInEmail"
          ref="emailInput"
          v-model="email"
          class="min-h-12 rounded-md border-line-strong bg-paper px-3 py-2.5 text-base"
          type="email"
          name="email"
          autocomplete="email"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="done"
          placeholder="you@example.com"
          aria-describedby="signInHint signInStatus"
          :aria-invalid="error ? 'true' : undefined"
          autofocus
          required
          @input="error = ''"
        />
        <p id="signInHint" class="m-0 text-sm text-muted">
          Ссылка придёт на почту. Доступ только у приглашённых.
        </p>
        <button
          id="sendMagicLink"
          class="btn-primary mt-1 inline-flex min-h-12 items-center justify-center gap-2"
          type="submit"
          :disabled="sending"
        >
          <AppIcon name="mail" />
          {{ sending ? "Отправляем…" : message ? "Отправить ещё раз" : "Отправить ссылку" }}
        </button>
      </form>

      <div
        v-if="message"
        id="signInSent"
        class="mt-[18px] rounded-md border border-line-strong border-s-[3px] border-s-positive bg-paper px-3.5 py-3"
        role="status"
        aria-live="polite"
      >
        <strong class="block text-sm text-positive">Проверьте почту</strong>
        <p class="mb-0 mt-1 text-sm text-muted">
          {{ message }} Затем вернитесь в приложение на главном экране.
        </p>
      </div>

      <div v-if="isDev" class="mt-5 grid gap-1.5 border-t border-dashed border-line-strong pt-3.5">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">Для разработки</span>
        <button
          id="enterTestMode"
          type="button"
          class="btn-secondary inline-flex min-h-11 items-center justify-center gap-2"
          @click="enterTestMode"
        >
          <AppIcon name="flaskConical" /> Войти в тестовом режиме
        </button>
        <span class="text-xs text-muted">Без письма — на локальных данных.</span>
      </div>

      <p
        id="signInStatus"
        class="mb-0 mt-2.5 min-h-[1.25em] text-sm text-muted"
        role="status"
        aria-live="polite"
      >
        <span v-if="error" class="text-negative">{{ error }}</span>
      </p>
    </section>
  </main>
</template>
