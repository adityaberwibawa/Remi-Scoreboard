import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PerfSlot, PerfSnapshot } from './types';

const SNAPSHOT_KEYS: Record<PerfSlot, string> = {
  baseline: '@pentungscore/perf/snapshot/baseline/v1',
  after: '@pentungscore/perf/snapshot/after/v1',
};

const OVERLAY_KEY = '@pentungscore/perf/overlay/v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isSnapshot(value: unknown): value is PerfSnapshot {
  if (!isRecord(value)) return false;
  if (value.version !== 1) return false;
  if (value.slot !== 'baseline' && value.slot !== 'after') return false;
  if (typeof value.scenarioId !== 'string' || typeof value.scenarioLabel !== 'string') return false;
  if (typeof value.durationMs !== 'number' || typeof value.capturedAt !== 'string') return false;
  if (!isRecord(value.metrics) || !isRecord(value.device)) return false;
  return Array.isArray(value.renderCounts);
}

export async function loadSnapshot(slot: PerfSlot): Promise<PerfSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(SNAPSHOT_KEYS[slot]);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isSnapshot(parsed) || parsed.slot !== slot) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function loadSnapshots(): Promise<{
  baseline: PerfSnapshot | null;
  after: PerfSnapshot | null;
}> {
  const [baseline, after] = await Promise.all([
    loadSnapshot('baseline'),
    loadSnapshot('after'),
  ]);
  return { baseline, after };
}

export async function saveSnapshot(slot: PerfSlot, snapshot: PerfSnapshot): Promise<void> {
  await AsyncStorage.setItem(SNAPSHOT_KEYS[slot], JSON.stringify({ ...snapshot, slot }));
}

export async function removeSnapshot(slot: PerfSlot): Promise<void> {
  await AsyncStorage.removeItem(SNAPSHOT_KEYS[slot]);
}

export async function clearSnapshots(): Promise<void> {
  await Promise.all([removeSnapshot('baseline'), removeSnapshot('after')]);
}

export async function loadOverlayEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(OVERLAY_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function saveOverlayEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(OVERLAY_KEY, enabled ? '1' : '0');
}
