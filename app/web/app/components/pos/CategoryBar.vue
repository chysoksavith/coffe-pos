<script setup lang="ts">
import type { CategoryItem } from '~/types/menu';

type PosCategory = Pick<
  CategoryItem,
  'id' | 'nameEn' | 'nameKm' | 'icon' | 'sortOrder' | 'isActive'
>;

const props = defineProps<{
  categories: PosCategory[];
  modelValue: string;
  totalCount: number;
  categoryCounts: Record<string, number>;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const { t, locale } = useI18n();

/** Returns the localized label for a menu category. */
function getCategoryLabel(category: PosCategory): string {
  return locale.value === 'km' && category.nameKm
    ? category.nameKm
    : category.nameEn;
}
</script>

<template>
  <div
    class="flex items-center gap-2 overflow-x-auto scrollbar-none px-4 lg:px-5 py-2.5 bg-base-100 border-b border-base-300/80 shrink-0"
  >
    <!-- All Menu Pill -->
    <button
      type="button"
      class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-150 shrink-0 cursor-pointer border"
      :class="
        modelValue === ''
          ? 'bg-primary text-primary-content border-primary shadow-xs'
          : 'bg-base-200/70 text-base-content/75 border-transparent hover:bg-base-200 hover:text-base-content'
      "
      @click="emit('update:modelValue', '')"
    >
      <i class="fa-solid fa-border-all text-xs" />
      <span>{{ t('pos.allItems') }}</span>
      <span
        class="px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none"
        :class="
          modelValue === ''
            ? 'bg-primary-content/20 text-primary-content'
            : 'bg-base-300/80 text-base-content/70'
        "
      >
        {{ totalCount }}
      </span>
    </button>

    <!-- Category Pills -->
    <button
      v-for="cat in categories"
      :key="cat.id"
      type="button"
      class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-150 shrink-0 cursor-pointer border"
      :class="
        modelValue === cat.id
          ? 'bg-primary text-primary-content border-primary shadow-xs'
          : 'bg-base-200/70 text-base-content/75 border-transparent hover:bg-base-200 hover:text-base-content'
      "
      @click="emit('update:modelValue', cat.id)"
    >
      <i :class="cat.icon || 'fa-solid fa-mug-hot'" class="text-xs" />
      <span>{{ getCategoryLabel(cat) }}</span>
      <span
        class="px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none"
        :class="
          modelValue === cat.id
            ? 'bg-primary-content/20 text-primary-content'
            : 'bg-base-300/80 text-base-content/70'
        "
      >
        {{ categoryCounts[cat.id] ?? 0 }}
      </span>
    </button>
  </div>
</template>
