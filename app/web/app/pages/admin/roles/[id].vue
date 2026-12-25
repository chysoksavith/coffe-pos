<script setup lang="ts">
import type { RoleFormPayload } from '~/components/admin/RoleForm.vue';
import type { ApiResponse, PermissionGroup, RoleItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const route = useRoute();
const api = useApi();
const toast = useToast();
const { t } = useI18n();

const roleId = computed(() => String(route.params.id ?? ''));
const loading = ref(true);
const saving = ref(false);
const role = ref<RoleItem | null>(null);
const permissionGroups = ref<PermissionGroup[]>([]);

/** Loads the target role and grouped permissions for editing. */
async function loadData() {
  loading.value = true;
  try {
    const [roleRes, permsRes] = await Promise.all([
      api<ApiResponse<RoleItem>>(`/roles/${roleId.value}`),
      api<ApiResponse<PermissionGroup[]>>('/permissions'),
    ]);
    role.value = roleRes.data;
    permissionGroups.value = permsRes.data;
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Role not found');
    await navigateTo('/admin/roles');
  } finally {
    loading.value = false;
  }
}

/** Saves role updates and redirects back to the roles list. */
async function handleUpdate(payload: RoleFormPayload) {
  saving.value = true;
  try {
    await api(`/roles/${roleId.value}`, {
      method: 'PATCH',
      body: {
        label: payload.label,
        description: payload.description,
        isDefault: payload.isDefault,
        permissionIds: payload.permissionIds,
      },
    });
    toast.success(t('admin.roleUpdated'));
    await navigateTo('/admin/roles');
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to update role');
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div v-if="loading" class="py-12 text-center text-base-content/60">
    <span class="loading loading-spinner loading-sm mr-2" />
    {{ t('common.loading') }}
  </div>

  <AdminRoleForm
    v-else-if="role"
    mode="edit"
    :initial-role="role"
    :permission-groups="permissionGroups"
    :saving="saving"
    @submit="handleUpdate"
  />
</template>
