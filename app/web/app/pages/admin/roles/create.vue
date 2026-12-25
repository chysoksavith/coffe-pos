<script setup lang="ts">
import type { RoleFormPayload } from '~/components/admin/RoleForm.vue';
import type { ApiResponse, PermissionGroup } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'role:manage',
});

const api = useApi();
const toast = useToast();
const { t } = useI18n();

const loading = ref(true);
const saving = ref(false);
const permissionGroups = ref<PermissionGroup[]>([]);

/** Loads all grouped permissions for the role creation form. */
async function loadPermissions() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<PermissionGroup[]>>('/permissions');
    permissionGroups.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Submits a new role to the API and redirects back to the roles list. */
async function handleCreate(payload: RoleFormPayload) {
  saving.value = true;
  try {
    await api('/roles', {
      method: 'POST',
      body: payload,
    });
    toast.success(t('admin.roleCreated'));
    await navigateTo('/admin/roles');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadPermissions();
});
</script>

<template>
  <div v-if="loading" class="py-12 text-center text-base-content/60">
    <span class="loading loading-spinner loading-sm mr-2" />
    {{ t('common.loading') }}
  </div>

  <AdminRoleForm
    v-else
    mode="create"
    :permission-groups="permissionGroups"
    :saving="saving"
    @submit="handleCreate"
  />
</template>
