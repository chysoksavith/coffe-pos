import { en } from '~/locales/en';
import { km } from '~/locales/km';

export type Locale = 'en' | 'km';

const messages = { en, km } as const;

type NestedKeyOf<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends Record<string, unknown>
    ? NestedKeyOf<T[K], `${Prefix}${K}.`>
    : `${Prefix}${K}`;
}[keyof T & string];

export type TranslationKey = NestedKeyOf<typeof en>;

function resolveKey(dict: Record<string, unknown>, key: string): string {
  const parts = key.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return key;
    }
  }
  return typeof current === 'string' ? current : key;
}

/** Provides reactive English/Khmer translation state persisted in a cookie. */
export function useI18n() {
  const locale = useCookie<Locale>('coffe_pos_locale', {
    default: () => 'en',
    sameSite: 'lax',
  });

  function t(
    key: TranslationKey,
    params?: Record<string, string | number>,
  ): string {
    const activeDict = messages[locale.value] ?? messages.en;
    let text = resolveKey(activeDict as unknown as Record<string, unknown>, key);

    if (params) {
      for (const [paramKey, paramValue] of Object.entries(params)) {
        text = text.replaceAll(`{${paramKey}}`, String(paramValue));
      }
    }

    return text;
  }

  function setLocale(next: Locale) {
    locale.value = next;
  }

  function toggleLocale() {
    locale.value = locale.value === 'en' ? 'km' : 'en';
  }

  return {
    locale,
    t,
    setLocale,
    toggleLocale,
  };
}
