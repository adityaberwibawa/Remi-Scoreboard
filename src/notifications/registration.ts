import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type { SendPushResult } from '../auth/accountApi';
import { PUSH_API } from './pushApi';
import { requestPushRegistration } from './push';
import { useNotificationStore, type PushStatus } from './store';

let inFlight: Promise<PushStatus> | null = null;

function normalizePlatform(value: string): 'ios' | 'android' | 'web' | 'unknown' {
  return value === 'ios' || value === 'android' || value === 'web' ? value : 'unknown';
}

/**
 * Ambil ExpoPushToken lalu simpan ke backend. Semua hasil (berhasil, izin
 * ditolak, emulator, Expo Go, error) disimpan ke store agar UI bisa menjelaskan
 * status tanpa menebak.
 */
export async function registerPushForCurrentUser(
  options: { force?: boolean } = {},
): Promise<PushStatus> {
  if (inFlight) return inFlight;

  const { setPushStatus } = useNotificationStore.getState();

  if (!PUSH_API) {
    const status: PushStatus = { kind: 'unsupported', reason: 'no-backend' };
    setPushStatus(status);
    return status;
  }

  setPushStatus({ kind: 'registering' });

  inFlight = (async (): Promise<PushStatus> => {
    try {
      const result = await requestPushRegistration(options);

      if (result.status === 'registered') {
        await PUSH_API.registerPushToken({
          expoPushToken: result.token,
          deviceId: result.deviceId,
          platform: normalizePlatform(Platform.OS),
          deviceName: Device.deviceName ?? Device.modelName ?? null,
          appVersion: Constants.expoConfig?.version ?? null,
        });
        const status: PushStatus = {
          kind: 'registered',
          token: result.token,
          deviceId: result.deviceId,
        };
        setPushStatus(status);
        return status;
      }

      if (result.status === 'denied') {
        const status: PushStatus = { kind: 'denied' };
        setPushStatus(status);
        return status;
      }

      if (result.status === 'unsupported') {
        const status: PushStatus = { kind: 'unsupported', reason: result.reason };
        setPushStatus(status);
        return status;
      }

      const status: PushStatus = { kind: 'error', message: result.message };
      setPushStatus(status);
      return status;
    } catch (error) {
      const status: PushStatus = {
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Gagal mendaftarkan notifikasi. Coba lagi.',
      };
      setPushStatus(status);
      return status;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/** Best-effort saat logout; kegagalan jaringan tidak boleh menghalangi keluar. */
export async function unregisterPushForCurrentUser(deviceId: string): Promise<void> {
  if (!PUSH_API || !deviceId) return;
  try {
    await PUSH_API.unregisterPushToken(deviceId);
  } catch {
    // Token akan dipindahkan kepemilikannya saat login berikutnya.
  }
}

/** Kirim notifikasi uji dari tab Akun. */
export async function sendTestPushNotification(input: {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<SendPushResult> {
  if (!PUSH_API) throw new Error('Backend notifikasi belum dikonfigurasi.');
  return PUSH_API.sendTestPush(input);
}
