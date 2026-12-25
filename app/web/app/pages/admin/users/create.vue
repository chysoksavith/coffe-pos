<script setup lang="ts">
import type { UserFormPayload } from '~/components/admin/UserForm.vue';
import type { ActiveBranchOption, ApiResponse, RoleItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'user:manage',
});

const api = useApi();
const toast = useToast();
const { hasPermission, canManageAllBranches } = useAuth();
const { t } = useI18n();

const loading = ref(true);
const saving = ref(false);
const roles = ref<RoleItem[]>([]);
const branches = ref<ActiveBranchOption[]>([]);

/** Loads roles and accessible branches for the create staff form. */
async function loadOptions() {
  loading.value = true;
  try {
    const [rolesRes, branchesRes] = await Promise.all([
      hasPermission('role:read')
        ? api<ApiResponse<RoleItem[]>>('/roles')
        : Promise.resolve({
            success: true,
            message: '',
            data: [] as RoleItem[],
          }),
      canManageAllBranches.value
        ? api<ApiResponse<ActiveBranchOption[]>>('/branches', {
            query: { page: 1, limit: 100 },
          })
        : api<ApiResponse<ActiveBranchOption[]>>('/branches/my'),
    ]);
    roles.value = rolesRes.data;
    branches.value = branchesRes.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Creates a new staff user and redirects back to the staff list. */
async function handleCreate(payload: UserFormPayload) {
  saving.value = true;
  try {
    await api('/users', {
      method: 'POST',
      body: {
        name: payload.name,
        email: payload.email,
        password: payload.password,
        isActive: payload.isActive,
        ...(payload.phone.trim() ? { phone: payload.phone.trim() } : {}),
        ...(payload.roleId ? { roleId: payload.roleId } : {}),
        ...(payload.branchIds.length > 0
          ? {
              branchIds: payload.branchIds,
              defaultBranchId: payload.defaultBranchId || payload.branchIds[0],
            }
          : {}),
      },
    });
    toast.success(t('admin.userCreated'));
    await navigateTo('/admin/users');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadOptions();
});
</script>

<template>
  <div v-if="loading" class="py-12 text-center text-base-content/60">
    <span class="loading loading-spinner loading-sm mr-2" />
    {{ t('common.loading') }}
  </div>

  <AdminUserForm
    v-else
    mode="create"
    :roles="roles"
    :branches="branches"
    :saving="saving"
    @submit="handleCreate"
  />
</template>
