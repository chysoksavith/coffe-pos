<script setup lang="ts">
const { locale } = useI18n();
const { theme } = useTheme();
useBranchAppearance();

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
  <AdminBranchAppearanceDrawer />
  <UiToastContainer />
</template>
