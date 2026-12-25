<script setup lang="ts">
type ControlSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<ControlSize, string> = {
  xs: 'input-xs',
  sm: 'input-sm',
  md: '',
  lg: 'input-lg',
};

defineOptions({ inheritAttrs: false });

const model = defineModel<string | number | null>({ default: '' });

const props = withDefaults(
  defineProps<{
    label?: string;
    error?: string;
    hint?: string;
    prefix?: string;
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
      <span
        v-if="prefix"
        class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-base-content/50 z-10"
      >
        {{ prefix }}
      </span>
      <input
        :id="fieldId"
        ref="inputRef"
        v-model="model"
        :required="required"
        class="input w-full"
        :class="[
          SIZE_CLASSES[size],
          {
            'input-error': error,
            'pl-7': Boolean(prefix),
            'pr-10': passwordToggle,
          },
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
