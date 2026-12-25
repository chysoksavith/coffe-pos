<script setup lang="ts">
const { locale } = useI18n();
const { theme } = useTheme();

useHead({
  htmlAttrs: {
    lang: locale,
    'data-theme': theme,
  },
});
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <UiToastContainer />
</template>
