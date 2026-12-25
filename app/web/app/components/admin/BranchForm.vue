<script setup lang="ts">
import type { BranchItem } from '~/types/auth';

export interface BranchFormPayload {
  code: string;
  name: string;
  address: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  timezone: string;
  currency: 'USD' | 'KHR';
  exchangeRateKhr: number;
  taxRateBps: number;
  receiptHeader: string;
  receiptFooter: string;
  isActive: boolean;
}

const props = defineProps<{
  mode: 'create' | 'edit';
  initialBranch?: BranchItem | null;
  saving: boolean;
}>();

const emit = defineEmits<{
  submit: [payload: BranchFormPayload];
}>();

const { t } = useI18n();

const TIMEZONE_OPTIONS = [
  { label: 'Asia/Phnom_Penh (UTC+7)', value: 'Asia/Phnom_Penh' },
  { label: 'Asia/Bangkok (UTC+7)', value: 'Asia/Bangkok' },
  { label: 'Asia/Ho_Chi_Minh (UTC+7)', value: 'Asia/Ho_Chi_Minh' },
  { label: 'Asia/Singapore (UTC+8)', value: 'Asia/Singapore' },
  { label: 'UTC (UTC+0)', value: 'UTC' },
];

const CURRENCY_OPTIONS = [
  { label: 'USD ($)', value: 'USD' },
  { label: 'KHR (៛)', value: 'KHR' },
];

const form = reactive<BranchFormPayload>({
  code: props.initialBranch?.code ?? '',
  name: props.initialBranch?.name ?? '',
  address: props.initialBranch?.address ?? '',
  phone: props.initialBranch?.phone ?? '',
  lat: props.initialBranch?.lat ?? null,
  lng: props.initialBranch?.lng ?? null,
  timezone: props.initialBranch?.timezone ?? 'Asia/Phnom_Penh',
  currency: props.initialBranch?.currency ?? 'USD',
  exchangeRateKhr: props.initialBranch?.exchangeRateKhr ?? 4100,
  taxRateBps: props.initialBranch?.taxRateBps ?? 0,
  receiptHeader: props.initialBranch?.receiptHeader ?? '',
  receiptFooter: props.initialBranch?.receiptFooter ?? '',
  isActive: props.initialBranch?.isActive ?? true,
});

watch(
  () => props.initialBranch,
  (branch) => {
    if (!branch) return;
    form.code = branch.code;
    form.name = branch.name;
    form.address = branch.address ?? '';
    form.phone = branch.phone ?? '';
    form.lat = branch.lat ?? null;
    form.lng = branch.lng ?? null;
    form.timezone = branch.timezone;
    form.currency = branch.currency;
    form.exchangeRateKhr = branch.exchangeRateKhr;
    form.taxRateBps = branch.taxRateBps;
    form.receiptHeader = branch.receiptHeader ?? '';
    form.receiptFooter = branch.receiptFooter ?? '';
    form.isActive = branch.isActive;
  },
);

const taxPercentDisplay = computed(() => {
  const bps = Number(form.taxRateBps) || 0;
  return (bps / 100).toFixed(2).replace(/\.00$/, '');
});

/** Emits normalized branch form values to the parent page. */
function handleSubmit() {
  emit('submit', {
    ...form,
    exchangeRateKhr: Number(form.exchangeRateKhr) || 4100,
    taxRateBps: Number(form.taxRateBps) || 0,
  });
}
</script>

<template>
  <form class="flex flex-col gap-5 w-full" @submit.prevent="handleSubmit">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-1">
        <NuxtLink
          to="/admin/branches"
          class="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/60 hover:text-primary transition-colors w-fit"
        >
          <i class="fa-solid fa-arrow-left text-[10px]" />
          <span>{{ t('admin.backToBranches') }}</span>
        </NuxtLink>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ mode === 'edit' ? t('admin.editBranch') : t('admin.addBranch') }}
        </h1>
        <p class="text-sm text-base-content/65">
          {{
            mode === 'edit'
              ? t('admin.editBranchSubtitle')
              : t('admin.createBranchSubtitle')
          }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UiButton
          to="/admin/branches"
          variant="ghost"
          size="sm"
          class="rounded-xl"
        >
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton
          type="submit"
          size="sm"
          :loading="saving"
          icon="fa-solid fa-check text-xs"
          class="rounded-xl"
        >
          {{ mode === 'edit' ? t('common.save') : t('common.create') }}
        </UiButton>
      </div>
    </div>

    <!-- Branch Details -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('admin.branchDetails') }}
      </h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput
          v-model="form.code"
          :label="t('admin.branchCode')"
          :placeholder="t('admin.branchCodePlaceholder')"
          required
        />
        <FormInput
          v-model="form.name"
          :label="t('admin.branchName')"
          :placeholder="t('admin.branchNamePlaceholder')"
          required
        />
        <FormInput
          v-model="form.phone"
          :label="t('admin.branchPhone')"
          :placeholder="t('admin.branchPhonePlaceholder')"
          type="tel"
        />
        <FormInput
          v-model="form.address"
          :label="t('admin.branchAddress')"
          :placeholder="t('admin.branchAddressPlaceholder')"
        />
      </div>

      <FormCheckbox
        v-model="form.isActive"
        :label="t('admin.branchActiveLabel')"
        size="sm"
      />
    </section>

    <!-- Location & Map Pin -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-3 shadow-xs"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('admin.branchLocation') }}
      </h2>
      <FormLocationPicker v-model:lat="form.lat" v-model:lng="form.lng" />
    </section>

    <!-- POS & Currency Settings -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('admin.branchPosSettings') }}
      </h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormSelect
          v-model="form.timezone"
          :label="t('admin.branchTimezone')"
          :options="TIMEZONE_OPTIONS"
          required
        />
        <FormSelect
          v-model="form.currency"
          :label="t('admin.branchCurrency')"
          :options="CURRENCY_OPTIONS"
          :searchable="false"
          required
        />
        <FormInput
          v-model.number="form.exchangeRateKhr"
          :label="t('admin.branchExchangeRate')"
          type="number"
          min="1"
          max="100000"
          step="1"
          required
        />
        <FormInput
          v-model.number="form.taxRateBps"
          :label="t('admin.branchTaxRateBps')"
          :hint="t('admin.branchTaxRateHint', { percent: taxPercentDisplay })"
          type="number"
          min="0"
          max="10000"
          step="1"
          required
        />
      </div>
    </section>

    <!-- Receipt Settings -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('admin.branchReceiptSettings') }}
      </h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput
          v-model="form.receiptHeader"
          :label="t('admin.branchReceiptHeader')"
          :placeholder="t('admin.branchReceiptHeaderPlaceholder')"
        />
        <FormInput
          v-model="form.receiptFooter"
          :label="t('admin.branchReceiptFooter')"
          :placeholder="t('admin.branchReceiptFooterPlaceholder')"
        />
      </div>
    </section>

    <!-- Bottom Actions -->
    <div class="flex items-center justify-end gap-2">
      <UiButton
        to="/admin/branches"
        variant="ghost"
        size="sm"
        class="rounded-xl"
      >
        {{ t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        size="sm"
        :loading="saving"
        icon="fa-solid fa-check text-xs"
        class="rounded-xl"
      >
        {{ mode === 'edit' ? t('common.save') : t('common.create') }}
      </UiButton>
    </div>
  </form>
</template>
