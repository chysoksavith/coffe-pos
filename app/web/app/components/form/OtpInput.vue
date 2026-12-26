<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: string;
    length?: number;
    disabled?: boolean;
    error?: boolean;
  }>(),
  {
    length: 6,
    disabled: false,
    error: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  complete: [value: string];
}>();

const inputRefs = ref<(HTMLInputElement | null)[]>([]);

const digits = computed(() => {
  const clean = props.modelValue.replace(/\D/g, '').slice(0, props.length);
  return Array.from({ length: props.length }, (_, i) => clean[i] ?? '');
});

/** Stores each digit input element reference by index. */
function setInputRef(el: Element | ComponentPublicInstance | null, idx: number) {
  inputRefs.value[idx] = el as HTMLInputElement | null;
}

/** Focuses and selects a specific OTP digit box by index. */
function focusBox(index: number) {
  const clamped = Math.max(0, Math.min(props.length - 1, index));
  nextTick(() => {
    const el = inputRefs.value[clamped];
    el?.focus();
    el?.select();
  });
}

/** Updates the combined OTP string and emits complete when all boxes are filled. */
function updateDigits(next: string[]) {
  const joined = next.join('').slice(0, props.length);
  emit('update:modelValue', joined);
  if (joined.length === props.length) {
    emit('complete', joined);
  }
}

/** Handles typing or autofill inside a single OTP digit box. */
function handleInput(index: number, event: Event) {
  const target = event.target as HTMLInputElement;
  const raw = target.value.replace(/\D/g, '');

  if (!raw) {
    const next = [...digits.value];
    next[index] = '';
    updateDigits(next);
    return;
  }

  // Handle OS/browser one-time-code autofill or multi-character input.
  if (raw.length > 1) {
    const next = Array.from({ length: props.length }, (_, i) => raw[i] ?? '');
    updateDigits(next);
    focusBox(Math.min(raw.length, props.length - 1));
    return;
  }

  const next = [...digits.value];
  next[index] = raw;
  updateDigits(next);
  if (index < props.length - 1) {
    focusBox(index + 1);
  }
}

/** Handles Backspace and Arrow key navigation between OTP boxes. */
function handleKeydown(index: number, event: KeyboardEvent) {
  if (event.key === 'Backspace') {
    event.preventDefault();
    const next = [...digits.value];
    if (next[index]) {
      next[index] = '';
      updateDigits(next);
      return;
    }
    if (index > 0) {
      next[index - 1] = '';
      updateDigits(next);
      focusBox(index - 1);
    }
    return;
  }

  if (event.key === 'ArrowLeft' && index > 0) {
    event.preventDefault();
    focusBox(index - 1);
  } else if (event.key === 'ArrowRight' && index < props.length - 1) {
    event.preventDefault();
    focusBox(index + 1);
  }
}

/** Distributes a pasted numeric OTP code across all digit boxes. */
function handlePaste(event: ClipboardEvent) {
  event.preventDefault();
  const pasted = (event.clipboardData?.getData('text') ?? '')
    .replace(/\D/g, '')
    .slice(0, props.length);
  if (!pasted) {
    return;
  }
  const next = Array.from({ length: props.length }, (_, i) => pasted[i] ?? '');
  updateDigits(next);
  focusBox(Math.min(pasted.length, props.length - 1));
}

onMounted(() => {
  focusBox(0);
});

defineExpose({ focusFirst: () => focusBox(0) });
</script>

<template>
  <div class="grid grid-cols-6 gap-2 sm:gap-2.5" @paste="handlePaste">
    <input
      v-for="(digit, idx) in digits"
      :key="idx"
      :ref="(el) => setInputRef(el, idx)"
      :value="digit"
      type="text"
      inputmode="numeric"
      :autocomplete="idx === 0 ? 'one-time-code' : 'off'"
      maxlength="6"
      :disabled="disabled"
      :aria-label="`Digit ${idx + 1}`"
      class="h-12 sm:h-14 w-full rounded-2xl border text-center font-mono text-xl sm:text-2xl font-bold transition-all outline-none bg-base-100 text-base-content"
      :class="[
        error
          ? 'border-error focus:border-error focus:ring-2 focus:ring-error/20'
          : digit
            ? 'border-primary/70 bg-primary/5 focus:border-primary focus:ring-2 focus:ring-primary/20'
            : 'border-base-300 hover:border-base-content/30 focus:border-primary focus:ring-2 focus:ring-primary/20',
        disabled ? 'opacity-60 cursor-not-allowed' : '',
      ]"
      @input="handleInput(idx, $event)"
      @keydown="handleKeydown(idx, $event)"
      @focus="($event.target as HTMLInputElement).select()"
    >
  </div>
</template>
