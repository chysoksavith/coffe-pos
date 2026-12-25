<script setup lang="ts">
const config = useRuntimeConfig();
const { login, getDefaultRoute } = useAuth();
const toast = useToast();
const { t } = useI18n();
const allowPublicRegister = computed(() =>
  Boolean(config.public.allowPublicRegister),
);

const email = ref('');
const password = ref('');
const rememberMe = ref(true);
const errorMessage = ref('');
const loading = ref(false);

/** Submits login credentials and redirects based on role permissions. */
async function handleSubmit() {
  errorMessage.value = '';
  loading.value = true;
  try {
    await login(email.value, password.value, rememberMe.value);
    toast.success(t('auth.signedInSuccess'));
    await navigateTo(getDefaultRoute());
  } catch (err: unknown) {
    const error = err as {
      statusCode?: number;
      response?: { status?: number };
      data?: { message?: string };
    };
    const status = error?.statusCode ?? error?.response?.status;
    const message = error?.data?.message ?? t('auth.invalidCredentials');
    errorMessage.value = message;
    if (status !== 429) {
      toast.error(message);
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AuthCard :title="t('auth.signInTitle')" :subtitle="t('auth.signInSubtitle')">
    <div v-if="errorMessage" class="alert alert-error text-sm py-2.5 rounded-xl">
      <span>{{ errorMessage }}</span>
    </div>

    <form class="flex flex-col gap-3.5" @submit.prevent="handleSubmit">
      <FormInput
        v-model="email"
        :label="t('auth.email')"
        type="email"
        :placeholder="t('auth.emailPlaceholder')"
        required
      />
      <FormInput
        v-model="password"
        :label="t('auth.password')"
        type="password"
        placeholder="••••••••"
        password-toggle
        required
      />

      <FormCheckbox
        v-model="rememberMe"
        :label="t('auth.rememberMe')"
        size="sm"
      />

      <UiButton type="submit" block :loading="loading" class="mt-2 rounded-xl">
        {{ t('auth.signIn') }}
      </UiButton>
    </form>

    <p
      v-if="allowPublicRegister"
      class="text-sm text-center text-base-content/70"
    >
      {{ t('auth.noAccount') }}
      <NuxtLink to="/register" class="link link-primary font-medium">
        {{ t('auth.createOne') }}
      </NuxtLink>
    </p>
  </AuthCard>
</template>
