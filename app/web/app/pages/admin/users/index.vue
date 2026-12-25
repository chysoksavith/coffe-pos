<script setup lang="ts">
import type {
  ActiveBranchOption,
  AdminUserItem,
  ApiResponse,
  RoleItem,
} from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const {
  user: currentUser,
  isImpersonating,
  hasPermission,
  impersonate,
  getDefaultRoute,
} = useAuth();
const { loadBranches: refreshActiveBranches } = useActiveBranch();
const { t } = useI18n();

const canManageUsers = computed(() => hasPermission('user:manage'));
const loading = ref(true);
const deleting = ref(false);
const impersonatingId = ref<string | null>(null);
const userToDelete = ref<AdminUserItem | null>(null);

const users = ref<AdminUserItem[]>([]);
const roles = ref<RoleItem[]>([]);
const branches = ref<ActiveBranchOption[]>([]);
const search = ref('');
const selectedRoleId = ref('');
const selectedBranchId = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadData();
  }, 300);
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

const roleFilterOptions = computed(() => [
  { label: t('admin.allRoles'), value: '' },
  ...roles.value.map((role) => ({ label: role.label, value: role.id })),
]);

const branchFilterOptions = computed(() => [
  { label: t('admin.allBranches'), value: '' },
  ...branches.value.map((branch) => ({
    label: `${branch.code} · ${branch.name}`,
    value: branch.id,
  })),
]);

/** Returns true if the current admin is allowed to sign in as the target user. */
function canImpersonate(target: AdminUserItem): boolean {
  if (!canManageUsers.value || isImpersonating.value) return false;
  if (!target.isActive || target.id === currentUser.value?.id) return false;
  if (
    target.role.name === 'super-admin' &&
    currentUser.value?.role?.name !== 'super-admin'
  ) {
    return false;
  }
  return true;
}

/** Loads staff users, roles, and accessible branches from the API. */
async function loadData() {
  loading.value = true;
  try {
    const [usersRes, rolesRes, branchesRes] = await Promise.all([
      api<ApiResponse<AdminUserItem[]>>('/users', {
        query: {
          page: 1,
          limit: 50,
          ...(search.value.trim() ? { search: search.value.trim() } : {}),
          ...(selectedRoleId.value ? { roleId: selectedRoleId.value } : {}),
          ...(selectedBranchId.value
            ? { branchId: selectedBranchId.value }
            : {}),
        },
      }),
      hasPermission('role:read')
        ? api<ApiResponse<RoleItem[]>>('/roles')
        : Promise.resolve({
            success: true,
            message: '',
            data: [] as RoleItem[],
          }),
      api<ApiResponse<ActiveBranchOption[]>>('/branches/my'),
    ]);
    users.value = usersRes.data;
    roles.value = rolesRes.data;
    branches.value = branchesRes.data;
  } finally {
    loading.value = false;
  }
}

/** Toggles a user's active/disabled status. */
async function handleToggleStatus(target: AdminUserItem) {
  try {
    await api(`/users/${target.id}/status`, {
      method: 'PATCH',
      body: { isActive: !target.isActive },
    });
    toast.success(t('admin.userStatusUpdated'));
    await loadData();
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to update status');
  }
}

/** Signs in as the target user and redirects to their default landing page. */
async function handleLoginAs(target: AdminUserItem) {
  impersonatingId.value = target.id;
  try {
    await impersonate(target.id);
    await refreshActiveBranches();
    toast.success(t('auth.impersonatedSuccess', { name: target.name }));
    await navigateTo(getDefaultRoute());
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to sign in as user');
  } finally {
    impersonatingId.value = null;
  }
}

