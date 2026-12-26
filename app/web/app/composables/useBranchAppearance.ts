import type { BranchFontSize } from '~/types/auth';

const FONT_SIZE_MAP: Record<BranchFontSize, string> = {
  sm: '14px',
  md: '',
  lg: '18px',
};

/** Computes a readable foreground color (#ffffff or #111827) for a hex background. */
function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Relative luminance (WCAG)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#111827' : '#ffffff';
}

/** Applies primary color and root font size CSS overrides on the document root. */
export function applyBranchAppearance(
  primaryColor?: string | null,
  fontSize?: BranchFontSize | null,
) {
  if (!import.meta.client) return;
  const root = document.documentElement;

  const trimmedColor = primaryColor?.trim();
  if (trimmedColor && /^#[0-9a-fA-F]{6}$/.test(trimmedColor)) {
    root.style.setProperty('--color-primary', trimmedColor);
    root.style.setProperty(
      '--color-primary-content',
      getContrastTextColor(trimmedColor),
    );
  } else {
    root.style.removeProperty('--color-primary');
    root.style.removeProperty('--color-primary-content');
  }

  const sizeValue = fontSize ? FONT_SIZE_MAP[fontSize] : '';
  if (sizeValue) {
    root.style.fontSize = sizeValue;
  } else {
    root.style.removeProperty('font-size');
  }
}

/** Synchronizes document root appearance with the currently active branch. */
export function useBranchAppearance() {
  const { activeBranch } = useActiveBranch();
  const drawerOpen = useState<boolean>(
    'branch_appearance_drawer_open',
    () => false,
  );

  watch(
    () => [activeBranch.value?.primaryColor, activeBranch.value?.fontSize] as const,
    ([color, size]) => {
      applyBranchAppearance(color, size);
    },
    { immediate: true },
  );

  return {
    drawerOpen,
    openDrawer: () => {
      drawerOpen.value = true;
    },
    closeDrawer: () => {
      drawerOpen.value = false;
    },
    applyAppearance: applyBranchAppearance,
  };
}
