/** Returns an API fetch client that attaches auth tokens and handles 401/429 responses. */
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
    onResponseError({ request, response }) {
      if (!import.meta.client) {
        return;
      }

      if (response.status === 401) {
        const url = typeof request === 'string' ? request : request.url;
        const isAuthEndpoint =
          url.includes('/auth/login') ||
          url.includes('/auth/register') ||
          url.includes('/auth/password') ||
          url.includes('/auth/logout');
        if (!isAuthEndpoint) {
          token.value = null;
          useState('auth_user').value = null;
          useState('active_branches').value = [];
          useCookie<string | null>('coffe_pos_branch_id').value = null;
          void navigateTo('/login');
        }
        return;
      }

      if (response.status !== 429) {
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
