import type { ApiResponse } from '~/types/auth';
import type {
  CashMovementRecord,
  CashMovementType,
  ShiftRecord,
} from '~/types/shift';

/** Manages the current cashier's active open shift state for the selected branch. */
export function useCurrentShift() {
  const api = useApi();
  const { token, user, hasPermission } = useAuth();
  const { activeBranch } = useActiveBranch();

  const currentShift = useState<ShiftRecord | null>(
    'current_cashier_shift',
    () => null,
  );
  const loading = useState<boolean>('current_cashier_shift_loading', () => false);

  const canReadShift = computed(
    () =>
      user.value?.role?.name === 'super-admin' || hasPermission('shift:read'),
  );
  const canManageShift = computed(
    () =>
      user.value?.role?.name === 'super-admin' || hasPermission('shift:manage'),
  );

  /** Fetches the active open shift for the current cashier in the specified or active branch. */
  async function fetchCurrentShift(branchId?: string) {
    const targetBranchId = branchId ?? activeBranch.value?.id;
    if (!token.value || !canReadShift.value || !targetBranchId) {
      currentShift.value = null;
      return null;
    }

    loading.value = true;
    try {
      const res = await api<ApiResponse<ShiftRecord | null>>('/shifts/current', {
        query: { branchId: targetBranchId },
      });
      currentShift.value = res.data;
      return res.data;
    } catch {
      currentShift.value = null;
      return null;
    } finally {
      loading.value = false;
    }
  }

  /** Opens a new shift for the current cashier and updates shared state. */
  async function openShift(payload: {
    branchId?: string;
    openingCashCents: number;
    notes?: string;
  }) {
    const res = await api<ApiResponse<ShiftRecord>>('/shifts/open', {
      method: 'POST',
      body: {
        branchId: payload.branchId ?? activeBranch.value?.id,
        openingCashCents: payload.openingCashCents,
        ...(payload.notes?.trim() ? { notes: payload.notes.trim() } : {}),
      },
    });
    currentShift.value = res.data;
    return res.data;
  }

  /** Records a petty cash pay-in or pay-out movement and syncs active shift state. */
  async function addCashMovement(
    shiftId: string,
    payload: {
      type: CashMovementType;
      amountCents: number;
      reason: string;
    },
  ) {
    const res = await api<
      ApiResponse<{ movement: CashMovementRecord; shift: ShiftRecord }>
    >(`/shifts/${shiftId}/cash-movement`, {
      method: 'POST',
      body: {
        type: payload.type,
        amountCents: payload.amountCents,
        reason: payload.reason.trim(),
      },
    });
    if (currentShift.value?.id === shiftId) {
      currentShift.value = res.data.shift;
    }
    return res.data;
  }

  /** Closes and reconciles an open shift and clears active shift state if matched. */
  async function closeShift(
    shiftId: string,
    payload: {
      countedCashCents: number;
      notes?: string;
    },
  ) {
    const res = await api<ApiResponse<ShiftRecord>>(`/shifts/${shiftId}/close`, {
      method: 'POST',
      body: {
        countedCashCents: payload.countedCashCents,
        ...(payload.notes !== undefined ? { notes: payload.notes.trim() } : {}),
      },
    });
    if (currentShift.value?.id === shiftId) {
      currentShift.value = null;
    }
    return res.data;
  }

  /** Clears cached shift state on logout or branch change. */
  function clearCurrentShift() {
    currentShift.value = null;
  }

  return {
    currentShift,
    loading,
    canReadShift,
    canManageShift,
    fetchCurrentShift,
    openShift,
    addCashMovement,
    closeShift,
    clearCurrentShift,
  };
}
