<script setup lang="ts">
type ControlSize = 'xs' | 'sm' | 'md' | 'lg';

defineOptions({ inheritAttrs: false });

const model = defineModel<boolean | unknown[]>({ default: false });

withDefaults(
  defineProps<{
    value?: unknown;
    label?: string;
    error?: string;
    required?: boolean;
    size?: ControlSize;
    checkboxClass?: string;
  }>(),
  {
    size: 'md',
  },
);

const fieldId = useId();
</script>

<template>
  <div class="flex flex-col gap-1">
    <label
      :for="fieldId"
      class="inline-flex items-center gap-2.5 cursor-pointer w-fit"
    >
      <input
        :id="fieldId"
        v-model="model"
        type="checkbox"
        :value="value"
        :required="required"
        class="checkbox checkbox-primary"
        :class="[
          size !== 'md' ? `checkbox-${size}` : '',
          { 'checkbox-error': error },
          checkboxClass,
        ]"
        v-bind="$attrs"
      />
      <span v-if="label || $slots.default" class="text-sm text-base-content">
        <slot>{{ label }}</slot>
        <span v-if="required" class="text-error ml-0.5" aria-hidden="true">*</span>
      </span>
    </label>
    <p v-if="error" class="text-xs text-error">
      {{ error }}
    </p>
  </div>
</template>
