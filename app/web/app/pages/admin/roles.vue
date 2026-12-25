<script setup lang="ts">
import type { ApiResponse, PermissionGroup, RoleItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canManageRoles = computed(() => hasPermission('role:manage'));
const loading = ref(true);
const saving = ref(false);
const roles = ref<RoleItem[]>([]);
const permissionGroups = ref<PermissionGroup[]>([]);

const showModal = ref(false);
const editingRole = ref<RoleItem | null>(null);
const form = reactive({
  name: '',
  label: '',
  description: '',
  isDefault: false,
  permissionIds: [] as string[],
});

/** Loads roles and grouped permissions from the API. */
async function loadData() {
  loading.value = true;
  try {
    const [rolesRes, permsRes] = await Promise.all([
      api<ApiResponse<RoleItem[]>>('/roles'),
      api<ApiResponse<PermissionGroup[]>>('/permissions'),
    ]);
    roles.value = rolesRes.data;
    permissionGroups.value = permsRes.data;
  } finally {
    loading.value = false;
  }
}

/** Opens the modal for creating a new custom role. */
function openCreateModal() {
  editingRole.value = null;
  form.name = '';
  form.label = '';
  form.description = '';
  form.isDefault = false;
  form.permissionIds = [];
  showModal.value = true;
}

/** Opens the modal populated with an existing role for editing. */
function openEditModal(role: RoleItem) {
  editingRole.value = role;
  form.name = role.name;
  form.label = role.label;
  form.description = role.description ?? '';
  form.isDefault = role.isDefault;
  form.permissionIds = role.permissions.map((p) => p.id);
  showModal.value = true;
}

/** Saves a newly created or updated role to the API. */
async function handleSaveRole() {
  saving.value = true;
  try {
    if (editingRole.value) {
      await api(`/roles/${editingRole.value.id}`, {
        method: 'PATCH',
        body: {
          label: form.label,
          description: form.description,
          isDefault: form.isDefault,
          permissionIds: form.permissionIds,
        },
      });
      toast.success(t('admin.roleUpdated'));
    } else {
      await api('/roles', {
        method: 'POST',
        body: {
          name: form.name,
          label: form.label,
          description: form.description,
          isDefault: form.isDefault,
          permissionIds: form.permissionIds,
        },
      });
      toast.success(t('admin.roleCreated'));
    }
    showModal.value = false;
    await loadData();
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to save role');
  } finally {
    saving.value = false;
  }
}

/** Deletes a non-system role after user confirmation. */
async function handleDeleteRole(role: RoleItem) {
  if (!confirm(t('admin.deleteRoleConfirm', { label: role.label }))) {
    return;
  }
  try {
    await api(`/roles/${role.id}`, { method: 'DELETE' });
    toast.success(t('admin.roleDeleted'));
    await loadData();
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to delete role');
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
          {{ t('admin.rolesAndPermissions') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('admin.rolesSubtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canManageRoles"
        size="sm"
        icon="fa-solid fa-plus text-xs"
        class="rounded-xl"
        @click="openCreateModal"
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
              variant="ghost"
              size="xs"
              icon="fa-solid fa-pen text-[10px]"
              @click="openEditModal(role)"
            >
              {{ t('common.edit') }}
            </UiButton>
            <UiButton
              v-if="!role.isSystem && role._count.users === 0"
              variant="ghost"
              size="xs"
              class="text-error"
              icon="fa-solid fa-trash text-[10px]"
              @click="handleDeleteRole(role)"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Create / Edit Role Modal -->
    <dialog class="modal" :class="{ 'modal-open': showModal }">
      <div class="modal-box rounded-2xl max-w-lg">
        <h3 class="text-lg font-bold text-base-content mb-4">
          {{ editingRole ? t('admin.editRole') : t('admin.addRole') }}
        </h3>
        <form class="flex flex-col gap-3" @submit.prevent="handleSaveRole">
          <FormInput
            v-if="!editingRole"
            v-model="form.name"
            :label="t('admin.roleName')"
            :placeholder="t('admin.roleNamePlaceholder')"
            required
          />
          <FormInput
            v-model="form.label"
            :label="t('admin.roleLabel')"
            :placeholder="t('admin.roleLabelPlaceholder')"
            required
          />
          <FormInput
            v-model="form.description"
            :label="t('admin.roleDescription')"
            :placeholder="t('admin.roleDescriptionPlaceholder')"
          />

          <FormCheckbox
            v-model="form.isDefault"
            :label="t('admin.roleDefault')"
            size="sm"
          />

          <div class="mt-2">
            <p class="text-xs font-semibold text-base-content/80 mb-2">
              {{ t('admin.rolePermissions') }}
            </p>
            <div class="flex flex-col gap-3 max-h-52 overflow-y-auto pr-1">
              <div
                v-for="group in permissionGroups"
                :key="group.group"
                class="rounded-xl bg-base-200/60 p-3"
              >
                <p
                  class="text-xs font-bold uppercase tracking-wider text-base-content/65 mb-2"
                >
                  {{ group.group }}
                </p>
                <div class="flex flex-col gap-1.5">
                  <FormCheckbox
                    v-for="perm in group.permissions"
                    :key="perm.id"
                    v-model="form.permissionIds"
                    :value="perm.id"
                    size="sm"
                  >
                    <span class="font-mono text-xs">{{ perm.key }}</span>
                    <span
                      v-if="perm.description"
                      class="text-xs text-base-content/60 ml-1.5"
                    >
                      — {{ perm.description }}
                    </span>
                  </FormCheckbox>
                </div>
              </div>
            </div>
          </div>

          <div class="modal-action mt-4">
            <UiButton variant="ghost" size="sm" @click="showModal = false">
              {{ t('common.cancel') }}
            </UiButton>
            <UiButton type="submit" size="sm" :loading="saving">
              {{ t('common.save') }}
            </UiButton>
          </div>
        </form>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="showModal = false">
          {{ t('common.close') }}
        </button>
      </form>
    </dialog>
  </div>
</template>
