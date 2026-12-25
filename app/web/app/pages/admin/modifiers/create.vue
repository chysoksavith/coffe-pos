<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const { t } = useI18n();

const submitting = ref(false);

/** Creates a new modifier group and navigates back to the modifiers list. */
async function handleCreate(payload: Record<string, unknown>) {
  submitting.value = true;
  try {
    await api('/modifiers', { method: 'POST', body: payload });
    toast.success(t('menu.modifierCreated'));
    await navigateTo('/admin/modifiers');
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to create modifier group');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('menu.addModifier') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.createModifierSubtitle') }}
        </p>
      </div>

      <UiButton
        to="/admin/modifiers"
        variant="ghost"
        size="sm"
        icon="fa-solid fa-arrow-left text-xs"
        class="rounded-xl"
      >
        {{ t('menu.backToModifiers') }}
      </UiButton>
    </div>

    <AdminModifierForm :submitting="submitting" @submit="handleCreate" />
  </div>
</template>
