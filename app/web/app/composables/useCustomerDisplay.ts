import {
  createTabletDisplayDriver,
  type CustomerDisplayPayload,
  type CustomerDisplaySession,
} from '~/packages/customer-display';

const STORAGE_PREFIX = 'coffe-pos:customer-display:';

/** Manages optional customer-facing tablet display pairing and live order publishing for the POS. */
export function useCustomerDisplay() {
  const config = useRuntimeConfig();
  const api = useApi();
  const { hasPermission } = useAuth();

  const driver = createTabletDisplayDriver(api);

  const isFeatureEnabled = computed(
    () =>
      Boolean(config.public.enableCustomerDisplay) &&
      hasPermission('customer_display:manage'),
  );

  const session = useState<CustomerDisplaySession | null>(
    'customer-display:session',
    () => null,
  );
  const busy = useState<boolean>('customer-display:busy', () => false);
  const lastPayload = useState<CustomerDisplayPayload | null>(
    'customer-display:last-payload',
    () => null,
  );

  let statusTimer: ReturnType<typeof setInterval> | null = null;
  let publishSeq = 0;

  const isEnabled = computed(() => Boolean(session.value?.code));
  const connectedCount = computed(() => session.value?.connectedCount ?? 0);

  const pairingUrl = computed(() => {
    const code = session.value?.code;
    if (!code) return '';
    if (import.meta.client) {
      return `${window.location.origin}/customer-display?code=${encodeURIComponent(code)}`;
    }
    return `/customer-display?code=${encodeURIComponent(code)}`;
  });

  /** Builds the per-branch localStorage key for persisting an active pairing code. */
  function getStorageKey(branchId: string): string {
    return `${STORAGE_PREFIX}${branchId}`;
  }

  /** Stops the background connection-status polling interval. */
  function stopStatusPolling(): void {
    if (statusTimer) {
      clearInterval(statusTimer);
      statusTimer = null;
    }
  }

  /** Starts lightweight polling to keep the connected tablet count fresh on the POS. */
  function startStatusPolling(): void {
    stopStatusPolling();
    if (!import.meta.client) return;
    statusTimer = setInterval(() => {
      void refreshStatus();
    }, 10_000);
  }

  /** Refreshes the connected tablet count for the active pairing session. */
  async function refreshStatus(): Promise<void> {
    const current = session.value;
    if (!current) return;
    try {
      const updated = await driver.getStatus(current.code);
      session.value = updated;
    } catch {
      // Session expired or closed on server; recreate cleanly on next action.
      session.value = null;
      stopStatusPolling();
    }
  }

  /** Restores a previously enabled customer display session for the given branch if still active. */
  async function restoreForBranch(branchId?: string): Promise<void> {
    stopStatusPolling();
    session.value = null;
    if (!import.meta.client || !branchId || !isFeatureEnabled.value) return;

    const savedCode = localStorage.getItem(getStorageKey(branchId));
    if (!savedCode) return;

    try {
      const existing = await driver.getStatus(savedCode);
      if (existing.branchId === branchId) {
        session.value = existing;
        startStatusPolling();
        if (lastPayload.value) {
          void publish(lastPayload.value);
        }
        return;
      }
    } catch {
      // Saved session expired on server; clear stale code.
    }
    localStorage.removeItem(getStorageKey(branchId));
  }

  /** Enables the optional customer display for the active branch and creates a pairing code. */
  async function enable(branchId?: string): Promise<CustomerDisplaySession | null> {
    if (!isFeatureEnabled.value) return null;
    busy.value = true;
    try {
      const created = await driver.createSession(branchId);
      session.value = created;
      if (import.meta.client) {
        localStorage.setItem(getStorageKey(created.branchId), created.code);
      }
      startStatusPolling();
      if (lastPayload.value) {
        await publish(lastPayload.value);
      }
      return created;
    } finally {
      busy.value = false;
    }
  }

  /** Disables the customer display and disconnects any paired tablets. */
  async function disable(): Promise<void> {
    const current = session.value;
    stopStatusPolling();
    session.value = null;
    if (!current) return;

    if (import.meta.client) {
      localStorage.removeItem(getStorageKey(current.branchId));
    }

    busy.value = true;
    try {
      await driver.closeSession(current.code);
    } catch {
      // Ignore if session already expired.
    } finally {
      busy.value = false;
    }
  }

  /** Publishes the latest POS order snapshot when the customer display is active. */
  async function publish(payload: CustomerDisplayPayload): Promise<void> {
    lastPayload.value = payload;
    const current = session.value;
    if (!current || !isFeatureEnabled.value) return;

    const seq = ++publishSeq;
    try {
      const res = await driver.publish(current.code, payload);
      if (seq === publishSeq && session.value?.code === current.code) {
        session.value = {
          ...session.value,
          connectedCount: res.connectedCount,
        };
      }
    } catch {
      // If session expired on server, silently drop so cashier checkout is never blocked.
      if (seq === publishSeq) {
        session.value = null;
        stopStatusPolling();
      }
    }
  }

  /** Opens the customer display page in a new browser tab/window for quick preview or dual-screen use. */
  function openDisplayWindow(): void {
    if (!import.meta.client || !pairingUrl.value) return;
    window.open(
      pairingUrl.value,
      'coffe-pos-customer-display',
      'noopener,noreferrer',
    );
  }

  return {
    isFeatureEnabled,
    isEnabled,
    session,
    busy,
    connectedCount,
    pairingUrl,
    restoreForBranch,
    enable,
    disable,
    publish,
    refreshStatus,
    openDisplayWindow,
    stopStatusPolling,
  };
}
