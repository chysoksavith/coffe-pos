<script setup lang="ts">
import type { PermissionGroup, RoleItem } from '~/types/auth';

export interface RoleFormPayload {
  name: string;
  label: string;
  description: string;
  isDefault: boolean;
  permissionIds: string[];
}

const props = defineProps<{
  mode: 'create' | 'edit';
  initialRole?: RoleItem | null;
  permissionGroups: PermissionGroup[];
  saving: boolean;
}>();

const emit = defineEmits<{
  submit: [payload: RoleFormPayload];
}>();

const { t } = useI18n();

const permissionSearch = ref('');
const form = reactive<RoleFormPayload>({
  name: props.initialRole?.name ?? '',
  label: props.initialRole?.label ?? '',
  description: props.initialRole?.description ?? '',
  isDefault: props.initialRole?.isDefault ?? false,
  permissionIds: props.initialRole?.permissions.map((p) => p.id) ?? [],
});

watch(
  () => props.initialRole,
  (role) => {
    if (!role) return;
    form.name = role.name;
    form.label = role.label;
    form.description = role.description ?? '';
    form.isDefault = role.isDefault;
    form.permissionIds = role.permissions.map((p) => p.id);
  },
);

const filteredGroups = computed(() => {
  const query = permissionSearch.value.trim().toLowerCase();
  if (!query) return props.permissionGroups;

  return props.permissionGroups
    .map((group) => ({
      ...group,
      permissions: group.permissions.filter(
        (perm) =>
          perm.key.toLowerCase().includes(query) ||
          (perm.description ?? '').toLowerCase().includes(query) ||
          group.group.toLowerCase().includes(query),
      ),
    }))
    .filter((group) => group.permissions.length > 0);
});

/** Returns true if every permission in a group is currently selected. */
function isGroupFullySelected(group: PermissionGroup): boolean {
  return (
    group.permissions.length > 0 &&
    group.permissions.every((p) => form.permissionIds.includes(p.id))
  );
}

/** Selects or clears all permissions within a single resource group. */
function toggleGroupPermissions(group: PermissionGroup) {
  const groupIds = group.permissions.map((p) => p.id);
  if (isGroupFullySelected(group)) {
    form.permissionIds = form.permissionIds.filter(
      (id) => !groupIds.includes(id),
    );
  } else {
    form.permissionIds = [...new Set([...form.permissionIds, ...groupIds])];
  }
}

/** Emits the validated form payload to the parent page. */
function handleSubmit() {
  emit('submit', {
    name: form.name,
    label: form.label,
    description: form.description,
    isDefault: form.isDefault,
    permissionIds: [...form.permissionIds],
  });
}
</script>

<template>
  <form class="flex flex-col gap-5 w-full" @submit.prevent="handleSubmit">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-1">
        <NuxtLink
          to="/admin/roles"
          class="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/60 hover:text-primary transition-colors w-fit"
        >
          <i class="fa-solid fa-arrow-left text-[10px]" />
          <span>{{ t('admin.backToRoles') }}</span>
        </NuxtLink>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ mode === 'edit' ? t('admin.editRole') : t('admin.addRole') }}
        </h1>
        <p class="text-sm text-base-content/65">
          {{
            mode === 'edit'
              ? t('admin.editRoleSubtitle')
              : t('admin.createRoleSubtitle')
          }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UiButton to="/admin/roles" variant="ghost" size="sm" class="rounded-xl">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton
          type="submit"
          size="sm"
          :loading="saving"
          icon="fa-solid fa-check text-xs"
          class="rounded-xl"
        >
          {{ mode === 'edit' ? t('common.save') : t('common.create') }}
        </UiButton>
      </div>
    </div>

    <!-- Role Metadata Card -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold text-base-content">
          {{ t('admin.roleDetails') }}
        </h2>
        <span
          v-if="initialRole?.isSystem"
          class="badge badge-xs badge-neutral"
        >
          {{ t('common.system') }}
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput
          v-if="mode === 'create'"
          v-model="form.name"
          :label="t('admin.roleName')"
          :placeholder="t('admin.roleNamePlaceholder')"
          required
        />
        <FormInput
          v-else
          :model-value="form.name"
          :label="t('admin.roleName')"
          disabled
        />

        <FormInput
          v-model="form.label"
          :label="t('admin.roleLabel')"
          :placeholder="t('admin.roleLabelPlaceholder')"
          required
        />
      </div>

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
    </section>

    <!-- Permissions Matrix Card -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-bold text-base-content">
            {{ t('admin.rolePermissions') }}
          </h2>
          <p class="text-xs text-base-content/60 mt-0.5">
            {{
              t('admin.permissionsCount', { count: form.permissionIds.length })
            }}
          </p>
        </div>

        <div class="relative w-full sm:w-72">
          <i
            class="fa-solid fa-magnifying-glass text-xs text-base-content/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            v-model="permissionSearch"
            type="search"
            :placeholder="t('admin.searchPermissionsPlaceholder')"
            class="input input-sm w-full pl-8"
          />
        </div>
      </div>

      <div
        v-if="filteredGroups.length === 0"
        class="py-8 text-center text-sm text-base-content/60"
      >
        {{ t('common.noOptionsFound') }}
      </div>

      <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="group in filteredGroups"
          :key="group.group"
          class="rounded-xl bg-base-200/55 border border-base-300/60 p-4 flex flex-col gap-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span
              class="text-xs font-bold uppercase tracking-wider text-base-content/75"
            >
              {{ group.group }}
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs text-primary"
              @click="toggleGroupPermissions(group)"
            >
              {{
                isGroupFullySelected(group)
                  ? t('admin.clearAll')
                  : t('admin.selectAll')
              }}
            </button>
          </div>

          <div class="flex flex-col gap-2">
            <FormCheckbox
              v-for="perm in group.permissions"
              :key="perm.id"
              v-model="form.permissionIds"
              :value="perm.id"
              size="sm"
            >
              <div class="flex flex-col">
                <span class="font-mono text-xs font-semibold text-base-content">
                  {{ perm.key }}
                </span>
                <span
                  v-if="perm.description"
                  class="text-xs text-base-content/60"
                >
                  {{ perm.description }}
                </span>
              </div>
            </FormCheckbox>
          </div>
        </div>
      </div>
    </section>

    <!-- Bottom Actions -->
    <div class="flex items-center justify-end gap-2">
      <UiButton to="/admin/roles" variant="ghost" size="sm" class="rounded-xl">
        {{ t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        size="sm"
        :loading="saving"
        icon="fa-solid fa-check text-xs"
        class="rounded-xl"
      >
        {{ mode === 'edit' ? t('common.save') : t('common.create') }}
      </UiButton>
    </div>
  </form>
</template>
