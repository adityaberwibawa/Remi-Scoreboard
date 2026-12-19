import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { Colors, Common, FontFamily, MIN_TOUCH, Radius, Soft } from '../theme';
import { TARGET_PRESETS } from '../scoring';
import { useUserStore } from '../userStore';

/**
 * Pengaturan: menampilkan nama tampilan dari sumber state yang sama (sinkron
 * dengan Home & Profil) serta preferensi yang dipersist ke AsyncStorage.
 */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const displayName = useUserStore((s) => s.displayName);
  const defaultTargetScore = useUserStore((s) => s.defaultTargetScore);
  const setDefaultTargetScore = useUserStore((s) => s.setDefaultTargetScore);

  return (
    <View style={Common.screen}>
      <AppHeader title="Pengaturan" subtitle="Profil & preferensi permainan" showBack />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <View style={Common.content}>
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Profil
            </Text>
            <View style={styles.profileRow}>
              <View style={styles.profileIcon}>
                <MaterialIcons name="person" size={26} color={Colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.profileName}>{displayName}</Text>
                <Text style={styles.mutedText}>
                  Nama yang sama tampil di Home dan tab Akun.
                </Text>
              </View>
            </View>
            <Text style={styles.hint}>
              Ubah nama lewat tab Akun → kartu Profil. Perubahan langsung terlihat di sini tanpa
              muat ulang.
            </Text>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Permainan
            </Text>
            <Text style={styles.mutedText}>
              Target skor bawaan dipakai saat membuat permainan baru tanpa template.
            </Text>
            <View style={styles.presets}>
              {TARGET_PRESETS.map((preset) => {
                const active = defaultTargetScore === preset;
                return (
                  <Pressable
                    key={preset}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Target skor bawaan ${preset} poin`}
                    onPress={() => setDefaultTargetScore(preset)}
                    style={[styles.preset, active && styles.presetActive]}>
                    <Text style={[styles.presetText, active && styles.presetTextActive]}>
                      {preset}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <MaterialIcons name="save" size={18} color={Colors.accent} />
              <Text style={styles.infoText}>
                Preferensi disimpan otomatis dengan AsyncStorage dan dipulihkan saat aplikasi
                dibuka kembali.
              </Text>
            </View>
            <View style={styles.infoRow}>
              <MaterialIcons name="sync" size={18} color={Colors.muted} />
              <Text style={styles.infoText}>
                Data profil berasal dari satu sumber state sehingga seluruh halaman selalu
                menampilkan nilai yang sama.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingTop: 12, paddingHorizontal: 16 },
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
  hint: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, lineHeight: 18 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Soft.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 16 },
  presets: { flexDirection: 'row', gap: 8 },
  preset: {
    flex: 1,
    minHeight: MIN_TOUCH,
    borderRadius: Radius.md,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetActive: { backgroundColor: Soft.accentSoft, borderColor: Colors.accent },
  presetText: { color: Colors.muted, fontFamily: FontFamily.bodySemi, fontSize: 14 },
  presetTextActive: { color: Colors.accent },
  infoCard: {
    backgroundColor: Colors.base,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  infoText: { flex: 1, color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, lineHeight: 18 },
});
