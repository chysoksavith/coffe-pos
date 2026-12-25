<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import { formatDeltaCents, type ModifierGroupItem } from '~/types/menu';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'menu:read',
});

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canManage = computed(() => hasPermission('menu:manage'));

const loading = ref(true);
const deleting = ref(false);
const groups = ref<ModifierGroupItem[]>([]);
const groupToDelete = ref<ModifierGroupItem | null>(null);
const search = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadModifiers();
  }, 300);
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

/** Loads modifier groups and their nested options. */
async function loadModifiers() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<ModifierGroupItem[]>>('/modifiers', {
      query: {
        ...(search.value.trim() ? { search: search.value.trim() } : {}),
      },
    });
    groups.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Confirms and deletes the selected modifier group. */
async function confirmDelete() {
  if (!groupToDelete.value) return;
  deleting.value = true;
  try {
    await api(`/modifiers/${groupToDelete.value.id}`, { method: 'DELETE' });
    toast.success(t('menu.modifierDeleted'));
    groupToDelete.value = null;
    await loadModifiers();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void loadModifiers();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.modifiers') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.modifiersSubtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canManage"
        to="/admin/modifiers/create"
        size="sm"
        icon="fa-solid fa-plus text-xs"
        class="rounded-xl"
      >
        {{ t('menu.addModifier') }}
      </UiButton>
    </div>

    <!-- Search -->
    <div
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
    >
      <div class="flex-1 min-w-[220px]">
        <FormSearchInput
          v-model="search"
          :placeholder="t('menu.searchModifiersPlaceholder')"
        />
      </div>
    </div>

    <!-- Table -->
    <div
      class="rounded-2xl bg-base-100 border border-base-300/80 overflow-hidden w-full"
    >
      <div v-if="loading" class="p-10 text-center text-base-content/60">
        <span class="loading loading-spinner loading-md text-primary" />
      </div>

      <div
        v-else-if="groups.length === 0"
        class="p-10 text-center text-sm text-base-content/60"
      >
        {{ t('common.noData') }}
      </div>

      <div v-else class="overflow-x-auto">
        <table class="table table-sm w-full">
          <thead>
            <tr class="bg-base-200/60 text-xs uppercase text-base-content/65">
              <th>{{ t('menu.nameEn') }}</th>
              <th>{{ t('menu.selectionRule') }}</th>
              <th>{{ t('menu.options') }}</th>
              <th>{{ t('admin.products') }}</th>
              <th>{{ t('common.status') }}</th>
              <th v-if="canManage" class="text-right">
                {{ t('common.actions') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="group in groups"
              :key="group.id"
              class="hover:bg-base-200/40"
            >
              <td>
                <div class="font-medium text-base-content">
                  {{ group.nameEn }}
                </div>
                <div v-if="group.nameKm" class="text-xs text-base-content/60">
                  {{ group.nameKm }}
                </div>
              </td>
              <td>
                <div class="flex items-center gap-1.5">
                  <span
                    class="badge badge-xs"
                    :class="group.isRequired ? 'badge-warning badge-soft' : 'badge-ghost'"
                  >
                    {{ group.isRequired ? t('menu.required') : t('menu.optional') }}
                  </span>
                  <span class="text-xs text-base-content/65 font-mono">
                    {{ group.minSelect }}–{{ group.maxSelect }}
                  </span>
                </div>
              </td>
              <td>
                <div class="flex flex-wrap gap-1 max-w-md">
                  <span
                    v-for="opt in group.options.slice(0, 4)"
                    :key="opt.id ?? opt.nameEn"
                    class="badge badge-ghost badge-xs"
                  >
                    {{ opt.nameEn }}
                    <span
                      v-if="opt.priceDeltaCents !== 0"
                      class="ml-1 text-primary font-mono"
                    >
                      {{ formatDeltaCents(opt.priceDeltaCents) }}
                    </span>
                  </span>
                  <span
                    v-if="group.options.length > 4"
                    class="badge badge-ghost badge-xs opacity-60"
                  >
                    +{{ group.options.length - 4 }}
                  </span>
                </div>
              </td>
              <td>
                <span class="badge badge-ghost badge-sm">
                  {{ t('menu.productsCount', { count: group._count?.products ?? 0 }) }}
                </span>
              </td>
              <td>
                <span
                  class="badge badge-sm"
                  :class="group.isActive ? 'badge-success badge-soft' : 'badge-ghost'"
                >
                  {{ group.isActive ? t('common.active') : t('common.disabled') }}
                </span>
              </td>
              <td v-if="canManage" class="text-right">
                <div class="inline-flex items-center gap-1">
                  <UiButton
                    :to="`/admin/modifiers/${group.id}`"
                    variant="ghost"
                    size="xs"
                    class="rounded-lg"
                    icon="fa-solid fa-pen-to-square text-xs"
                  >
                    {{ t('common.edit') }}
                  </UiButton>
                  <UiButton
                    variant="ghost"
                    size="xs"
                    class="rounded-lg text-error hover:bg-error/10"
                    icon="fa-solid fa-trash text-xs"
                    @click="groupToDelete = group"
                  >
                    {{ t('common.delete') }}
                  </UiButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <UiConfirmModal
      :open="Boolean(groupToDelete)"
      :title="t('menu.deleteModifierTitle')"
      :message="
        t('menu.deleteModifierConfirm', {
          name: groupToDelete?.nameEn ?? '',
        })
      "
      :confirm-label="t('common.delete')"
      variant="error"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="groupToDelete = null"
    />
  </div>
</template>
