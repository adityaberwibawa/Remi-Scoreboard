import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { isRunningInExpoGo } from 'expo';
import { getPushDeviceId } from './deviceId';
import {
  getNotificationPermissionAsync,
  requestNotificationPermissionAsync,
} from './permissions';
import { ensurePushNotificationChannelAsync } from './setup';

export type PushUnsupportedReason =
  | 'web'
  | 'expo-go'
  | 'emulator'
  | 'no-project-id'
  | 'module';

export type PushRegistrationResult =
  | { status: 'registered'; token: string; deviceId: string }
  | { status: 'denied' }
  | { status: 'unsupported'; reason: PushUnsupportedReason }
  | { status: 'error'; message: string };

export interface PushRegistrationOptions {
  /** Paksa ambil token baru meski cache modul masih ada. */
  force?: boolean;
}

/** Project ID EAS PentungScore dari app.json (extra.eas.projectId). */
export function getEasProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: unknown } }
    | undefined;
  const fromExtra = extra?.eas?.projectId;
  if (typeof fromExtra === 'string' && fromExtra.trim()) return fromExtra.trim();
  const fromEasConfig = Constants.easConfig?.projectId;
  return typeof fromEasConfig === 'string' && fromEasConfig.trim()
    ? fromEasConfig.trim()
    : null;
}

let cachedToken: { token: string; deviceId: string } | null = null;

/** Hanya untuk test / setelah logout. */
export function resetPushRegistrationCache(): void {
  cachedToken = null;
}

/**
 * Ambil ExpoPushToken dengan fallback yang jelas:
 * - web / Expo Go / emulator / projectId hilang → `unsupported`
 * - izin ditolak → `denied`
 * - kegagalan jaringan/native → `error`
 */
export async function requestPushRegistration(
  options: PushRegistrationOptions = {},
): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') return { status: 'unsupported', reason: 'web' };

  // Remote push tidak tersedia di Expo Go (Android bahkan melempar error).
  if (isRunningInExpoGo()) return { status: 'unsupported', reason: 'expo-go' };

  if (!Device.isDevice) return { status: 'unsupported', reason: 'emulator' };

  const projectId = getEasProjectId();
  if (!projectId) return { status: 'unsupported', reason: 'no-project-id' };

  try {
    await ensurePushNotificationChannelAsync();

    let permission = await getNotificationPermissionAsync();
    if (permission !== 'granted') {
      permission = await requestNotificationPermissionAsync();
    }
    if (permission !== 'granted') {
      return permission === 'unavailable'
        ? { status: 'unsupported', reason: 'module' }
        : { status: 'denied' };
    }

    if (!options.force && cachedToken) {
      return { status: 'registered', ...cachedToken };
    }

    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const deviceId = await getPushDeviceId();
    cachedToken = { token, deviceId };
    return { status: 'registered', token, deviceId };
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Gagal mengambil token notifikasi perangkat.',
    };
  }
}
