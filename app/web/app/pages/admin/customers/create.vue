<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'customer:manage',
});

const api = useApi();
const toast = useToast();
const { t } = useI18n();

const submitting = ref(false);

/** Creates a new customer and navigates back to the customers list. */
async function handleCreate(payload: {
  name: string;
  code?: string;
  phone: string | null;
  email: string | null;
  registeredBranchId: string | null;
  isActive: boolean;
}) {
  submitting.value = true;
  try {
    await api('/customers', {
      method: 'POST',
      body: {
        name: payload.name,
        ...(payload.code ? { code: payload.code } : {}),
        ...(payload.phone ? { phone: payload.phone } : {}),
        ...(payload.email ? { email: payload.email } : {}),
        ...(payload.registeredBranchId
          ? { registeredBranchId: payload.registeredBranchId }
          : {}),
        isActive: payload.isActive,
      },
    });
    toast.success(t('customers.customerCreated'));
    await navigateTo('/admin/customers');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('customers.addCustomer') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('customers.createSubtitle') }}
        </p>
      </div>

      <UiButton
        to="/admin/customers"
        variant="ghost"
        size="sm"
        icon="fa-solid fa-arrow-left text-xs"
        class="rounded-xl"
      >
        {{ t('common.back') }}
      </UiButton>
    </div>

    <AdminCustomerForm :submitting="submitting" @submit="handleCreate" />
  </div>
</template>
