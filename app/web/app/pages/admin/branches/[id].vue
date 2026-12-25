<script setup lang="ts">
import type { BranchFormPayload } from '~/components/admin/BranchForm.vue';
import type { ApiResponse, BranchItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const route = useRoute();
const api = useApi();
const toast = useToast();
const { loadBranches: refreshActiveBranches } = useActiveBranch();
const { t } = useI18n();

const branchId = computed(() => String(route.params.id ?? ''));
const loading = ref(true);
const saving = ref(false);
const branch = ref<BranchItem | null>(null);

/** Loads the target branch details for editing. */
async function loadBranch() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<BranchItem>>(`/branches/${branchId.value}`);
    branch.value = res.data;
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Branch not found');
    await navigateTo('/admin/branches');
  } finally {
    loading.value = false;
  }
}

/** Saves branch updates and redirects back to the branches list. */
async function handleUpdate(payload: BranchFormPayload) {
  saving.value = true;
  try {
    await api(`/branches/${branchId.value}`, {
      method: 'PATCH',
      body: payload,
    });
    toast.success(t('admin.branchUpdated'));
    await refreshActiveBranches();
    await navigateTo('/admin/branches');
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to update branch');
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadBranch();
});
</script>

<template>
  <div v-if="loading" class="py-12 text-center text-base-content/60">
    <span class="loading loading-spinner loading-sm mr-2" />
    {{ t('common.loading') }}
  </div>

  <AdminBranchForm
    v-else-if="branch"
    mode="edit"
    :initial-branch="branch"
    :saving="saving"
    @submit="handleUpdate"
  />
</template>
