import { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AUTO_LOCK_MS } from '../auth/pin';
import { AppButton } from '../components/AppButton';
import { AppHeader } from '../components/AppHeader';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { StatusBanner } from '../components/StatusBanner';
import { DEFAULT_DISPLAY_NAME, usePreferences } from '../preferences/store';
import { Colors, Common, FontFamily, Radius, Soft } from '../theme';

function formatLastActive(iso: string | null): string {
  if (!iso) return 'Belum tercatat';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Belum tercatat';
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Pengaturan preferensi yang dipulihkan dari AsyncStorage saat aplikasi dibuka. */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const displayName = usePreferences((s) => s.displayName);
  const showGreeting = usePreferences((s) => s.showGreeting);
  const autoLockEnabled = usePreferences((s) => s.autoLockEnabled);
  const lastActiveAt = usePreferences((s) => s.lastActiveAt);
  const setShowGreeting = usePreferences((s) => s.setShowGreeting);
  const setAutoLockEnabled = usePreferences((s) => s.setAutoLockEnabled);
  const resetPreferences = usePreferences((s) => s.resetPreferences);

  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const reset = () => {
    resetPreferences();
    setConfirmReset(false);
    setNotice(`Preferensi dikembalikan ke awal (nama: ${DEFAULT_DISPLAY_NAME}).`);
  };

  return (
    <View style={Common.screen}>
      <AppHeader showBack title="Pengaturan" subtitle="Preferensi tersimpan di perangkat" />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <View style={Common.content}>
          {notice ? (
            <StatusBanner
              tone="success"
              text={notice}
              actionLabel="Tutup"
              onAction={() => setNotice(null)}
              style={styles.banner}
            />
          ) : null}

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Profil
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ubah profil, nama saat ini ${displayName}`}
              onPress={() => router.push('/profile')}
              style={styles.row}>
              <View style={styles.icon}>
                <MaterialIcons name="person" size={20} color={Colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>Nama Tampilan</Text>
                <Text style={styles.mutedText} numberOfLines={1}>
                  {displayName}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={Colors.muted} />
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Tampilan
            </Text>
            <View style={styles.row}>
              <View style={styles.icon}>
                <MaterialIcons name="waving-hand" size={20} color={Colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>Sapaan di Home</Text>
                <Text style={styles.mutedText}>
                  Tampilkan kartu sapaan berisi nama tampilan di Home.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Sapaan di Home"
                value={showGreeting}
                onValueChange={(value) => {
                  setShowGreeting(value);
                  setNotice(null);
                }}
                trackColor={{ false: Colors.border, true: Colors.accent }}
                thumbColor={Platform.OS === 'android' ? Colors.ink : undefined}
                ios_backgroundColor={Colors.border}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Keamanan
            </Text>
            <View style={styles.row}>
              <View style={styles.icon}>
                <MaterialIcons name="lock-clock" size={20} color={Colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>Kunci Otomatis</Text>
                <Text style={styles.mutedText}>
                  Minta PIN lagi setelah aplikasi ditinggalkan lebih dari{' '}
                  {Math.round(AUTO_LOCK_MS / 1000)} detik.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Kunci otomatis"
                value={autoLockEnabled}
                onValueChange={(value) => {
                  setAutoLockEnabled(value);
                  setNotice(null);
                }}
                trackColor={{ false: Colors.border, true: Colors.accent }}
                thumbColor={Platform.OS === 'android' ? Colors.ink : undefined}
                ios_backgroundColor={Colors.border}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Status Aplikasi
            </Text>
            <View style={styles.row}>
              <View style={styles.icon}>
                <MaterialIcons name="schedule" size={20} color={Colors.gold} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>Terakhir Aktif</Text>
                <Text style={styles.mutedText}>{formatLastActive(lastActiveAt)}</Text>
                <Text style={styles.hint}>
                  Diperbarui setiap aplikasi kembali ke foreground lewat listener AppState.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Penyimpanan Preferensi
            </Text>
            <Text style={styles.mutedText}>
              Nama tampilan, sapaan Home, kunci otomatis, dan waktu aktif terakhir disimpan dengan
              AsyncStorage. Saat aplikasi dibuka kembali, nilai ini dipulihkan sebelum UI tampil.
            </Text>
            <AppButton
              label="Kembalikan Preferensi Awal"
              variant="ghost"
              onPress={() => setConfirmReset(true)}
            />
          </View>
        </View>
      </ScrollView>

      <ConfirmSheet
        visible={confirmReset}
        title="Kembalikan preferensi awal?"
        message={`Nama tampilan kembali menjadi "${DEFAULT_DISPLAY_NAME}", sapaan Home aktif, dan kunci otomatis aktif. Data pemain dan sesi tidak berubah.`}
        confirmLabel="Kembalikan"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={reset}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 16, paddingHorizontal: 16 },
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
  sectionTitle: {
    color: Colors.muted,
    fontFamily: FontFamily.bodySemi,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Soft.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 15 },
  mutedText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13, lineHeight: 19 },
  hint: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 11, lineHeight: 16 },
});
