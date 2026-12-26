import tailwindcss from '@tailwindcss/vite';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: [
    '~/assets/css/main.css',
    '@fortawesome/fontawesome-free/css/all.min.css',
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  app: {
    htmlAttrs: {
      'data-theme': 'light',
    },
    head: {
      title: 'Coffe POS',
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Kantumruy+Pro:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
        },
      ],
    },
  },
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:3001/api/v1',
      queryDebug: process.env.NUXT_PUBLIC_QUERY_DEBUG === 'true',
      allowPublicRegister:
        process.env.NUXT_PUBLIC_ALLOW_PUBLIC_REGISTER === 'true',
      enableCustomerDisplay:
        process.env.NUXT_PUBLIC_ENABLE_CUSTOMER_DISPLAY !== 'false',
    },
  },
});
