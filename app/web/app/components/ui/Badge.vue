<script setup lang="ts">
type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'ghost';

type BadgeSize = 'xs' | 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'badge-neutral',
  primary: 'badge-primary',
  secondary: 'badge-secondary',
  accent: 'badge-accent',
  info: 'badge-info',
  success: 'badge-success',
  warning: 'badge-warning',
  error: 'badge-error',
  ghost: 'badge-ghost',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  xs: 'badge-xs',
  sm: 'badge-sm',
  md: 'badge-md',
  lg: 'badge-lg',
};

withDefaults(
  defineProps<{
    variant?: BadgeVariant;
    size?: BadgeSize;
    soft?: boolean;
    outline?: boolean;
    dot?: boolean;
    pulse?: boolean;
  }>(),
  {
    variant: 'neutral',
    size: 'sm',
    soft: true,
    outline: false,
    dot: false,
    pulse: false,
  },
);
</script>

<template>
  <span
    class="badge font-medium gap-1.5"
    :class="[
      VARIANT_CLASSES[variant],
      SIZE_CLASSES[size],
      {
        'badge-soft': soft && variant !== 'ghost',
        'badge-outline': outline,
      },
    ]"
  >
    <span
      v-if="dot"
      class="status status-xs bg-current"
      :class="{ 'animate-pulse': pulse }"
    />
    <slot />
  </span>
</template>
