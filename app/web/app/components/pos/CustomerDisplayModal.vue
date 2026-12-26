<script setup lang="ts">
import type { CustomerDisplaySession } from '~/packages/customer-display';

const props = defineProps<{
  open: boolean;
  isEnabled: boolean;
  busy: boolean;
  session: CustomerDisplaySession | null;
  connectedCount: number;
  pairingUrl: string;
}>();

const emit = defineEmits<{
  close: [];
  enable: [];
  disable: [];
  regenerate: [];
  openPreview: [];
}>();

const { t } = useI18n();
const toast = useToast();

/** Toggles the optional customer display session on or off. */
function handleToggle(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  if (checked) {
    emit('enable');
  } else {
    emit('disable');
  }
}

/** Copies the customer tablet URL to the clipboard. */
async function handleCopyUrl() {
  if (!props.pairingUrl || !import.meta.client) return;
  try {
    await navigator.clipboard.writeText(props.pairingUrl);
    toast.success(t('customerDisplay.copiedLink'));
  } catch {
    toast.error(t('common.requestFailed'));
  }
}
</script>

<template>
  <dialog
    class="modal modal-bottom sm:modal-middle"
    :class="{ 'modal-open': open }"
  >
    <div
      class="modal-box max-w-md w-full p-0 rounded-t-3xl sm:rounded-3xl overflow-hidden bg-base-100 border border-base-300/80"
    >
      <!-- Header -->
      <div
        class="flex items-center justify-between gap-3 px-5 py-4 border-b border-base-300/80"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span
            class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0"
          >
            <i class="fa-solid fa-tablet-screen-button text-sm" />
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold text-base-content truncate">
              {{ t('customerDisplay.modalTitle') }}
            </h3>
            <p class="text-[11px] text-base-content/60 truncate">
              {{ t('customerDisplay.modalSubtitle') }}
            </p>
          </div>
        </div>
        <UiButton
          variant="ghost"
          size="xs"
          class="rounded-lg"
          :aria-label="t('common.close')"
          icon="fa-solid fa-xmark"
          @click="emit('close')"
        />
      </div>

      <!-- Body -->
      <div class="p-5 space-y-4">
        <!-- Enable / Disable Toggle -->
        <label
          class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-base-200/60 border border-base-300/70 cursor-pointer"
        >
          <div class="min-w-0">
            <p class="text-sm font-semibold text-base-content">
              {{ t('customerDisplay.enableLabel') }}
            </p>
            <p class="text-xs text-base-content/60 mt-0.5">
              {{ t('customerDisplay.enableHint') }}
            </p>
          </div>
          <input
            type="checkbox"
            class="toggle toggle-primary"
            :checked="isEnabled"
            :disabled="busy"
            @change="handleToggle"
          />
        </label>

        <!-- Display Mode Pills (Tablet active, Hardware reserved for future) -->
        <div class="space-y-1.5">
          <p class="text-xs font-semibold text-base-content/70">
            {{ t('customerDisplay.modeLabel') }}
          </p>
          <div class="grid grid-cols-2 gap-2">
            <div
              class="flex items-center gap-2 px-3 py-2.5 rounded-xl border-2 border-primary bg-primary/5 text-primary text-xs font-semibold"
            >
              <i class="fa-solid fa-tablet-screen-button" />
              <span class="truncate">{{ t('customerDisplay.modeTablet') }}</span>
            </div>
            <div
              class="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-base-300 bg-base-200/50 text-base-content/45 text-xs font-medium cursor-not-allowed"
            >
              <i class="fa-solid fa-desktop" />
              <span class="truncate">{{ t('customerDisplay.modeHardwareSoon') }}</span>
            </div>
          </div>
        </div>

        <!-- Active Pairing Details -->
        <div
          v-if="isEnabled && session"
          class="rounded-2xl border border-base-300/80 bg-base-200/40 p-4 space-y-3.5"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-base-content/70">
              {{ t('customerDisplay.pairingCode') }}
            </span>
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
              :class="
                connectedCount > 0
                  ? 'bg-success/15 text-success'
                  : 'bg-warning/15 text-warning'
              "
            >
              <span
                class="h-2 w-2 rounded-full"
                :class="
                  connectedCount > 0
                    ? 'bg-success animate-pulse'
                    : 'bg-warning'
                "
              />
              {{
                connectedCount > 0
                  ? t('customerDisplay.statusConnected', { count: connectedCount })
                  : t('customerDisplay.statusWaiting')
              }}
            </span>
          </div>

          <div
            class="flex items-center justify-center py-3 rounded-xl bg-base-100 border border-base-300/80"
          >
            <span
              class="font-mono text-3xl font-extrabold tracking-[0.28em] text-primary select-all"
            >
              {{ session.code }}
            </span>
          </div>

          <div class="space-y-1.5">
            <p class="text-[11px] font-semibold text-base-content/60">
              {{ t('customerDisplay.tabletUrl') }}
            </p>
            <div class="flex items-center gap-2">
              <input
                type="text"
                readonly
                :value="pairingUrl"
                class="input input-sm input-bordered flex-1 rounded-xl text-xs font-mono bg-base-100 text-base-content/80"
              />
              <UiButton
                variant="neutral"
                outline
                size="sm"
                class="rounded-xl shrink-0"
                icon="fa-regular fa-copy text-xs"
                @click="handleCopyUrl"
              >
                {{ t('customerDisplay.copyLink') }}
              </UiButton>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 pt-1">
            <UiButton
              variant="ghost"
              size="sm"
              class="rounded-xl"
              :loading="busy"
              icon="fa-solid fa-rotate text-xs"
              @click="emit('regenerate')"
            >
              {{ t('customerDisplay.regenerateCode') }}
            </UiButton>

            <UiButton
              variant="primary"
              size="sm"
              class="rounded-xl"
              icon="fa-solid fa-up-right-from-square text-xs"
              @click="emit('openPreview')"
            >
              {{ t('customerDisplay.openPreview') }}
            </UiButton>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div
        class="flex items-center justify-end gap-2 px-5 py-3.5 bg-base-200/40 border-t border-base-300/70"
      >
        <UiButton
          variant="ghost"
          size="sm"
          class="rounded-xl"
          @click="emit('close')"
        >
          {{ t('common.close') }}
        </UiButton>
      </div>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button type="button" @click="emit('close')">
        {{ t('common.close') }}
      </button>
    </form>
  </dialog>
</template>
