import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearSnapshots,
  loadOverlayEnabled,
  loadSnapshot,
  loadSnapshots,
  removeSnapshot,
  saveOverlayEnabled,
  saveSnapshot,
} from '../storage';
import type { PerfMetrics, PerfSnapshot } from '../types';

const METRICS: PerfMetrics = {
  fps: 60,
  frameTimeMs: 16.7,
  p95FrameTimeMs: 16.7,
  droppedFrames: 0,
  jankPercent: 0,
  frameCount: 600,
  cpuJsPercent: 10,
  averageLagMs: 1,
  usedHeapBytes: 20 * 1024 * 1024,
  totalHeapBytes: 40 * 1024 * 1024,
  heapLimitBytes: null,
  heapStartBytes: 18 * 1024 * 1024,
  heapPeakBytes: 22 * 1024 * 1024,
  heapEndBytes: 20 * 1024 * 1024,
};

function snapshot(slot: 'baseline' | 'after'): PerfSnapshot {
  return {
    version: 1,
    slot,
    scenarioId: 'full-tour',
    scenarioLabel: 'Tur lengkap',
    durationMs: 20_000,
    capturedAt: '2026-12-08T10:00:00.000Z',
    metrics: METRICS,
    renderCounts: [{ name: 'GameScreen', count: 4 }],
    device: {
      model: 'Pixel Test',
      os: 'Android',
      osVersion: '16',
      isDevice: true,
      totalMemoryBytes: 8 * 1024 ** 3,
      maxMemoryBytes: null,
      engine: 'hermes',
    },
  };
}

describe('perf storage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('menyimpan dan memuat baseline serta sesudah', async () => {
    await saveSnapshot('baseline', snapshot('baseline'));
    await saveSnapshot('after', snapshot('after'));

    const stored = await loadSnapshots();
    expect(stored.baseline?.scenarioLabel).toBe('Tur lengkap');
    expect(stored.after?.slot).toBe('after');
  });

  it('mengabaikan JSON rusak atau slot yang tidak cocok', async () => {
    await AsyncStorage.setItem('@pentungscore/perf/snapshot/baseline/v1', '{rusak');
    expect(await loadSnapshot('baseline')).toBeNull();

    await AsyncStorage.setItem(
      '@pentungscore/perf/snapshot/baseline/v1',
      JSON.stringify(snapshot('after')),
    );
    expect(await loadSnapshot('baseline')).toBeNull();
  });

  it('menghapus snapshot per slot maupun seluruhnya', async () => {
    await saveSnapshot('baseline', snapshot('baseline'));
    await saveSnapshot('after', snapshot('after'));

    await removeSnapshot('baseline');
    expect(await loadSnapshot('baseline')).toBeNull();
    expect(await loadSnapshot('after')).not.toBeNull();

    await clearSnapshots();
    expect(await loadSnapshot('after')).toBeNull();
  });

  it('menyimpan preferensi overlay', async () => {
    expect(await loadOverlayEnabled()).toBe(false);
    await saveOverlayEnabled(true);
    expect(await loadOverlayEnabled()).toBe(true);
    await saveOverlayEnabled(false);
    expect(await loadOverlayEnabled()).toBe(false);
  });
});
