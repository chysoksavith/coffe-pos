<script setup lang="ts">
import type { BranchFormPayload } from '~/components/admin/BranchForm.vue';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'branch:manage_all',
});

const api = useApi();
const toast = useToast();
const { loadBranches: refreshActiveBranches } = useActiveBranch();
const { t } = useI18n();

const saving = ref(false);

/** Creates a new branch and returns to the branches list. */
async function handleCreate(payload: BranchFormPayload) {
  saving.value = true;
  try {
    await api('/branches', {
      method: 'POST',
      body: payload,
    });
    toast.success(t('admin.branchCreated'));
    await refreshActiveBranches();
    await navigateTo('/admin/branches');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AdminBranchForm mode="create" :saving="saving" @submit="handleCreate" />
</template>
