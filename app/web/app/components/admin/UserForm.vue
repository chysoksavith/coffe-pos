<script setup lang="ts">
import type { ActiveBranchOption, AdminUserItem, RoleItem } from '~/types/auth';

export interface UserFormPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  roleId: string;
  branchIds: string[];
  defaultBranchId: string;
  isActive: boolean;
}

const props = defineProps<{
  mode: 'create' | 'edit';
  initialUser?: AdminUserItem | null;
  roles: RoleItem[];
  branches: ActiveBranchOption[];
  saving: boolean;
  isSelf?: boolean;
}>();

const emit = defineEmits<{
  submit: [payload: UserFormPayload];
}>();

const { t } = useI18n();

const form = reactive<UserFormPayload>({
  name: props.initialUser?.name ?? '',
  email: props.initialUser?.email ?? '',
  phone: props.initialUser?.phone ?? '',
  password: '',
  roleId: props.initialUser?.role?.id ?? '',
  branchIds: (props.initialUser?.branches ?? []).map((b) => b.branch.id),
  defaultBranchId:
    props.initialUser?.branches?.find((b) => b.isDefault)?.branch.id ??
    props.initialUser?.branches?.[0]?.branch.id ??
    '',
  isActive: props.initialUser?.isActive ?? true,
});

watch(
  () => props.initialUser,
  (u) => {
    if (!u) return;
    form.name = u.name;
    form.email = u.email;
    form.phone = u.phone ?? '';
    form.password = '';
    form.roleId = u.role.id;
    form.branchIds = (u.branches ?? []).map((b) => b.branch.id);
    form.defaultBranchId =
      u.branches?.find((b) => b.isDefault)?.branch.id ??
      u.branches?.[0]?.branch.id ??
      '';
    form.isActive = u.isActive;
  },
);

watch(
  () => form.branchIds,
  (ids) => {
    if (ids.length === 0) {
      form.defaultBranchId = '';
    } else if (!ids.includes(form.defaultBranchId)) {
      form.defaultBranchId = ids[0] ?? '';
    }
  },
  { deep: true },
);

const roleOptions = computed(() =>
  props.roles.map((r) => ({ label: r.label, value: r.id })),
);

const defaultBranchOptions = computed(() =>
  props.branches
    .filter((b) => form.branchIds.includes(b.id))
    .map((b) => ({ label: `${b.code} · ${b.name}`, value: b.id })),
);

/** Emits the validated staff form payload to the parent page. */
function handleSubmit() {
  emit('submit', {
    ...form,
    branchIds: [...form.branchIds],
  });
}
</script>

<template>
  <form class="flex flex-col gap-5 w-full" @submit.prevent="handleSubmit">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-1">
        <NuxtLink
          to="/admin/users"
          class="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/60 hover:text-primary transition-colors w-fit"
        >
          <i class="fa-solid fa-arrow-left text-[10px]" />
          <span>{{ t('admin.backToUsers') }}</span>
        </NuxtLink>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ mode === 'edit' ? t('admin.editUser') : t('admin.addUser') }}
        </h1>
        <p class="text-sm text-base-content/65">
          {{
            mode === 'edit'
              ? t('admin.editUserSubtitle')
              : t('admin.createUserSubtitle')
          }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UiButton to="/admin/users" variant="ghost" size="sm" class="rounded-xl">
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

    <!-- Staff Details -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('admin.userDetails') }}
      </h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput
          v-model="form.name"
          :label="t('auth.name')"
          :placeholder="t('auth.namePlaceholder')"
          required
        />
        <FormInput
          v-model="form.email"
          :label="t('auth.email')"
          type="email"
          :placeholder="t('auth.registerEmailPlaceholder')"
          :disabled="mode === 'edit'"
          required
        />
        <FormInput
          v-model="form.phone"
          :label="t('auth.phone')"
          type="tel"
          :placeholder="t('auth.phonePlaceholder')"
        />
        <FormInput
          v-if="mode === 'create'"
          v-model="form.password"
          :label="t('auth.password')"
          type="password"
          :placeholder="t('auth.passwordMinPlaceholder')"
          :hint="t('auth.passwordMinHint')"
          password-toggle
          required
        />
      </div>

      <FormCheckbox
        v-model="form.isActive"
        :label="t('admin.userActiveLabel')"
        :disabled="isSelf"
        size="sm"
      />
    </section>

    <!-- Role & Branch Access -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('admin.userAccess') }}
      </h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormSelect
          v-if="roles.length > 0"
          v-model="form.roleId"
          :label="t('admin.yourRole')"
          :options="roleOptions"
          :placeholder="t('common.default')"
          :clearable="mode === 'create'"
        />
        <FormSelect
          v-if="defaultBranchOptions.length > 0"
          v-model="form.defaultBranchId"
          :label="t('admin.defaultBranch')"
          :options="defaultBranchOptions"
          :searchable="false"
        />
      </div>

      <div v-if="branches.length > 0" class="flex flex-col gap-2">
        <p class="text-xs font-semibold text-base-content/80">
          {{ t('admin.assignedBranches') }}
        </p>
        <div
          class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 rounded-xl bg-base-200/55 border border-base-300/60 p-4"
        >
          <FormCheckbox
            v-for="branch in branches"
            :key="branch.id"
            v-model="form.branchIds"
            :value="branch.id"
            size="sm"
          >
            <span class="font-mono text-xs font-semibold mr-1.5">{{
              branch.code
            }}</span>
            <span class="text-sm">{{ branch.name }}</span>
          </FormCheckbox>
        </div>
      </div>
    </section>

    <!-- Optional Password Reset on Edit -->
    <section
      v-if="mode === 'edit'"
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('admin.resetPasswordSection') }}
      </h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput
          v-model="form.password"
          :label="t('admin.newPasswordLabel')"
          type="password"
          :placeholder="t('auth.passwordMinPlaceholder')"
          :hint="t('admin.newPasswordHint')"
          password-toggle
        />
      </div>
    </section>

    <!-- Bottom Actions -->
    <div class="flex items-center justify-end gap-2">
      <UiButton to="/admin/users" variant="ghost" size="sm" class="rounded-xl">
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
