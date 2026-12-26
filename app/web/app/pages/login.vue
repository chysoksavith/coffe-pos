<script setup lang="ts">
import type { LoginChallengePayload } from '~/types/auth';

const config = useRuntimeConfig();
const { login, verifyLoginOtp, resendLoginOtp, getDefaultRoute } = useAuth();
const toast = useToast();
const { t } = useI18n();
const allowPublicRegister = computed(() =>
  Boolean(config.public.allowPublicRegister),
);

const email = ref('');
const password = ref('');
const rememberMe = ref(true);
const otpCode = ref('');
const challenge = ref<LoginChallengePayload | null>(null);
const resendCooldown = ref(0);
const expiresRemaining = ref(0);
const errorMessage = ref('');
const loading = ref(false);
const resending = ref(false);
const otpInputRef = ref<{ focusFirst: () => void } | null>(null);

let countdownTimer: ReturnType<typeof setInterval> | null = null;

const cardTitle = computed(() =>
  challenge.value ? t('auth.twoFactorTitle') : t('auth.signInTitle'),
);

const cardSubtitle = computed(() =>
  challenge.value
    ? t('auth.twoFactorSubtitle', { email: challenge.value.maskedEmail })
    : t('auth.signInSubtitle'),
);

const formattedExpiry = computed(() => {
  const total = Math.max(0, expiresRemaining.value);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
});

/** Starts the 1-second timer for both resend cooldown and OTP expiration. */
function startTimers(cooldownSeconds: number, expirySeconds: number) {
  stopTimers();
  resendCooldown.value = Math.max(0, cooldownSeconds);
  expiresRemaining.value = Math.max(0, expirySeconds);

  countdownTimer = setInterval(() => {
    if (resendCooldown.value > 0) {
      resendCooldown.value -= 1;
    }
    if (expiresRemaining.value > 0) {
      expiresRemaining.value -= 1;
    }
    if (resendCooldown.value <= 0 && expiresRemaining.value <= 0) {
      stopTimers();
    }
  }, 1000);
}

/** Clears active OTP countdown timers. */
function stopTimers() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

onUnmounted(() => {
  stopTimers();
});

/** Extracts HTTP status and user-facing message from an API error object. */
function parseError(err: unknown, fallback: string) {
  const error = err as {
    statusCode?: number;
    response?: { status?: number };
    data?: { message?: string };
  };
  const status = error?.statusCode ?? error?.response?.status;
  const message = error?.data?.message ?? fallback;
  return { status, message };
}

/** Submits email and password, either completing sign-in or entering the 2FA OTP step. */
async function handleLoginSubmit() {
  errorMessage.value = '';
  loading.value = true;
  try {
    const result = await login(email.value, password.value, rememberMe.value);
    if (result.requiresTwoFactor) {
      challenge.value = result.challenge;
      otpCode.value = '';
      startTimers(
        result.challenge.resendCooldownSeconds,
        result.challenge.expiresInSeconds,
      );
      return;
    }

    toast.success(t('auth.signedInSuccess'));
    await navigateTo(getDefaultRoute());
  } catch (err: unknown) {
    const { status, message } = parseError(err, t('auth.invalidCredentials'));
    errorMessage.value = message;
    if (status !== 429) {
      toast.error(message);
    }
  } finally {
    loading.value = false;
  }
}

/** Submits the 6-digit OTP code to finish two-factor authentication. */
async function handleVerifyOtp() {
  if (!challenge.value || loading.value) {
    return;
  }
  const cleaned = otpCode.value.replace(/\D/g, '');
  if (cleaned.length !== 6) {
    errorMessage.value = t('auth.invalidOtpCode');
    return;
  }

  errorMessage.value = '';
  loading.value = true;
  try {
    await verifyLoginOtp(
      challenge.value.challengeToken,
      cleaned,
      rememberMe.value,
    );
    stopTimers();
    toast.success(t('auth.signedInSuccess'));
    await navigateTo(getDefaultRoute());
  } catch (err: unknown) {
    const { status, message } = parseError(err, t('auth.invalidOtpCode'));
    errorMessage.value = message;
    if (status !== 429) {
      toast.error(message);
    }
  } finally {
    loading.value = false;
  }
}

