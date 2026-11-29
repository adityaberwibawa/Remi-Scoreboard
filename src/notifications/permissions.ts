import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

/**
 * Status izin notifikasi yang dipakai bersama oleh push dan geofence.
 *
 * Enum iOS dihindari sebagai member namespace karena tipe re-export
 * `expo-notifications` tidak selalu dikenali oleh import/namespace TypeScript.
 */
export type NotificationPermission =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unavailable';

const IOS_AUTHORIZED_STATUS = 2;
const IOS_PROVISIONAL_STATUS = 3;

export function permissionFromSettings(
  settings: Notifications.NotificationPermissionsStatus,
): NotificationPermission {
  const iosStatus = Number(settings.ios?.status);
  if (
    settings.granted ||
    iosStatus === IOS_AUTHORIZED_STATUS ||
    iosStatus === IOS_PROVISIONAL_STATUS
  ) {
    return 'granted';
  }
  return settings.status === 'denied' ? 'denied' : 'undetermined';
}

/** Cek izin tanpa memunculkan dialog. */
export async function getNotificationPermissionAsync(): Promise<NotificationPermission> {
  if (Platform.OS === 'web') return 'unavailable';
  try {
    return permissionFromSettings(await Notifications.getPermissionsAsync());
  } catch {
    return 'unavailable';
  }
}

/** Minta izin bila masih bisa ditanya; tidak memunculkan dialog bila sudah final. */
export async function requestNotificationPermissionAsync(): Promise<NotificationPermission> {
  if (Platform.OS === 'web') return 'unavailable';
  try {
    const current = await Notifications.getPermissionsAsync();
    const existing = permissionFromSettings(current);
    if (existing === 'granted') return existing;
    if (!current.canAskAgain) return existing;

    return permissionFromSettings(
      await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: false,
          allowSound: true,
        },
      }),
    );
  } catch {
    return 'unavailable';
  }
}
