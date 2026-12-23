<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from "vue";
import { CheckCircle2, Mail, Package } from "@lucide/vue";
import { enterDemo } from "./store";

const email = ref("");
const error = ref("");
const sending = ref(false);
const sent = ref(false);
const emailInput = ref<HTMLInputElement | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

function submit(): void {
  if (sending.value) return;
  const value = email.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    error.value = "Проверьте адрес: нужен формат name@example.com";
    emailInput.value?.focus();
    return;
  }
  error.value = "";
  sending.value = true;
  timer = setTimeout(() => {
    sending.value = false;
    sent.value = true;
  }, 650);
}

function editEmail(): void {
  sent.value = false;
  void nextTick(() => emailInput.value?.focus());
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <div class="signin-screen">
    <div class="signin-inner">
      <span class="signin-mark" :class="{ 'signin-mark--ok': sent }" aria-hidden="true">
        <CheckCircle2 v-if="sent" :size="28" :stroke-width="2" />
        <Package v-else :size="28" :stroke-width="1.8" />
      </span>

      <template v-if="!sent">
        <h1 class="signin-title">Pindoчет</h1>
        <p class="signin-lead">Посылки, товары и расчёты — в одном журнале и без лишних полей.</p>

        <form class="signin-form" novalidate @submit.prevent="submit">
          <div class="field">
            <label class="field-label" for="signinEmail">Почта</label>
            <input
              id="signinEmail"
              ref="emailInput"
              v-model="email"
              class="input"
              :class="{ invalid: error }"
              type="email"
              name="email"
              autocomplete="email"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="send"
              placeholder="you@example.com"
              :aria-invalid="error ? 'true' : undefined"
              aria-describedby="signinHint signinError"
              autofocus
              @input="error = ''"
            />
            <p v-if="error" id="signinError" class="field-error" role="alert">{{ error }}</p>
            <p v-else id="signinHint" class="field-hint">
              Пришлём ссылку для входа. Доступ только у приглашённых.
            </p>
          </div>
          <button type="submit" class="btn btn-primary btn-full" :disabled="sending">
            <Mail v-if="!sending" :size="20" :stroke-width="2" aria-hidden="true" />
            {{ sending ? "Отправляем…" : "Получить ссылку" }}
          </button>
        </form>

        <div class="signin-demo">
          <span class="signin-demo__label">Прототип</span>
          <button type="button" class="btn btn-tonal btn-full" @click="enterDemo">
            Войти в демо-журнал
          </button>
          <p class="field-hint">
            В продакшене этого блока нет — он нужен, чтобы вернуться в прототип после выхода.
          </p>
        </div>
      </template>

      <template v-else>
        <h1 class="signin-title">Проверьте почту</h1>
        <p class="signin-lead">
          Отправили ссылку для входа на <strong>{{ email.trim() }}</strong>. Откройте её на этом
          устройстве.
        </p>
        <div class="signin-form">
          <button type="button" class="btn btn-tonal btn-full" @click="enterDemo">
            Прототип: войти в демо
          </button>
          <button type="button" class="btn btn-neutral btn-full" @click="editEmail">
            Изменить почту
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
