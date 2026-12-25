<script setup lang="ts">
import { NuxtLink } from '#components';

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'ghost'
  | 'link';

type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    to?: string;
    type?: 'button' | 'submit' | 'reset';
    variant?: ButtonVariant;
    size?: ButtonSize;
    outline?: boolean;
    block?: boolean;
    circle?: boolean;
    square?: boolean;
    loading?: boolean;
    disabled?: boolean;
    icon?: string;
  }>(),
  {
    type: 'button',
    variant: 'primary',
    size: 'md',
  },
);

const isDisabled = computed(() => props.disabled || props.loading);
</script>

<template>
  <component
    :is="to ? NuxtLink : 'button'"
    :to="to"
    :type="to ? undefined : type"
    :disabled="to ? undefined : isDisabled"
    class="btn gap-2"
    :class="[
      `btn-${variant}`,
      size !== 'md' ? `btn-${size}` : '',
      {
        'btn-outline': outline,
        'btn-block': block,
        'btn-circle': circle,
        'btn-square': square,
        'btn-disabled': to && isDisabled,
      },
    ]"
    v-bind="$attrs"
  >
    <span v-if="loading" class="loading loading-spinner loading-xs" />
    <i v-else-if="icon" :class="icon" aria-hidden="true" />
    <slot />
  </component>
</template>
