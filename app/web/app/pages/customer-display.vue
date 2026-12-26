<script setup lang="ts">
import {
  subscribeTabletDisplay,
  validateTabletDisplayCode,
  type CustomerDisplayItem,
  type CustomerDisplaySnapshot,
} from '~/packages/customer-display';
import {
  formatCentsKhr,
  formatCentsUsd,
  resolveUploadUrl,
} from '~/types/menu';

definePageMeta({
  layout: false,
});

const route = useRoute();
const router = useRouter();
const config = useRuntimeConfig();
const { t, locale } = useI18n();

const TABLET_CODE_KEY = 'coffe-pos:customer-tablet:code';

const codeInput = ref('');
const activeCode = ref('');
const pairingError = ref('');
const validating = ref(false);
const connectionState = ref<
  'UNPAIRED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'CLOSED'
>('UNPAIRED');
const snapshot = ref<CustomerDisplaySnapshot | null>(null);
const isFullscreen = ref(false);
const nowTime = ref('');

let unsubscribe: (() => void) | null = null;
let clockTimer: ReturnType<typeof setInterval> | null = null;

const totalItemCount = computed(() =>
  (snapshot.value?.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
);

const taxPercent = computed(() =>
  Number(((snapshot.value?.taxRateBps ?? 0) / 100).toFixed(2)),
);

const branchTitle = computed(
  () => snapshot.value?.branchName || t('common.appName'),
);

/** Resolves a product image path against the configured API base URL. */
function getItemImageSrc(imageUrl?: string | null): string | null {
  return resolveUploadUrl(imageUrl, config.public.apiBase);
}

/** Returns a localized label for a drink, variant, or modifier option. */
function getLabel(entry: {
  nameEn?: string | null;
  nameKm?: string | null;
}): string {
  if (locale.value === 'km' && entry.nameKm) return entry.nameKm;
  return entry.nameEn ?? '';
}

/** Formats modifiers on a customer display item as a compact localized string. */
function formatItemModifiers(item: CustomerDisplayItem): string {
  return item.modifiers
    .map((m) =>
      locale.value === 'km' && m.optionNameKm ? m.optionNameKm : m.optionNameEn,
    )
    .join(' · ');
}

/** Updates the live wall-clock string shown on the idle welcome screen. */
function updateClock(): void {
  nowTime.value = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Disconnects any active SSE subscription cleanly. */
function stopSubscription(): void {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
}

/** Validates the pairing code first, then connects this tablet to the cashier POS via SSE. */
async function connectWithCode(rawCode: string, silentIfInvalid = false): Promise<void> {
  const normalized = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  codeInput.value = normalized;
  pairingError.value = '';

  if (normalized.length !== 6) {
    if (!silentIfInvalid) {
      pairingError.value = t('customerDisplay.codeLengthError');
    }
    return;
  }

  validating.value = true;
  const check = await validateTabletDisplayCode(config.public.apiBase, normalized);
  validating.value = false;

  if (!check.ok) {
    stopSubscription();
    activeCode.value = '';
    snapshot.value = null;
    connectionState.value = 'UNPAIRED';
    if (import.meta.client) {
      localStorage.removeItem(TABLET_CODE_KEY);
    }
    if (!silentIfInvalid) {
      pairingError.value =
        check.reason === 'network'
          ? t('customerDisplay.networkError')
          : t('customerDisplay.invalidCodeError');
    }
    return;
  }

  stopSubscription();
  activeCode.value = check.code;
  codeInput.value = check.code;
  connectionState.value = 'CONNECTING';
  snapshot.value = null;

  if (import.meta.client) {
    localStorage.setItem(TABLET_CODE_KEY, check.code);
  }

  void router.replace({ query: { code: check.code } });

  unsubscribe = subscribeTabletDisplay(config.public.apiBase, check.code, {
    onOpen: () => {
      connectionState.value = 'CONNECTED';
    },
    onState: (nextSnapshot) => {
      snapshot.value = nextSnapshot;
      connectionState.value = 'CONNECTED';
    },
    onClosed: () => {
      connectionState.value = 'CLOSED';
    },
    onError: () => {
      if (connectionState.value !== 'CLOSED') {
        connectionState.value = 'RECONNECTING';
      }
    },
  });
}

/** Sanitizes the pairing code input and clears any previous validation message. */
function handleCodeInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  codeInput.value = target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (pairingError.value) {
    pairingError.value = '';
  }
}

/** Resets pairing so staff can enter a different code on this tablet. */
function handleSwitchCode(): void {
  stopSubscription();
  activeCode.value = '';
  pairingError.value = '';
  snapshot.value = null;
  connectionState.value = 'UNPAIRED';
  if (import.meta.client) {
    localStorage.removeItem(TABLET_CODE_KEY);
  }
  void router.replace({ query: {} });
}

/** Toggles browser fullscreen mode for a clean tablet kiosk experience. */
async function toggleFullscreen(): Promise<void> {
  if (!import.meta.client) return;
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      isFullscreen.value = true;
    } else {
      await document.exitFullscreen();
      isFullscreen.value = false;
    }
  } catch {
    // Ignore if fullscreen API is restricted on the tablet browser.
  }
}

