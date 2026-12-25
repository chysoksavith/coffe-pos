<script setup lang="ts">
type ControlSize = 'xs' | 'sm' | 'md' | 'lg';
type ToggleVariant = 'primary' | 'success' | 'warning' | 'error' | 'info';

const SIZE_CLASSES: Record<ControlSize, string> = {
  xs: 'toggle-xs',
  sm: 'toggle-sm',
  md: '',
  lg: 'toggle-lg',
};

const VARIANT_CLASSES: Record<ToggleVariant, string> = {
  primary: 'toggle-primary',
  success: 'toggle-success',
  warning: 'toggle-warning',
  error: 'toggle-error',
  info: 'toggle-info',
};

defineOptions({ inheritAttrs: false });

const model = defineModel<boolean>({ default: false });

withDefaults(
  defineProps<{
    label?: string;
    size?: ControlSize;
    variant?: ToggleVariant;
    disabled?: boolean;
    toggleClass?: string;
  }>(),
  {
    size: 'sm',
    variant: 'primary',
    disabled: false,
  },
);

const fieldId = useId();
</script>

<template>
  <label
    :for="fieldId"
    class="inline-flex items-center gap-2.5 w-fit"
    :class="disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'"
  >
    <input
      :id="fieldId"
      v-model="model"
      type="checkbox"
      :disabled="disabled"
      class="toggle"
      :class="[SIZE_CLASSES[size], VARIANT_CLASSES[variant], toggleClass]"
      v-bind="$attrs"
    />
    <span v-if="label || $slots.default" class="text-sm text-base-content">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>
