<script setup lang="ts">
import type { BranchFontSize } from '~/types/auth';

const COLOR_PRESETS = [
  { label: 'Coffee', hex: '#6f4e37' },
  { label: 'Matcha', hex: '#2d6a4f' },
  { label: 'Ocean', hex: '#0284c7' },
  { label: 'Berry', hex: '#9d174d' },
  { label: 'Amber', hex: '#d97706' },
  { label: 'Slate', hex: '#334155' },
];

const FONT_SIZE_OPTIONS: Array<{ labelKey: string; value: BranchFontSize }> = [
  { labelKey: 'admin.fontSizeSmall', value: 'sm' },
  { labelKey: 'admin.fontSizeDefault', value: 'md' },
  { labelKey: 'admin.fontSizeLarge', value: 'lg' },
];

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { activeBranch, loadBranches } = useActiveBranch();
const { drawerOpen: open } = useBranchAppearance();
const { t } = useI18n();

const canManageBranch = computed(() => hasPermission('branch:manage'));
const saving = ref(false);
const draftColor = ref<string | null>(null);
const draftFontSize = ref<BranchFontSize>('md');

watch(open, (isOpen) => {
  if (isOpen && activeBranch.value) {
    draftColor.value = activeBranch.value.primaryColor ?? null;
    draftFontSize.value = activeBranch.value.fontSize ?? 'md';
  }
});

/** Closes the sidebar without saving and restores the persisted branch appearance. */
function closeDrawer() {
  open.value = false;
  applyBranchAppearance(
    activeBranch.value?.primaryColor,
    activeBranch.value?.fontSize,
  );
}

watch(
  () => [draftColor.value, draftFontSize.value] as const,
  ([color, size]) => {
    if (open.value) {
      applyBranchAppearance(color, size);
    }
  },
);

/** Persists the selected primary color and font size to the active branch. */
async function handleSave() {
  const branch = activeBranch.value;
  if (!branch) return;

  saving.value = true;
  try {
    await api(`/branches/${branch.id}`, {
      method: 'PATCH',
      body: {
        primaryColor: draftColor.value,
        fontSize: draftFontSize.value,
      },
    });
    await loadBranches();
    toast.success(t('admin.branchUpdated'));
    open.value = false;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Teleport v-if="activeBranch && canManageBranch" to="body">
    <div
      v-if="open"
        class="fixed inset-0 z-50 flex justify-end"
        role="dialog"
        aria-modal="true"
      >
        <div
          class="fixed inset-0 bg-black/40 transition-opacity"
          @click="!saving && closeDrawer()"
        />

        <aside
          class="relative z-10 w-80 max-w-[90vw] h-full bg-base-100 border-l border-base-300 shadow-2xl flex flex-col"
        >
          <!-- Header -->
          <div
            class="flex items-center justify-between gap-3 px-5 py-4 border-b border-base-200"
          >
            <div class="min-w-0">
              <h2 class="text-sm font-bold text-base-content truncate">
                {{ t('admin.branchAppearanceSettings') }}
              </h2>
              <p class="text-xs text-base-content/60 truncate">
                {{ activeBranch.code }} · {{ activeBranch.name }}
              </p>
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-square"
              :disabled="saving"
              @click="closeDrawer"
            >
              <i class="fa-solid fa-xmark" />
            </button>
          </div>

          <!-- Body -->
          <div class="flex-1 overflow-y-auto p-5 space-y-6">
            <p class="text-xs text-base-content/65">
              {{ t('admin.branchAppearanceHint') }}
            </p>

            <!-- Primary Color -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-base-content/80">
                  {{ t('admin.branchPrimaryColor') }}
                </span>
                <button
                  v-if="draftColor"
                  type="button"
                  class="btn btn-ghost btn-xs rounded-lg text-base-content/60"
                  @click="draftColor = null"
                >
                  {{ t('admin.branchColorDefault') }}
                </button>
              </div>

              <div class="flex flex-wrap items-center gap-2.5">
                <button
                  v-for="preset in COLOR_PRESETS"
                  :key="preset.hex"
                  type="button"
                  class="h-8 w-8 rounded-full border-2 transition-transform cursor-pointer flex items-center justify-center"
                  :class="
                    draftColor?.toLowerCase() === preset.hex
                      ? 'border-base-content scale-110'
                      : 'border-base-300 hover:scale-105'
                  "
                  :style="{ backgroundColor: preset.hex }"
                  :title="preset.label"
                  @click="draftColor = preset.hex"
                >
                  <i
                    v-if="draftColor?.toLowerCase() === preset.hex"
                    class="fa-solid fa-check text-[10px] text-white"
                  />
                </button>

                <label
                  class="btn btn-xs btn-ghost border border-base-300 rounded-xl gap-1.5 cursor-pointer"
                  :title="t('admin.branchCustomColor')"
                >
                  <input
                    type="color"
                    class="sr-only"
                    :value="draftColor || '#6f4e37'"
                    @input="
                      draftColor = ($event.target as HTMLInputElement).value
                    "
                  />
                  <span
                    class="h-3.5 w-3.5 rounded-full border border-base-300"
                    :style="{ backgroundColor: draftColor || '#6f4e37' }"
                  />
                  <span class="font-mono text-[11px]">
                    {{ draftColor ?? t('admin.branchColorDefault') }}
                  </span>
                </label>
              </div>
            </div>

            <!-- Font Size -->
            <div class="space-y-2.5">
              <span class="block text-xs font-semibold text-base-content/80">
                {{ t('admin.branchFontSize') }}
              </span>
              <div class="flex flex-col gap-1.5">
                <button
                  v-for="opt in FONT_SIZE_OPTIONS"
                  :key="opt.value"
                  type="button"
                  class="btn btn-sm justify-between rounded-xl"
                  :class="
                    draftFontSize === opt.value
                      ? 'btn-primary'
                      : 'btn-ghost border border-base-300'
                  "
                  @click="draftFontSize = opt.value"
                >
                  <span>{{ t(opt.labelKey) }}</span>
                  <i
                    v-if="draftFontSize === opt.value"
                    class="fa-solid fa-check text-xs"
                  />
                </button>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div
            class="flex items-center justify-end gap-2 px-5 py-4 border-t border-base-200"
          >
            <UiButton
              variant="ghost"
              size="sm"
              class="rounded-xl"
              :disabled="saving"
              @click="closeDrawer"
            >
              {{ t('common.cancel') }}
            </UiButton>
            <UiButton
              variant="primary"
              size="sm"
              class="rounded-xl"
              icon="fa-solid fa-check text-xs"
              :loading="saving"
              @click="handleSave"
            >
              {{ t('common.save') }}
            </UiButton>
        </div>
      </aside>
    </div>
  </Teleport>
</template>
