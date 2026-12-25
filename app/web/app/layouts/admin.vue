<script setup lang="ts">
import type { AdminNavItem } from '~/components/admin/Sidebar.vue';

const route = useRoute();
const { hasPermission, user } = useAuth();
const { t } = useI18n();

const sidebarCollapsed = ref(false);

const canReadUsers = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('user:read'),
);
const canReadRoles = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('role:read'),
);

const visibleNavItems = computed<AdminNavItem[]>(() => {
  const items: AdminNavItem[] = [
    {
      label: t('admin.overview'),
      to: '/admin',
      icon: 'fa-solid fa-gauge-high',
    },
  ];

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

  return items;
});

const currentSectionTitle = computed(() => {
  for (const item of visibleNavItems.value) {
    if (item.to === route.path) {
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
