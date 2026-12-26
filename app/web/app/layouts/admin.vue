<script setup lang="ts">
import type { AdminNavItem } from '~/components/admin/Sidebar.vue';

const route = useRoute();
const { hasPermission, user, isImpersonating, exitImpersonation } = useAuth();
const { loadBranches } = useActiveBranch();
const toast = useToast();
const { t } = useI18n();

const sidebarCollapsed = ref(false);
const exitingImpersonation = ref(false);

/** Restores the original admin session from the impersonation banner. */
async function handleReturnToAdmin() {
  exitingImpersonation.value = true;
  try {
    await exitImpersonation();
    await loadBranches();
    toast.success(t('auth.returnedToAdmin'));
    await navigateTo('/admin/users');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('auth.returnToAdminFailed')));
  } finally {
    exitingImpersonation.value = false;
  }
}

const canReadBranches = computed(
  () =>
    user.value?.role?.name === 'super-admin' || hasPermission('branch:read'),
);
const canReadUsers = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('user:read'),
);
const canReadRoles = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('role:read'),
);
const canReadMenu = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('menu:read'),
);
const canReadShifts = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('shift:read'),
);
const canReadCustomers = computed(
  () =>
    user.value?.role?.name === 'super-admin' || hasPermission('customer:read'),
);
const canReadOrders = computed(
  () =>
    user.value?.role?.name === 'super-admin' || hasPermission('order:read'),
);
const canReadReports = computed(
  () =>
    user.value?.role?.name === 'super-admin' || hasPermission('report:read'),
);
const canReadErrorLogs = computed(
  () =>
    user.value?.role?.name === 'super-admin' || hasPermission('error-log:read'),
);
const canReadActivityLogs = computed(
  () =>
    user.value?.role?.name === 'super-admin' ||
    hasPermission('activity-log:read'),
);

const visibleNavItems = computed<AdminNavItem[]>(() => {
  const items: AdminNavItem[] = [
    {
      label: t('admin.overview'),
      to: '/admin',
      icon: 'fa-solid fa-gauge-high',
    },
  ];

  if (canReadBranches.value) {
    items.push({
      label: t('admin.branches'),
      to: '/admin/branches',
      icon: 'fa-solid fa-store',
    });
  }

  if (canReadShifts.value) {
    items.push({
      label: t('admin.shifts'),
      to: '/admin/shifts',
      icon: 'fa-solid fa-vault',
    });
  }

  if (canReadOrders.value) {
    items.push({
      label: t('admin.orders'),
      to: '/admin/orders',
      icon: 'fa-solid fa-receipt',
    });
  }

  if (canReadReports.value) {
    items.push({
      label: t('admin.reports'),
      to: '/admin/reports',
      icon: 'fa-solid fa-chart-line',
    });
  }

  if (canReadCustomers.value) {
    items.push({
      label: t('admin.customers'),
      to: '/admin/customers',
      icon: 'fa-solid fa-address-book',
    });
  }

  if (canReadMenu.value) {
    items.push({
      label: t('admin.navMenuCatalog'),
      icon: 'fa-solid fa-mug-saucer',
      children: [
        {
          label: t('admin.categories'),
          to: '/admin/categories',
          icon: 'fa-solid fa-layer-group',
        },
        {
          label: t('admin.products'),
          to: '/admin/products',
          icon: 'fa-solid fa-mug-hot',
        },
        {
          label: t('admin.modifiers'),
          to: '/admin/modifiers',
          icon: 'fa-solid fa-sliders',
        },
        {
          label: t('admin.branchMenu'),
          to: '/admin/branch-menu',
          icon: 'fa-solid fa-shop',
        },
      ],
    });
  }

  const accessChildren: NonNullable<AdminNavItem['children']> = [];
  if (canReadUsers.value) {
    accessChildren.push({
      label: t('admin.users'),
      to: '/admin/users',
      icon: 'fa-solid fa-users',
    });
  }
  if (canReadRoles.value) {
    accessChildren.push({
      label: t('admin.rolesAndPermissions'),
      to: '/admin/roles',
      icon: 'fa-solid fa-shield-halved',
    });
  }
  if (accessChildren.length > 0) {
    items.push({
      label: t('admin.navUsersAndAccess'),
      icon: 'fa-solid fa-users-gear',
      children: accessChildren,
    });
  }

  const monitoringChildren: NonNullable<AdminNavItem['children']> = [];
  if (canReadActivityLogs.value) {
    monitoringChildren.push({
      label: t('admin.activityLogs'),
      to: '/admin/activity-logs',
      icon: 'fa-solid fa-clock-rotate-left',
    });
  }
  if (canReadErrorLogs.value) {
    monitoringChildren.push({
      label: t('admin.errorLogs'),
      to: '/admin/error-logs',
      icon: 'fa-solid fa-bug',
    });
  }
  if (monitoringChildren.length > 0) {
    items.push({
      label: t('admin.navMonitoring'),
      icon: 'fa-solid fa-shield-halved',
      children: monitoringChildren,
    });
  }

  return items;
});

