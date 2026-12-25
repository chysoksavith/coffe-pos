<script setup lang="ts">
const { user } = useAuth();
const { branches, activeBranch, loadBranches, setActiveBranch } =
  useActiveBranch();
const { t } = useI18n();

watch(
  () => user.value?.id,
  (userId) => {
    if (userId) {
      void loadBranches();
    }
  },
  { immediate: true },
);

/** Closes the focus dropdown after selecting a branch. */
function handleSelect(branchId: string) {
  setActiveBranch(branchId);
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}
</script>

<template>
  <div v-if="activeBranch" class="dropdown dropdown-end">
    <button
      type="button"
      tabindex="0"
      :aria-label="t('admin.switchBranch')"
      class="btn btn-ghost btn-sm h-9 rounded-xl border border-base-300/80 bg-base-200/50 gap-2 max-w-48"
    >
      <i class="fa-solid fa-store text-xs text-primary shrink-0" />
      <span class="truncate text-xs font-semibold text-base-content">
        {{ activeBranch.code }} · {{ activeBranch.name }}
      </span>
      <i
        v-if="branches.length > 1"
        class="fa-solid fa-chevron-down text-[10px] text-base-content/55 shrink-0"
      />
    </button>

    <ul
      v-if="branches.length > 1"
      tabindex="0"
      class="dropdown-content z-40 mt-2 w-60 rounded-2xl bg-base-100 border border-base-300/90 shadow-xl p-1.5 flex flex-col gap-0.5"
    >
      <li v-for="branch in branches" :key="branch.id">
        <button
          type="button"
          class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer"
          :class="
            branch.id === activeBranch.id
              ? 'bg-primary/10 text-primary font-semibold'
              : 'text-base-content/80 hover:bg-base-200'
          "
          @click="handleSelect(branch.id)"
        >
          <div class="min-w-0">
            <p class="truncate">{{ branch.name }}</p>
            <p class="text-[11px] font-mono text-base-content/55">
              {{ branch.code }} · {{ branch.currency }}
            </p>
          </div>
          <i
            v-if="branch.id === activeBranch.id"
            class="fa-solid fa-check text-[10px] shrink-0"
          />
        </button>
      </li>
    </ul>
  </div>
</template>
