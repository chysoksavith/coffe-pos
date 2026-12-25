<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'error' | 'warning' | 'primary';
    icon?: string;
    loading?: boolean;
  }>(),
  {
    variant: 'error',
    icon: 'fa-solid fa-triangle-exclamation',
    loading: false,
  },
);

const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();

const { t } = useI18n();

const iconBadgeClass = computed(() => {
  switch (props.variant) {
    case 'warning':
      return 'bg-warning/15 text-warning';
    case 'primary':
      return 'bg-primary/10 text-primary';
    default:
      return 'bg-error/10 text-error';
  }
});
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box rounded-2xl max-w-md border border-base-300/80 shadow-xl">
      <div class="flex items-start gap-3.5">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          :class="iconBadgeClass"
        >
          <i :class="icon" class="text-base" />
        </span>

        <div class="min-w-0 flex-1">
          <h3 class="text-base font-bold text-base-content">
            {{ title }}
          </h3>
          <p class="text-sm text-base-content/70 mt-1 leading-relaxed">
            {{ message }}
          </p>
        </div>
      </div>

      <div class="modal-action mt-6 pt-4 border-t border-base-200">
        <UiButton
          variant="ghost"
          size="sm"
          class="rounded-xl"
          :disabled="loading"
          @click="emit('cancel')"
        >
          {{ cancelText ?? t('common.cancel') }}
        </UiButton>
        <UiButton
          :variant="variant"
          size="sm"
          class="rounded-xl"
          :icon="variant === 'error' ? 'fa-solid fa-trash text-xs' : undefined"
          :loading="loading"
          @click="emit('confirm')"
        >
          {{ confirmText ?? t('common.delete') }}
        </UiButton>
      </div>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button type="button" :disabled="loading" @click="emit('cancel')">
        {{ t('common.close') }}
      </button>
    </form>
  </dialog>
</template>
