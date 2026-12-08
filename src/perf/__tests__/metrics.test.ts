import {
  compareSnapshots,
  computeFrameStats,
  estimateCpuPercent,
  formatBytes,
  formatMetric,
  readMemorySample,
  snapshotToText,
  totalRenderCount,
} from '../metrics';
import type { PerfMetrics, PerfSnapshot } from '../types';

const EMPTY_METRICS: PerfMetrics = {
  fps: 0,
  frameTimeMs: 0,
  p95FrameTimeMs: 0,
  droppedFrames: 0,
  jankPercent: 0,
  frameCount: 0,
  cpuJsPercent: 0,
  averageLagMs: 0,
  usedHeapBytes: null,
  totalHeapBytes: null,
  heapLimitBytes: null,
  heapStartBytes: null,
  heapPeakBytes: null,
  heapEndBytes: null,
};

function snapshot(
  slot: 'baseline' | 'after',
  metrics: Partial<PerfMetrics>,
  renders: { name: string; count: number }[] = [],
): PerfSnapshot {
  return {
    version: 1,
    slot,
    scenarioId: 'full-tour',
    scenarioLabel: 'Tur lengkap',
    durationMs: 20_000,
    capturedAt: '2026-12-08T10:00:00.000Z',
    metrics: { ...EMPTY_METRICS, ...metrics },
    renderCounts: renders,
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

describe('computeFrameStats', () => {
  it('menghitung FPS stabil tanpa frame jank', () => {
    const deltas = Array.from({ length: 60 }, () => 1000 / 60);
    const stats = computeFrameStats(deltas, 1000);
    expect(stats.fps).toBe(60);
    expect(stats.frameTimeMs).toBe(16.7);
    expect(stats.p95FrameTimeMs).toBe(16.7);
    expect(stats.droppedFrames).toBe(0);
    expect(stats.jankPercent).toBe(0);
    expect(stats.frameCount).toBe(60);
  });

  it('menandai frame di atas 1,5x budget sebagai jank', () => {
    const stats = computeFrameStats([16, 50, 16, 50], 132);
    expect(stats.fps).toBe(30.3);
    expect(stats.droppedFrames).toBe(2);
    expect(stats.jankPercent).toBe(50);
    expect(stats.p95FrameTimeMs).toBe(50);
  });

  it('mengembalikan nol saat belum ada frame', () => {
    expect(computeFrameStats([], 0)).toMatchObject({
      fps: 0,
      frameCount: 0,
      droppedFrames: 0,
      jankPercent: 0,
    });
  });
});

describe('estimateCpuPercent', () => {
  it('mengubah akumulasi lag menjadi estimasi persentase', () => {
    expect(estimateCpuPercent(0, 10_000)).toBe(0);
    expect(estimateCpuPercent(500, 10_000)).toBe(5);
    expect(estimateCpuPercent(20_000, 10_000)).toBe(100);
  });

  it('aman untuk nilai tidak valid', () => {
    expect(estimateCpuPercent(Number.NaN, 10_000)).toBe(0);
    expect(estimateCpuPercent(100, 0)).toBe(0);
  });
});

describe('readMemorySample', () => {
  it('membaca heap JS bila tersedia', () => {
    expect(
      readMemorySample({
        memory: {
          usedJSHeapSize: 12 * 1024 * 1024,
          totalJSHeapSize: 40 * 1024 * 1024,
          jsHeapSizeLimit: 512 * 1024 * 1024,
        },
      }),
    ).toEqual({
      usedBytes: 12 * 1024 * 1024,
      totalBytes: 40 * 1024 * 1024,
      limitBytes: 512 * 1024 * 1024,
    });
  });

  it('mengembalikan null bila performance.memory tidak ada', () => {
    expect(readMemorySample({})).toEqual({
      usedBytes: null,
      totalBytes: null,
      limitBytes: null,
    });
  });

  it('tidak melempar bila akses memory gagal', () => {
    const source = {
      get memory(): never {
        throw new Error('not available');
      },
    };
    expect(readMemorySample(source)).toEqual({
      usedBytes: null,
      totalBytes: null,
      limitBytes: null,
    });
  });
});

describe('formatBytes', () => {
  it('memformat satuan byte dengan koma Indonesia', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1,0 KB');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(-2 * 1024 * 1024)).toBe('−2,0 MB');
  });
});

describe('compareSnapshots', () => {
  it('membandingkan metrik dan total render', () => {
    const before = snapshot(
      'baseline',
      { fps: 40, frameTimeMs: 25, p95FrameTimeMs: 60, jankPercent: 30, cpuJsPercent: 45 },
      [
        { name: 'GameScreen', count: 10 },
        { name: 'ScoreModal', count: 5 },
      ],
    );
    const after = snapshot(
      'after',
      { fps: 58, frameTimeMs: 17, p95FrameTimeMs: 25, jankPercent: 4, cpuJsPercent: 12 },
      [{ name: 'GameScreen', count: 3 }],
    );

    const rows = compareSnapshots(before, after);
    const fps = rows.find((row) => row.key === 'fps');
    expect(fps).toMatchObject({ before: 40, after: 58, delta: 18, deltaPercent: 45 });

    const renders = rows.find((row) => row.key === 'renders');
    expect(renders).toMatchObject({ before: 15, after: 3, lowerIsBetter: true });
    expect(totalRenderCount(after.renderCounts)).toBe(3);
  });
});

describe('formatMetric dan snapshotToText', () => {
  it('memilih formatter sesuai tipe metrik', () => {
    expect(formatMetric(60, 'fps')).toBe('60,0 fps');
    expect(formatMetric(16.7, 'ms')).toBe('16,7 ms');
    expect(formatMetric(12, 'percent')).toBe('12,0%');
    expect(formatMetric(3, 'count')).toBe('3×');
    expect(formatMetric(null, 'bytes')).toBe('—');
  });

  it('menyusun teks bagikan dengan skenario dan render teratas', () => {
    const text = snapshotToText(
      snapshot('baseline', { fps: 42 }, [{ name: 'GameScreen', count: 7 }]),
    );
    expect(text).toContain('Performa Baseline');
    expect(text).toContain('Tur lengkap');
    expect(text).toContain('- GameScreen: 7×');
  });
});
