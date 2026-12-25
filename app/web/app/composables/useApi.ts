/** Returns an API fetch client that attaches auth tokens and notifies on rate limits. */
export const useApi = () => {
  const config = useRuntimeConfig();
  const token = useCookie<string | null>('coffe_pos_token');
  const toast = useToast();
  const { t } = useI18n();

  return $fetch.create({
    baseURL: config.public.apiBase,
    onRequest({ options }) {
      if (!token.value) {
        return;
      }
      const headers = new Headers(options.headers);
      headers.set('Authorization', `Bearer ${token.value}`);
      options.headers = headers;
    },
    onResponseError({ response }) {
      if (!import.meta.client || response.status !== 429) {
        return;
      }

      const retryAfterRaw = response.headers.get('Retry-After');
      const retryAfterSeconds = retryAfterRaw
        ? Number.parseInt(retryAfterRaw, 10)
        : NaN;
      const message =
        Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? t('common.rateLimitedWithRetry', { seconds: retryAfterSeconds })
          : t('common.rateLimited');

      toast.warning(message, 5000);
    },
  });
};
