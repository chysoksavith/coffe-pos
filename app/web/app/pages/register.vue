<script setup lang="ts">
const { register, getDefaultRoute } = useAuth();
const toast = useToast();
const { t } = useI18n();

const name = ref('');
const email = ref('');
const phone = ref('');
const password = ref('');
const errorMessage = ref('');
const loading = ref(false);

/** Registers a new account and redirects based on role permissions. */
async function handleSubmit() {
  errorMessage.value = '';
  loading.value = true;
  try {
    await register(name.value, email.value, password.value, phone.value);
    toast.success(t('auth.accountCreatedSuccess'));
    await navigateTo(getDefaultRoute());
  } catch (err: unknown) {
    const error = err as {
      statusCode?: number;
      response?: { status?: number };
      data?: { message?: string; errors?: string[] };
    };
    const status = error?.statusCode ?? error?.response?.status;
    const data = error?.data;
    const message =
      data?.errors?.[0] ?? data?.message ?? t('auth.registrationFailed');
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
  <AuthCard
    :title="t('auth.createAccount')"
    :subtitle="t('auth.createAccountSubtitle')"
  >
    <div v-if="errorMessage" class="alert alert-error text-sm py-2.5 rounded-xl">
      <span>{{ errorMessage }}</span>
    </div>

    <form class="flex flex-col gap-3.5" @submit.prevent="handleSubmit">
      <FormInput
        v-model="name"
        :label="t('auth.name')"
        type="text"
        :placeholder="t('auth.namePlaceholder')"
        required
      />
      <FormInput
        v-model="email"
        :label="t('auth.email')"
        type="email"
        :placeholder="t('auth.registerEmailPlaceholder')"
        required
      />
      <FormInput
        v-model="phone"
        :label="t('auth.phone')"
        type="tel"
        :placeholder="t('auth.phonePlaceholder')"
      />
      <FormInput
        v-model="password"
        :label="t('auth.password')"
        type="password"
        :placeholder="t('auth.passwordMinPlaceholder')"
        :hint="t('auth.passwordMinHint')"
        password-toggle
        required
      />

      <UiButton type="submit" block :loading="loading" class="mt-2 rounded-xl">
        {{ t('auth.createAccount') }}
      </UiButton>
    </form>

    <p class="text-sm text-center text-base-content/70">
      {{ t('auth.alreadyHaveAccount') }}
      <NuxtLink to="/login" class="link link-primary font-medium">
        {{ t('auth.signIn') }}
      </NuxtLink>
    </p>
  </AuthCard>
</template>
