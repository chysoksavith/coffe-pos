export type AppTheme = 'light' | 'dark';

/** Manages persisted Light/Dark DaisyUI theme preference via SSR-safe cookie. */
export function useTheme() {
  const theme = useCookie<AppTheme>('coffe_pos_theme', {
    default: () => 'light',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
  });

  const isDark = computed(() => theme.value === 'dark');

  /** Sets the active application theme explicitly. */
  function setTheme(next: AppTheme) {
    theme.value = next;
  }

  /** Toggles between light and dark themes. */
  function toggleTheme() {
    theme.value = theme.value === 'dark' ? 'light' : 'dark';
  }

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
  };
}
