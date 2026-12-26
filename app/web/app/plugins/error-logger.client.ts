/** Captures unhandled Vue/browser errors and reports them to the API error log endpoint. */
export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const recentMessages = new Map<string, number>();

  /** Sends a deduplicated frontend error report without throwing. */
  function reportClientError(
    message: string,
    stack?: string,
    context?: Record<string, unknown>,
  ) {
    const cleanMessage = message.trim() || 'Unknown frontend error';
    const now = Date.now();
    const lastSent = recentMessages.get(cleanMessage) ?? 0;
    if (now - lastSent < 5000) {
      return;
    }
    recentMessages.set(cleanMessage, now);

    void $fetch(`${config.public.apiBase}/error-logs/report`, {
      method: 'POST',
      body: {
        source: 'WEB',
        level: 'ERROR',
        path: window.location.pathname + window.location.search,
        message: cleanMessage.slice(0, 2000),
        stack: stack?.slice(0, 10000),
        context: {
          ...context,
          userAgent: navigator.userAgent,
        },
      },
    }).catch(() => undefined);
  }

  const prevErrorHandler = nuxtApp.vueApp.config.errorHandler;
  nuxtApp.vueApp.config.errorHandler = (err, _instance, info) => {
    const errorObj = err instanceof Error ? err : new Error(String(err));
    reportClientError(errorObj.message, errorObj.stack, { vueInfo: info });
    if (typeof prevErrorHandler === 'function') {
      prevErrorHandler(err, _instance, info);
    }
  };

  window.addEventListener('error', (event) => {
    const errorObj = event.error instanceof Error ? event.error : null;
    reportClientError(
      errorObj?.message ?? event.message ?? 'Window error',
      errorObj?.stack,
      { filename: event.filename, lineno: event.lineno, colno: event.colno },
    );
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const errorObj = reason instanceof Error ? reason : null;
    reportClientError(
      errorObj?.message ?? String(reason ?? 'Unhandled promise rejection'),
      errorObj?.stack,
      { type: 'unhandledrejection' },
    );
  });
});
