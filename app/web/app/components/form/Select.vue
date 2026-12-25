<script setup lang="ts">
export interface SelectOption {
  label: string;
  value: string | number;
  disabled?: boolean;
}

type ControlSize = 'xs' | 'sm' | 'md' | 'lg';

defineOptions({ inheritAttrs: false });

const model = defineModel<string | number | null>({ default: '' });

const props = withDefaults(
  defineProps<{
    options: SelectOption[];
    label?: string;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    error?: string;
    hint?: string;
    required?: boolean;
    disabled?: boolean;
    searchable?: boolean;
    clearable?: boolean;
    size?: ControlSize;
    selectClass?: string;
  }>(),
  {
    searchable: true,
    clearable: false,
    size: 'md',
  },
);

const { t } = useI18n();
const fieldId = useId();
const containerRef = ref<HTMLElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const isOpen = ref(false);
const searchQuery = ref('');

const selectedOption = computed(() =>
  props.options.find((opt) => opt.value === model.value),
);

const filteredOptions = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!props.searchable || !query) {
    return props.options;
  }
  return props.options.filter((opt) => opt.label.toLowerCase().includes(query));
});

const triggerSizeClass = computed(() => {
  switch (props.size) {
    case 'xs':
      return 'input-xs min-h-6 text-xs';
    case 'sm':
      return 'input-sm min-h-8 text-xs';
    case 'lg':
      return 'input-lg min-h-12 text-base';
    default:
      return 'min-h-10 text-sm';
  }
});

/** Opens or closes the dropdown and focuses the search input when opened. */
async function toggleDropdown() {
  if (props.disabled) return;
  isOpen.value = !isOpen.value;
  if (isOpen.value) {
    searchQuery.value = '';
    if (props.searchable) {
      await nextTick();
      searchInputRef.value?.focus();
    }
  }
}

/** Selects an option and closes the dropdown menu. */
function selectOption(option: SelectOption) {
  if (option.disabled) return;
  model.value = option.value;
  isOpen.value = false;
  searchQuery.value = '';
}

/** Clears the currently selected value when clearable is enabled. */
function clearSelection() {
  model.value = '';
  searchQuery.value = '';
  isOpen.value = false;
}

/** Closes the dropdown when clicking outside the component container. */
function handleOutsideClick(event: MouseEvent) {
  if (!isOpen.value || !containerRef.value) return;
  if (!containerRef.value.contains(event.target as Node)) {
    isOpen.value = false;
  }
}

/** Closes the dropdown when pressing Escape. */
function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOpen.value) {
    isOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleOutsideClick);
  document.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleOutsideClick);
  document.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <FormField
    :label="label"
    :for-id="fieldId"
    :required="required"
    :error="error"
    :hint="hint"
  >
    <div ref="containerRef" class="relative w-full">
      <button
        :id="fieldId"
        type="button"
        :disabled="disabled"
        class="input w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        :class="[
          triggerSizeClass,
          { 'input-error': error, 'opacity-60 cursor-not-allowed': disabled },
          selectClass,
        ]"
        :aria-expanded="isOpen"
        aria-haspopup="listbox"
        @click="toggleDropdown"
      >
        <span
          class="truncate flex-1"
          :class="selectedOption ? 'text-base-content' : 'text-base-content/50'"
        >
          {{ selectedOption?.label ?? placeholder ?? t('common.selectPlaceholder') }}
        </span>

        <span class="flex items-center gap-1.5 shrink-0">
          <span
            v-if="clearable && selectedOption && !disabled"
            role="button"
            tabindex="0"
            :aria-label="t('common.clearSelection')"
            class="text-base-content/45 hover:text-base-content transition-colors px-0.5"
            @click.stop="clearSelection"
            @keydown.enter.stop.prevent="clearSelection"
          >
            <i class="fa-solid fa-xmark text-xs" />
          </span>
          <i
            class="fa-solid fa-chevron-down text-[10px] text-base-content/55 transition-transform duration-150"
            :class="{ 'rotate-180': isOpen }"
          />
        </span>
      </button>

      <div
        v-if="isOpen"
        class="absolute left-0 right-0 z-50 mt-1.5 rounded-xl bg-base-100 border border-base-300 shadow-lg overflow-hidden"
      >
        <!-- Search Input -->
        <div v-if="searchable" class="p-2 border-b border-base-200">
          <div class="relative">
            <i
              class="fa-solid fa-magnifying-glass text-[11px] text-base-content/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="text"
              :placeholder="searchPlaceholder ?? t('common.searchOptionsPlaceholder')"
              class="input input-xs w-full pl-7 bg-base-200/60 border-base-300/80 focus:bg-base-100"
            />
          </div>
        </div>

        <!-- Options List -->
        <ul
          role="listbox"
          class="max-h-56 overflow-y-auto p-1 flex flex-col gap-0.5 scrollbar-thin"
        >
          <li
            v-if="filteredOptions.length === 0"
            class="px-3 py-2.5 text-xs text-center text-base-content/55"
          >
            {{ emptyText ?? t('common.noOptionsFound') }}
          </li>
          <li v-for="opt in filteredOptions" :key="String(opt.value)">
            <button
              type="button"
              role="option"
              :aria-selected="opt.value === model"
              :disabled="opt.disabled"
              class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer"
              :class="[
                opt.value === model
                  ? 'bg-primary/10 text-primary font-semibold'
                  : 'text-base-content/85 hover:bg-base-200',
                { 'opacity-45 cursor-not-allowed': opt.disabled },
              ]"
              @click="selectOption(opt)"
            >
              <span class="truncate">{{ opt.label }}</span>
              <i
                v-if="opt.value === model"
                class="fa-solid fa-check text-[10px] shrink-0"
              />
            </button>
          </li>
        </ul>
      </div>
    </div>
  </FormField>
</template>
