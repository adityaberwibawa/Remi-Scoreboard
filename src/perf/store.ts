import { create } from 'zustand';
import { readDeviceInfo } from './deviceInfo';
import { isMeasurementRunning, startMeasurement, stopMeasurement, type MeasurementResult } from './runtime';
import { scenarioLabel } from './scenarios';
import {
  clearSnapshots,
  loadOverlayEnabled,
  loadSnapshots,
  removeSnapshot as removeStoredSnapshot,
  saveOverlayEnabled,
  saveSnapshot,
} from './storage';
import type { PerfMetrics, PerfScenarioId, PerfSlot, PerfSnapshot } from './types';

const DEFAULT_SCENARIO: PerfScenarioId = 'full-tour';
const DEFAULT_DURATION_MS = 20_000;
const ALLOWED_DURATIONS = [10_000, 20_000, 30_000];

interface PerfState {
  hydrated: boolean;
  overlayEnabled: boolean;
  recording: boolean;
  scenarioId: PerfScenarioId;
  durationMs: number;
  elapsedMs: number;
  live: PerfMetrics | null;
  result: MeasurementResult | null;
  resultScenarioId: PerfScenarioId;
  resultDurationMs: number;
  baseline: PerfSnapshot | null;
  after: PerfSnapshot | null;
  saving: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  setOverlayEnabled: (enabled: boolean) => Promise<void>;
  setScenario: (id: PerfScenarioId) => void;
  setDuration: (ms: number) => void;
  start: () => void;
  stop: () => void;
  saveResult: (slot: PerfSlot) => Promise<void>;
  removeSnapshot: (slot: PerfSlot) => Promise<void>;
  clearAll: () => Promise<void>;
  clearError: () => void;
}

export const usePerfStore = create<PerfState>((set, get) => ({
  hydrated: false,
  overlayEnabled: false,
  recording: false,
  scenarioId: DEFAULT_SCENARIO,
  durationMs: DEFAULT_DURATION_MS,
  elapsedMs: 0,
  live: null,
  result: null,
  resultScenarioId: DEFAULT_SCENARIO,
  resultDurationMs: DEFAULT_DURATION_MS,
  baseline: null,
  after: null,
  saving: false,
  error: null,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const [snapshots, overlay] = await Promise.all([loadSnapshots(), loadOverlayEnabled()]);
      set({
        hydrated: true,
        baseline: snapshots.baseline,
        after: snapshots.after,
        overlayEnabled: overlay,
      });
    } catch {
      set({ hydrated: true, error: 'Gagal memuat data performa.' });
    }
  },

  setOverlayEnabled: async (enabled) => {
    set({ overlayEnabled: enabled });
    try {
      await saveOverlayEnabled(enabled);
    } catch {
      set({ error: 'Gagal menyimpan preferensi overlay.' });
    }
  },

  setScenario: (id) => {
    if (get().recording) return;
    set({ scenarioId: id });
  },

  setDuration: (ms) => {
    if (get().recording || !ALLOWED_DURATIONS.includes(ms)) return;
    set({ durationMs: ms });
  },

  start: () => {
    const state = get();
    if (state.recording || isMeasurementRunning()) return;

    const scenarioId = state.scenarioId;
    const durationMs = state.durationMs;
    const started = startMeasurement({
      durationMs,
      onTick: ({ elapsedMs, metrics }) => set({ elapsedMs, live: metrics }),
      onFinish: (result) =>
        set({
          recording: false,
          elapsedMs: result.durationMs,
          live: result.metrics,
          result,
          resultScenarioId: scenarioId,
          resultDurationMs: result.durationMs,
          error: null,
        }),
      onCancel: (reason) =>
        set({
          recording: false,
          elapsedMs: 0,
          live: null,
          error: reason,
        }),
    });

    if (!started) {
      set({ error: 'Pengukuran lain sedang berjalan.' });
      return;
    }

    set({
      recording: true,
      elapsedMs: 0,
      live: null,
      result: null,
      resultScenarioId: scenarioId,
      resultDurationMs: durationMs,
      error: null,
    });
  },

  stop: () => {
    if (!get().recording && !isMeasurementRunning()) return;
    stopMeasurement();
  },

  saveResult: async (slot) => {
    const state = get();
    const result = state.result;
    if (!result || state.saving || state.recording) return;

    set({ saving: true, error: null });
    try {
      const device = await readDeviceInfo();
      const snapshot: PerfSnapshot = {
        version: 1,
        slot,
        scenarioId: state.resultScenarioId,
        scenarioLabel: scenarioLabel(state.resultScenarioId),
        durationMs: state.resultDurationMs,
        capturedAt: new Date().toISOString(),
        metrics: result.metrics,
        renderCounts: result.renderCounts,
        device,
      };
      await saveSnapshot(slot, snapshot);
      set(
        slot === 'baseline'
          ? { saving: false, baseline: snapshot }
          : { saving: false, after: snapshot },
      );
    } catch {
      set({ saving: false, error: 'Gagal menyimpan hasil performa.' });
    }
  },

  removeSnapshot: async (slot) => {
    try {
      await removeStoredSnapshot(slot);
      set(slot === 'baseline' ? { baseline: null } : { after: null });
    } catch {
      set({ error: 'Gagal menghapus data performa.' });
    }
  },

  clearAll: async () => {
    try {
      await clearSnapshots();
      set({ baseline: null, after: null, result: null, error: null });
    } catch {
      set({ error: 'Gagal menghapus data performa.' });
    }
  },

  clearError: () => set({ error: null }),
}));
