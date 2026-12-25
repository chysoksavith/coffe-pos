<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import type { ModifierGroupItem } from '~/types/menu';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const route = useRoute();
const api = useApi();
const toast = useToast();
const { t } = useI18n();

const loading = ref(true);
const submitting = ref(false);
const group = ref<ModifierGroupItem | null>(null);

/** Loads the modifier group by route ID. */
async function loadGroup() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<ModifierGroupItem>>(
      `/modifiers/${route.params.id}`,
    );
    group.value = res.data;
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Modifier group not found');
    await navigateTo('/admin/modifiers');
  } finally {
    loading.value = false;
  }
}

/** Updates the modifier group and its options. */
async function handleUpdate(payload: Record<string, unknown>) {
  submitting.value = true;
  try {
    await api(`/modifiers/${route.params.id}`, {
      method: 'PATCH',
      body: payload,
    });
    toast.success(t('menu.modifierUpdated'));
    await navigateTo('/admin/modifiers');
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to update modifier group');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadGroup();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('menu.editModifier') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.editModifierSubtitle') }}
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

    <div
      v-if="loading"
      class="rounded-2xl bg-base-100 border border-base-300/80 p-10 text-center"
    >
      <span class="loading loading-spinner loading-md text-primary" />
    </div>

    <AdminModifierForm
      v-else
      :initial-group="group"
      :submitting="submitting"
      @submit="handleUpdate"
    />
  </div>
</template>
