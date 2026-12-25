<script setup lang="ts">
defineProps<{
  title: string;
  subtitle: string;
}>();

const { t } = useI18n();
</script>

<template>
  <main class="min-h-dvh bg-base-200/70 flex items-center justify-center p-4 sm:p-6">
    <div
      class="w-full max-w-4xl rounded-3xl bg-base-100 border border-base-300/80 shadow-xl shadow-black/5 overflow-hidden grid grid-cols-1 md:grid-cols-2"
    >
      <!-- Left Editorial Image Panel -->
      <div class="relative hidden md:block min-h-[520px] bg-base-200">
        <img
          src="/images/loginimg.jpeg"
          :alt="t('brand.name')"
          class="h-full w-full object-cover"
        />
        <div
          class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-7 text-white"
        >
          <div class="flex items-center gap-2.5 mb-2">
            <span
              class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-content shadow-xs"
            >
              <i class="fa-solid fa-mug-hot text-sm" />
            </span>
            <span class="text-lg font-bold tracking-tight">{{ t('brand.name') }}</span>
          </div>
          <p class="text-sm text-white/90 leading-relaxed">
            {{ t('brand.tagline') }}
          </p>
        </div>
      </div>

      <!-- Right Form Panel -->
      <div class="p-6 sm:p-10 flex flex-col justify-between gap-6">
        <div class="flex items-center justify-between gap-3">
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-2 text-sm font-semibold text-base-content/75 hover:text-primary transition-colors"
          >
            <span
              class="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-content"
            >
              <i class="fa-solid fa-mug-hot text-xs" />
            </span>
            <span>{{ t('brand.name') }}</span>
          </NuxtLink>

          <div class="flex items-center gap-2">
            <UiThemeSwitcher />
            <UiLanguageSwitcher />
          </div>
        </div>

        <div class="flex flex-col gap-5 my-auto py-2">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-base-content">
              {{ title }}
            </h1>
            <p class="text-sm text-base-content/65 mt-1 leading-relaxed">
              {{ subtitle }}
            </p>
          </div>

          <slot />
        </div>

        <div
          class="pt-2 border-t border-base-200/80 flex items-center justify-between text-xs text-base-content/60"
        >
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-1.5 hover:text-primary transition-colors"
          >
            <i class="fa-solid fa-arrow-left text-[10px]" />
            <span>{{ t('common.backToHome') }}</span>
          </NuxtLink>
          <slot name="footer" />
        </div>
      </div>
    </div>
  </main>
</template>
