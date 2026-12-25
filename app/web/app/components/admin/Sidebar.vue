<script setup lang="ts">
export interface AdminNavChild {
  label: string;
  to: string;
  icon: string;
  badge?: string | number;
}

export interface AdminNavItem {
  label: string;
  to?: string;
  icon: string;
  badge?: string | number;
  children?: AdminNavChild[];
}

const props = withDefaults(
  defineProps<{
    items: AdminNavItem[];
    collapsed: boolean;
    activePath: string;
    brandTitle?: string;
    brandSubtitle?: string;
    brandIcon?: string;
    drawerId?: string;
  }>(),
  {
    brandTitle: 'Coffe POS',
    brandSubtitle: 'POS Console',
    brandIcon: 'fa-solid fa-mug-hot',
    drawerId: 'admin-drawer',
  },
);

const emit = defineEmits<{
  'update:collapsed': [value: boolean];
}>();

const { t } = useI18n();
const { activeTooltip, showTooltip, hideTooltip } = useSidebarTooltip(
  () => props.collapsed,
);
const openGroups = ref<Record<string, boolean>>({});

/** Returns true if a nav path matches the active route or a nested child route. */
function isPathActive(targetPath: string): boolean {
  if (targetPath === '/admin') {
    return props.activePath === '/admin';
  }
  return (
    props.activePath === targetPath ||
    props.activePath.startsWith(`${targetPath}/`)
  );
}

/** Returns true if any child in the group matches the active route path. */
function hasActiveChild(item: AdminNavItem): boolean {
  return Boolean(item.children?.some((child) => isPathActive(child.to)));
}

/** Returns whether a submenu group is currently expanded. */
function isGroupOpen(item: AdminNavItem): boolean {
  return openGroups.value[item.label] ?? hasActiveChild(item);
}

/** Toggles a submenu group, expanding the sidebar first if collapsed. */
function toggleGroup(item: AdminNavItem) {
  if (props.collapsed) {
    hideTooltip();
    emit('update:collapsed', false);
    openGroups.value[item.label] = true;
    return;
  }
  openGroups.value[item.label] = !isGroupOpen(item);
}

/** Toggles the desktop sidebar collapsed state. */
function toggleCollapse() {
  hideTooltip();
  emit('update:collapsed', !props.collapsed);
}

watch(
  () => props.activePath,
  () => {
    for (const item of props.items) {
      if (hasActiveChild(item)) {
        openGroups.value[item.label] = true;
      }
    }
  },
  { immediate: true },
);

watch(
  () => props.collapsed,
  (isCollapsed) => {
    if (!isCollapsed) {
      hideTooltip();
    }
  },
);
</script>

