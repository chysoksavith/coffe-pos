<script setup lang="ts">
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
const { t, locale, toggleLocale } = useI18n();

const checking = ref(false);
const health = ref<{ status: string; database: string } | null>(null);

async function checkHealth() {
  checking.value = true;
  try {
    const res = await api<HealthResponse>('/health');
    health.value = res.data;
    toast.success(`API: ${res.data.status} · DB: ${res.data.database}`);
  } catch {
    health.value = { status: 'offline', database: 'disconnected' };
    toast.error('Unable to reach API server');
  } finally {
    checking.value = false;
  }
}

onMounted(() => {
  void checkHealth();
});
</script>

<template>
  <main class="flex min-h-screen items-center justify-center p-6">
    <div class="card w-full max-w-md bg-base-100 shadow-xl border border-base-300/60">
      <div class="card-body gap-4">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-content">
              <i class="fa-solid fa-mug-hot text-lg" />
            </div>
            <div>
              <h1 class="text-xl font-bold text-base-content">{{ t('common.appName') }}</h1>
              <p class="text-xs text-base-content/60">{{ t('home.subtitle') }}</p>
            </div>
          </div>

          <button type="button" class="btn btn-ghost btn-sm" @click="toggleLocale">
            {{ locale === 'en' ? 'KM' : 'EN' }}
          </button>
        </div>

        <div class="divider my-0" />

        <div class="space-y-2 text-sm">
          <div class="flex items-center justify-between rounded-xl bg-base-200/70 px-3.5 py-2.5">
            <span class="text-base-content/70">{{ t('home.apiStatus') }}</span>
            <span
              class="badge badge-sm"
              :class="health?.status === 'ok' ? 'badge-success' : 'badge-ghost'"
            >
              {{ checking ? t('home.checking') : (health?.status ?? '-') }}
            </span>
          </div>

          <div class="flex items-center justify-between rounded-xl bg-base-200/70 px-3.5 py-2.5">
            <span class="text-base-content/70">{{ t('home.dbStatus') }}</span>
            <span
              class="badge badge-sm"
              :class="health?.database === 'connected' ? 'badge-success' : 'badge-error'"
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

        <div class="card-actions justify-end pt-2">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="checking"
            @click="checkHealth"
          >
            <i class="fa-solid fa-rotate" :class="{ 'fa-spin': checking }" />
            {{ t('home.checkHealth') }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>
