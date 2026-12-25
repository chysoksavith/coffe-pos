<script setup lang="ts">
import type { ApiResponse, PermissionGroup, RoleItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const { user, hasPermission } = useAuth();
const { t } = useI18n();

const loading = ref(true);
const totalBranches = ref(0);
const totalUsers = ref(0);
const totalRoles = ref(0);
const totalPermissions = ref(0);

/** Loads overview counters for branches, staff, roles, and active permissions. */
async function loadStats() {
  loading.value = true;
  try {
    const tasks: Promise<void>[] = [];

    if (hasPermission('branch:read')) {
      tasks.push(
        api<ApiResponse<unknown[]>>('/branches', {
          query: { page: 1, limit: 1 },
        }).then((res) => {
          totalBranches.value = res.meta?.total ?? res.data.length;
        }),
      );
    }

    if (hasPermission('user:read')) {
      tasks.push(
        api<ApiResponse<unknown[]>>('/users', {
          query: { page: 1, limit: 1 },
        }).then((res) => {
          totalUsers.value = res.meta?.total ?? res.data.length;
        }),
      );
    }

    if (hasPermission('role:read')) {
      tasks.push(
        api<ApiResponse<RoleItem[]>>('/roles').then((res) => {
          totalRoles.value = res.data.length;
        }),
      );
      tasks.push(
        api<ApiResponse<PermissionGroup[]>>('/permissions').then((res) => {
          totalPermissions.value = res.data.reduce(
            (sum, group) => sum + group.permissions.length,
            0,
          );
        }),
      );
    }

    await Promise.all(tasks);
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadStats();
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-base-content">
        {{ t('admin.welcomeTitle', { name: user?.name ?? 'Admin' }) }}
      </h1>
      <p class="text-sm text-base-content/65 mt-1">
        {{ t('admin.welcomeSubtitle') }}
      </p>
    </div>

    <!-- Summary Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex items-center gap-4 shadow-xs"
      >
        <div
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
        >
          <i class="fa-solid fa-store text-base" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-medium text-base-content/60">
            {{ t('admin.totalBranches') }}
          </p>
          <p class="text-2xl font-bold text-base-content mt-0.5">
            {{ loading ? '—' : totalBranches }}
          </p>
        </div>
      </div>

      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex items-center gap-4 shadow-xs"
      >
        <div
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary"
        >
          <i class="fa-solid fa-users text-base" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-medium text-base-content/60">
            {{ t('admin.totalUsers') }}
          </p>
          <p class="text-2xl font-bold text-base-content mt-0.5">
            {{ loading ? '—' : totalUsers }}
          </p>
        </div>
      </div>

      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex items-center gap-4 shadow-xs"
      >
        <div
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-info/10 text-info"
        >
          <i class="fa-solid fa-shield-halved text-base" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-medium text-base-content/60">
            {{ t('admin.totalRoles') }}
          </p>
          <p class="text-2xl font-bold text-base-content mt-0.5">
            {{ loading ? '—' : totalRoles }}
          </p>
        </div>
      </div>

      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex items-center gap-4 shadow-xs"
      >
        <div
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success"
        >
          <i class="fa-solid fa-key text-base" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-medium text-base-content/60">
            {{ t('admin.totalPermissions') }}
          </p>
          <p class="text-2xl font-bold text-base-content mt-0.5">
            {{ loading ? '—' : totalPermissions }}
          </p>
        </div>
      </div>
    </div>

    <!-- Quick Actions -->
    <div class="flex flex-col gap-3">
      <h2 class="text-sm font-semibold text-base-content/80">
        {{ t('admin.quickActions') }}
      </h2>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <NuxtLink
          v-if="hasPermission('branch:read')"
          to="/admin/branches"
          class="rounded-2xl bg-base-100 border border-base-300/80 p-5 hover:border-primary/50 hover:shadow-sm transition flex items-start gap-4"
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <i class="fa-solid fa-store" />
          </span>
          <div>
            <p class="font-semibold text-base-content">
              {{ t('admin.branches') }}
            </p>
            <p class="text-xs text-base-content/65 mt-1">
              {{ t('admin.manageBranchesDesc') }}
            </p>
          </div>
        </NuxtLink>
        <NuxtLink
          v-if="hasPermission('user:read')"
          to="/admin/users"
          class="rounded-2xl bg-base-100 border border-base-300/80 p-5 hover:border-primary/50 hover:shadow-sm transition flex items-start gap-4"
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <i class="fa-solid fa-users" />
          </span>
          <div>
            <p class="font-semibold text-base-content">{{ t('admin.users') }}</p>
            <p class="text-xs text-base-content/65 mt-1">
              {{ t('admin.manageUsersDesc') }}
            </p>
          </div>
        </NuxtLink>

        <NuxtLink
          v-if="hasPermission('role:read')"
          to="/admin/roles"
          class="rounded-2xl bg-base-100 border border-base-300/80 p-5 hover:border-primary/50 hover:shadow-sm transition flex items-start gap-4"
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <i class="fa-solid fa-shield-halved" />
          </span>
          <div>
            <p class="font-semibold text-base-content">
              {{ t('admin.rolesAndPermissions') }}
            </p>
            <p class="text-xs text-base-content/65 mt-1">
              {{ t('admin.manageRolesDesc') }}
            </p>
          </div>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
