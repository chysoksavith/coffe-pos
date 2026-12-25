<script setup lang="ts">
const { isDark, toggleTheme } = useTheme();
const { t } = useI18n();

const label = computed(() =>
  isDark.value ? t('common.switchToLight') : t('common.switchToDark'),
);
</script>

<template>
  <button
    type="button"
    class="btn btn-ghost btn-sm btn-square rounded-xl border border-base-300/80 bg-base-200/70 text-base-content/75 hover:bg-base-200 hover:text-base-content"
    :aria-label="label"
    :title="label"
    @click="toggleTheme"
  >
    <i
      class="fa-solid text-sm transition-transform duration-200"
      :class="isDark ? 'fa-sun text-warning' : 'fa-moon'"
    />
  </button>
</template>