/** Confirms and deletes the selected staff user account. */
async function confirmDeleteUser() {
  if (!userToDelete.value) return;
  deleting.value = true;
  try {
    await api(`/users/${userToDelete.value.id}`, { method: 'DELETE' });
    toast.success(t('admin.userDeleted'));
    userToDelete.value = null;
    await loadData();
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to delete user');
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.users') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('admin.usersSubtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canManageUsers"
        to="/admin/users/create"
        size="sm"
        icon="fa-solid fa-user-plus text-xs"
        class="rounded-xl"
      >
        {{ t('admin.addUser') }}
      </UiButton>
    </div>

    <!-- Filters -->
    <div
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
    >
      <div class="relative flex-1 min-w-[220px]">
        <i
          class="fa-solid fa-magnifying-glass text-xs text-base-content/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          v-model="search"
          type="text"
          :placeholder="t('admin.searchUsersPlaceholder')"
          class="input input-sm w-full pl-8 pr-8"
        />
        <button
          v-if="search"
          type="button"
          :aria-label="t('common.clearSelection')"
          class="absolute right-2.5 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-base-content transition-colors cursor-pointer"
          @click="search = ''"
        >
          <i class="fa-solid fa-xmark text-xs" />
        </button>
      </div>
      <div v-if="branches.length > 1" class="w-52">
        <FormSelect
          v-model="selectedBranchId"
          :options="branchFilterOptions"
          :placeholder="t('admin.allBranches')"
          size="sm"
          clearable
          @update:model-value="loadData"
        />
      </div>
      <div v-if="roles.length > 0" class="w-48">
        <FormSelect
          v-model="selectedRoleId"
          :options="roleFilterOptions"
          :placeholder="t('admin.allRoles')"
          size="sm"
          clearable
          @update:model-value="loadData"
        />
      </div>
    </div>

    <!-- Table -->
    <div
      class="rounded-2xl bg-base-100 border border-base-300/80 overflow-x-auto"
    >
      <table class="table table-sm">
        <thead>
          <tr>
            <th>{{ t('auth.name') }}</th>
            <th>{{ t('auth.email') }}</th>
            <th>{{ t('admin.assignedBranches') }}</th>
            <th>{{ t('admin.yourRole') }}</th>
            <th>{{ t('admin.lastLogin') }}</th>
            <th>{{ t('common.active') }}</th>
            <th v-if="canManageUsers" class="text-right">
              {{ t('common.actions') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td
              :colspan="canManageUsers ? 7 : 6"
              class="text-center py-8 text-base-content/60"
            >
              <span class="loading loading-spinner loading-sm mr-2" />
              {{ t('common.loading') }}
            </td>
          </tr>
          <tr v-else-if="users.length === 0">
            <td
              :colspan="canManageUsers ? 7 : 6"
              class="text-center py-8 text-base-content/60"
            >
              {{ t('common.noData') }}
            </td>
          </tr>
          <tr v-for="item in users" v-else :key="item.id">
            <td>
              <div class="font-medium text-base-content">{{ item.name }}</div>
              <div v-if="item.phone" class="text-xs text-base-content/55">
                {{ item.phone }}
              </div>
            </td>
            <td class="text-base-content/80">{{ item.email }}</td>
            <td>
              <div class="flex flex-wrap items-center gap-1">
                <template v-if="item.branches && item.branches.length > 0">
                  <span
                    v-for="ub in item.branches"
                    :key="ub.branch.id"
                    class="badge badge-xs font-mono"
                    :class="
                      ub.isDefault ? 'badge-primary badge-soft' : 'badge-ghost'
                    "
                  >
                    {{ ub.branch.code }}
                  </span>
                </template>
                <span v-else class="text-xs text-base-content/45">
                  {{ t('admin.noBranchAssigned') }}
                </span>
              </div>
            </td>
            <td>
              <span class="badge badge-sm badge-ghost">
                {{ item.role.label }}
              </span>
            </td>
            <td class="text-xs text-base-content/65">
              {{
                item.lastLoginAt
                  ? new Date(item.lastLoginAt).toLocaleString()
                  : t('admin.never')
              }}
            </td>
            <td>
              <span
                class="badge badge-sm"
                :class="item.isActive ? 'badge-success' : 'badge-error'"
              >
                {{ item.isActive ? t('common.active') : t('common.disabled') }}
              </span>
            </td>
            <td v-if="canManageUsers" class="text-right">
              <div class="inline-flex items-center justify-end gap-1">
                <UiButton
                  v-if="canImpersonate(item)"
                  variant="ghost"
                  size="xs"
                  class="text-primary"
                  icon="fa-solid fa-user-secret text-xs"
                  :loading="impersonatingId === item.id"
                  :title="t('admin.loginAsUser')"
                  :aria-label="t('admin.loginAsUser')"
                  @click="handleLoginAs(item)"
                />
                <UiButton
                  :to="`/admin/users/${item.id}`"
                  variant="ghost"
                  size="xs"
                  icon="fa-solid fa-pen text-[11px]"
                  :title="t('common.edit')"
                  :aria-label="t('common.edit')"
                />
                <UiButton
                  v-if="item.id !== currentUser?.id"
                  variant="ghost"
                  size="xs"
                  :class="item.isActive ? 'text-warning' : 'text-success'"
                  :icon="
                    item.isActive
                      ? 'fa-solid fa-ban text-[11px]'
                      : 'fa-solid fa-user-check text-[11px]'
                  "
                  :title="
                    item.isActive
                      ? t('admin.disableUser')
                      : t('admin.enableUser')
                  "
                  :aria-label="
                    item.isActive
                      ? t('admin.disableUser')
                      : t('admin.enableUser')
                  "
                  @click="handleToggleStatus(item)"
                />
                <UiButton
                  v-if="
                    item.id !== currentUser?.id &&
                    item.role.name !== 'super-admin'
                  "
                  variant="ghost"
                  size="xs"
                  class="text-error"
                  icon="fa-solid fa-trash text-[11px]"
                  :title="t('common.delete')"
                  :aria-label="t('common.delete')"
                  @click="userToDelete = item"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiConfirmModal
      :open="Boolean(userToDelete)"
      :title="t('admin.deleteUserTitle')"
      :message="
        t('admin.deleteUserConfirm', { name: userToDelete?.name ?? '' })
      "
      :loading="deleting"
      @cancel="userToDelete = null"
      @confirm="confirmDeleteUser"
    />
  </div>
</template>
