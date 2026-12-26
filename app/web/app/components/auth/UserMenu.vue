<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    placement?: 'header' | 'sidebar';
    showTooltip?: (event: Event, label: string) => void;
    hideTooltip?: () => void;
  }>(),
  {
    placement: 'header',
  },
);

const {
  token,
  user,
  isAdmin,
  isImpersonating,
  hasPermission,
  fetchMe,
  logout,
  exitImpersonation,
} = useAuth();
const { activeBranch, loadBranches } = useActiveBranch();
const { openDrawer: openAppearanceDrawer } = useBranchAppearance();
const toast = useToast();
const { t } = useI18n();

const canCustomizeAppearance = computed(
  () => Boolean(activeBranch.value) && hasPermission('branch:manage'),
);

/** Opens the branch appearance sidebar and closes the profile dropdown. */
function handleOpenAppearance() {
  closeMenu();
  openAppearanceDrawer();
}

const exiting = ref(false);

const initials = computed(() => {
  const name = user.value?.name?.trim() || user.value?.email || 'U';
  return name.slice(0, 2).toUpperCase();
});

onMounted(async () => {
  if (token.value && !user.value) {
    await fetchMe();
  }
});

/** Closes the focus-based dropdown menu after an action. */
function closeMenu() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

/** Exits impersonation and restores the original admin session. */
async function handleExitImpersonation() {
  exiting.value = true;
  try {
    closeMenu();
    await exitImpersonation();
    await loadBranches();
    toast.success(t('auth.returnedToAdmin'));
    await navigateTo('/admin/users');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('auth.returnToAdminFailed')));
  } finally {
    exiting.value = false;
  }
}

/** Signs out the current user, revokes the session, and shows a toast notification. */
async function handleLogout() {
  closeMenu();
  await logout();
  toast.info(t('auth.signedOut'));
  await navigateTo('/login');
}
</script>

<template>
  <div
    v-if="user"
    class="dropdown"
    :class="
      props.placement === 'sidebar'
        ? 'dropdown-top dropdown-right'
        : 'dropdown-end'
    "
  >
    <button
      type="button"
      tabindex="0"
      :aria-label="t('auth.accountMenu')"
      class="btn btn-ghost btn-circle avatar placeholder h-9 w-9 min-h-0 border"
      :class="
        isImpersonating
          ? 'border-warning ring-2 ring-warning/40'
          : 'border-base-300/80'
      "
      @click="props.hideTooltip?.()"
      @mouseenter="
        props.placement === 'sidebar' &&
        props.showTooltip?.($event, t('auth.accountMenu'))
      "
      @mouseleave="props.hideTooltip?.()"
      @focus="
        props.placement === 'sidebar' &&
        props.showTooltip?.($event, t('auth.accountMenu'))
      "
      @blur="props.hideTooltip?.()"
    >
      <div v-if="user.avatarUrl" class="w-8 rounded-full">
        <img :src="user.avatarUrl" :alt="user.name" />
      </div>
      <div
        v-else
        class="bg-primary text-primary-content w-8 rounded-full text-xs font-bold flex items-center justify-center"
      >
        <span>{{ initials }}</span>
      </div>
    </button>

    <div
      tabindex="0"
      class="dropdown-content z-40 w-64 rounded-2xl bg-base-100 border border-base-300/90 shadow-xl overflow-hidden"
      :class="props.placement === 'sidebar' ? 'ml-2 mb-1' : 'mt-2.5'"
    >
      <div class="px-4 py-3 bg-base-200/40 border-b border-base-200">
        <p class="text-sm font-semibold text-base-content truncate">
          {{ user.name }}
        </p>
        <p class="text-xs text-base-content/60 truncate mt-0.5">
          {{ user.email }}
        </p>
        <span class="badge badge-primary badge-soft badge-xs mt-1.5">
          {{ user.role.label }}
        </span>
      </div>

      <!-- Back to Admin when impersonating -->
      <div
        v-if="isImpersonating"
        class="p-1.5 bg-warning/10 border-b border-warning/25"
      >
        <button
          type="button"
          :disabled="exiting"
          class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-warning-content bg-warning/20 hover:bg-warning/30 transition-colors cursor-pointer"
          @click="handleExitImpersonation"
        >
          <i class="fa-solid fa-arrow-rotate-left w-4 text-center text-xs" />
          <div class="min-w-0 text-left flex-1">
            <p class="truncate text-xs font-bold">{{ t('auth.backToAdmin') }}</p>
            <p class="truncate text-[11px] opacity-75">
              {{ user.impersonatedBy?.name }}
            </p>
          </div>
        </button>
      </div>

      <ul
        v-if="isAdmin || canCustomizeAppearance"
        class="p-1.5 flex flex-col gap-0.5"
      >
        <li v-if="isAdmin">
          <NuxtLink
            to="/admin"
            class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-base-content/80 hover:bg-base-200 hover:text-base-content transition-colors"
            @click="closeMenu"
          >
            <i
              class="fa-solid fa-gauge-high w-4 text-center text-xs text-base-content/60"
            />
            <span>{{ t('auth.adminDashboard') }}</span>
          </NuxtLink>
        </li>
        <li v-if="canCustomizeAppearance">
          <button
            type="button"
            class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-base-content/80 hover:bg-base-200 hover:text-base-content transition-colors cursor-pointer text-left"
            @click="handleOpenAppearance"
          >
            <i class="fa-solid fa-palette w-4 text-center text-xs text-primary" />
            <span>{{ t('admin.branchAppearance') }}</span>
          </button>
        </li>
      </ul>

      <div class="p-1.5 border-t border-base-200">
        <button
          type="button"
          class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-error hover:bg-error/10 transition-colors cursor-pointer"
          @click="handleLogout"
        >
          <i class="fa-solid fa-right-from-bracket w-4 text-center text-xs" />
          <span>{{ t('auth.signOut') }}</span>
        </button>
      </div>
    </div>
  </div>

  <UiButton
    v-else-if="props.placement === 'sidebar'"
    to="/login"
    variant="ghost"
    size="sm"
    circle
    icon="fa-solid fa-right-to-bracket text-sm"
    class="h-10 w-10 text-base-content/75 hover:bg-base-200 hover:text-primary"
    :aria-label="t('auth.signIn')"
    @mouseenter="props.showTooltip?.($event, t('auth.signIn'))"
    @mouseleave="props.hideTooltip?.()"
    @focus="props.showTooltip?.($event, t('auth.signIn'))"
    @blur="props.hideTooltip?.()"
  />
  <UiButton v-else to="/login" variant="ghost" size="sm" class="h-9 rounded-xl">
    {{ t('auth.signIn') }}
  </UiButton>
</template>
