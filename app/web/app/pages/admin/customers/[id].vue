<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import type { CustomerItem } from '~/types/customer';

  definePageMeta({
    layout: 'admin',
    middleware: 'admin',
    permission: 'customer:manage',
  });

const route = useRoute();
const api = useApi();
const toast = useToast();
const { t } = useI18n();

const loading = ref(true);
const submitting = ref(false);
const customer = ref<CustomerItem | null>(null);

/** Loads the target customer by route ID. */
async function loadCustomer() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<CustomerItem>>(
      `/customers/${route.params.id}`,
    );
    customer.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
    await navigateTo('/admin/customers');
  } finally {
    loading.value = false;
  }
}

/** Saves updates to the customer and navigates back to the list. */
async function handleUpdate(payload: {
  name: string;
  phone: string | null;
  email: string | null;
  registeredBranchId: string | null;
  isActive: boolean;
}) {
  submitting.value = true;
  try {
    await api(`/customers/${route.params.id}`, {
      method: 'PATCH',
      body: {
        name: payload.name,
        phone: payload.phone,
        email: payload.email,
        registeredBranchId: payload.registeredBranchId,
        isActive: payload.isActive,
      },
    });
    toast.success(t('customers.customerUpdated'));
    await navigateTo('/admin/customers');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadCustomer();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('customers.editCustomer') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('customers.editSubtitle') }}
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

    <div
      v-if="loading"
      class="rounded-2xl bg-base-100 border border-base-300/80 p-10 flex justify-center"
    >
      <span class="loading loading-spinner loading-md text-primary" />
    </div>

    <AdminCustomerForm
      v-else
      :initial-customer="customer"
      :submitting="submitting"
      @submit="handleUpdate"
    />
  </div>
</template>
