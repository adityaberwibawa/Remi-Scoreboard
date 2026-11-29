import { create } from 'zustand';
import type { Notification } from 'expo-notifications';

export type PushStatus =
  | { kind: 'idle' }
  | { kind: 'registering' }
  | { kind: 'registered'; token: string; deviceId: string }
  | { kind: 'denied' }
  | { kind: 'unsupported'; reason: string }
  | { kind: 'error'; message: string };

export interface ReceivedNotification {
  id: string;
  title: string;
  body: string;
  receivedAt: string;
  data: Record<string, unknown>;
}

interface NotificationState {
  pushStatus: PushStatus;
  lastNotification: ReceivedNotification | null;
  pendingRoute: string | null;
  setPushStatus: (status: PushStatus) => void;
  setLastNotification: (notification: Notification) => void;
  setPendingRoute: (route: string | null) => void;
  consumePendingRoute: () => string | null;
  resetNotificationState: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  pushStatus: { kind: 'idle' },
  lastNotification: null,
  pendingRoute: null,

  setPushStatus: (pushStatus) => set({ pushStatus }),

  setLastNotification: (notification) => {
    const content = notification.request.content;
    const data =
      content.data && typeof content.data === 'object' && !Array.isArray(content.data)
        ? (content.data as Record<string, unknown>)
        : {};
    set({
      lastNotification: {
        id: notification.request.identifier,
        title: typeof content.title === 'string' ? content.title : '',
        body: typeof content.body === 'string' ? content.body : '',
        receivedAt: new Date(notification.date || Date.now()).toISOString(),
        data,
      },
    });
  },

  setPendingRoute: (pendingRoute) => set({ pendingRoute }),

  consumePendingRoute: () => {
    const route = get().pendingRoute;
    if (route) set({ pendingRoute: null });
    return route;
  },

  resetNotificationState: () =>
    set({
      pushStatus: { kind: 'idle' },
      lastNotification: null,
      pendingRoute: null,
    }),
}));
