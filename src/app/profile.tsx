import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../components/AppButton';
import { AppHeader } from '../components/AppHeader';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { StatusBanner } from '../components/StatusBanner';
import {
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  usePreferences,
} from '../preferences/store';
import { Colors, Common, FontFamily, MIN_TOUCH, Radius, Soft } from '../theme';

/** Profil pengguna: mengubah nama tampilan yang dipakai Home, Profil, & Pengaturan. */
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const displayName = usePreferences((s) => s.displayName);
  const setDisplayName = usePreferences((s) => s.setDisplayName);

  const [name, setName] = useState(displayName);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const save = () => {
    setNotice(null);
    const message = setDisplayName(name);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setNotice('Nama tampilan disimpan. Home dan Pengaturan menampilkan nama yang sama.');
  };

  const dirty = name.trim() !== displayName;

  return (
    <View style={Common.screen}>
      <AppHeader showBack title="Profil" subtitle="Nama tampilan di seluruh aplikasi" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled">
          <View style={Common.content}>
            {error ? <StatusBanner tone="error" text={error} style={styles.banner} /> : null}
            {notice ? <StatusBanner tone="success" text={notice} style={styles.banner} /> : null}

            <View style={styles.card}>
              <View style={styles.previewRow}>
                <View style={styles.avatarWrap}>
                  <PlayerAvatar
                    name={name.trim() || displayName}
                    avatar={{ type: 'initials', colorStyle: 'emerald' }}
                    size={64}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.previewLabel}>Nama yang tampil</Text>
                  <Text style={styles.previewName} numberOfLines={1}>
                    {name.trim() || displayName}
                  </Text>
                  <Text style={styles.mutedText}>Dipakai di Home, Profil, dan Pengaturan.</Text>
                </View>
              </View>

              <Text accessibilityRole="header" style={styles.cardTitle}>
                Nama Tampilan
              </Text>
              <TextInput
                accessibilityLabel="Nama tampilan"
                accessibilityHint={`${DISPLAY_NAME_MIN} sampai ${DISPLAY_NAME_MAX} karakter`}
                value={name}
                onChangeText={(value) => {
                  setName(value);
                  setError(null);
                  setNotice(null);
                }}
                placeholder="Masukkan nama tampilan…"
                placeholderTextColor={Colors.muted}
                maxLength={DISPLAY_NAME_MAX}
                returnKeyType="done"
                onSubmitEditing={save}
                style={styles.input}
              />
              <Text style={styles.hint}>
                {DISPLAY_NAME_MIN}–{DISPLAY_NAME_MAX} karakter. Nama ini hanya tersimpan di
                perangkat dan tidak mengubah nama akun cloud.
              </Text>
              <AppButton
                label="Simpan Nama"
                onPress={save}
                disabled={!dirty}
                disabledReason="Ubah nama terlebih dahulu."
              />
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buka Pengaturan"
              accessibilityHint="Atur sapaan Home, kunci otomatis, dan lihat waktu aktif terakhir"
              onPress={() => router.push('/settings')}
              style={styles.linkRow}>
              <View style={styles.linkIcon}>
                <MaterialIcons name="settings" size={20} color={Colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.linkTitle}>Pengaturan</Text>
                <Text style={styles.mutedText}>Sapaan Home, kunci otomatis, dan status aktif.</Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={Colors.muted} />
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingTop: 16, paddingHorizontal: 16 },
  banner: { marginBottom: 12 },
  card: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 12,
  },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap: {
    padding: 6,
    borderRadius: Radius.full,
    backgroundColor: Soft.accentSoft,
  },
  previewLabel: {
    color: Colors.muted,
    fontFamily: FontFamily.bodySemi,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  previewName: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 22, marginTop: 2 },
  cardTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 16, marginTop: 4 },
  mutedText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13, lineHeight: 19 },
  input: {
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
  hint: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, lineHeight: 18 },
  linkRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 14,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkTitle: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 15 },
});
