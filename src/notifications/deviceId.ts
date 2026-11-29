import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';

const DEVICE_ID_KEY = 'pentung.push.deviceId';
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

let cached: string | null = null;

/**
 * ID perangkat stabil per instalasi untuk upsert token di backend.
 * Dibuat sekali lalu disimpan di AsyncStorage; UUID memenuhi pola deviceId server.
 */
export async function getPushDeviceId(): Promise<string> {
  if (cached) return cached;

  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (stored && DEVICE_ID_PATTERN.test(stored)) {
      cached = stored;
      return stored;
    }
  } catch {
    // Penyimpanan opsional; lanjut membuat ID baru.
  }

  const created = randomUUID();
  cached = created;
  try {
    await AsyncStorage.setItem(DEVICE_ID_KEY, created);
  } catch {
    // ID tetap dipakai untuk sesi berjalan meski gagal disimpan.
  }
  return created;
}