/** Requests a fresh OTP code for the active 2FA challenge and restarts timers. */
async function handleResendOtp() {
  if (!challenge.value || resendCooldown.value > 0 || resending.value) {
    return;
  }

  errorMessage.value = '';
  resending.value = true;
  try {
    const refreshed = await resendLoginOtp(challenge.value.challengeToken);
    challenge.value = refreshed;
    otpCode.value = '';
    startTimers(refreshed.resendCooldownSeconds, refreshed.expiresInSeconds);
    toast.success(t('auth.codeResentSuccess'));
    otpInputRef.value?.focusFirst();
  } catch (err: unknown) {
    const { status, message } = parseError(err, t('common.error'));
    errorMessage.value = message;
    if (status !== 429) {
      toast.error(message);
    }
  } finally {
    resending.value = false;
  }
}

/** Cancels the active 2FA step and returns to the email/password form. */
function handleBackToSignIn() {
  stopTimers();
  challenge.value = null;
  otpCode.value = '';
  errorMessage.value = '';
}
</script>

<template>
  <AuthCard :title="cardTitle" :subtitle="cardSubtitle">
    <div
      v-if="errorMessage"
      class="flex items-start gap-2.5 rounded-2xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-sm text-error"
    >
      <i class="fa-solid fa-circle-exclamation mt-0.5 shrink-0" />
      <span>{{ errorMessage }}</span>
    </div>

    <!-- Step 1: Email & Password -->
    <form
      v-if="!challenge"
      class="flex flex-col gap-3.5"
      @submit.prevent="handleLoginSubmit"
    >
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

    <!-- Step 2: 2FA Email OTP Verification -->
    <form
      v-else
      class="flex flex-col gap-4"
      @submit.prevent="handleVerifyOtp"
    >
      <!-- Recipient & Live Expiry Pill -->
      <div
        class="flex items-center justify-between gap-3 rounded-2xl border border-base-300/80 bg-base-200/60 px-3.5 py-2.5"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"
          >
            <i class="fa-solid fa-envelope-open-text text-xs" />
          </span>
          <span class="truncate text-sm font-medium text-base-content">
            {{ challenge.maskedEmail }}
          </span>
        </div>

        <span
          class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-xs font-semibold"
          :class="
            expiresRemaining > 60
              ? 'bg-base-100 text-base-content/75 border border-base-300/80'
              : expiresRemaining > 0
                ? 'bg-warning/15 text-warning border border-warning/30'
                : 'bg-error/15 text-error border border-error/30'
          "
        >
          <i class="fa-regular fa-clock text-[11px]" />
          <span>{{ formattedExpiry }}</span>
        </span>
      </div>

      <!-- 6-Box Segmented OTP Input -->
      <div class="flex flex-col gap-2">
        <label class="text-xs font-semibold uppercase tracking-wider text-base-content/60">
          {{ t('auth.otpCode') }}
        </label>
        <FormOtpInput
          ref="otpInputRef"
          v-model="otpCode"
          :disabled="loading"
          :error="Boolean(errorMessage)"
          @complete="handleVerifyOtp"
        />
      </div>

      <UiButton
        type="submit"
        block
        :loading="loading"
        :disabled="otpCode.length !== 6"
        class="mt-1 rounded-xl"
      >
        <i class="fa-solid fa-shield-halved text-xs" />
        <span>{{ t('auth.verifyCode') }}</span>
      </UiButton>

      <div class="flex items-center justify-between gap-2 pt-1 text-xs">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 font-medium text-base-content/65 hover:text-base-content transition-colors cursor-pointer"
          @click="handleBackToSignIn"
        >
          <i class="fa-solid fa-arrow-left text-[10px]" />
          <span>{{ t('auth.backToSignIn') }}</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 font-semibold transition-colors"
          :class="
            resendCooldown > 0 || resending
              ? 'text-base-content/40 cursor-not-allowed'
              : 'text-primary hover:text-primary/80 cursor-pointer'
          "
          :disabled="resendCooldown > 0 || resending"
          @click="handleResendOtp"
        >
          <span
            v-if="resending"
            class="loading loading-spinner loading-xs"
          />
          <template v-else-if="resendCooldown > 0">
            <i class="fa-solid fa-hourglass-half text-[10px]" />
            <span>{{ t('auth.resendIn', { seconds: resendCooldown }) }}</span>
          </template>
          <template v-else>
            <i class="fa-solid fa-rotate-right text-[10px]" />
            <span>{{ t('auth.resendCode') }}</span>
          </template>
        </button>
      </div>
    </form>

    <p
      v-if="!challenge && allowPublicRegister"
      class="text-sm text-center text-base-content/70"
    >
      {{ t('auth.noAccount') }}
      <NuxtLink to="/register" class="link link-primary font-medium">
        {{ t('auth.createOne') }}
      </NuxtLink>
    </p>
  </AuthCard>
</template>
