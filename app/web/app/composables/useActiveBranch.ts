import type { ActiveBranchOption, ApiResponse } from '~/types/auth';

/** Manages the authenticated user's accessible branches and active branch selection. */
export function useActiveBranch() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const { token } = useAuth();
  const activeBranchId = useCookie<string | null>('coffe_pos_branch_id', {
    default: () => null,
    sameSite: 'lax',
    secure: !import.meta.dev,
  });
  const branches = useState<ActiveBranchOption[]>('active_branches', () => []);
  const loading = useState<boolean>('active_branches_loading', () => false);

  const activeBranch = computed<ActiveBranchOption | null>(
    () =>
      branches.value.find((b) => b.id === activeBranchId.value) ??
      branches.value.find((b) => b.isDefault) ??
      branches.value[0] ??
      null,
  );

  /** Loads active accessible branches from /branches/my and syncs the selected branch cookie. */
  async function loadBranches() {
    if (!token.value) {
      branches.value = [];
      return [];
    }
    loading.value = true;
    try {
      const res = await api<ApiResponse<ActiveBranchOption[]>>('/branches/my');
      branches.value = res.data;

      const isCurrentValid = res.data.some(
        (b) => b.id === activeBranchId.value,
      );
      if (!isCurrentValid) {
        const fallback =
          res.data.find((b) => b.isDefault) ?? res.data[0] ?? null;
        activeBranchId.value = fallback?.id ?? null;
      }
      return res.data;
    } catch (err: unknown) {
      branches.value = [];
      toast.error(getApiErrorMessage(err, t('common.requestFailed')));
      return [];
    } finally {
      loading.value = false;
    }
  }

  /** Switches the active branch context for the current session. */
  function setActiveBranch(branchId: string) {
    if (branches.value.some((b) => b.id === branchId)) {
      activeBranchId.value = branchId;
    }
  }

  /** Clears cached branch list and selected branch cookie on auth/user change. */
  function clearBranches() {
    branches.value = [];
    activeBranchId.value = null;
  }

  return {
    branches,
    activeBranch,
    activeBranchId,
    loading,
    loadBranches,
    setActiveBranch,
    clearBranches,
  };
}
