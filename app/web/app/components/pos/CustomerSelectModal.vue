<script setup lang="ts">
import type { ApiListResponse, ApiResponse } from '~/types/auth';
import type { CustomerItem } from '~/types/customer';

const props = defineProps<{
  open: boolean;
  selectedCustomerId?: string | null;
  branchId?: string | null;
}>();

const emit = defineEmits<{
  close: [];
  select: [customer: CustomerItem];
}>();

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canCreateCustomer = computed(() => hasPermission('customer:manage'));

const search = ref('');
const loading = ref(false);
const customers = ref<CustomerItem[]>([]);

const showQuickCreate = ref(false);
const creating = ref(false);
const quickForm = reactive({
  name: '',
  phone: '',
  email: '',
});

let searchTimer: ReturnType<typeof setTimeout> | null = null;

/** Resets the quick-register customer form state. */
function resetQuickForm() {
  quickForm.name = '';
  quickForm.phone = '';
  quickForm.email = '';
}

/** Opens the inline quick-register form, pre-filling name or phone from the search input. */
function openQuickCreate() {
  resetQuickForm();
  const term = search.value.trim();
  if (term) {
    if (/^[+\d\s()-]{4,}$/.test(term)) {
      quickForm.phone = term;
    } else {
      quickForm.name = term;
    }
  }
  showQuickCreate.value = true;
}

