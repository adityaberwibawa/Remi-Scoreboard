import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { StatusBanner } from '../components/StatusBanner';
import {
  clampTargetScore,
  MAX_PROFILE_NAME_LENGTH,
  profileNameOrFallback,
} from '../profile/model';
import { useProfileStore } from '../profile/store';
import {
  MAX_TARGET,
  MIN_TARGET,
  TARGET_PRESETS,
  TARGET_STEP,
  validateTargetScore,
} from '../scoring';
import { useStore } from '../store';
import { Colors, Common, FontFamily, MIN_TOUCH, Radius, Soft } from '../theme';

function formatMoment(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' });
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const displayName = useProfileStore((s) => s.displayName);
  const setDisplayName = useProfileStore((s) => s.setDisplayName);
  const targetScoreEnabled = useProfileStore((s) => s.targetScoreEnabled);
  const setTargetScoreEnabled = useProfileStore((s) => s.setTargetScoreEnabled);
  const targetScore = useProfileStore((s) => s.targetScore);
  const setTargetScore = useProfileStore((s) => s.setTargetScore);
  const updatedAt = useProfileStore((s) => s.updatedAt);
  const lastForegroundAt = useProfileStore((s) => s.lastForegroundAt);
  const saveError = useProfileStore((s) => s.saveError);
  const flushProfile = useProfileStore((s) => s.flush);
  const ongoing = useStore((s) => s.sessions.find((session) => session.status === 'ongoing'));

  const [targetDraft, setTargetDraft] = useState(String(targetScore));

  const parsedTarget = Number.parseInt(targetDraft, 10);
  const targetError = validateTargetScore(parsedTarget);

  const applyTarget = (value: number) => {
    const next = clampTargetScore(value);
    setTargetDraft(String(next));
    setTargetScore(next);
  };

  const changeTargetDraft = (value: string) => {
    setTargetDraft(value);
    const parsed = Number.parseInt(value, 10);
    if (!validateTargetScore(parsed)) setTargetScore(parsed);
  };

  const commitTargetDraft = () => {
    if (targetError) {
      setTargetDraft(String(targetScore));
      return;
    }
    setTargetScore(parsedTarget);
  };

  const adjustTarget = (delta: number) => {
    const base = Number.isFinite(parsedTarget) ? parsedTarget : targetScore;
    applyTarget(base + delta);
  };

  return (
    <View style={Common.screen}>
      <AppHeader title="Pengaturan" subtitle="Profil & preferensi permainan" showBack />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled">
        <View style={Common.content}>
          {saveError ? (
            <StatusBanner tone="error" text={saveError} style={styles.banner} />
          ) : null}

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Profil Pengguna
            </Text>
            <Text style={styles.mutedText}>
              Nilai yang sama tampil di Home, Profil, dan Pengaturan.
            </Text>
            <View style={styles.profileRow}>
              <PlayerAvatar
                name={profileNameOrFallback(displayName)}
                avatar={{ type: 'initials', colorStyle: 'emerald' }}
                size={44}
              />
              <TextInput
                accessibilityLabel="Nama tampilan profil"
                value={displayName}
                onChangeText={setDisplayName}
                onBlur={() => {
                  void flushProfile();
                }}
                maxLength={MAX_PROFILE_NAME_LENGTH}
                autoCapitalize="words"
                returnKeyType="done"
                placeholder="Nama tampilan"
                placeholderTextColor={Colors.muted}
                style={styles.input}
              />
            </View>
            <Text style={styles.savedText}>
              {updatedAt
                ? `Tersimpan otomatis ${formatMoment(updatedAt)}.`
                : 'Nama disimpan otomatis di perangkat.'}
            </Text>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Preferensi Permainan
            </Text>
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.label}>Target skor default</Text>
                <Text style={styles.mutedText}>
                  Dipakai saat membuat sesi baru tanpa template.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Aktifkan target skor default"
                value={targetScoreEnabled}
                onValueChange={setTargetScoreEnabled}
                trackColor={{ false: Colors.raised, true: Colors.accent }}
                thumbColor={targetScoreEnabled ? Colors.onAccent : Colors.muted}
              />
            </View>

            {targetScoreEnabled ? (
              <>
                <View style={styles.presets}>
                  {TARGET_PRESETS.map((preset) => {
                    const active = targetScore === preset;
                    return (
                      <Pressable
                        key={preset}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`Target ${preset} poin`}
                        onPress={() => applyTarget(preset)}
                        style={[styles.preset, active && styles.presetActive]}>
                        <Text style={[styles.presetText, active && styles.presetTextActive]}>
                          {preset}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.targetRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Kurangi target ${TARGET_STEP} poin`}
                    onPress={() => adjustTarget(-TARGET_STEP)}
                    style={styles.targetStep}>
                    <MaterialIcons name="remove" size={20} color={Colors.ink} />
                  </Pressable>
                  <TextInput
                    accessibilityLabel="Target skor default"
                    accessibilityHint={`Antara ${MIN_TARGET} sampai ${MAX_TARGET} poin`}
                    value={targetDraft}
                    onChangeText={changeTargetDraft}
                    onBlur={commitTargetDraft}
                    keyboardType="number-pad"
                    selectTextOnFocus
                    style={styles.targetInput}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tambah target ${TARGET_STEP} poin`}
                    onPress={() => adjustTarget(TARGET_STEP)}
                    style={styles.targetStep}>
                    <MaterialIcons name="add" size={20} color={Colors.ink} />
                  </Pressable>
                </View>
                {targetError ? (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {targetError}
                  </Text>
                ) : null}
              </>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Penyimpanan & Siklus Aplikasi
            </Text>
            <View style={styles.infoRow}>
              <MaterialIcons name="save" size={18} color={Colors.accent} />
              <Text style={styles.infoText}>
                Nama dan preferensi disimpan di AsyncStorage lalu dimuat kembali saat aplikasi
                dibuka.
              </Text>
            </View>
            <View style={styles.infoRow}>
              <MaterialIcons name="history" size={18} color={Colors.accent} />
              <Text style={styles.infoText}>
                Terakhir aktif kembali: {formatMoment(lastForegroundAt)}.
              </Text>
            </View>
            <View style={styles.infoRow}>
              <MaterialIcons name="play-circle-outline" size={18} color={Colors.muted} />
              <Text style={styles.infoText}>
                {ongoing
                  ? `Sesi berjalan “${ongoing.title}” tetap tersedia setelah aplikasi kembali dari background.`
                  : 'Belum ada sesi berjalan. State permainan tetap konsisten saat foreground.'}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Performa & Diagnostik
            </Text>
            <Text style={styles.mutedText}>
              Ukur FPS, estimasi CPU, RAM, dan jumlah render komponen untuk baseline serta
              perbandingan sesudah optimasi.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buka Monitor Performa"
              accessibilityHint="Menampilkan alat ukur FPS, CPU, RAM, dan render komponen"
              onPress={() => router.push('/performance')}
              style={styles.linkRow}>
              <View style={styles.linkIcon}>
                <MaterialIcons name="speed" size={20} color={Colors.accent} />
              </View>
              <View style={styles.linkInfo}>
                <Text style={styles.linkTitle}>Buka Monitor Performa</Text>
                <Text style={styles.mutedText}>Baseline Sprint 11 & hasil sesudah</Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={Colors.muted} />
            </Pressable>
          </View>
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
  cardTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 16 },
  mutedText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13, lineHeight: 19 },
  savedText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: {
    flex: 1,
    minHeight: MIN_TOUCH,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    color: Colors.ink,
    fontFamily: FontFamily.body,
    fontSize: 15,
    paddingHorizontal: 12,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchInfo: { flex: 1, gap: 2 },
  label: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 14 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: {
    flex: 1,
    minWidth: 64,
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.raised,
  },
  presetActive: { borderColor: Colors.accent, backgroundColor: 'rgba(52, 211, 153, 0.12)' },
  presetText: { color: Colors.muted, fontFamily: FontFamily.bodySemi, fontSize: 13 },
  presetTextActive: { color: Colors.accent },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
  },
  targetStep: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetInput: {
    flex: 1,
    color: Colors.ink,
    fontFamily: FontFamily.display,
    fontSize: 20,
    textAlign: 'center',
    paddingVertical: 8,
  },
  error: { color: Colors.danger, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  infoText: {
    flex: 1,
    color: Colors.muted,
    fontFamily: FontFamily.body,
    fontSize: 12,
    lineHeight: 18,
  },
  linkRow: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
  },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Soft.accentSoft,
  },
  linkInfo: { flex: 1, gap: 2 },
  linkTitle: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 14 },
});
