export interface SidebarTooltipState {
  label: string;
  top: number;
  left: number;
}

/** Manages a fixed-position tooltip next to hovered sidebar rail icons. */
export function useSidebarTooltip(enabled: () => boolean = () => true) {
  const activeTooltip = ref<SidebarTooltipState | null>(null);

  /** Positions a fixed tooltip to the right of the hovered or focused element. */
  function showTooltip(event: Event, label: string) {
    if (!enabled()) {
      return;
    }
    const target = event.currentTarget as HTMLElement | null;
    if (!target) {
      return;
    }
    const rect = target.getBoundingClientRect();
    activeTooltip.value = {
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    };
  }

  /** Clears the active sidebar tooltip. */
  function hideTooltip() {
    activeTooltip.value = null;
  }

  return {
    activeTooltip,
    showTooltip,
    hideTooltip,
  };
}
