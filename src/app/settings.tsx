import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { AppHeader } from '../components/AppHeader';
import { AppButton } from '../components/AppButton';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { StatusBanner } from '../components/StatusBanner';
import { Colors, Common, FontFamily, MIN_TOUCH, PressedStyle, Radius, Soft } from '../theme';
import { TARGET_PRESETS } from '../scoring';
import { MAX_DISPLAY_NAME_LENGTH, useUserStore } from '../userStore';
import { useAuthSession } from '../auth/AuthContext';
import { useAuth } from '../auth/useAuth';
import { AUTO_LOCK_MS } from '../auth/pin';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import {
  registerPushForCurrentUser,
  sendTestPushNotification,
} from '../notifications/registration';
import { useNotificationStore, type PushStatus } from '../notifications/store';
import {
  WEEKLY_REMINDER_HOUR,
  WEEKLY_REMINDER_MINUTE,
  getWeeklyReminderEnabledAsync,
  isWeeklyReminderSupported,
  setWeeklyReminderEnabledAsync,
} from '../notifications/weeklyReminder';

type BusyAction = 'push' | 'testPush' | null;

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function pushUnsupportedHint(reason: string): string {
  switch (reason) {
    case 'expo-go':
      return 'Notifikasi push membutuhkan development build, bukan Expo Go.';
    case 'emulator':
      return 'Notifikasi push tidak didaftarkan di emulator. Gunakan perangkat fisik.';
    case 'no-project-id':
      return 'Project ID EAS tidak ditemukan di app.json.';
    case 'no-backend':
      return 'URL backend belum dikonfigurasi (EXPO_PUBLIC_API_URL).';
    case 'web':
      return 'Notifikasi push tidak tersedia di web.';
    default:
      return 'Modul notifikasi tidak tersedia di perangkat ini.';
  }
}

function pushStatusText(status: PushStatus): string {
  switch (status.kind) {
    case 'registering':
      return 'Mendaftarkan perangkat…';
    case 'registered':
      return 'Aktif. Perangkat ini terdaftar untuk notifikasi.';
    case 'denied':
      return 'Izin notifikasi ditolak. Aktifkan dari pengaturan perangkat.';
    case 'unsupported':
      return pushUnsupportedHint(status.reason);
    case 'error':
      return `Belum terdaftar: ${status.message}`;
    default:
      return 'Belum terdaftar. Tekan Aktifkan Notifikasi untuk memulai.';
  }
}