/** Fetches active customers matching the current search query (Walk-In sorted first). */
async function loadCustomers() {
  loading.value = true;
  try {
    const query = new URLSearchParams({
      isActive: 'true',
      limit: '25',
    });
    if (search.value.trim()) {
      query.set('search', search.value.trim());
    }
    const res = await api<ApiListResponse<CustomerItem>>(
      `/customers?${query.toString()}`,
    );
    customers.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Creates a new customer from the POS quick-register form and selects them immediately. */
async function handleQuickCreate() {
  const trimmedName = quickForm.name.trim();
  if (!trimmedName || creating.value) return;

  creating.value = true;
  try {
    const res = await api<ApiResponse<CustomerItem>>('/customers', {
      method: 'POST',
      body: {
        name: trimmedName,
        ...(quickForm.phone.trim() ? { phone: quickForm.phone.trim() } : {}),
        ...(quickForm.email.trim() ? { email: quickForm.email.trim() } : {}),
        ...(props.branchId ? { registeredBranchId: props.branchId } : {}),
        isActive: true,
      },
    });
    toast.success(t('pos.customerRegistered'));
    showQuickCreate.value = false;
    resetQuickForm();
    emit('select', res.data);
    emit('close');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    creating.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      search.value = '';
      showQuickCreate.value = false;
      resetQuickForm();
      void loadCustomers();
    }
  },
);

watch(search, () => {
  if (!props.open || showQuickCreate.value) return;
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadCustomers();
  }, 220);
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

/** Emits the chosen customer and closes the picker modal. */
function handleSelect(customer: CustomerItem) {
  emit('select', customer);
  emit('close');
}
</script>

<template>
  <dialog
    class="modal modal-bottom sm:modal-middle"
    :class="{ 'modal-open': open }"
  >
    <div
      class="modal-box max-w-md w-full p-0 rounded-t-3xl sm:rounded-3xl overflow-hidden bg-base-100 border border-base-300/80 flex flex-col max-h-[88dvh] sm:max-h-[80vh]"
    >
      <!-- Header -->
      <div
        class="flex items-center justify-between gap-2 px-5 py-4 border-b border-base-300/80 shrink-0"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <button
            v-if="showQuickCreate"
            type="button"
            class="btn btn-ghost btn-sm btn-circle text-base-content/70"
            :aria-label="t('common.back')"
            @click="showQuickCreate = false"
          >
            <i class="fa-solid fa-arrow-left text-sm" />
          </button>
          <span
            v-else
            class="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0"
          >
            <i class="fa-solid fa-users text-sm" />
          </span>
          <h3 class="text-base font-bold text-base-content truncate">
            {{
              showQuickCreate
                ? t('pos.quickRegisterCustomer')
                : t('pos.selectCustomer')
            }}
          </h3>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <UiButton
            v-if="!showQuickCreate && canCreateCustomer"
            variant="primary"
            size="xs"
            icon="fa-solid fa-user-plus text-[11px]"
            class="rounded-xl"
            @click="openQuickCreate"
          >
            {{ t('pos.quickRegisterCustomer') }}
          </UiButton>

          <button
            type="button"
            class="btn btn-ghost btn-sm btn-circle text-base-content/60"
            :aria-label="t('common.close')"
            @click="emit('close')"
          >
            <i class="fa-solid fa-xmark" />
          </button>
        </div>
      </div>

      <!-- Quick Register Form -->
      <form
        v-if="showQuickCreate"
        class="p-5 space-y-3.5 overflow-y-auto"
        @submit.prevent="handleQuickCreate"
      >
        <FormInput
          v-model="quickForm.name"
          :label="t('customers.name')"
          :placeholder="t('customers.namePlaceholder')"
          required
          autofocus
        />

        <FormInput
          v-model="quickForm.phone"
          :label="t('customers.phone')"
          :placeholder="t('customers.phonePlaceholder')"
          type="tel"
        />

        <FormInput
          v-model="quickForm.email"
          :label="t('customers.email')"
          :placeholder="t('customers.emailPlaceholder')"
          type="email"
        />

        <div class="flex items-center justify-end gap-2 pt-2">
          <UiButton
            type="button"
            variant="ghost"
            size="sm"
            :disabled="creating"
            @click="showQuickCreate = false"
          >
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton
            type="submit"
            variant="primary"
            size="sm"
            icon="fa-solid fa-check text-xs"
            :loading="creating"
            :disabled="!quickForm.name.trim()"
          >
            {{ t('pos.registerAndSelect') }}
          </UiButton>
        </div>
      </form>

      <!-- Search & List Mode -->
      <template v-else>
        <div class="px-5 py-3 border-b border-base-300/60 shrink-0">
          <FormSearchInput
            v-model="search"
            :placeholder="t('pos.searchCustomerPlaceholder')"
          />
        </div>

        <div class="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-2">
          <div v-if="loading" class="space-y-2">
            <div
              v-for="n in 4"
              :key="n"
              class="h-16 rounded-2xl bg-base-200/70 animate-pulse"
            />
          </div>

          <div
            v-else-if="customers.length === 0"
            class="py-10 text-center space-y-3"
          >
            <div
              class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-base-200 text-base-content/40"
            >
              <i class="fa-solid fa-user-slash text-lg" />
            </div>
            <p class="text-sm font-semibold text-base-content/75">
              {{ t('pos.noCustomersFound') }}
            </p>
            <UiButton
              v-if="canCreateCustomer"
              variant="primary"
              size="sm"
              icon="fa-solid fa-user-plus text-xs"
              class="rounded-xl"
              @click="openQuickCreate"
            >
              {{ t('pos.quickRegisterCustomer') }}
            </UiButton>
          </div>

          <button
            v-for="customer in customers"
            v-else
            :key="customer.id"
            type="button"
            class="w-full text-left flex items-center justify-between gap-3 p-3 rounded-2xl border transition-all cursor-pointer"
            :class="
              selectedCustomerId === customer.id
                ? 'border-primary bg-primary/5 shadow-xs'
                : 'border-base-300/70 bg-base-100 hover:border-primary/40 hover:bg-base-200/40'
            "
            @click="handleSelect(customer)"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
                :class="
                  customer.isWalkIn
                    ? 'bg-primary/15 text-primary'
                    : 'bg-base-200 text-base-content/70'
                "
              >
                <i
                  :class="
                    customer.isWalkIn
                      ? 'fa-solid fa-person-walking'
                      : 'fa-regular fa-user'
                  "
                />
              </span>

              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-sm font-bold text-base-content truncate">
                    {{ customer.name }}
                  </span>
                  <UiBadge
                    v-if="customer.isWalkIn"
                    variant="primary"
                    size="xs"
                  >
                    {{ t('customers.walkInBadge') }}
                  </UiBadge>
                </div>
                <div
                  class="flex items-center gap-2 text-[11px] text-base-content/60 mt-0.5 flex-wrap"
                >
                  <span class="font-mono">{{ customer.code }}</span>
                  <span v-if="customer.phone">• {{ customer.phone }}</span>
                  <span
                    v-if="!customer.isWalkIn"
                    class="text-primary font-semibold"
                  >
                    • {{ customer.pointsBalance }} {{ t('pos.pointsShort') }}
                  </span>
                </div>
              </div>
            </div>

            <span
              v-if="selectedCustomerId === customer.id"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-content text-xs"
            >
              <i class="fa-solid fa-check" />
            </span>
          </button>
        </div>
      </template>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button type="button" @click="emit('close')">
        {{ t('common.close') }}
      </button>
    </form>
  </dialog>
</template>
