<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import type { ParcelCommentView } from "../useParcelDetail";

const props = defineProps<{
  comment: ParcelCommentView;
  saveComment(text: string): Promise<boolean>;
}>();

const commentFocused = ref(false);
const commentArea = useTemplateRef<HTMLTextAreaElement>("commentArea");
const errorEl = useTemplateRef<HTMLParagraphElement>("errorEl");

const commentRows = computed(() =>
  commentFocused.value ? Math.min(16, Math.max(2, props.comment.value.split("\n").length)) : 1,
);

watch(
  () => props.comment.value,
  () => void nextTick(resizeComment),
);
watch(
  () => props.comment.error,
  (message) => {
    if (message) void nextTick(() => errorEl.value?.focus());
  },
);

function resizeComment(): void {
  const area = commentArea.value;
  if (!area) return;
  area.style.height = "auto";
  area.style.height = `${area.scrollHeight}px`;
}

function expandComment(): void {
  if (commentFocused.value) return;
  commentFocused.value = true;
  // The expanded rows and wrapping apply on Vue's next render, so measure then.
  void nextTick(resizeComment);
}

function collapseComment(): void {
  commentFocused.value = false;
  if (commentArea.value) commentArea.value.style.height = "";
}

function blurComment(): void {
  collapseComment();
  if (props.comment.dirty) void props.saveComment(props.comment.value);
}
</script>

<template>
  <div id="parcelCommentBlock" class="parcel-comment" :class="{ 'is-expanded': commentFocused }">
    <textarea
      id="parcelCommentText"
      ref="commentArea"
      v-model="comment.value"
      class="parcel-comment__text"
      :rows="commentRows"
      placeholder="Заметка о посылке…"
      aria-label="Заметка о посылке"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="sentences"
      spellcheck="false"
      enterkeyhint="done"
      @focus="expandComment"
      @click="expandComment"
      @keydown.esc="($event.target as HTMLTextAreaElement).blur()"
      @blur="blurComment"
    />
    <div v-if="comment.error" class="parcel-comment__footer">
      <p ref="errorEl" class="field-error" role="alert" tabindex="-1">{{ comment.error }}</p>
    </div>
  </div>
</template>

<style scoped>
/* Inline one-line note, editable on click */
.parcel-comment {
  padding: var(--space-1-5) 0;
  border-bottom: 1px solid var(--color-line);
}
.parcel-comment__text {
  display: block;
  inline-size: 100%;
  min-inline-size: 0;
  min-block-size: 44px;
  padding: var(--space-1-5) var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: var(--color-slate-50);
  color: var(--color-ink-soft);
  font-family: var(--font-mono);
  /* 16px keeps iOS Safari from zooming the page on focus. */
  font-size: 16px;
  line-height: 1.5;
  white-space: pre;
  overflow: hidden;
  resize: none;
  cursor: text;
}
.parcel-comment__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-block: var(--space-1) var(--space-2);
}
.parcel-comment__text::placeholder {
  color: var(--color-muted);
}
.parcel-comment.is-expanded .parcel-comment__text {
  border-color: var(--color-line-strong);
  background: var(--color-paper);
  white-space: pre-wrap;
  overflow: auto;
}
</style>
