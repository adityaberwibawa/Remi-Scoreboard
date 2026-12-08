import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../components/AppButton';
import { AppHeader } from '../components/AppHeader';
import { StatusBanner } from '../components/StatusBanner';
import { readDeviceInfo } from '../perf/deviceInfo';
import {
  compareSnapshots,
  formatBytes,
  formatDuration,
  formatFps,
  formatMetric,
  formatMs,
  formatPercent,
  snapshotToText,
  totalRenderCount,
} from '../perf/metrics';
import { snapshotRenderCounts, useRenderCount } from '../perf/renderStats';
import {
  durationLabel,
  PERF_DURATIONS,
  PERF_SCENARIOS,
  scenarioById,
  scenarioLabel,
} from '../perf/scenarios';
import { usePerfStore } from '../perf/store';
import type { ComparisonRow, PerfDeviceInfo, PerfSnapshot } from '../perf/types';
import { Colors, Common, FontFamily, MIN_TOUCH, Radius, Soft } from '../theme';

function formatMoment(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatDelta(row: ComparisonRow): string {
  if (row.delta == null) return '—';
  if (row.delta === 0) return '±0';
  const sign = row.delta > 0 ? '+' : '−';
  return `${sign}${formatMetric(Math.abs(row.delta), row.format)}`;
}

function deltaColor(row: ComparisonRow): string {
  if (row.delta == null || row.delta === 0) return Colors.muted;
  const better = row.lowerIsBetter ? row.delta < 0 : row.delta > 0;
  return better ? Colors.accent : Colors.danger;
}

interface MetricTileProps {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}

function MetricTile({ label, value, hint, tone }: MetricTileProps) {
  return (
    <View style={styles.metricTile}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, tone ? { color: tone } : null]}>{value}</Text>
      {hint ? <Text style={styles.metricHint}>{hint}</Text> : null}
    </View>
  );
}

interface SnapshotCardProps {
  title: string;
  snapshot: PerfSnapshot;
  onShare: (snapshot: PerfSnapshot) => void;
  onRemove: () => void;
}

function SnapshotCard({ title, snapshot, onShare, onRemove }: SnapshotCardProps) {
  const { metrics } = snapshot;
  return (
    <View style={styles.snapshotCard}>
      <View style={styles.snapshotHead}>
        <View style={styles.snapshotInfo}>
          <Text style={styles.snapshotTitle}>{title}</Text>
          <Text style={styles.snapshotMeta}>
            {snapshot.scenarioLabel} · {formatDuration(snapshot.durationMs)} ·{' '}
            {formatMoment(snapshot.capturedAt)}
          </Text>
        </View>
        <View style={styles.snapshotActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Bagikan hasil ${title}`}
            onPress={() => onShare(snapshot)}
            hitSlop={8}
            style={styles.iconAction}>
            <Text style={styles.iconActionText}>Bagikan</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Hapus hasil ${title}`}
            onPress={onRemove}
            hitSlop={8}
            style={styles.iconAction}>
            <Text style={[styles.iconActionText, styles.dangerText]}>Hapus</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.snapshotMetrics}>
        <Text style={styles.snapshotMetric}>{formatFps(metrics.fps)}</Text>
        <Text style={styles.snapshotDot}>·</Text>
        <Text style={styles.snapshotMetric}>CPU {formatPercent(metrics.cpuJsPercent)}</Text>
        <Text style={styles.snapshotDot}>·</Text>
        <Text style={styles.snapshotMetric}>RAM {formatBytes(metrics.usedHeapBytes)}</Text>
      </View>
      <Text style={styles.snapshotDetail}>
        Frame {formatMs(metrics.frameTimeMs)} · p95 {formatMs(metrics.p95FrameTimeMs)} · Jank{' '}
        {formatPercent(metrics.jankPercent)} · Render {totalRenderCount(snapshot.renderCounts)}×
      </Text>
      <Text style={styles.snapshotDetail}>
        Heap puncak {formatBytes(metrics.heapPeakBytes)} · {snapshot.device.model ?? 'Perangkat'}{' '}
        ({snapshot.device.engine})
      </Text>
    </View>
  );
}

