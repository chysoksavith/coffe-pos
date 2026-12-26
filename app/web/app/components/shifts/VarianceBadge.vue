<script setup lang="ts">
import { formatDeltaCents } from '~/types/menu';

const props = withDefaults(
  defineProps<{
    cents: number | null;
    verbose?: boolean;
  }>(),
  {
    verbose: false,
  },
);

const { t } = useI18n();

const variant = computed(() => {
  if (props.cents === null) return 'ghost';
  if (props.cents === 0) return 'success';
  if (props.cents > 0) return 'info';
  return 'error';
});

const label = computed(() => {
  if (props.cents === null) return '—';
  if (props.cents === 0) return t('shifts.varianceBalanced');
  const delta = formatDeltaCents(props.cents);
  if (!props.verbose) return delta;
  return props.cents > 0
    ? `${t('shifts.varianceOver')} (${delta})`
    : `${t('shifts.varianceShort')} (${delta})`;
});
</script>

<template>
  <UiBadge :variant="variant" size="sm" class="tabular-nums">
    {{ label }}
  </UiBadge>
</template>
