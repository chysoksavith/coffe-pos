<script setup lang="ts">
import type { CustomerItem } from '~/types/customer';

const props = defineProps<{
  initialCustomer?: CustomerItem | null;
  submitting: boolean;
}>();

const emit = defineEmits<{
  submit: [
    payload: {
      name: string;
      code?: string;
      phone: string | null;
      email: string | null;
      registeredBranchId: string | null;
      isActive: boolean;
    },
  ];
}>();

const { t } = useI18n();
const { branches, activeBranchId, loadBranches } = useActiveBranch();

const isEditMode = computed(() => Boolean(props.initialCustomer));
const isWalkIn = computed(() => Boolean(props.initialCustomer?.isWalkIn));

const form = reactive({
  name: '',
  code: '',
  phone: '',
  email: '',
  registeredBranchId: '',
  isActive: true,
});

const branchOptions = computed(() => [
  { label: t('customers.noBranchAssigned'), value: '' },
  ...branches.value.map((branch) => ({
    label: `${branch.name} (${branch.code})`,
    value: branch.id,
  })),
]);

watch(
  () => props.initialCustomer,
  (customer) => {
    if (!customer) {
      form.registeredBranchId = activeBranchId.value || '';
      return;
    }
    form.name = customer.name;
    form.code = customer.code;
    form.phone = customer.phone ?? '';
    form.email = customer.email ?? '';
    form.registeredBranchId = customer.registeredBranchId ?? '';
    form.isActive = customer.isActive;
  },
  { immediate: true },
);

onMounted(() => {
  if (!branches.value.length) {
    void loadBranches();
  }
});

/** Emits the normalized customer payload to the parent page. */
function handleSubmit() {
  emit('submit', {
    name: form.name.trim(),
    ...(!isEditMode.value && form.code.trim()
      ? { code: form.code.trim().toUpperCase() }
      : {}),
    phone: form.phone.trim() || null,
    email: form.email.trim() || null,
    registeredBranchId: form.registeredBranchId || null,
    isActive: isWalkIn.value ? true : form.isActive,
  });
}
</script>

<template>
  <form class="flex flex-col gap-5 w-full" @submit.prevent="handleSubmit">
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs w-full"
    >
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-bold text-base-content">
          {{ t('customers.customerDetails') }}
        </h2>
        <span
          v-if="isWalkIn"
          class="badge badge-soft badge-info badge-sm font-medium"
        >
          {{ t('customers.walkInBadge') }}
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput
          v-model="form.name"
          :label="t('customers.name')"
          :placeholder="t('customers.namePlaceholder')"
          required
        />

        <FormInput
          v-model="form.code"
          :label="t('customers.code')"
          :placeholder="t('customers.codePlaceholder')"
          :disabled="isEditMode"
          :hint="isEditMode ? t('customers.codeReadonlyHint') : t('customers.codeAutoHint')"
        />

        <FormInput
          v-model="form.phone"
          :label="t('customers.phone')"
          :placeholder="t('customers.phonePlaceholder')"
        />

        <FormInput
          v-model="form.email"
          :label="t('customers.email')"
          type="email"
          :placeholder="t('customers.emailPlaceholder')"
        />

        <FormSelect
          v-model="form.registeredBranchId"
          :label="t('customers.registeredBranch')"
          :options="branchOptions"
          :searchable="branches.length > 5"
        />

        <div v-if="isEditMode && initialCustomer" class="flex flex-col gap-1">
          <span class="text-xs font-semibold text-base-content/75">
            {{ t('customers.pointsBalance') }}
          </span>
          <div
            class="h-10 px-3 rounded-xl bg-base-200/70 border border-base-300 flex items-center gap-2 text-sm font-semibold tabular-nums text-base-content"
          >
            <i class="fa-solid fa-star text-warning text-xs" />
            <span>{{ initialCustomer.pointsBalance }}</span>
          </div>
        </div>
      </div>

      <div class="pt-3 border-t border-base-200">
        <FormCheckbox
          v-model="form.isActive"
          :label="t('common.active')"
          :disabled="isWalkIn"
          size="sm"
        />
        <p v-if="isWalkIn" class="text-xs text-base-content/60 mt-1">
          {{ t('customers.walkInProtectedHint') }}
        </p>
      </div>
    </section>

    <div class="flex items-center justify-end gap-2">
      <UiButton
        to="/admin/customers"
        variant="ghost"
        size="sm"
        class="rounded-xl"
      >
        {{ t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        size="sm"
        :loading="submitting"
        icon="fa-solid fa-check text-xs"
        class="rounded-xl"
      >
        {{ isEditMode ? t('common.saveChanges') : t('common.create') }}
      </UiButton>
    </div>
  </form>
</template>
