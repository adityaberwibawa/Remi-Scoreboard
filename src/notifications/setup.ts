import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

/** Channel Android untuk notifikasi remote dari backend. */
export const PUSH_CHANNEL_ID = 'pentungscore-push';

/**
 * Handler foreground: tampilkan banner, daftar notifikasi, dan suara.
 * Dipasang sekali di root layout agar tidak ada dua handler yang saling menimpa.
 */
export function configureNotificationHandler(): void {
  if (Platform.OS === 'web') return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Modul notifikasi tidak tersedia pada beberapa lingkungan pengembangan.
  }
}

/**
 * Channel Android harus dibuat sebelum meminta izin POST_NOTIFICATIONS dan
 * sebelum notifikasi remote masuk. Backend mengirim `channelId` yang sama.
 */
export async function ensurePushNotificationChannelAsync(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(PUSH_CHANNEL_ID, {
      name: 'Pemberitahuan Pentung',
      description: 'Notifikasi permainan, giliran, dan info dari PentungScore.',
      importance: 6 as Notifications.AndroidImportance,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#34D399',
      sound: 'default',
    });
  } catch {
    // Channel bisa gagal dibuat pada lingkungan tanpa modul native.
  }
}
