<script setup lang="ts">
import type { ToastType } from '~/composables/useToast';

const { toasts, dismiss } = useToast();
const { t } = useI18n();

const styleMap: Record<ToastType, { icon: string; badgeClass: string }> = {
  success: {
    icon: 'fa-solid fa-circle-check',
    badgeClass: 'bg-success/12 text-success',
  },
  error: {
    icon: 'fa-solid fa-circle-exclamation',
    badgeClass: 'bg-error/12 text-error',
  },
  warning: {
    icon: 'fa-solid fa-triangle-exclamation',
    badgeClass: 'bg-warning/15 text-warning',
  },
  info: {
    icon: 'fa-solid fa-circle-info',
    badgeClass: 'bg-primary/12 text-primary',
  },
};
</script>

<template>
  <div
    class="pointer-events-none fixed top-4 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5"
    aria-live="polite"
  >
    <TransitionGroup
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0 scale-95"
      enter-to-class="translate-y-0 opacity-100 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-y-0 opacity-100 scale-100"
      leave-to-class="translate-x-4 opacity-0 scale-95"
      move-class="transition-transform duration-200 ease-out"
    >
      <div
        v-for="item in toasts"
        :key="item.id"
        class="pointer-events-auto flex items-center gap-3 rounded-2xl border border-base-300/80 bg-base-100/95 px-3.5 py-3 shadow-xl shadow-black/8 backdrop-blur-md"
        role="status"
      >
        <span
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm"
          :class="styleMap[item.type].badgeClass"
        >
          <i :class="styleMap[item.type].icon" />
        </span>

        <p class="min-w-0 flex-1 text-sm font-medium leading-snug text-base-content">
          {{ item.message }}
        </p>

        <button
          type="button"
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-base-content/45 transition hover:bg-base-200 hover:text-base-content cursor-pointer"
          :aria-label="t('common.close')"
          @click="dismiss(item.id)"
        >
          <i class="fa-solid fa-xmark text-xs" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
