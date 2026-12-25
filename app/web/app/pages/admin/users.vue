<script setup lang="ts">
import type { AdminUserItem, ApiResponse, RoleItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const { user: currentUser, hasPermission } = useAuth();
const { t } = useI18n();

const canManageUsers = computed(() => hasPermission('user:manage'));
const loading = ref(true);
const users = ref<AdminUserItem[]>([]);
const roles = ref<RoleItem[]>([]);
const search = ref('');
const selectedRoleId = ref('');

const showCreateModal = ref(false);
const creating = ref(false);
const newUser = reactive({
  name: '',
  email: '',
  phone: '',
  password: '',
  roleId: '',
});

/** Loads staff users and available roles from the API. */
async function loadData() {
  loading.value = true;
  try {
    const [usersRes, rolesRes] = await Promise.all([
      api<ApiResponse<AdminUserItem[]>>('/users', {
        query: {
          page: 1,
          limit: 50,
          ...(search.value.trim() ? { search: search.value.trim() } : {}),
          ...(selectedRoleId.value ? { roleId: selectedRoleId.value } : {}),
        },
      }),
      hasPermission('role:read')
        ? api<ApiResponse<RoleItem[]>>('/roles')
        : Promise.resolve({ success: true, message: '', data: [] as RoleItem[] }),
    ]);
    users.value = usersRes.data;
    roles.value = rolesRes.data;
  } finally {
    loading.value = false;
  }
}

/** Creates a new staff user account from the modal form. */
async function handleCreateUser() {
  creating.value = true;
  try {
    await api('/users', {
      method: 'POST',
      body: {
        name: newUser.name,
        email: newUser.email,
        password: newUser.password,
        ...(newUser.phone.trim() ? { phone: newUser.phone.trim() } : {}),
        ...(newUser.roleId ? { roleId: newUser.roleId } : {}),
      },
    });
    toast.success(t('admin.userCreated'));
    showCreateModal.value = false;
    newUser.name = '';
    newUser.email = '';
    newUser.phone = '';
    newUser.password = '';
    newUser.roleId = '';
    await loadData();
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to create user');
  } finally {
    creating.value = false;
  }
}

/** Updates a user's assigned role. */
async function handleRoleChange(target: AdminUserItem, roleId: string) {
  try {
    await api(`/users/${target.id}/role`, {
      method: 'PATCH',
      body: { roleId },
    });
    toast.success(t('admin.userRoleUpdated'));
    await loadData();
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to update role');
    await loadData();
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

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="flex flex-col gap-5">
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
        size="sm"
        icon="fa-solid fa-user-plus text-xs"
        class="rounded-xl"
        @click="showCreateModal = true"
      >
        {{ t('admin.addUser') }}
      </UiButton>
    </div>

    <!-- Filters -->
    <form
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
      @submit.prevent="loadData"
    >
      <input
        v-model="search"
        type="search"
        :placeholder="t('admin.searchUsersPlaceholder')"
        class="input input-sm flex-1 min-w-[200px]"
      />
      <select
        v-if="roles.length > 0"
        v-model="selectedRoleId"
        class="select select-sm w-44"
        @change="loadData"
      >
        <option value="">{{ t('admin.allRoles') }}</option>
        <option v-for="role in roles" :key="role.id" :value="role.id">
          {{ role.label }}
        </option>
      </select>
      <UiButton type="submit" size="sm" variant="neutral" class="rounded-xl">
        <i class="fa-solid fa-magnifying-glass text-xs" />
        <span>{{ t('common.search') }}</span>
      </UiButton>
    </form>

    <!-- Table -->
    <div
      class="rounded-2xl bg-base-100 border border-base-300/80 overflow-x-auto"
    >
      <table class="table table-sm">
        <thead>
          <tr>
            <th>{{ t('auth.name') }}</th>
            <th>{{ t('auth.email') }}</th>
            <th>{{ t('admin.yourRole') }}</th>
            <th>{{ t('admin.lastLogin') }}</th>
            <th>{{ t('common.active') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td colspan="5" class="text-center py-8 text-base-content/60">
              <span class="loading loading-spinner loading-sm mr-2" />
              {{ t('common.loading') }}
            </td>
          </tr>
          <tr v-else-if="users.length === 0">
            <td colspan="5" class="text-center py-8 text-base-content/60">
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
              <select
                v-if="canManageUsers && roles.length > 0"
                :value="item.role.id"
                class="select select-xs w-40"
                @change="
                  handleRoleChange(
                    item,
                    ($event.target as HTMLSelectElement).value,
                  )
                "
              >
                <option v-for="role in roles" :key="role.id" :value="role.id">
                  {{ role.label }}
                </option>
              </select>
              <span v-else class="badge badge-sm badge-ghost">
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
              <button
                type="button"
                class="badge badge-sm cursor-pointer"
                :class="item.isActive ? 'badge-success' : 'badge-error'"
                :disabled="!canManageUsers || item.id === currentUser?.id"
                @click="handleToggleStatus(item)"
              >
                {{ item.isActive ? t('common.active') : t('common.disabled') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Create Staff Modal -->
    <dialog class="modal" :class="{ 'modal-open': showCreateModal }">
      <div class="modal-box rounded-2xl max-w-md">
        <h3 class="text-lg font-bold text-base-content mb-4">
          {{ t('admin.addUser') }}
        </h3>
        <form class="flex flex-col gap-3" @submit.prevent="handleCreateUser">
          <FormInput
            v-model="newUser.name"
            :label="t('auth.name')"
            :placeholder="t('auth.namePlaceholder')"
            required
          />
          <FormInput
            v-model="newUser.email"
            :label="t('auth.email')"
            type="email"
            :placeholder="t('auth.registerEmailPlaceholder')"
            required
          />
          <FormInput
            v-model="newUser.phone"
            :label="t('auth.phone')"
            type="tel"
            :placeholder="t('auth.phonePlaceholder')"
          />
          <FormInput
            v-model="newUser.password"
            :label="t('auth.password')"
            type="password"
            :placeholder="t('auth.passwordMinPlaceholder')"
            password-toggle
            required
          />
          <FormField v-if="roles.length > 0" :label="t('admin.yourRole')">
            <select v-model="newUser.roleId" class="select w-full">
              <option value="">{{ t('common.default') }}</option>
              <option v-for="role in roles" :key="role.id" :value="role.id">
                {{ role.label }}
              </option>
            </select>
          </FormField>

          <div class="modal-action mt-4">
            <UiButton
              variant="ghost"
              size="sm"
              @click="showCreateModal = false"
            >
              {{ t('common.cancel') }}
            </UiButton>
            <UiButton type="submit" size="sm" :loading="creating">
              {{ t('common.create') }}
            </UiButton>
          </div>
        </form>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="showCreateModal = false">
          {{ t('common.close') }}
        </button>
      </form>
    </dialog>
  </div>
</template>