export default function PerformanceScreen() {
  const insets = useSafeAreaInsets();
  const hydrate = usePerfStore((s) => s.hydrate);
  const overlayEnabled = usePerfStore((s) => s.overlayEnabled);
  const setOverlayEnabled = usePerfStore((s) => s.setOverlayEnabled);
  const recording = usePerfStore((s) => s.recording);
  const scenarioId = usePerfStore((s) => s.scenarioId);
  const setScenario = usePerfStore((s) => s.setScenario);
  const durationMs = usePerfStore((s) => s.durationMs);
  const setDuration = usePerfStore((s) => s.setDuration);
  const elapsedMs = usePerfStore((s) => s.elapsedMs);
  const live = usePerfStore((s) => s.live);
  const result = usePerfStore((s) => s.result);
  const resultScenarioId = usePerfStore((s) => s.resultScenarioId);
  const resultDurationMs = usePerfStore((s) => s.resultDurationMs);
  const baseline = usePerfStore((s) => s.baseline);
  const after = usePerfStore((s) => s.after);
  const saving = usePerfStore((s) => s.saving);
  const error = usePerfStore((s) => s.error);
  const clearError = usePerfStore((s) => s.clearError);
  const start = usePerfStore((s) => s.start);
  const stop = usePerfStore((s) => s.stop);
  const saveResult = usePerfStore((s) => s.saveResult);
  const removeSnapshot = usePerfStore((s) => s.removeSnapshot);
  const clearAll = usePerfStore((s) => s.clearAll);
  const [device, setDevice] = useState<PerfDeviceInfo | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  useRenderCount('PerformanceScreen');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    let active = true;
    readDeviceInfo()
      .then((info) => {
        if (active) setDevice(info);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const scenario = scenarioById(scenarioId);
  const remainingSec = Math.max(0, Math.ceil((durationMs - elapsedMs) / 1000));
  const comparison = useMemo(
    () => (baseline && after ? compareSnapshots(baseline, after) : []),
    [baseline, after],
  );
  const renderEntries = result?.renderCounts ?? snapshotRenderCounts(12);
  const renderTotal = totalRenderCount(renderEntries);
  const compareMismatch =
    baseline && after && (baseline.scenarioId !== after.scenarioId || baseline.durationMs !== after.durationMs);

  const shareSnapshot = useCallback(async (snapshot: PerfSnapshot) => {
    try {
      await Share.share({ message: snapshotToText(snapshot) });
    } catch {
      setShareError('Gagal membagikan hasil performa.');
    }
  }, []);

  const confirmClear = () => {
    Alert.alert(
      'Hapus data performa?',
      'Baseline dan hasil sesudah yang tersimpan di perangkat akan dihapus.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void clearAll();
          },
        },
      ],
    );
  };

  return (
    <View style={Common.screen}>
      <AppHeader title="Performa" subtitle="FPS, CPU, RAM & render" showBack />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled">
        <View style={Common.content}>
          {error ? (
            <StatusBanner
              tone="error"
              text={error}
              actionLabel="Tutup"
              onAction={clearError}
              style={styles.banner}
            />
          ) : null}
          {shareError ? (
            <StatusBanner
              tone="error"
              text={shareError}
              actionLabel="Tutup"
              onAction={() => setShareError(null)}
              style={styles.banner}
            />
          ) : null}
          {recording ? (
            <StatusBanner
              tone="success"
              text={`Merekam “${scenarioLabel(scenarioId)}” — ${remainingSec} detik tersisa. Pindah ke layar yang diuji; overlay tetap berjalan.`}
              style={styles.banner}
            />
          ) : null}

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Mulai Pengukuran
            </Text>
            <Text style={styles.mutedText}>
              Pilih skenario dan durasi. Rekaman berjalan lintas layar dan berhenti otomatis.
            </Text>
            <Text style={styles.label}>Skenario</Text>
            <View style={styles.chips}>
              {PERF_SCENARIOS.map((option) => {
                const active = option.id === scenarioId;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected: active, disabled: recording }}
                    disabled={recording}
                    onPress={() => setScenario(option.id)}
                    style={[
                      styles.chip,
                      active && styles.chipActive,
                      recording && styles.chipDisabled,
                    ]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.mutedText}>{scenario.description}</Text>
            <Text style={styles.label}>Durasi</Text>
            <View style={styles.chips}>
              {PERF_DURATIONS.map((option) => {
                const active = option.ms === durationMs;
                return (
                  <Pressable
                    key={option.ms}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected: active, disabled: recording }}
                    disabled={recording}
                    onPress={() => setDuration(option.ms)}
                    style={[
                      styles.chip,
                      active && styles.chipActive,
                      recording && styles.chipDisabled,
                    ]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {recording ? (
              <AppButton label="Hentikan Pengukuran" variant="danger" onPress={stop} />
            ) : (
              <AppButton
                label={`Mulai Pengukuran · ${durationLabel(durationMs)}`}
                onPress={start}
                disabled={saving}
                hint="Rekaman berjalan di latar belakang layar ini"
              />
            )}
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.label}>Tampilkan overlay</Text>
                <Text style={styles.mutedText}>
                  Pill FPS/CPU/RAM tetap terlihat di layar lain. Selalu tampil saat merekam.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Tampilkan overlay performa"
                value={overlayEnabled}
                onValueChange={(value) => {
                  void setOverlayEnabled(value);
                }}
                trackColor={{ false: Colors.raised, true: Colors.accent }}
                thumbColor={overlayEnabled ? Colors.onAccent : Colors.muted}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Langkah Skenario
            </Text>
            {scenario.steps.map((step, index) => (
              <View key={step} style={styles.stepRow}>
                <View style={styles.stepNumber}>
                  <Text style={styles.stepNumberText}>{index + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
            <Text style={styles.note}>
              Gunakan perangkat dan jenis build yang sama untuk baseline dan sesudah. Jangan hapus
              data aplikasi di antara kedua pengukuran.
            </Text>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Metrik Langsung
            </Text>
            <View style={styles.metricsGrid}>
              <MetricTile
                label="FPS"
                value={live ? formatFps(live.fps) : '—'}
                hint={live ? `frame ${formatMs(live.frameTimeMs)}` : 'menunggu sampling'}
                tone={Colors.accent}
              />
              <MetricTile
                label="CPU JS"
                value={live ? formatPercent(live.cpuJsPercent) : '—'}
                hint={live ? `lag ${formatMs(live.averageLagMs)}` : 'estimasi main-thread'}
              />
              <MetricTile
                label="RAM JS"
                value={live ? formatBytes(live.usedHeapBytes) : '—'}
                hint={live ? `puncak ${formatBytes(live.heapPeakBytes)}` : 'heap Hermes'}
              />
              <MetricTile
                label="Jank"
                value={live ? formatPercent(live.jankPercent) : '—'}
                hint={live ? `p95 ${formatMs(live.p95FrameTimeMs)}` : 'frame > 1,5x budget'}
              />
              <MetricTile
                label="Frame"
                value={live ? `${live.frameCount}×` : '—'}
                hint="total frame terukur"
              />
              <MetricTile
                label="Sisa"
                value={recording ? `${remainingSec}s` : '—'}
                hint={recording ? 'auto-stop' : 'belum merekam'}
              />
            </View>
            <Text style={styles.note}>
              CPU adalah estimasi beban JS main-thread. Untuk angka CPU/RAM proses native, gunakan
              Android Studio Profiler atau Xcode Instruments.
            </Text>
          </View>

          {device ? (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>
                Perangkat
              </Text>
              <Text style={styles.mutedText}>
                {device.model ?? 'Tidak diketahui'} · {device.os ?? '—'}{' '}
                {device.osVersion ?? ''} · {device.engine}
              </Text>
              <Text style={styles.mutedText}>
                RAM perangkat {formatBytes(device.totalMemoryBytes)} · Batas heap aplikasi{' '}
                {formatBytes(device.maxMemoryBytes)} ·{' '}
                {device.isDevice ? 'perangkat fisik' : 'emulator/simulator'}
              </Text>
            </View>
          ) : null}

          {result ? (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>
                Hasil Terakhir
              </Text>
              <Text style={styles.mutedText}>
                {scenarioLabel(resultScenarioId)} · {formatDuration(resultDurationMs)} ·{' '}
                {result.metrics.frameCount} frame · total render {renderTotal}×
              </Text>
              <View style={styles.metricsGrid}>
                <MetricTile label="FPS" value={formatFps(result.metrics.fps)} tone={Colors.accent} />
                <MetricTile
                  label="CPU JS"
                  value={formatPercent(result.metrics.cpuJsPercent)}
                />
                <MetricTile label="RAM JS" value={formatBytes(result.metrics.usedHeapBytes)} />
                <MetricTile
                  label="Jank"
                  value={formatPercent(result.metrics.jankPercent)}
                />
                <MetricTile
                  label="Frame p95"
                  value={formatMs(result.metrics.p95FrameTimeMs)}
                />
                <MetricTile
                  label="Heap puncak"
                  value={formatBytes(result.metrics.heapPeakBytes)}
                />
              </View>
              <View style={styles.actionGroup}>
                <AppButton
                  label="Simpan sebagai Baseline"
                  variant="ghost"
                  loading={saving}
                  disabled={recording}
                  onPress={() => {
                    void saveResult('baseline');
                  }}
                />
                <AppButton
                  label="Simpan sebagai Sesudah"
                  variant="ghost"
                  loading={saving}
                  disabled={recording}
                  onPress={() => {
                    void saveResult('after');
                  }}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Text accessibilityRole="header" style={styles.cardTitle}>
                Render Komponen
              </Text>
              <Text style={styles.badge}>{renderTotal}× total</Text>
            </View>
            <Text style={styles.mutedText}>
              Direset setiap mulai rekam. Komponen teratas adalah kandidat optimasi.
            </Text>
            {renderEntries.length === 0 ? (
              <Text style={styles.emptyText}>Belum ada data render.</Text>
            ) : (
              renderEntries.map((entry) => (
                <View key={entry.name} style={styles.renderRow}>
                  <Text style={styles.renderName}>{entry.name}</Text>
                  <Text style={styles.renderCount}>{entry.count}×</Text>
                </View>
              ))
            )}
          </View>

          {baseline || after ? (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>
                Hasil Tersimpan
              </Text>
              {baseline ? (
                <SnapshotCard
                  title="Baseline"
                  snapshot={baseline}
                  onShare={shareSnapshot}
                  onRemove={() => {
                    void removeSnapshot('baseline');
                  }}
                />
              ) : null}
              {after ? (
                <SnapshotCard
                  title="Sesudah"
                  snapshot={after}
                  onShare={shareSnapshot}
                  onRemove={() => {
                    void removeSnapshot('after');
                  }}
                />
              ) : null}
              {comparison.length > 0 ? (
                <View style={styles.compareWrap}>
                  <Text style={styles.label}>Baseline vs Sesudah</Text>
                  {compareMismatch ? (
                    <Text style={styles.note}>
                      Skenario atau durasi berbeda. Bandingkan dengan hati-hati.
                    </Text>
                  ) : null}
                  <View style={styles.tableHead}>
                    <Text style={[styles.tableCell, styles.tableLabel]}>Metrik</Text>
                    <Text style={styles.tableCell}>Baseline</Text>
                    <Text style={styles.tableCell}>Sesudah</Text>
                    <Text style={styles.tableCell}>Delta</Text>
                  </View>
                  {comparison.map((row) => (
                    <View key={row.key} style={styles.tableRow}>
                      <Text style={[styles.tableCell, styles.tableLabel]}>{row.label}</Text>
                      <Text style={styles.tableCell}>
                        {formatMetric(row.before, row.format)}
                      </Text>
                      <Text style={styles.tableCell}>
                        {formatMetric(row.after, row.format)}
                      </Text>
                      <Text style={[styles.tableCell, { color: deltaColor(row) }]}>
                        {formatDelta(row)}
                      </Text>
                    </View>
                  ))}
                  <Text style={styles.note}>
                    Hijau berarti membaik. FPS lebih tinggi lebih baik; metrik lain lebih rendah
                    lebih baik.
                  </Text>
                </View>
              ) : null}
              <AppButton
                label="Hapus Baseline & Sesudah"
                variant="danger"
                onPress={confirmClear}
              />
            </View>
          ) : null}

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Alur Pengukuran
            </Text>
            <Text style={styles.stepText}>
              1. Siapkan minimal 4 pemain dan satu sesi berjalan agar skenario dapat diulang.
            </Text>
            <Text style={styles.stepText}>
              2. Pilih skenario “Tur lengkap” dan durasi 20 detik, lalu mulai.
            </Text>
            <Text style={styles.stepText}>
              3. Ikuti langkah skenario. Overlay menampilkan FPS/CPU/RAM selama rekaman.
            </Text>
            <Text style={styles.stepText}>
              4. Setelah berhenti, simpan hasil sebagai Baseline sebelum mengubah kode optimasi.
            </Text>
            <Text style={styles.stepText}>
              5. Setelah optimasi, ulangi dengan skenario dan durasi yang sama, lalu simpan sebagai
              Sesudah.
            </Text>
            <Text style={styles.stepText}>
              6. Bandingkan tabel dan bagikan hasil untuk laporan Sprint 11.
            </Text>
          </View>

          <Text style={styles.footerNote}>
            Baseline tersimpan di AsyncStorage perangkat ini. Data hilang bila aplikasi dihapus
            atau data aplikasi dibersihkan.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 12, paddingHorizontal: 16 },
  banner: { marginBottom: 12 },
  card: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 12,
    marginBottom: 12,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 16 },
  label: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 14 },
  mutedText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13, lineHeight: 19 },
  note: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.raised,
  },
  chipActive: { borderColor: Colors.accent, backgroundColor: Soft.accentSoft },
  chipDisabled: { opacity: 0.5 },
  chipText: { color: Colors.muted, fontFamily: FontFamily.bodySemi, fontSize: 13 },
  chipTextActive: { color: Colors.accent },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchInfo: { flex: 1, gap: 2 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricTile: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 96,
    backgroundColor: Colors.raised,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 10,
    gap: 2,
  },
  metricLabel: { color: Colors.muted, fontFamily: FontFamily.bodyMedium, fontSize: 11 },
  metricValue: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 17 },
  metricHint: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 10 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Soft.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { color: Colors.accent, fontFamily: FontFamily.bodySemi, fontSize: 12 },
  stepText: { flex: 1, color: Colors.ink, fontFamily: FontFamily.body, fontSize: 13, lineHeight: 19 },
  badge: {
    color: Colors.accent,
    fontFamily: FontFamily.bodySemi,
    fontSize: 12,
    backgroundColor: Soft.accentSoft,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  renderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  renderName: { flex: 1, color: Colors.ink, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
  renderCount: { color: Colors.accent, fontFamily: FontFamily.bodySemi, fontSize: 13 },
  emptyText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13 },
  actionGroup: { gap: 8 },
  snapshotCard: {
    backgroundColor: Colors.raised,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    gap: 6,
  },
  snapshotHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  snapshotInfo: { flex: 1, gap: 2 },
  snapshotTitle: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 14 },
  snapshotMeta: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 11, lineHeight: 16 },
  snapshotActions: { flexDirection: 'row', gap: 8 },
  iconAction: { minHeight: 32, justifyContent: 'center' },
  iconActionText: { color: Colors.accent, fontFamily: FontFamily.bodySemi, fontSize: 11 },
  dangerText: { color: Colors.danger },
  snapshotMetrics: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  snapshotMetric: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 12 },
  snapshotDot: { color: Colors.muted },
  snapshotDetail: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 11, lineHeight: 16 },
  compareWrap: { gap: 6, marginTop: 4 },
  tableHead: {
    flexDirection: 'row',
    gap: 4,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tableRow: {
    flexDirection: 'row',
    gap: 4,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  tableCell: {
    flex: 1,
    color: Colors.ink,
    fontFamily: FontFamily.body,
    fontSize: 11,
    textAlign: 'right',
  },
  tableLabel: { flex: 1.6, textAlign: 'left', fontFamily: FontFamily.bodyMedium },
  footerNote: {
    color: Colors.muted,
    fontFamily: FontFamily.body,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
});