/**
 * Pengaturan: profil tampilan, keamanan PIN opsional, preferensi permainan, dan notifikasi push.
 */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { configured, status, user } = useAuthSession();
  const network = useNetworkStatus();
  const offline = network === 'offline';
  const signedIn = configured && status === 'signedIn' && user !== null;

  const hasPin = useAuth((s) => s.hasPin);
  const biometricAvailable = useAuth((s) => s.biometricAvailable);
  const biometricEnabled = useAuth((s) => s.biometricEnabled);
  const setBioEnabled = useAuth((s) => s.setBioEnabled);
  const resetAppAuth = useAuth((s) => s.resetAppAuth);

  const displayName = useUserStore((s) => s.displayName);
  const setDisplayName = useUserStore((s) => s.setDisplayName);
  const defaultTargetScore = useUserStore((s) => s.defaultTargetScore);
  const setDefaultTargetScore = useUserStore((s) => s.setDefaultTargetScore);

  const pushStatus = useNotificationStore((s) => s.pushStatus);
  const lastNotification = useNotificationStore((s) => s.lastNotification);

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmRemovePin, setConfirmRemovePin] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [weeklyEnabled, setWeeklyEnabled] = useState(false);
  const [weeklyBusy, setWeeklyBusy] = useState(false);

  const busy = busyAction !== null;
  const weeklySupported = isWeeklyReminderSupported();
  const weeklyTime = `${WEEKLY_REMINDER_HOUR}.${String(WEEKLY_REMINDER_MINUTE).padStart(2, '0')}`;

  useEffect(() => {
    if (!weeklySupported) return;
    let alive = true;
    getWeeklyReminderEnabledAsync()
      .then((enabled) => {
        if (alive) setWeeklyEnabled(enabled);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [weeklySupported]);

  const doToggleWeekly = async (enabled: boolean) => {
    if (weeklyBusy) return;
    setWeeklyBusy(true);
    setError(null);
    setNotice(null);
    try {
      await setWeeklyReminderEnabledAsync(enabled);
      setWeeklyEnabled(enabled);
      setNotice(
        enabled
          ? `Pengingat Malam Minggu aktif. Notif dikirim tiap Sabtu pukul ${weeklyTime}.`
          : 'Pengingat Malam Minggu dimatikan.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengubah pengingat Malam Minggu.');
    } finally {
      setWeeklyBusy(false);
    }
  };

  const doToggleBio = async (enabled: boolean) => {
    if (bioBusy) return;
    setBioBusy(true);
    setError(null);
    setNotice(null);
    try {
      await setBioEnabled(enabled);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengubah pengaturan biometrik.');
    } finally {
      setBioBusy(false);
    }
  };

  const doRemovePin = async () => {
    setError(null);
    setNotice(null);
    try {
      await resetAppAuth();
      setNotice('PIN dinonaktifkan. Aplikasi kini bisa dibuka tanpa PIN.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus PIN. Coba lagi.');
    }
  };

  const saveDisplayName = () => {
    const error = setDisplayName(nameDraft ?? displayName);
    if (error) {
      setNameError(error);
      return;
    }
    setNameError(null);
    setNameDraft(null);
    setNotice('Nama tampilan diperbarui. Nilai yang sama tampil di Home dan Akun.');
  };

  const doEnablePush = async () => {
    if (!signedIn || busy || offline) return;
    setBusyAction('push');
    setError(null);
    setNotice(null);
    try {
      const result = await registerPushForCurrentUser({ force: true });
      if (result.kind === 'registered') {
        setNotice('Notifikasi aktif untuk perangkat ini.');
      } else if (result.kind === 'denied') {
        setError('Izin notifikasi ditolak. Aktifkan lewat pengaturan perangkat.');
      } else if (result.kind === 'unsupported') {
        setError(pushUnsupportedHint(result.reason));
      } else if (result.kind === 'error') {
        setError(result.message);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const doSendTestPush = async () => {
    if (!signedIn || busy || offline) return;
    setBusyAction('testPush');
    setError(null);
    setNotice(null);
    try {
      const result = await sendTestPushNotification({
        title: 'Tes RemiScore',
        body: 'Notifikasi uji berhasil dikirim dari backend.',
        data: { url: '/(tabs)/saved' },
      });
      setNotice(
        `Notifikasi uji terkirim ke ${result.sent} perangkat${
          result.failed > 0 ? `, ${result.failed} gagal` : ''
        }.`,
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Gagal mengirim notifikasi uji. Coba lagi.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <View style={Common.screen}>
      <AppHeader title="Pengaturan" subtitle="Profil, keamanan & preferensi permainan" showBack />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <View style={Common.content}>
          {error ? <StatusBanner tone="error" text={error} style={styles.banner} /> : null}
          {notice ? <StatusBanner tone="success" text={notice} style={styles.banner} /> : null}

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
                  Nama yang sama tampil di Home dan Akun.
                </Text>
              </View>
            </View>
            <TextInput
              accessibilityLabel="Nama tampilan"
              accessibilityHint={`Maksimal ${MAX_DISPLAY_NAME_LENGTH} karakter`}
              value={nameDraft ?? displayName}
              onChangeText={(value) => {
                setNameDraft(value);
                setNameError(null);
              }}
              placeholder="Masukkan nama tampilan"
              placeholderTextColor={Colors.muted}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              returnKeyType="done"
              onSubmitEditing={saveDisplayName}
              style={styles.nameInput}
            />
            {nameError ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {nameError}
              </Text>
            ) : null}
            <AppButton
              label="Simpan Nama"
              disabled={(nameDraft ?? displayName).trim() === displayName}
              disabledReason="Nama sudah sama dengan yang tersimpan."
              onPress={saveDisplayName}
            />
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Permainan
            </Text>
            <Text style={styles.mutedText}>
              Target skor bawaan dipakai saat membuat permainan baru tanpa template.
            </Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Target skor bawaan"
              style={styles.presets}>
              {TARGET_PRESETS.map((preset) => {
                const active = defaultTargetScore === preset;
                return (
                  <Pressable
                    key={preset}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Target skor bawaan ${preset} poin`}
                    onPress={() => setDefaultTargetScore(preset)}
                    style={({ pressed }) => [
                      styles.preset,
                      active && styles.presetActive,
                      pressed && PressedStyle,
                    ]}>
                    <Text style={[styles.presetText, active && styles.presetTextActive]}>
                      {preset}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Keamanan
            </Text>
            <Text style={styles.mutedText}>
              {hasPin
                ? `PIN aktif di perangkat ini. Aplikasi meminta PIN saat dibuka kembali atau setelah ${AUTO_LOCK_MS / 60000} menit di latar belakang.`
                : 'PIN opsional. Tanpa PIN, aplikasi langsung terbuka saat dibuka kembali.'}
            </Text>
            {hasPin ? (
              <>
                <AppButton
                  label="Ubah PIN"
                  variant="ghost"
                  disabled={bioBusy}
                  disabledReason="Tunggu proses sebelumnya selesai."
                  onPress={() => router.push('/(auth)/setup')}
                />
                <AppButton
                  label="Hapus PIN"
                  variant="danger"
                  disabled={bioBusy}
                  disabledReason="Tunggu proses sebelumnya selesai."
                  onPress={() => setConfirmRemovePin(true)}
                />
              </>
            ) : (
              <AppButton
                label="Atur PIN"
                disabled={bioBusy}
                disabledReason="Tunggu proses sebelumnya selesai."
                onPress={() => router.push('/(auth)/setup')}
              />
            )}
            <View style={styles.bioRow}>
              <View style={styles.flex}>
                <Text style={styles.bioTitle}>Buka dengan biometrik</Text>
                <Text style={styles.hint}>
                  {!hasPin
                    ? 'Atur PIN dulu untuk mengaktifkan biometrik.'
                    : !biometricAvailable
                      ? 'Perangkat ini tidak mendukung biometrik.'
                      : 'Gunakan sidik jari atau wajah untuk membuka aplikasi.'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="Aktifkan biometrik"
                value={hasPin && biometricEnabled}
                disabled={!hasPin || !biometricAvailable || bioBusy}
                onValueChange={doToggleBio}
                trackColor={{ false: Colors.controlBorder, true: Colors.accent }}
                thumbColor={hasPin && biometricEnabled ? Colors.onAccent : Colors.muted}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Notifikasi
            </Text>
            <Text style={styles.mutedText}>
              {signedIn
                ? pushStatusText(pushStatus)
                : 'Masuk ke akun untuk mengaktifkan notifikasi pada perangkat ini.'}
            </Text>

            {lastNotification ? (
              <View style={styles.notificationPreview}>
                <Text style={styles.notificationTitle}>
                  {lastNotification.title || 'Notifikasi'}
                </Text>
                {lastNotification.body ? (
                  <Text style={styles.mutedText}>{lastNotification.body}</Text>
                ) : null}
                <Text style={styles.notificationMeta}>
                  {formatDate(lastNotification.receivedAt)}
                </Text>
              </View>
            ) : null}

            <AppButton
              label="Aktifkan Notifikasi"
              loading={busyAction === 'push'}
              loadingLabel="Mendaftarkan…"
              disabled={!signedIn || busy || offline}
              disabledReason={
                !signedIn
                  ? 'Masuk ke akun terlebih dahulu.'
                  : offline
                    ? 'Pendaftaran notifikasi butuh koneksi internet.'
                    : 'Tunggu proses sebelumnya selesai.'
              }
              onPress={doEnablePush}
            />
            <AppButton
              label="Kirim Notifikasi Uji"
              variant="ghost"
              loading={busyAction === 'testPush'}
              loadingLabel="Mengirim…"
              disabled={!signedIn || busy || offline || pushStatus.kind !== 'registered'}
              disabledReason={
                !signedIn
                  ? 'Masuk ke akun terlebih dahulu.'
                  : offline
                    ? 'Pengiriman notifikasi butuh koneksi internet.'
                    : pushStatus.kind !== 'registered'
                      ? 'Aktifkan notifikasi terlebih dahulu.'
                      : 'Tunggu proses sebelumnya selesai.'
              }
              onPress={doSendTestPush}
            />
            <View style={styles.bioRow}>
              <View style={styles.flex}>
                <Text style={styles.bioTitle}>Pengingat Malam Minggu</Text>
                <Text style={styles.hint}>
                  {weeklySupported
                    ? `Notif tiap Sabtu pukul ${weeklyTime} untuk nongkrong dan main kartu.`
                    : 'Pengingat lokal hanya tersedia di aplikasi mobile.'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="Aktifkan pengingat Malam Minggu"
                value={weeklyEnabled}
                disabled={!weeklySupported || weeklyBusy}
                onValueChange={doToggleWeekly}
                trackColor={{ false: Colors.controlBorder, true: Colors.accent }}
                thumbColor={weeklyEnabled ? Colors.onAccent : Colors.muted}
              />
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
      <ConfirmSheet
        visible={confirmRemovePin}
        title="Hapus PIN?"
        message="PIN dan biometrik akan dinonaktifkan di perangkat ini. Data permainan tetap tersimpan dan kamu bisa mengatur PIN lagi kapan saja."
        confirmLabel="Hapus"
        destructive
        onCancel={() => setConfirmRemovePin(false)}
        onConfirm={async () => {
          setConfirmRemovePin(false);
          await doRemovePin();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bioRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bioTitle: { color: Colors.ink, fontFamily: FontFamily.bodyMedium, fontSize: 14 },
  scroll: { paddingTop: 12, paddingHorizontal: 16, gap: 12 },
  card: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 16,
    gap: 12,
  },
  cardTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 16 },
  mutedText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13, lineHeight: 19 },
  hint: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, lineHeight: 18 },
  errorText: { color: Colors.danger, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
  banner: {},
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
  nameInput: {
    minHeight: MIN_TOUCH,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.controlBorder,
    borderRadius: Radius.md,
    color: Colors.ink,
    fontFamily: FontFamily.body,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  notificationPreview: {
    backgroundColor: Colors.base,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 10,
    gap: 4,
  },
  notificationTitle: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 13 },
  notificationMeta: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 11 },
  presets: { flexDirection: 'row', gap: 8 },
  preset: {
    flex: 1,
    minHeight: MIN_TOUCH,
    borderRadius: Radius.md,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.controlBorder,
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
