/** Model data untuk monitor performa Sprint 11. */

export type PerfSlot = 'baseline' | 'after';

export type PerfEngine = 'hermes' | 'jsc' | 'web' | 'unknown';

export type PerfScenarioId = 'full-tour' | 'dashboard' | 'scoring' | 'players' | 'location';

export interface FrameStats {
  fps: number;
  frameTimeMs: number;
  p95FrameTimeMs: number;
  droppedFrames: number;
  jankPercent: number;
  frameCount: number;
}

export interface MemorySample {
  usedBytes: number | null;
  totalBytes: number | null;
  limitBytes: number | null;
}

export interface PerfMetrics extends FrameStats {
  /** Estimasi persentase waktu JS thread sibuk (bukan CPU proses native). */
  cpuJsPercent: number;
  /** Rata-rata keterlambatan event loop per probe. */
  averageLagMs: number;
  usedHeapBytes: number | null;
  totalHeapBytes: number | null;
  heapLimitBytes: number | null;
  heapStartBytes: number | null;
  heapPeakBytes: number | null;
  heapEndBytes: number | null;
}

export interface PerfDeviceInfo {
  model: string | null;
  os: string | null;
  osVersion: string | null;
  isDevice: boolean;
  totalMemoryBytes: number | null;
  maxMemoryBytes: number | null;
  engine: PerfEngine;
}

export interface RenderCountEntry {
  name: string;
  count: number;
}

export interface PerfSnapshot {
  version: 1;
  slot: PerfSlot;
  scenarioId: PerfScenarioId;
  scenarioLabel: string;
  durationMs: number;
  capturedAt: string;
  metrics: PerfMetrics;
  renderCounts: RenderCountEntry[];
  device: PerfDeviceInfo;
}

export type ComparisonFormat = 'fps' | 'ms' | 'percent' | 'bytes' | 'count';

export interface ComparisonRow {
  key: string;
  label: string;
  format: ComparisonFormat;
  lowerIsBetter: boolean;
  before: number | null;
  after: number | null;
  delta: number | null;
  deltaPercent: number | null;
}
