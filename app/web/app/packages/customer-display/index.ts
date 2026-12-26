export {
  buildCustomerDisplayPayload,
  type CustomerDisplayDriver,
  type CustomerDisplayDriverKind,
  type CustomerDisplayItem,
  type CustomerDisplayModifier,
  type CustomerDisplayPayload,
  type CustomerDisplayReceipt,
  type CustomerDisplaySession,
  type CustomerDisplaySnapshot,
  type CustomerDisplayStatus,
} from './types';

export {
  createTabletDisplayDriver,
  subscribeTabletDisplay,
  validateTabletDisplayCode,
  type TabletDisplaySubscriptionHandlers,
} from './tablet-driver';

/** Supported display modes: tablet is active now; hardware pole/machine displays are reserved for future drivers. */
export const CUSTOMER_DISPLAY_MODES = {
  tablet: {
    id: 'tablet-sse',
    kind: 'tablet' as const,
    available: true,
  },
  hardware: {
    id: 'hardware-machine',
    kind: 'hardware' as const,
    available: false,
  },
} as const;
