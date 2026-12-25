<script setup lang="ts">
type ControlSize = 'xs' | 'sm' | 'md' | 'lg';

defineOptions({ inheritAttrs: false });

const model = defineModel<string | number | null>({ default: '' });

const props = withDefaults(
  defineProps<{
    label?: string;
    error?: string;
    hint?: string;
    required?: boolean;
    size?: ControlSize;
    inputClass?: string;
    passwordToggle?: boolean;
  }>(),
  {
    size: 'md',
    passwordToggle: false,
  },
);

const attrs = useAttrs();
const { t } = useI18n();
const fieldId = useId();
const inputRef = ref<HTMLInputElement | null>(null);
const showPassword = ref(false);

const resolvedType = computed(() => {
  if (props.passwordToggle && attrs.type === 'password') {
    return showPassword.value ? 'text' : 'password';
  }
  return (attrs.type as string | undefined) ?? 'text';
});

defineExpose({ focus: () => inputRef.value?.focus() });
</script>

<template>
  <FormField
    :label="label"
    :for-id="fieldId"
    :required="required"
    :error="error"
    :hint="hint"
  >
    <div class="relative w-full">
      <input
        :id="fieldId"
        ref="inputRef"
        v-model="model"
        :required="required"
        class="input w-full"
        :class="[
          size !== 'md' ? `input-${size}` : '',
          { 'input-error': error, 'pr-10': passwordToggle },
          inputClass,
        ]"
        v-bind="$attrs"
        :type="resolvedType"
      />
      <button
        v-if="passwordToggle"
        type="button"
        class="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-base-content/50 transition hover:text-base-content cursor-pointer"
        :aria-label="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
        :title="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
        @click="showPassword = !showPassword"
      >
        <i
          :class="showPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'"
          class="text-sm"
        />
      </button>
    </div>
  </FormField>
</template>
