import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { targetFromNotificationResponse } from './routing';
import { useNotificationStore } from './store';

export interface NotificationBridgeOptions {
  ready: boolean;
  loadError: string | null;
  authReady: boolean;
  navReady: boolean;
  sessionLoading: boolean;
  configured: boolean;
  signedIn: boolean;
  hasPin: boolean;
  locked: boolean;
}

/**
 * Menangkap notifikasi masuk + tap, lalu mengarahkan ke route tujuan setelah
 * seluruh state aplikasi siap (data, auth, navigasi, dan PIN).
 *
 * Alur kondisi:
 * - foreground  → listener respons langsung menavigasi;
 * - background  → tap membangunkan app, listener menavigasi;
 * - killed      → getLastNotificationResponse() dibaca saat mount (cold start);
 * - terkunci    → target ditahan sampai PIN terbuka;
 * - belum login → target ditahan sampai sesi Supabase aktif.
 */
export function useNotificationBridge(options: NotificationBridgeOptions): void {
  const pendingRoute = useNotificationStore((s) => s.pendingRoute);
  const setPendingRoute = useNotificationStore((s) => s.setPendingRoute);
  const setLastNotification = useNotificationStore((s) => s.setLastNotification);
  const consumePendingRoute = useNotificationStore((s) => s.consumePendingRoute);

  const handledRef = useRef<Set<string>>(new Set());
  const navigatingRef = useRef(false);
  const navigateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Task 03 — timer penahan navigasi dibersihkan saat bridge dilepas.
  useEffect(
    () => () => {
      if (navigateTimerRef.current) clearTimeout(navigateTimerRef.current);
    },
    [],
  );

  const handleResponse = useCallback(
    (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;

      const id = response.notification.request.identifier;
      if (handledRef.current.has(id)) return;
      handledRef.current.add(id);
      // Batasi memori: ID lama tidak akan muncul lagi sebagai tap baru.
      if (handledRef.current.size > 50) {
        const oldest = handledRef.current.values().next().value;
        if (oldest !== undefined) handledRef.current.delete(oldest);
      }

      const target = targetFromNotificationResponse(response);
      if (target) setPendingRoute(target);

      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Modul tidak tersedia; target sudah disimpan di store.
      }
    },
    [setPendingRoute],
  );

  // Listener + cold start + edge case Android saat app kembali aktif.
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const received = Notifications.addNotificationReceivedListener((notification) => {
      setLastNotification(notification);
    });
    const response = Notifications.addNotificationResponseReceivedListener(handleResponse);

    try {
      handleResponse(Notifications.getLastNotificationResponse());
    } catch {
      // Native module belum siap; listener tetap menangkap tap berikutnya.
    }

    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      try {
        handleResponse(Notifications.getLastNotificationResponse());
      } catch {
        // Abaikan; tidak ada respons baru.
      }
    });

    return () => {
      received.remove();
      response.remove();
      appState.remove();
    };
  }, [handleResponse, setLastNotification]);

  // Navigasi hanya setelah guard auth/PIN dan router siap.
  useEffect(() => {
    if (!pendingRoute || navigatingRef.current) return;
    if (!options.ready || options.loadError) return;
    if (!options.authReady || !options.navReady || options.sessionLoading) return;
    if (options.configured && !options.signedIn) return;
    if (options.hasPin && options.locked) return;

    const target = consumePendingRoute();
    if (!target) return;

    navigatingRef.current = true;
    try {
      if (target.startsWith('/game/') || target === '/create') {
        router.push(target as Parameters<typeof router.push>[0]);
      } else {
        router.navigate(target as Parameters<typeof router.navigate>[0]);
      }
    } finally {
      // Beri router waktu memproses sebelum menerima target berikutnya.
      if (navigateTimerRef.current) clearTimeout(navigateTimerRef.current);
      navigateTimerRef.current = setTimeout(() => {
        navigatingRef.current = false;
        navigateTimerRef.current = null;
      }, 500);
    }
  }, [
    pendingRoute,
    options.ready,
    options.loadError,
    options.authReady,
    options.navReady,
    options.sessionLoading,
    options.configured,
    options.signedIn,
    options.hasPin,
    options.locked,
    consumePendingRoute,
  ]);
}
