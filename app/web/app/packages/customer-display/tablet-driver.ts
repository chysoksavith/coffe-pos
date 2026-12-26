import type { ApiResponse } from '~/types/auth';
import type {
  CustomerDisplayDriver,
  CustomerDisplayPayload,
  CustomerDisplaySession,
  CustomerDisplaySnapshot,
} from './types';

type ApiClient = ReturnType<typeof useApi>;

/** Builds the BroadcastChannel name for instant same-browser preview sync. */
function getBroadcastChannelName(code: string): string {
  return `coffe-pos-customer-display:${code.trim().toUpperCase()}`;
}

/** Sends a snapshot over BroadcastChannel when supported by the browser. */
function postLocalBroadcast(
  code: string,
  message:
    | { type: 'state'; data: CustomerDisplaySnapshot }
    | { type: 'closed'; data: { code: string } },
): void {
  if (!import.meta.client || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(getBroadcastChannelName(code));
    channel.postMessage(message);
    channel.close();
  } catch {
    // Ignore local broadcast errors; API SSE remains the primary tablet transport.
  }
}

/** Creates the Tablet Customer Display driver backed by NestJS SSE + local BroadcastChannel. */
export function createTabletDisplayDriver(
  api: ApiClient,
): CustomerDisplayDriver {
  return {
    id: 'tablet-sse',
    kind: 'tablet',

    /** Creates a new branch-scoped pairing session on the API. */
    async createSession(branchId?: string): Promise<CustomerDisplaySession> {
      const res = await api<ApiResponse<CustomerDisplaySession>>(
        '/customer-display/sessions',
        {
          method: 'POST',
          body: branchId ? { branchId } : {},
        },
      );
      return res.data;
    },

    /** Fetches the live pairing status and connected tablet count. */
    async getStatus(code: string): Promise<CustomerDisplaySession> {
      const normalized = code.trim().toUpperCase();
      const res = await api<ApiResponse<CustomerDisplaySession>>(
        `/customer-display/sessions/${encodeURIComponent(normalized)}/status`,
      );
      return res.data;
    },

    /** Publishes the current POS order snapshot to paired customer tablets. */
    async publish(code: string, payload: CustomerDisplayPayload) {
      const normalized = code.trim().toUpperCase();
      const res = await api<
        ApiResponse<{ code: string; connectedCount: number; updatedAt: string }>
      >(`/customer-display/sessions/${encodeURIComponent(normalized)}/state`, {
        method: 'POST',
        body: payload,
      });

      postLocalBroadcast(normalized, {
        type: 'state',
        data: {
          ...payload,
          code: normalized,
          branchId: '',
          updatedAt: res.data.updatedAt,
        },
      });

      return {
        connectedCount: res.data.connectedCount,
        updatedAt: res.data.updatedAt,
      };
    },

    /** Closes the pairing session and notifies any connected customer tablets. */
    async closeSession(code: string): Promise<void> {
      const normalized = code.trim().toUpperCase();
      postLocalBroadcast(normalized, {
        type: 'closed',
        data: { code: normalized },
      });
      await api(`/customer-display/sessions/${encodeURIComponent(normalized)}`, {
        method: 'DELETE',
      });
    },
  };
}

export interface TabletDisplaySubscriptionHandlers {
  onState: (snapshot: CustomerDisplaySnapshot) => void;
  onOpen?: () => void;
  onClosed?: () => void;
  onError?: () => void;
}

/** Validates a pairing code against the API before opening a live SSE stream. */
export async function validateTabletDisplayCode(
  apiBase: string,
  rawCode: string,
): Promise<{ ok: true; code: string; branchName: string } | { ok: false; reason: 'invalid' | 'network' }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) {
    return { ok: false, reason: 'invalid' };
  }

  const baseUrl = apiBase.replace(/\/+$/, '');
  try {
    const res = await fetch(
      `${baseUrl}/customer-display/sessions/${encodeURIComponent(code)}/validate`,
      { method: 'GET' },
    );
    if (!res.ok) {
      return { ok: false, reason: 'invalid' };
    }
    const body = (await res.json()) as {
      data?: { code?: string; branchName?: string };
    };
    return {
      ok: true,
      code: body.data?.code ?? code,
      branchName: body.data?.branchName ?? '',
    };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Subscribes a customer tablet screen to live POS snapshots via SSE and local BroadcastChannel. */
export function subscribeTabletDisplay(
  apiBase: string,
  rawCode: string,
  handlers: TabletDisplaySubscriptionHandlers,
): () => void {
  const code = rawCode.trim().toUpperCase();
  const baseUrl = apiBase.replace(/\/+$/, '');
  const streamUrl = `${baseUrl}/customer-display/sessions/${encodeURIComponent(code)}/stream`;

  let closedByServer = false;
  const eventSource = new EventSource(streamUrl);

  eventSource.onopen = () => {
    handlers.onOpen?.();
  };

  eventSource.addEventListener('state', (event) => {
    try {
      const parsed = JSON.parse(
        (event as MessageEvent<string>).data,
      ) as CustomerDisplaySnapshot;
      handlers.onState(parsed);
    } catch {
      // Ignore malformed SSE frame.
    }
  });

  eventSource.addEventListener('closed', () => {
    closedByServer = true;
    eventSource.close();
    handlers.onClosed?.();
  });

  eventSource.onerror = () => {
    if (!closedByServer) {
      handlers.onError?.();
    }
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(getBroadcastChannelName(code));
      channel.onmessage = (event) => {
        const msg = event.data as
          | { type: 'state'; data: CustomerDisplaySnapshot }
          | { type: 'closed'; data: { code: string } }
          | undefined;
        if (!msg) return;
        if (msg.type === 'state') {
          handlers.onState(msg.data);
        } else if (msg.type === 'closed') {
          closedByServer = true;
          eventSource.close();
          handlers.onClosed?.();
        }
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    eventSource.close();
    channel?.close();
  };
}
