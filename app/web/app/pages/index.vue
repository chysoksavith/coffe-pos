<script setup lang="ts">
definePageMeta({
  middleware: [
    async () => {
      const { token, user, fetchMe } = useAuth();
      if (!token.value) {
        return navigateTo('/login', { replace: true });
      }
      if (!user.value) {
        await fetchMe();
      }
      if (!user.value) {
        return navigateTo('/login', { replace: true });
      }
    },
  ],
});

interface HealthResponse {
  success: boolean;
  message: string;
  data: {
    status: string;
    database: string;
  };
}

const api = useApi();
const toast = useToast();
const { user, isAdmin } = useAuth();
const { loadBranches } = useActiveBranch();
const { t } = useI18n();

const checking = ref(false);
const health = ref<{ status: string; database: string } | null>(null);

/** Checks API and database health status. */
async function checkHealth() {
  checking.value = true;
  try {
    const res = await api<HealthResponse>('/health');
    health.value = res.data;
  } catch {
    health.value = { status: 'offline', database: 'disconnected' };
    toast.error(t('home.apiUnreachable'));
  } finally {
    checking.value = false;
  }
}

onMounted(() => {
  void loadBranches();
  void checkHealth();
});
</script>

<template>
  <div class="min-h-screen flex flex-col bg-base-200/70">
    <!-- POS Terminal Top Bar -->
    <header
      class="navbar h-16 min-h-16 bg-base-100 border-b border-base-300 px-4 lg:px-6 sticky top-0 z-20"
    >
      <div class="flex-1 flex items-center gap-3 min-w-0">
        <div
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-content"
        >
          <i class="fa-solid fa-mug-hot text-sm" />
        </div>
        <div class="leading-tight truncate">
          <h1 class="text-sm font-bold text-base-content truncate">
            {{ t('common.appName') }}
          </h1>
          <p class="text-[11px] text-base-content/60 truncate hidden sm:block">
            {{ t('home.subtitle') }}
          </p>
        </div>
      </div>

      <div class="flex-none flex items-center gap-2">
        <AdminBranchSwitcher />
        <ShiftsShiftStatusBadge />
        <UiThemeSwitcher />
        <UiLanguageSwitcher />
        <UiButton
          v-if="isAdmin"
          to="/admin"
          variant="ghost"
          size="sm"
          class="rounded-xl"
        >
          <i class="fa-solid fa-gauge-high text-xs" />
          <span class="hidden sm:inline">{{ t('auth.adminDashboard') }}</span>
        </UiButton>
        <AuthUserMenu />
      </div>
    </header>

    <!-- POS Terminal Workspace -->
    <main class="flex-1 flex items-center justify-center p-6">
      <div
        class="card w-full max-w-md bg-base-100 shadow-xl border border-base-300/60 rounded-3xl"
      >
        <div class="card-body gap-4">
          <div class="flex items-center gap-3">
            <div
              class="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-content"
            >
              <i class="fa-solid fa-mug-hot text-lg" />
            </div>
            <div>
              <h2 class="text-xl font-bold text-base-content">
                {{ t('common.appName') }}
              </h2>
              <p class="text-xs text-base-content/60">
                {{ t('home.subtitle') }}
              </p>
            </div>
          </div>

          <div class="divider my-0" />

          <div class="space-y-2 text-sm">
            <div
              class="flex items-center justify-between rounded-xl bg-base-200/70 px-3.5 py-2.5"
            >
              <span class="text-base-content/70">{{ t('home.apiStatus') }}</span>
              <span
                class="badge badge-sm"
                :class="
                  health?.status === 'ok' ? 'badge-success' : 'badge-ghost'
                "
              >
                {{ checking ? t('home.checking') : (health?.status ?? '-') }}
              </span>
            </div>

            <div
              class="flex items-center justify-between rounded-xl bg-base-200/70 px-3.5 py-2.5"
            >
              <span class="text-base-content/70">{{ t('home.dbStatus') }}</span>
              <span
                class="badge badge-sm"
                :class="
                  health?.database === 'connected'
                    ? 'badge-success'
                    : 'badge-error'
                "
              >
                {{
                  checking
                    ? t('home.checking')
                    : health?.database === 'connected'
                      ? t('home.connected')
                      : t('home.disconnected')
                }}
              </span>
            </div>
          </div>

          <div class="card-actions justify-between items-center pt-2">
            <UiButton
              variant="ghost"
              size="sm"
              :loading="checking"
              icon="fa-solid fa-rotate text-xs"
              @click="checkHealth"
            >
              {{ t('home.checkHealth') }}
            </UiButton>

            <UiButton
              v-if="isAdmin"
              to="/admin/shifts"
              size="sm"
              class="rounded-xl"
              icon="fa-solid fa-vault text-xs"
            >
              {{ t('shifts.manageShifts') }}
            </UiButton>
            <UiButton
              v-else-if="!user"
              to="/login"
              size="sm"
              class="rounded-xl"
              icon="fa-solid fa-right-to-bracket text-xs"
            >
              {{ t('auth.signIn') }}
            </UiButton>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