<template>
  <aside
    class="bg-base-100 border-r border-base-300 flex flex-col h-full transition-all duration-200 select-none"
    :class="collapsed ? 'w-[4.5rem]' : 'w-64'"
  >
    <!-- Brand & Collapse Toggle -->
    <div
      class="h-16 flex items-center border-b border-base-300 shrink-0"
      :class="collapsed ? 'justify-center px-2' : 'justify-between px-4'"
    >
      <NuxtLink
        v-if="!collapsed"
        to="/admin"
        class="flex items-center gap-2.5 min-w-0"
      >
        <span
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-content"
        >
          <i :class="brandIcon" class="text-xs" />
        </span>
        <div class="leading-tight truncate">
          <p class="font-bold text-base-content truncate">
            {{ brandTitle === 'Coffe POS' ? t('brand.name') : brandTitle }}
          </p>
          <p class="text-[11px] text-base-content/60 truncate">
            {{ brandSubtitle === 'POS Console' ? t('admin.console') : brandSubtitle }}
          </p>
        </div>
      </NuxtLink>

      <button
        type="button"
        class="btn btn-ghost btn-sm btn-square text-base-content/70 hover:text-base-content hidden lg:inline-flex"
        :aria-label="
          collapsed ? t('admin.expandSidebar') : t('admin.collapseSidebar')
        "
        @click="toggleCollapse"
        @mouseenter="
          showTooltip(
            $event,
            collapsed ? t('admin.expandSidebar') : t('admin.collapseSidebar'),
          )
        "
        @mouseleave="hideTooltip"
      >
        <i
          class="fa-solid text-xs transition-transform duration-200"
          :class="collapsed ? 'fa-angles-right' : 'fa-angles-left'"
        />
      </button>
    </div>

    <!-- Navigation Links & Submenus -->
    <nav
      class="flex-1 p-2.5 flex flex-col gap-1 overflow-y-auto overflow-x-hidden"
    >
      <template v-for="item in items" :key="item.label">
        <!-- Group with Submenu -->
        <div
          v-if="item.children && item.children.length > 0"
          class="flex flex-col"
        >
          <button
            type="button"
            class="flex items-center rounded-xl text-sm transition-colors duration-150 w-full cursor-pointer"
            :class="[
              collapsed
                ? 'justify-center h-10 px-0'
                : 'gap-3 px-3 py-2.5 text-left',
              hasActiveChild(item)
                ? collapsed
                  ? 'bg-primary text-primary-content font-medium shadow-xs'
                  : 'bg-primary/10 text-primary font-medium'
                : 'text-base-content/75 hover:bg-base-200 hover:text-base-content',
            ]"
            @click="toggleGroup(item)"
            @mouseenter="showTooltip($event, item.label)"
            @mouseleave="hideTooltip"
            @focus="showTooltip($event, item.label)"
            @blur="hideTooltip"
          >
            <i :class="item.icon" class="w-4 text-center text-sm shrink-0" />
            <span v-if="!collapsed" class="truncate flex-1">{{
              item.label
            }}</span>
            <i
              v-if="!collapsed"
              class="fa-solid fa-chevron-down text-[10px] opacity-60 transition-transform duration-150 shrink-0"
              :class="{ '-rotate-90': !isGroupOpen(item) }"
            />
          </button>

          <div
            v-if="!collapsed && isGroupOpen(item)"
            class="mt-1 ml-5 pl-2.5 border-l border-base-300 flex flex-col gap-0.5"
          >
            <NuxtLink
              v-for="child in item.children"
              :key="child.to"
              :to="child.to"
              class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors duration-150 w-full"
              :class="
                isPathActive(child.to)
                  ? 'bg-primary text-primary-content font-medium shadow-xs'
                  : 'text-base-content/75 hover:bg-base-200 hover:text-base-content'
              "
            >
              <i :class="child.icon" class="w-4 text-center text-xs shrink-0" />
              <span class="truncate flex-1">{{ child.label }}</span>
              <span
                v-if="child.badge !== undefined"
                class="badge badge-xs"
                :class="
                  isPathActive(child.to) ? 'badge-ghost' : 'badge-neutral'
                "
              >
                {{ child.badge }}
              </span>
            </NuxtLink>
          </div>
        </div>

        <!-- Single Top-Level Link -->
        <NuxtLink
          v-else-if="item.to"
          :to="item.to"
          class="flex items-center rounded-xl text-sm transition-colors duration-150 w-full"
          :class="[
            collapsed ? 'justify-center h-10 px-0' : 'gap-3 px-3 py-2.5',
            activePath === item.to
              ? 'bg-primary text-primary-content font-medium shadow-xs'
              : 'text-base-content/75 hover:bg-base-200 hover:text-base-content',
          ]"
          @mouseenter="showTooltip($event, item.label)"
          @mouseleave="hideTooltip"
          @focus="showTooltip($event, item.label)"
          @blur="hideTooltip"
        >
          <i :class="item.icon" class="w-4 text-center text-sm shrink-0" />
          <span v-if="!collapsed" class="truncate flex-1">{{ item.label }}</span>
          <span
            v-if="!collapsed && item.badge !== undefined"
            class="badge badge-xs"
            :class="activePath === item.to ? 'badge-ghost' : 'badge-neutral'"
          >
            {{ item.badge }}
          </span>
        </NuxtLink>
      </template>
    </nav>

    <!-- Footer Slot -->
    <div v-if="$slots.footer" class="p-2.5 border-t border-base-300 shrink-0">
      <slot
        name="footer"
        :collapsed="collapsed"
        :show-tooltip="showTooltip"
        :hide-tooltip="hideTooltip"
      />
    </div>

    <UiSidebarTooltip :tooltip="collapsed ? activeTooltip : null" />
  </aside>
</template>
