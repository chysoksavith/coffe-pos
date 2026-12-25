<script setup lang="ts">
defineProps<{
  label?: string;
  forId?: string;
  required?: boolean;
  error?: string;
  hint?: string;
}>();
</script>

<template>
  <fieldset class="fieldset w-full min-w-0">
    <label
      v-if="label"
      :for="forId"
      class="fieldset-legend text-xs font-semibold text-base-content/80"
    >
      <span>{{ label }}</span>
      <span v-if="required" class="text-error ml-0.5" aria-hidden="true">*</span>
    </label>

    <slot />

    <p v-if="error" class="label text-xs text-error whitespace-normal">
      {{ error }}
    </p>
    <p
      v-else-if="hint"
      class="label text-xs text-base-content/60 whitespace-normal"
    >
      {{ hint }}
    </p>
  </fieldset>
</template>
