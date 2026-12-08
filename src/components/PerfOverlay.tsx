import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatBytes, formatFps, formatPercent } from '../perf/metrics';
import { useRenderCount } from '../perf/renderStats';
import { usePerfStore } from '../perf/store';
import { Colors, FontFamily, Radius } from '../theme';

/** Pill diagnostik FPS/CPU/RAM yang tidak menangkap sentuhan. */
export function PerfOverlay() {
  const insets = useSafeAreaInsets();
  const hydrate = usePerfStore((s) => s.hydrate);
  const overlayEnabled = usePerfStore((s) => s.overlayEnabled);
  const recording = usePerfStore((s) => s.recording);
  const live = usePerfStore((s) => s.live);
  const elapsedMs = usePerfStore((s) => s.elapsedMs);
  const durationMs = usePerfStore((s) => s.durationMs);
  useRenderCount('PerfOverlay');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!recording && !overlayEnabled) return null;

  const remainingSec = Math.max(0, Math.ceil((durationMs - elapsedMs) / 1000));
  const label = live
    ? `FPS ${formatFps(live.fps)}, CPU estimasi ${formatPercent(live.cpuJsPercent)}, RAM ${formatBytes(live.usedHeapBytes)}`
    : recording
      ? 'Pengukuran performa sedang berjalan'
      : 'Monitor performa';

  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 56 }]}>
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={label}
        style={[styles.pill, recording && styles.pillRecording]}>
        <View style={[styles.dot, recording ? styles.dotRecording : styles.dotIdle]} />
        {live ? (
          <>
            <Text style={styles.metric}>{formatFps(live.fps)}</Text>
            <Text style={styles.sep}>·</Text>
            <Text style={styles.metric}>CPU {formatPercent(live.cpuJsPercent)}</Text>
            <Text style={styles.sep}>·</Text>
            <Text style={styles.metric}>RAM {formatBytes(live.usedHeapBytes)}</Text>
            {recording ? (
              <Text style={styles.countdown}>{remainingSec}s</Text>
            ) : (
              <MaterialIcons name="check-circle" size={14} color={Colors.accent} />
            )}
          </>
        ) : (
          <Text style={styles.metric}>{recording ? 'Mengukur…' : 'Belum ada data'}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 12,
    zIndex: 40,
    alignItems: 'flex-end',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(26, 31, 34, 0.94)',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pillRecording: { borderColor: Colors.accent },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotRecording: { backgroundColor: Colors.danger },
  dotIdle: { backgroundColor: Colors.muted },
  metric: { color: Colors.ink, fontFamily: FontFamily.bodyMedium, fontSize: 11 },
  sep: { color: Colors.muted, fontSize: 11 },
  countdown: { color: Colors.accent, fontFamily: FontFamily.bodySemi, fontSize: 11 },
});