const currentSectionTitle = computed(() => {
  for (const item of visibleNavItems.value) {
    if (
      item.to &&
      (item.to === route.path ||
        (item.to !== '/admin' && route.path.startsWith(`${item.to}/`)))
    ) {
      return item.label;
    }
    const childMatch = item.children?.find(
      (child) =>
        child.to === route.path || route.path.startsWith(`${child.to}/`),
    );
    if (childMatch) {
      return childMatch.label;
    }
  }
  return t('auth.adminDashboard');
});
</script>

<template>
  <div class="drawer lg:drawer-open h-screen overflow-hidden bg-base-200/70">
    <input id="admin-drawer" type="checkbox" class="drawer-toggle" />

    <div
      class="drawer-content flex flex-col min-w-0 w-full h-screen overflow-y-auto"
    >
      <!-- Impersonation Banner -->
      <div
        v-if="isImpersonating && user"
        class="bg-warning/20 border-b border-warning/40 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-warning-content"
      >
        <div class="flex items-center gap-2 font-medium">
          <i class="fa-solid fa-user-secret" />
          <span>
            {{
              t('auth.impersonatingBanner', {
                name: user.name,
                role: user.role.label,
              })
            }}
          </span>
        </div>
        <UiButton
          variant="warning"
          size="xs"
          class="rounded-lg"
          icon="fa-solid fa-arrow-rotate-left text-[10px]"
          :loading="exitingImpersonation"
          @click="handleReturnToAdmin"
        >
          {{ t('auth.backToAdmin') }}
        </UiButton>
      </div>

      <!-- Top Bar -->
      <header
        class="navbar h-16 min-h-16 bg-base-100 border-b border-base-300 px-4 lg:px-6 sticky top-0 z-20"
      >
        <div class="flex-1 flex items-center gap-2 min-w-0">
          <label
            for="admin-drawer"
            :aria-label="t('admin.openMenu')"
            class="btn btn-ghost btn-sm btn-square lg:hidden"
          >
            <i class="fa-solid fa-bars" />
          </label>
          <span class="text-sm font-semibold text-base-content/80 truncate">
            {{ currentSectionTitle }}
          </span>
        </div>

        <div class="flex-none flex items-center gap-2">
          <AdminBranchSwitcher />
          <UiThemeSwitcher />
          <UiLanguageSwitcher />
          <UiButton to="/" variant="ghost" size="sm">
            <i class="fa-solid fa-cash-register text-xs" />
            <span class="hidden sm:inline">{{ t('common.openPos') }}</span>
          </UiButton>
          <AuthUserMenu />
        </div>
      </header>

      <!-- Full-Width Page Content -->
      <main class="flex-1 w-full px-4 py-5 lg:px-6 lg:py-6">
        <slot />
      </main>
    </div>

    <!-- Collapsible Sidebar -->
    <div class="drawer-side z-30">
      <label
        for="admin-drawer"
        :aria-label="t('admin.closeMenu')"
        class="drawer-overlay"
      />
      <AdminSidebar
        v-model:collapsed="sidebarCollapsed"
        :items="visibleNavItems"
        :active-path="route.path"
      >
        <template #footer="{ collapsed, showTooltip, hideTooltip }">
          <div
            class="w-full"
            @mouseenter="showTooltip($event, t('common.backToHome'))"
            @mouseleave="hideTooltip"
          >
            <UiButton
              to="/"
              variant="ghost"
              outline
              size="sm"
              :block="!collapsed"
              :class="collapsed ? 'w-full px-0 justify-center' : ''"
            >
              <i class="fa-solid fa-arrow-left text-xs" />
              <span v-if="!collapsed">{{ t('common.backToHome') }}</span>
            </UiButton>
          </div>
        </template>
      </AdminSidebar>
    </div>
  </div>
</template>
