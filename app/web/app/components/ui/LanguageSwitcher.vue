<script setup lang="ts">
const { locale, setLocale, t } = useI18n();
</script>

<template>
  <div
    class="inline-flex items-center rounded-xl border border-base-300/80 bg-base-200/70 p-0.5 text-xs font-semibold"
    role="group"
    :aria-label="t('common.language')"
  >
    <button
      type="button"
      class="rounded-lg px-2 py-1 transition cursor-pointer"
      :class="
        locale === 'en'
          ? 'bg-base-100 text-base-content shadow-xs'
          : 'text-base-content/60 hover:text-base-content'
      "
      @click="setLocale('en')"
    >
      EN
    </button>
    <button
      type="button"
      class="rounded-lg px-2 py-1 transition cursor-pointer"
      :class="
        locale === 'km'
          ? 'bg-base-100 text-primary shadow-xs'
          : 'text-base-content/60 hover:text-base-content'
      "
      @click="setLocale('km')"
    >
      ខ្មែរ
    </button>
  </div>
</template>