/** Syncs fullscreen state when the user exits via system gesture or Esc. */
function onFullscreenChange(): void {
  isFullscreen.value = Boolean(document.fullscreenElement);
}

onMounted(() => {
  updateClock();
  clockTimer = setInterval(updateClock, 15_000);
  document.addEventListener('fullscreenchange', onFullscreenChange);

  const queryCode =
    typeof route.query.code === 'string' ? route.query.code.trim() : '';
  const savedCode = localStorage.getItem(TABLET_CODE_KEY) ?? '';

  if (queryCode) {
    void connectWithCode(queryCode, false);
  } else if (savedCode) {
    void connectWithCode(savedCode, true);
  }
});

onBeforeUnmount(() => {
  stopSubscription();
  if (clockTimer) clearInterval(clockTimer);
  if (import.meta.client) {
    document.removeEventListener('fullscreenchange', onFullscreenChange);
  }
});
</script>

<template>
  <div class="min-h-dvh h-dvh flex flex-col bg-base-200 text-base-content overflow-hidden">
    <!-- Minimal Tablet Header -->
    <header
      class="h-14 sm:h-16 bg-base-100 border-b border-base-300 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-content shadow-xs"
        >
          <i class="fa-solid fa-mug-hot text-base" />
        </div>
        <div class="min-w-0">
          <h1 class="text-base sm:text-lg font-extrabold truncate leading-tight">
            {{ branchTitle }}
          </h1>
          <div class="flex items-center gap-2 text-xs text-base-content/60">
            <span v-if="activeCode" class="font-mono font-semibold">
              #{{ activeCode }}
            </span>
            <span
              v-if="connectionState === 'CONNECTED'"
              class="inline-flex items-center gap-1 text-success font-semibold"
            >
              <span class="h-2 w-2 rounded-full bg-success animate-pulse" />
              {{ t('customerDisplay.connectedBadge') }}
            </span>
            <span
              v-else-if="connectionState === 'RECONNECTING' || connectionState === 'CONNECTING'"
              class="inline-flex items-center gap-1 text-warning font-semibold"
            >
              <span class="h-2 w-2 rounded-full bg-warning animate-pulse" />
              {{
                connectionState === 'CONNECTING'
                  ? t('customerDisplay.connecting')
                  : t('customerDisplay.reconnectingBadge')
              }}
            </span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <UiThemeSwitcher />
        <UiLanguageSwitcher />
        <UiButton
          variant="ghost"
          size="sm"
          class="rounded-xl"
          :aria-label="
            isFullscreen
              ? t('customerDisplay.exitFullscreen')
              : t('customerDisplay.fullscreen')
          "
          :icon="
            isFullscreen
              ? 'fa-solid fa-compress text-sm'
              : 'fa-solid fa-expand text-sm'
          "
          @click="toggleFullscreen"
        />
        <UiButton
          v-if="activeCode"
          variant="ghost"
          size="sm"
          class="rounded-xl"
          icon="fa-solid fa-link-slash text-xs"
          @click="handleSwitchCode"
        >
          <span class="hidden sm:inline">{{ t('customerDisplay.changeCode') }}</span>
        </UiButton>
      </div>
    </header>

    <!-- Main Tablet Content Area -->
    <main class="flex-1 min-h-0 flex flex-col">
      <!-- State 1: Unpaired / Enter Pairing Code -->
      <div
        v-if="connectionState === 'UNPAIRED' || connectionState === 'CLOSED'"
        class="flex-1 flex items-center justify-center p-6"
      >
        <div
          class="w-full max-w-md rounded-3xl bg-base-100 border border-base-300/80 shadow-xl p-6 sm:p-8 text-center space-y-5"
        >
          <div
            class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
            :class="
              connectionState === 'CLOSED'
                ? 'bg-warning/15 text-warning'
                : 'bg-primary/10 text-primary'
            "
          >
            <i
              :class="
                connectionState === 'CLOSED'
                  ? 'fa-solid fa-plug-circle-xmark text-2xl'
                  : 'fa-solid fa-tablet-screen-button text-2xl'
              "
            />
          </div>

          <div class="space-y-1.5">
            <h2 class="text-xl font-extrabold text-base-content">
              {{
                connectionState === 'CLOSED'
                  ? t('customerDisplay.sessionClosedTitle')
                  : t('customerDisplay.enterCodeTitle')
              }}
            </h2>
            <p class="text-sm text-base-content/65">
              {{
                connectionState === 'CLOSED'
                  ? t('customerDisplay.sessionClosedDesc')
                  : t('customerDisplay.enterCodeSubtitle')
              }}
            </p>
          </div>

          <form
            class="space-y-3"
            @submit.prevent="connectWithCode(codeInput)"
          >
            <input
              :value="codeInput"
              type="text"
              maxlength="6"
              autocomplete="off"
              autocapitalize="characters"
              :disabled="validating"
              :placeholder="t('customerDisplay.codePlaceholder')"
              class="input input-lg input-bordered w-full rounded-2xl text-center font-mono text-2xl font-extrabold tracking-[0.25em] uppercase bg-base-200/40 transition-colors"
              :class="pairingError ? 'input-error border-error focus:outline-error' : ''"
              @input="handleCodeInput"
            />

            <div
              v-if="pairingError"
              role="alert"
              class="flex items-start gap-2.5 rounded-2xl bg-error/10 border border-error/30 px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium text-error"
            >
              <i class="fa-solid fa-circle-exclamation mt-0.5 shrink-0" />
              <span>{{ pairingError }}</span>
            </div>

            <UiButton
              type="submit"
              variant="primary"
              size="lg"
              class="w-full rounded-2xl font-bold"
              :loading="validating"
              :disabled="validating || codeInput.trim().length < 6"
              icon="fa-solid fa-link text-sm"
            >
              {{
                validating
                  ? t('customerDisplay.connecting')
                  : t('customerDisplay.connectButton')
              }}
            </UiButton>
          </form>
        </div>
      </div>

      <!-- State 2: Completed / Thank You Screen -->
      <div
        v-else-if="snapshot?.status === 'COMPLETED' && snapshot.receipt"
        class="flex-1 flex items-center justify-center p-6 sm:p-10"
      >
        <div
          class="w-full max-w-xl rounded-3xl bg-base-100 border border-base-300/80 shadow-xl p-8 sm:p-10 text-center space-y-6"
        >
          <div
            class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-success/15 text-success"
          >
            <i class="fa-solid fa-circle-check text-5xl" />
          </div>

          <div class="space-y-1.5">
            <p class="text-sm font-bold uppercase tracking-widest text-primary">
              {{ t('pos.orderNumber') }} {{ snapshot.receipt.orderNumber }}
            </p>
            <h2 class="text-3xl sm:text-4xl font-extrabold text-base-content">
              {{ t('customerDisplay.orderCompleteTitle') }}
            </h2>
            <p class="text-base text-base-content/65">
              {{ t('pos.thankYouReceipt') }}
            </p>
          </div>

          <div
            class="rounded-2xl bg-base-200/70 border border-base-300/70 p-5 space-y-3"
          >
            <div class="flex items-center justify-between text-base">
              <span class="text-base-content/70 font-medium">
                {{ t('customerDisplay.amountPaid') }}
              </span>
              <div class="text-right">
                <p class="text-xl font-extrabold text-base-content">
                  {{ formatCentsUsd(snapshot.receipt.totalCents) }}
                </p>
                <p class="text-xs text-base-content/60">
                  {{
                    formatCentsKhr(
                      snapshot.receipt.totalCents,
                      snapshot.exchangeRateKhr,
                    )
                  }}
                </p>
              </div>
            </div>

            <div
              v-if="snapshot.receipt.changeCents > 0"
              class="pt-3 border-t border-base-300 flex items-center justify-between"
            >
              <span class="text-base font-bold text-success">
                {{ t('pos.changeDue') }}
              </span>
              <div class="text-right">
                <p class="text-2xl font-extrabold text-success">
                  {{ formatCentsUsd(snapshot.receipt.changeCents) }}
                </p>
                <p class="text-xs font-semibold text-success/80">
                  {{
                    formatCentsKhr(
                      snapshot.receipt.changeCents,
                      snapshot.exchangeRateKhr,
                    )
                  }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- State 3: Idle / Welcome Screen (No items in cart yet) -->
      <div
        v-else-if="!snapshot || snapshot.status === 'IDLE' || snapshot.items.length === 0"
        class="flex-1 flex flex-col items-center justify-center text-center p-8 gap-6"
      >
        <div
          class="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-3xl bg-primary/10 text-primary shadow-sm"
        >
          <i class="fa-solid fa-mug-hot text-5xl sm:text-6xl" />
        </div>

        <div class="space-y-2 max-w-lg">
          <h2 class="text-3xl sm:text-5xl font-extrabold text-base-content tracking-tight">
            {{ t('customerDisplay.welcomeTitle') }}
          </h2>
          <p class="text-base sm:text-xl text-base-content/65">
            {{ t('customerDisplay.welcomeSubtitle') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
          <span
            v-if="nowTime"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-base-100 border border-base-300/80 text-sm font-bold text-base-content/80"
          >
            <i class="fa-regular fa-clock text-primary" />
            {{ nowTime }}
          </span>
          <span
            v-if="snapshot?.exchangeRateKhr"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-base-100 border border-base-300/80 text-sm font-semibold text-base-content/75"
          >
            <i class="fa-solid fa-coins text-primary" />
            {{
              t('pos.exchangeRate', {
                rate: snapshot.exchangeRateKhr.toLocaleString('en-US'),
              })
            }}
          </span>
        </div>
      </div>

      <!-- State 4: Live Ordering / Checkout Screen (Tablet Split View) -->
      <div
        v-else
        class="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden"
      >
        <!-- Left: Live Order Items List -->
        <section class="flex-1 min-w-0 min-h-0 flex flex-col p-4 sm:p-6">
          <div class="flex items-center justify-between gap-3 mb-4 shrink-0">
            <div class="flex items-center gap-2.5">
              <h2 class="text-lg sm:text-2xl font-extrabold text-base-content">
                {{ t('customerDisplay.yourOrder') }}
              </h2>
              <UiBadge variant="primary" size="md">
                {{ totalItemCount }}
              </UiBadge>
            </div>
            <div class="flex items-center gap-2">
              <UiBadge variant="neutral" size="md">
                {{
                  snapshot.orderType === 'DINE_IN'
                    ? t('pos.dineIn')
                    : t('pos.takeaway')
                }}
              </UiBadge>
              <span
                v-if="snapshot.customerName"
                class="px-3 py-1 rounded-full bg-base-100 border border-base-300 text-xs sm:text-sm font-semibold text-base-content/80"
              >
                <i class="fa-regular fa-user mr-1 text-primary" />
                {{ snapshot.customerName }}
              </span>
            </div>
          </div>

          <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-3 pr-1">
            <div
              v-for="item in snapshot.items"
              :key="item.key"
              class="flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-2xl bg-base-100 border border-base-300/80 shadow-xs"
            >
              <!-- Thumbnail -->
              <div
                class="h-14 w-14 sm:h-16 sm:w-16 rounded-xl bg-base-200 overflow-hidden shrink-0 flex items-center justify-center"
              >
                <img
                  v-if="getItemImageSrc(item.imageUrl)"
                  :src="getItemImageSrc(item.imageUrl)!"
                  :alt="getLabel(item)"
                  class="h-full w-full object-cover"
                />
                <i
                  v-else
                  class="fa-solid fa-mug-saucer text-xl text-base-content/30"
                />
              </div>

              <!-- Details -->
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <p class="text-base sm:text-lg font-bold text-base-content truncate">
                    {{ getLabel(item) }}
                  </p>
                  <span
                    v-if="item.variantNameEn"
                    class="px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-xs font-bold"
                  >
                    {{
                      getLabel({
                        nameEn: item.variantNameEn,
                        nameKm: item.variantNameKm,
                      })
                    }}
                  </span>
                </div>

                <p
                  v-if="item.modifiers.length > 0"
                  class="text-xs sm:text-sm text-base-content/65 mt-0.5 line-clamp-2"
                >
                  {{ formatItemModifiers(item) }}
                </p>

                <p
                  v-if="item.note"
                  class="text-xs text-primary/80 italic mt-0.5 truncate"
                >
                  "{{ item.note }}"
                </p>
              </div>

              <!-- Quantity & Line Total -->
              <div class="flex items-center gap-3 sm:gap-4 shrink-0">
                <span
                  class="inline-flex h-9 min-w-9 px-2.5 items-center justify-center rounded-xl bg-base-200 text-sm sm:text-base font-extrabold text-base-content"
                >
                  ×{{ item.quantity }}
                </span>
                <div class="text-right min-w-[4.5rem]">
                  <p class="text-base sm:text-xl font-extrabold text-base-content">
                    {{ formatCentsUsd(item.lineTotalCents) }}
                  </p>
                  <p class="text-[11px] text-base-content/55">
                    {{ formatCentsUsd(item.unitPriceCents) }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Right: Prominent Dual-Currency Total Panel -->
        <aside
          class="w-full md:w-80 lg:w-96 bg-base-100 border-t md:border-t-0 md:border-l border-base-300 p-5 sm:p-6 flex flex-col justify-between gap-4 shrink-0"
        >
          <div class="space-y-4">
            <div
              v-if="snapshot.status === 'CHECKOUT'"
              class="rounded-2xl bg-primary/10 border border-primary/25 p-4 flex items-center gap-3 text-primary"
            >
              <i
                :class="
                  snapshot.paymentMethod === 'KHQR'
                    ? 'fa-solid fa-qrcode text-2xl'
                    : snapshot.paymentMethod === 'CARD'
                      ? 'fa-regular fa-credit-card text-2xl'
                      : 'fa-solid fa-money-bill-wave text-2xl'
                "
              />
              <div class="min-w-0">
                <p class="text-xs font-bold uppercase tracking-wider">
                  {{ t('customerDisplay.paymentReady') }}
                </p>
                <p class="text-sm font-semibold text-base-content mt-0.5">
                  {{
                    snapshot.paymentMethod === 'KHQR'
                      ? t('pos.khqrScanPrompt')
                      : snapshot.paymentMethod === 'CARD'
                        ? t('pos.cardTerminalPrompt')
                        : t('pos.cash')
                  }}
                </p>
              </div>
            </div>

            <div class="space-y-2.5 text-sm sm:text-base">
              <div class="flex items-center justify-between text-base-content/70">
                <span>{{ t('pos.subtotal') }}</span>
                <span class="font-semibold text-base-content">
                  {{ formatCentsUsd(snapshot.subtotalCents) }}
                </span>
              </div>

              <div
                v-if="snapshot.taxCents > 0"
                class="flex items-center justify-between text-base-content/70"
              >
                <span>{{ t('pos.tax') }} ({{ taxPercent }}%)</span>
                <span class="font-semibold text-base-content">
                  {{ formatCentsUsd(snapshot.taxCents) }}
                </span>
              </div>
            </div>
          </div>

          <div
            class="rounded-2xl bg-primary text-primary-content p-5 space-y-1.5 shadow-md"
          >
            <p class="text-xs font-bold uppercase tracking-widest opacity-85">
              {{ t('customerDisplay.totalDue') }}
            </p>
            <p class="text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
              {{ formatCentsUsd(snapshot.totalCents) }}
            </p>
            <p class="text-lg sm:text-xl font-bold opacity-90 pt-1">
              {{ formatCentsKhr(snapshot.totalCents, snapshot.exchangeRateKhr) }}
            </p>
          </div>
        </aside>
      </div>
    </main>
  </div>
</template>
