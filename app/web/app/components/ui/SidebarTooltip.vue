<script setup lang="ts">
import type { SidebarTooltipState } from '~/composables/useSidebarTooltip';

defineProps<{
  tooltip: SidebarTooltipState | null;
}>();
</script>

<template>
  <Teleport to="body">
    <div
      v-if="tooltip"
      role="tooltip"
      class="fixed z-50 -translate-y-1/2 pointer-events-none px-2.5 py-1.5 rounded-lg bg-neutral text-neutral-content text-xs font-medium shadow-md whitespace-nowrap"
      :style="{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }"
    >
      {{ tooltip.label }}
    </div>
  </Teleport>
</template>
