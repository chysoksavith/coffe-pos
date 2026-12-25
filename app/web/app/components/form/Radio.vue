<script setup lang="ts">
type ControlSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<ControlSize, string> = {
  xs: 'radio-xs',
  sm: 'radio-sm',
  md: '',
  lg: 'radio-lg',
};

defineOptions({ inheritAttrs: false });

withDefaults(
  defineProps<{
    name: string;
    checked?: boolean;
    label?: string;
    size?: ControlSize;
    disabled?: boolean;
    radioClass?: string;
  }>(),
  {
    checked: false,
    size: 'sm',
    disabled: false,
  },
);

const emit = defineEmits<{
  change: [];
}>();

const fieldId = useId();
</script>

<template>
  <label
    :for="fieldId"
    class="inline-flex items-center gap-1.5 w-fit"
    :class="disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'"
  >
    <input
      :id="fieldId"
      type="radio"
      :name="name"
      :checked="checked"
      :disabled="disabled"
      class="radio radio-primary"
      :class="[SIZE_CLASSES[size], radioClass]"
      v-bind="$attrs"
      @change="emit('change')"
    />
    <span v-if="label || $slots.default" class="text-xs text-base-content">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>
