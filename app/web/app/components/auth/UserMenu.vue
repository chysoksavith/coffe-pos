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

const { token, user, isAdmin, fetchMe, logout } = useAuth();
const toast = useToast();
const { t } = useI18n();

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

/** Signs out the current user and shows a toast notification. */
async function handleLogout() {
  closeMenu();
  logout();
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
      class="btn btn-ghost btn-circle avatar placeholder h-9 w-9 min-h-0 border border-base-300/80"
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

      <ul class="p-1.5 flex flex-col gap-0.5">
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
