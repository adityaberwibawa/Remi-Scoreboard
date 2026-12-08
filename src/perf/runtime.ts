import { AppState, type AppStateStatus } from 'react-native';
import { computeFrameStats, estimateCpuPercent, readMemorySample } from './metrics';
import { resetRenderCounts, snapshotRenderCounts } from './renderStats';
import type { MemorySample, PerfMetrics, RenderCountEntry } from './types';

export interface MeasurementResult {
  durationMs: number;
  metrics: PerfMetrics;
  renderCounts: RenderCountEntry[];
}

export interface MeasurementTick {
  elapsedMs: number;
  metrics: PerfMetrics;
}

export interface StartMeasurementOptions {
  durationMs: number;
  onTick?: (tick: MeasurementTick) => void;
  onFinish: (result: MeasurementResult) => void;
  onCancel?: (reason: string) => void;
}

type EndReason = 'timer' | 'manual' | 'background';

const LAG_PROBE_MS = 100;
const LIVE_UPDATE_MS = 500;
const MEMORY_SAMPLE_MS = 1000;
const WARMUP_MS = 500;
const MAX_FRAME_DELTA_MS = 1000;

const EMPTY_MEMORY: MemorySample = {
  usedBytes: null,
  totalBytes: null,
  limitBytes: null,
};

let running = false;
let options: StartMeasurementOptions | null = null;
let startedAt = 0;
let warmupUntil = 0;
let rafId: number | null = null;
let lagTimer: ReturnType<typeof setInterval> | null = null;
let finishTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSub: ReturnType<typeof AppState.addEventListener> | null = null;
let lastFrameAt = 0;
let frameDeltas: number[] = [];
let lagTotalMs = 0;
let lagProbeCount = 0;
let lagExpectedAt = 0;
let probesStarted = false;
let liveEmitAt = 0;
let memorySampleAt = 0;
let sample: MemorySample = EMPTY_MEMORY;
let heapStart: number | null = null;
let heapPeak: number | null = null;
let heapEnd: number | null = null;

function timeNow(): number {
  const perf = globalThis.performance;
  return perf && typeof perf.now === 'function' ? perf.now() : Date.now();
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function updateMemorySample(): void {
  sample = readMemorySample();
  if (sample.usedBytes == null) return;
  if (heapStart == null) heapStart = sample.usedBytes;
  heapPeak = heapPeak == null ? sample.usedBytes : Math.max(heapPeak, sample.usedBytes);
  heapEnd = sample.usedBytes;
}

function buildMetrics(measuredElapsedMs: number): PerfMetrics {
  const frames = computeFrameStats(frameDeltas, measuredElapsedMs);
  return {
    ...frames,
    cpuJsPercent: estimateCpuPercent(lagTotalMs, measuredElapsedMs),
    averageLagMs: lagProbeCount > 0 ? round(lagTotalMs / lagProbeCount) : 0,
    usedHeapBytes: sample.usedBytes,
    totalHeapBytes: sample.totalBytes,
    heapLimitBytes: sample.limitBytes,
    heapStartBytes: heapStart,
    heapPeakBytes: heapPeak,
    heapEndBytes: heapEnd,
  };
}

function scheduleNextFrame(): void {
  rafId = requestAnimationFrame(onFrame);
}

function onFrame(timestamp: number): void {
  if (!running) return;
  scheduleNextFrame();

  if (timestamp < warmupUntil) {
    lastFrameAt = timestamp;
    return;
  }
  if (lastFrameAt > 0) {
    const delta = timestamp - lastFrameAt;
    if (delta > 0 && delta <= MAX_FRAME_DELTA_MS) frameDeltas.push(delta);
  }
  lastFrameAt = timestamp;
}

function onLagProbe(): void {
  if (!running) return;
  const now = timeNow();

  if (now < warmupUntil) {
    lagExpectedAt = now + LAG_PROBE_MS;
    return;
  }
  if (!probesStarted) {
    probesStarted = true;
    lagExpectedAt = now + LAG_PROBE_MS;
    return;
  }

  if (lagExpectedAt > 0) {
    lagTotalMs += Math.max(0, now - lagExpectedAt);
    lagProbeCount += 1;
  }
  lagExpectedAt = now + LAG_PROBE_MS;

  if (now - memorySampleAt >= MEMORY_SAMPLE_MS) {
    memorySampleAt = now;
    updateMemorySample();
  }

  if (now - liveEmitAt >= LIVE_UPDATE_MS) {
    liveEmitAt = now;
    const elapsed = Math.min(options?.durationMs ?? 0, Math.max(0, now - startedAt));
    options?.onTick?.({
      elapsedMs: elapsed,
      metrics: buildMetrics(Math.max(0, now - startedAt - WARMUP_MS)),
    });
  }
}

function cleanup(): void {
  running = false;
  if (rafId != null) cancelAnimationFrame(rafId);
  if (lagTimer) clearInterval(lagTimer);
  if (finishTimer) clearTimeout(finishTimer);
  appStateSub?.remove();

  rafId = null;
  lagTimer = null;
  finishTimer = null;
  appStateSub = null;
  lastFrameAt = 0;
  frameDeltas = [];
  lagTotalMs = 0;
  lagProbeCount = 0;
  lagExpectedAt = 0;
  probesStarted = false;
  liveEmitAt = 0;
  memorySampleAt = 0;
  sample = EMPTY_MEMORY;
  heapStart = null;
  heapPeak = null;
  heapEnd = null;
}

function finish(reason: EndReason): MeasurementResult | null {
  if (!running) return null;

  const now = timeNow();
  const actualDuration = Math.max(0, now - startedAt);
  const measuredElapsed = Math.max(0, actualDuration - WARMUP_MS);
  updateMemorySample();

  const result: MeasurementResult = {
    durationMs: Math.round(actualDuration),
    metrics: buildMetrics(measuredElapsed),
    renderCounts: snapshotRenderCounts(),
  };

  const current = options;
  cleanup();
  options = null;

  if (reason === 'background') {
    current?.onCancel?.('Pengukuran dibatalkan karena aplikasi masuk background.');
  } else {
    current?.onFinish?.(result);
  }
  return result;
}

function handleAppState(state: AppStateStatus): void {
  if (state !== 'active' && running) finish('background');
}

export function startMeasurement(next: StartMeasurementOptions): boolean {
  if (running) return false;

  const now = timeNow();
  running = true;
  options = next;
  startedAt = now;
  warmupUntil = now + WARMUP_MS;
  frameDeltas = [];
  lagTotalMs = 0;
  lagProbeCount = 0;
  lagExpectedAt = 0;
  probesStarted = false;
  liveEmitAt = now;
  memorySampleAt = now;
  lastFrameAt = 0;
  heapStart = null;
  heapPeak = null;
  heapEnd = null;
  sample = readMemorySample();
  updateMemorySample();
  resetRenderCounts();

  appStateSub = AppState.addEventListener('change', handleAppState);
  rafId = requestAnimationFrame(onFrame);
  lagTimer = setInterval(onLagProbe, LAG_PROBE_MS);
  finishTimer = setTimeout(() => finish('timer'), Math.max(1000, next.durationMs));
  return true;
}

export function stopMeasurement(): MeasurementResult | null {
  return finish('manual');
}

export function isMeasurementRunning(): boolean {
  return running;
}
