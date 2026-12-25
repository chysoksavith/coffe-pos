<script setup lang="ts">
type ControlSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<ControlSize, string> = {
  xs: 'input-xs',
  sm: 'input-sm',
  md: '',
  lg: 'input-lg',
};

const model = defineModel<string>({ default: '' });

withDefaults(
  defineProps<{
    placeholder?: string;
    size?: ControlSize;
    inputClass?: string;
  }>(),
  {
    size: 'sm',
  },
);

const { t } = useI18n();
</script>

<template>
  <div class="relative w-full">
    <i
      class="fa-solid fa-magnifying-glass text-xs text-base-content/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10"
    />
    <input
      v-model="model"
      type="text"
      class="input w-full pl-9 pr-8 bg-base-100"
      :class="[SIZE_CLASSES[size], inputClass]"
      :placeholder="placeholder"
    />
    <button
      v-if="model"
      type="button"
      :aria-label="t('common.clearSelection')"
      class="absolute right-2.5 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-base-content cursor-pointer"
      @click="model = ''"
    >
      <i class="fa-solid fa-xmark text-xs" />
    </button>
  </div>
</template>
