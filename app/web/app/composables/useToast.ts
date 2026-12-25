export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

let nextToastId = 1;

/** Provides global toast notifications for success, error, info, and warning messages. */
export const useToast = () => {
  const toasts = useState<ToastItem[]>('coffe_pos_toasts', () => []);

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  function show(message: string, type: ToastType = 'info', durationMs = 3500) {
    const id = nextToastId++;
    toasts.value = [...toasts.value, { id, message, type }];

    if (import.meta.client && durationMs > 0) {
      setTimeout(() => dismiss(id), durationMs);
    }

    return id;
  }

  return {
    toasts,
    show,
    dismiss,
    success: (message: string, durationMs?: number) =>
      show(message, 'success', durationMs),
    error: (message: string, durationMs?: number) =>
      show(message, 'error', durationMs),
    info: (message: string, durationMs?: number) =>
      show(message, 'info', durationMs),
    warning: (message: string, durationMs?: number) =>
      show(message, 'warning', durationMs),
  };
};
