import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import * as Notifications from 'expo-notifications';
import { useAuthSession } from '../auth/AuthContext';
import { registerPushForCurrentUser } from './registration';
import { useNotificationStore } from './store';

/**
 * Sinkronisasi token push dengan sesi Supabase:
 * - setelah login, minta izin (sekali, ditangani OS) lalu daftarkan token;
 * - saat token native berputar, daftarkan ulang;
 * - saat app kembali aktif dan pendaftaran sebelumnya gagal, coba lagi.
 */
export function usePushRegistration(): void {
  const { configured, status } = useAuthSession();

  useEffect(() => {
    if (!configured || status !== 'signedIn') return;
    void registerPushForCurrentUser();
  }, [configured, status]);

  useEffect(() => {
    // addPushTokenListener melempar error di Expo Go Android sejak SDK 53.
    if (Platform.OS === 'web' || isRunningInExpoGo()) return;
    const subscription = Notifications.addPushTokenListener(() => {
      void registerPushForCurrentUser({ force: true });
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !configured || status !== 'signedIn') return;
      const current = useNotificationStore.getState().pushStatus.kind;
      if (current === 'idle' || current === 'error') {
        void registerPushForCurrentUser();
      }
    });
    return () => subscription.remove();
  }, [configured, status]);
}
