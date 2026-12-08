import * as Device from 'expo-device';
import { Platform } from 'react-native';
import type { PerfDeviceInfo, PerfEngine } from './types';

function detectEngine(): PerfEngine {
  if (Platform.OS === 'web') return 'web';
  const candidate = globalThis as { HermesInternal?: unknown };
  return candidate.HermesInternal ? 'hermes' : 'jsc';
}

/** Info perangkat untuk konteks hasil pengukuran. */
export async function readDeviceInfo(): Promise<PerfDeviceInfo> {
  let maxMemoryBytes: number | null = null;
  if (Platform.OS === 'android') {
    try {
      const value = await Device.getMaxMemoryAsync();
      maxMemoryBytes = Number.isFinite(value) && value > 0 ? value : null;
    } catch {
      maxMemoryBytes = null;
    }
  }

  return {
    model: Device.modelName ?? null,
    os: Device.osName ?? Platform.OS,
    osVersion: Device.osVersion ?? null,
    isDevice: Device.isDevice,
    totalMemoryBytes: Device.totalMemory ?? null,
    maxMemoryBytes,
    engine: detectEngine(),
  };
}
