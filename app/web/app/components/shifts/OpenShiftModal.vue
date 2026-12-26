<script setup lang="ts">
import { dollarsToCents } from '~/types/menu';
import type { ShiftRecord } from '~/types/shift';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  opened: [shift: ShiftRecord];
}>();

const { activeBranch } = useActiveBranch();
const { openShift } = useCurrentShift();
const toast = useToast();
const { t } = useI18n();

const openingCash = ref('100.00');
const notes = ref('');
const submitting = ref(false);
const errorMsg = ref('');

const floatPresets = ['50.00', '100.00', '150.00', '200.00'];

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      openingCash.value = '100.00';
      notes.value = '';
      errorMsg.value = '';
    }
  },
);

/** Validates opening float and opens a new shift for the active branch. */
async function handleSubmit() {
  if (!activeBranch.value) {
    errorMsg.value = t('shifts.noBranchSelected');
    return;
  }

  const parsed = Number(openingCash.value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    errorMsg.value = t('shifts.invalidAmount');
    return;
  }

  submitting.value = true;
  errorMsg.value = '';
  try {
    const shift = await openShift({
      branchId: activeBranch.value.id,
      openingCashCents: dollarsToCents(parsed),
      notes: notes.value,
    });
    toast.success(t('shifts.shiftOpenedSuccess'));
    emit('opened', shift);
    emit('close');
  } catch (err: unknown) {
    errorMsg.value = getApiErrorMessage(err, t('common.requestFailed'));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box rounded-2xl max-w-md border border-base-300/80 shadow-xl">
      <div class="flex items-start justify-between gap-3 mb-4">
        <div class="flex items-center gap-3">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success"
          >
            <i class="fa-solid fa-cash-register text-base" />
          </span>
          <div>
            <h3 class="text-base font-bold text-base-content">
              {{ t('shifts.openShift') }}
            </h3>
            <p v-if="activeBranch" class="text-xs text-base-content/60">
              {{ activeBranch.name }} ({{ activeBranch.code }})
            </p>
          </div>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-xs btn-square"
          :disabled="submitting"
          @click="emit('close')"
        >
          <i class="fa-solid fa-xmark" />
        </button>
      </div>

      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="errorMsg"
          class="alert alert-error text-xs py-2.5 rounded-xl"
        >
          <i class="fa-solid fa-circle-exclamation" />
          <span>{{ errorMsg }}</span>
        </div>

        <div>
          <FormInput
            v-model="openingCash"
            :label="t('shifts.openingCashUsd')"
            :hint="t('shifts.openingCashHint')"
            type="number"
            step="0.01"
            min="0"
            placeholder="100.00"
            prefix="$"
            required
          />
          <div class="flex flex-wrap gap-1.5 mt-2">
            <button
              v-for="preset in floatPresets"
              :key="preset"
              type="button"
              class="btn btn-xs rounded-lg tabular-nums"
              :class="
                openingCash === preset
                  ? 'btn-primary'
                  : 'btn-ghost border border-base-300'
              "
              @click="openingCash = preset"
            >
              ${{ Number(preset) }}
            </button>
          </div>
        </div>

        <FormTextarea
          v-model="notes"
          :label="t('shifts.notes')"
          :rows="2"
          :placeholder="t('shifts.notesPlaceholder')"
        />

        <div class="modal-action mt-5 pt-4 border-t border-base-200">
          <UiButton
            type="button"
            variant="ghost"
            size="sm"
            class="rounded-xl"
            :disabled="submitting"
            @click="emit('close')"
          >
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton
            type="submit"
            variant="primary"
            size="sm"
            class="rounded-xl"
            icon="fa-solid fa-play text-xs"
            :loading="submitting"
          >
            {{ t('shifts.openShift') }}
          </UiButton>
        </div>
      </form>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button type="button" :disabled="submitting" @click="emit('close')">
        {{ t('common.close') }}
      </button>
    </form>
  </dialog>
</template>
