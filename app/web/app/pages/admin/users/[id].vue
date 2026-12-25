<script setup lang="ts">
import type { UserFormPayload } from '~/components/admin/UserForm.vue';
import type {
  ActiveBranchOption,
  AdminUserItem,
  ApiResponse,
  RoleItem,
} from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'user:manage',
});

const route = useRoute();
const api = useApi();
const toast = useToast();
const { user: currentUser, hasPermission, canManageAllBranches } = useAuth();
const { t } = useI18n();

const userId = computed(() => String(route.params.id ?? ''));
const loading = ref(true);
const saving = ref(false);
const targetUser = ref<AdminUserItem | null>(null);
const roles = ref<RoleItem[]>([]);
const branches = ref<ActiveBranchOption[]>([]);

/** Loads the target staff user, roles, and accessible branches for editing. */
async function loadData() {
  loading.value = true;
  try {
    const [userRes, rolesRes, branchesRes] = await Promise.all([
      api<ApiResponse<AdminUserItem>>(`/users/${userId.value}`),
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
    targetUser.value = userRes.data;
    roles.value = rolesRes.data;
    branches.value = branchesRes.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
    await navigateTo('/admin/users');
  } finally {
    loading.value = false;
  }
}

/** Applies profile, role, status, branch, and optional password updates. */
async function handleUpdate(payload: UserFormPayload) {
  if (!targetUser.value) return;
  saving.value = true;
  try {
    const tasks: Promise<unknown>[] = [
      api(`/users/${userId.value}`, {
        method: 'PATCH',
        body: {
          name: payload.name,
          phone: payload.phone,
        },
      }),
      api(`/users/${userId.value}/branches`, {
        method: 'PUT',
        body: {
          branchIds: payload.branchIds,
          ...(payload.defaultBranchId
            ? { defaultBranchId: payload.defaultBranchId }
            : {}),
        },
      }),
    ];

    if (payload.roleId && payload.roleId !== targetUser.value.role.id) {
      tasks.push(
        api(`/users/${userId.value}/role`, {
          method: 'PATCH',
          body: { roleId: payload.roleId },
        }),
      );
    }

    if (
      payload.isActive !== targetUser.value.isActive &&
      userId.value !== currentUser.value?.id
    ) {
      tasks.push(
        api(`/users/${userId.value}/status`, {
          method: 'PATCH',
          body: { isActive: payload.isActive },
        }),
      );
    }

    if (payload.password.trim()) {
      tasks.push(
        api(`/users/${userId.value}/password`, {
          method: 'PATCH',
          body: { newPassword: payload.password.trim() },
        }),
      );
    }

    await Promise.all(tasks);
    toast.success(t('admin.userUpdated'));
    await navigateTo('/admin/users');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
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

  <AdminUserForm
    v-else-if="targetUser"
    mode="edit"
    :initial-user="targetUser"
    :roles="roles"
    :branches="branches"
    :saving="saving"
    :is-self="userId === currentUser?.id"
    @submit="handleUpdate"
  />
</template>
