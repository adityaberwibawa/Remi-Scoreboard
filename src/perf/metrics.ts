/** Perhitungan metrik performa yang murni agar mudah diuji. */
import type {
  ComparisonFormat,
  ComparisonRow,
  FrameStats,
  MemorySample,
  PerfSnapshot,
  RenderCountEntry,
} from './types';

export const FRAME_BUDGET_MS = 1000 / 60;

const EMPTY_MEMORY: MemorySample = {
  usedBytes: null,
  totalBytes: null,
  limitBytes: null,
};

interface MemoryInfoLike {
  usedJSHeapSize?: number | null;
  totalJSHeapSize?: number | null;
  jsHeapSizeLimit?: number | null;
}

interface PerformanceLike {
  memory?: MemoryInfoLike;
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Statistik frame dari delta antar-requestAnimationFrame. */
export function computeFrameStats(
  deltas: readonly number[],
  elapsedMs: number,
  targetFps = 60,
): FrameStats {
  const valid = deltas.filter((delta) => Number.isFinite(delta) && delta > 0);
  const frameCount = valid.length;
  if (frameCount === 0 || elapsedMs <= 0) {
    return {
      fps: 0,
      frameTimeMs: 0,
      p95FrameTimeMs: 0,
      droppedFrames: 0,
      jankPercent: 0,
      frameCount,
    };
  }

  const total = valid.reduce((sum, delta) => sum + delta, 0);
  const sorted = [...valid].sort((a, b) => a - b);
  const p95Index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.95) - 1));
  const budget = 1000 / targetFps;
  const droppedFrames = valid.filter((delta) => delta > budget * 1.5).length;

  return {
    fps: round((frameCount * 1000) / elapsedMs),
    frameTimeMs: round(total / frameCount),
    p95FrameTimeMs: round(sorted[p95Index]),
    droppedFrames,
    jankPercent: round((droppedFrames / frameCount) * 100),
    frameCount,
  };
}

/** Estimasi persentase waktu JS thread sibuk dari akumulasi event-loop lag. */
export function estimateCpuPercent(lagMs: number, elapsedMs: number): number {
  if (!Number.isFinite(lagMs) || !Number.isFinite(elapsedMs) || lagMs <= 0 || elapsedMs <= 0) {
    return 0;
  }
  return round(Math.min(100, Math.max(0, (lagMs / elapsedMs) * 100)), 0);
}

/** Baca heap JS dari performance.memory (Hermes/Chromium). Aman bila tidak tersedia. */
export function readMemorySample(
  performanceLike?: PerformanceLike | null,
): MemorySample {
  try {
    const source =
      performanceLike ?? (globalThis.performance as PerformanceLike | undefined | null);
    const memory = source?.memory;
    if (!memory) return EMPTY_MEMORY;
    return {
      usedBytes: finiteOrNull(memory.usedJSHeapSize),
      totalBytes: finiteOrNull(memory.totalJSHeapSize),
      limitBytes: finiteOrNull(memory.jsHeapSizeLimit),
    };
  } catch {
    return EMPTY_MEMORY;
  }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return '—';
  const absolute = Math.abs(bytes);
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = absolute;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 ? String(Math.round(value)) : value.toFixed(1).replace('.', ',');
  return `${bytes < 0 ? '−' : ''}${text} ${units[unit]}`;
}

export function formatFps(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')} fps`;
}

export function formatMs(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')} ms`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')}%`;
}

export function formatDuration(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return '—';
  return `${(value / 1000).toFixed(1).replace('.', ',')} detik`;
}

export function formatCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${Math.round(value)}×`;
}

export function formatMetric(
  value: number | null | undefined,
  format: ComparisonFormat,
): string {
  switch (format) {
    case 'fps':
      return formatFps(value);
    case 'ms':
      return formatMs(value);
    case 'percent':
      return formatPercent(value);
    case 'bytes':
      return formatBytes(value);
    case 'count':
      return formatCount(value);
    default:
      return '—';
  }
}

export function totalRenderCount(entries: readonly RenderCountEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.count, 0);
}

function makeRow(
  key: string,
  label: string,
  format: ComparisonFormat,
  lowerIsBetter: boolean,
  before: number | null,
  after: number | null,
): ComparisonRow {
  const delta = before != null && after != null ? after - before : null;
  const deltaPercent =
    delta != null && before != null && before !== 0 ? round((delta / before) * 100) : null;
  return { key, label, format, lowerIsBetter, before, after, delta, deltaPercent };
}

/** Baris perbandingan baseline vs sesudah, termasuk total render. */
export function compareSnapshots(before: PerfSnapshot, after: PerfSnapshot): ComparisonRow[] {
  const b = before.metrics;
  const a = after.metrics;
  return [
    makeRow('fps', 'FPS', 'fps', false, b.fps, a.fps),
    makeRow('frameTime', 'Frame time rata-rata', 'ms', true, b.frameTimeMs, a.frameTimeMs),
    makeRow('p95', 'Frame time p95', 'ms', true, b.p95FrameTimeMs, a.p95FrameTimeMs),
    makeRow('jank', 'Frame jank', 'percent', true, b.jankPercent, a.jankPercent),
    makeRow('cpu', 'CPU JS (estimasi)', 'percent', true, b.cpuJsPercent, a.cpuJsPercent),
    makeRow('lag', 'Lag event loop', 'ms', true, b.averageLagMs, a.averageLagMs),
    makeRow('heapPeak', 'Heap puncak', 'bytes', true, b.heapPeakBytes, a.heapPeakBytes),
    makeRow('heapEnd', 'Heap akhir', 'bytes', true, b.heapEndBytes, a.heapEndBytes),
    makeRow(
      'renders',
      'Total render komponen',
      'count',
      true,
      totalRenderCount(before.renderCounts),
      totalRenderCount(after.renderCounts),
    ),
  ];
}

/** Teks ringkas untuk dibagikan setelah pengukuran. */
export function snapshotToText(snapshot: PerfSnapshot): string {
  const { metrics, device } = snapshot;
  const deviceText =
    [device.model, device.os, device.osVersion].filter(Boolean).join(' · ') || 'Tidak diketahui';
  const lines = [
    `PentungScore — Performa ${snapshot.slot === 'baseline' ? 'Baseline' : 'Sesudah'}`,
    `Skenario: ${snapshot.scenarioLabel} (${formatDuration(snapshot.durationMs)})`,
    `Waktu: ${new Date(snapshot.capturedAt).toLocaleString('id-ID')}`,
    `Perangkat: ${deviceText} · ${device.engine}`,
    `FPS: ${formatFps(metrics.fps)} · Frame: ${formatMs(metrics.frameTimeMs)} · p95: ${formatMs(metrics.p95FrameTimeMs)} · Jank: ${formatPercent(metrics.jankPercent)}`,
    `CPU JS (estimasi): ${formatPercent(metrics.cpuJsPercent)} · Lag: ${formatMs(metrics.averageLagMs)}`,
    `Heap: ${formatBytes(metrics.usedHeapBytes)} / ${formatBytes(metrics.totalHeapBytes)} · Puncak: ${formatBytes(metrics.heapPeakBytes)}`,
    '',
    'Render (top):',
    ...snapshot.renderCounts
      .slice(0, 10)
      .map((entry) => `- ${entry.name}: ${formatCount(entry.count)}`),
  ];
  return lines.join('\n');
}
