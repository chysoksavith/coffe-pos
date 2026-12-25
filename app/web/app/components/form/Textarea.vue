<script setup lang="ts">
defineOptions({ inheritAttrs: false });

const model = defineModel<string | null>({ default: '' });

withDefaults(
  defineProps<{
    label?: string;
    error?: string;
    hint?: string;
    required?: boolean;
    rows?: number;
    textareaClass?: string;
  }>(),
  {
    rows: 3,
  },
);

const fieldId = useId();
</script>

<template>
  <FormField
    :label="label"
    :for-id="fieldId"
    :required="required"
    :error="error"
    :hint="hint"
  >
    <textarea
      :id="fieldId"
      v-model="model"
      :rows="rows"
      :required="required"
      class="textarea w-full"
      :class="[{ 'textarea-error': error }, textareaClass]"
      v-bind="$attrs"
    />
  </FormField>
</template>
