<script setup lang="ts">
import type { ApiResponse, RoleItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'role:read',
});

const api = useApi();
const toast = useToast();
const { user, hasPermission } = useAuth();
const { t } = useI18n();

const canManageRoles = computed(() => hasPermission('role:manage'));
const isSuperAdmin = computed(() => user.value?.role?.name === 'super-admin');
const loading = ref(true);
const deleting = ref(false);
const roleToDelete = ref<RoleItem | null>(null);
const roles = ref<RoleItem[]>([]);

/** Loads all roles with assigned permissions and user counts. */
async function loadRoles() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<RoleItem[]>>('/roles');
    roles.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Opens the confirmation modal for deleting a custom role. */
function requestDeleteRole(role: RoleItem) {
  roleToDelete.value = role;
}

/** Confirms and deletes the selected non-system role. */
async function confirmDeleteRole() {
  if (!roleToDelete.value) return;
  deleting.value = true;
  try {
    await api(`/roles/${roleToDelete.value.id}`, { method: 'DELETE' });
    toast.success(t('admin.roleDeleted'));
    roleToDelete.value = null;
    await loadRoles();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void loadRoles();
});
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.rolesAndPermissions') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('admin.rolesSubtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canManageRoles"
        to="/admin/roles/create"
        size="sm"
        icon="fa-solid fa-plus text-xs"
        class="rounded-xl"
      >
        {{ t('admin.addRole') }}
      </UiButton>
    </div>

    <div v-if="loading" class="py-12 text-center text-base-content/60">
      <span class="loading loading-spinner loading-sm mr-2" />
      {{ t('common.loading') }}
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <div
        v-for="role in roles"
        :key="role.id"
        class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col justify-between gap-4 shadow-xs"
      >
        <div>
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="font-bold text-base-content">{{ role.label }}</h2>
              <p class="text-xs font-mono text-base-content/55">
                {{ role.name }}
              </p>
            </div>
            <div class="flex items-center gap-1">
              <span v-if="role.isSystem" class="badge badge-xs badge-neutral">
                {{ t('common.system') }}
              </span>
              <span v-if="role.isDefault" class="badge badge-xs badge-primary">
                {{ t('common.default') }}
              </span>
            </div>
          </div>

          <p
            v-if="role.description"
            class="text-xs text-base-content/70 mt-2 leading-relaxed"
          >
            {{ role.description }}
          </p>

          <div class="flex flex-wrap gap-1.5 mt-3">
            <span
              v-for="perm in role.permissions"
              :key="perm.id"
              class="badge badge-xs badge-ghost font-mono"
            >
              {{ perm.key }}
            </span>
          </div>
        </div>

        <div
          class="pt-3 border-t border-base-200 flex items-center justify-between text-xs text-base-content/60"
        >
          <div class="flex items-center gap-3">
            <span>{{ t('admin.usersCount', { count: role._count.users }) }}</span>
            <span>{{
              t('admin.permissionsCount', { count: role.permissions.length })
            }}</span>
          </div>

          <div v-if="canManageRoles" class="flex items-center gap-1">
            <UiButton
              v-if="role.name !== 'super-admin' || isSuperAdmin"
              :to="`/admin/roles/${role.id}`"
              variant="ghost"
              size="xs"
              icon="fa-solid fa-pen text-[10px]"
            >
              {{ t('common.edit') }}
            </UiButton>
            <UiButton
              v-if="!role.isSystem && role._count.users === 0"
              variant="ghost"
              size="xs"
              class="text-error"
              icon="fa-solid fa-trash text-[10px]"
              @click="requestDeleteRole(role)"
            />
          </div>
        </div>
      </div>
    </div>

    <UiConfirmModal
      :open="Boolean(roleToDelete)"
      :title="t('admin.deleteRoleTitle')"
      :message="
        t('admin.deleteRoleConfirm', { label: roleToDelete?.label ?? '' })
      "
      :loading="deleting"
      @cancel="roleToDelete = null"
      @confirm="confirmDeleteRole"
    />
  </div>
</template>
