import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_BASE_URL } from '../../api/client';
import { apiErrorMessage } from '../../api/errors';
import { AccountApi } from '../../auth/accountApi';
import { getDisplayName, useAuthSession } from '../../auth/AuthContext';
import { AppButton } from '../../components/AppButton';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import { StatusBanner } from '../../components/StatusBanner';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import {
  registerPushForCurrentUser,
  sendTestPushNotification,
  unregisterPushForCurrentUser,
} from '../../notifications/registration';
import { useNotificationStore, type PushStatus } from '../../notifications/store';
import { MAX_PROFILE_NAME_LENGTH, profileNameOrFallback } from '../../profile/model';
import { useProfileStore } from '../../profile/store';
import { parseSnapshot } from '../../sync/snapshot';
import type { Snapshot } from '../../sync/snapshot';
import { Colors, Common, FontFamily, MIN_TOUCH, Radius, Soft } from '../../theme';
import { useStore } from '../../store';

type BusyAction = 'logout' | 'backup' | 'restore' | 'push' | 'testPush' | null;
type ConfirmAction = 'logout' | 'backup' | 'restore' | 'applyRestore' | null;

/** Instance API cadangan cloud; null bila build tidak punya URL backend yang valid. */
const ACCOUNT_API = (() => {
  if (!DEFAULT_BASE_URL) return null;
  try {
    return new AccountApi(DEFAULT_BASE_URL);
  } catch {
    return null;
  }
})();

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
      return 'Aktif — perangkat ini terdaftar untuk notifikasi.';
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

/** Tab Akun: profil sesi Supabase, keluar, serta cadangkan & pulihkan snapshot cloud. */
export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const network = useNetworkStatus();
  const offline = network === 'offline';
  const players = useStore((s) => s.players);
  const sessions = useStore((s) => s.sessions);
  const applySnapshot = useStore((s) => s.applySnapshot);
  const displayName = useProfileStore((s) => s.displayName);
  const setDisplayName = useProfileStore((s) => s.setDisplayName);
  const profileUpdatedAt = useProfileStore((s) => s.updatedAt);
  const profileSaveError = useProfileStore((s) => s.saveError);
  const flushProfile = useProfileStore((s) => s.flush);
  const { configured, status, user, signOut } = useAuthSession();
  const pushStatus = useNotificationStore((s) => s.pushStatus);
  const lastNotification = useNotificationStore((s) => s.lastNotification);
  const resetNotificationState = useNotificationStore((s) => s.resetNotificationState);

  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    snapshot: Snapshot;
    updatedAt: string | null;
  } | null>(null);

  const busy = busyAction !== null;
  const signedIn = configured && status === 'signedIn' && user !== null;

  const doLogout = async () => {
    setBusyAction('logout');
    setError(null);
    setNotice(null);
    try {
      // Lepas token perangkat sebelum sesi dicabut agar akun lama tidak
      // menerima notifikasi di perangkat bersama.
      if (pushStatus.kind === 'registered') {
        await unregisterPushForCurrentUser(pushStatus.deviceId);
      }
      await signOut();
      // Sesi berakhir → guard root mengalihkan ke layar masuk.
    } catch (e) {
      setError(apiErrorMessage(e, 'Gagal keluar. Coba lagi.'));
    } finally {
      setLastSynced(null);
      resetNotificationState();
      setBusyAction(null);
    }
  };

  const doEnablePush = async () => {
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
    if (offline) return;
    setBusyAction('testPush');
    setError(null);
    setNotice(null);
    try {
      const result = await sendTestPushNotification({
        title: 'Tes PentungScore',
        body: 'Notifikasi uji berhasil dikirim dari backend.',
        data: { url: '/(tabs)/saved' },
      });
      setNotice(
        `Notifikasi uji terkirim ke ${result.sent} perangkat${
          result.failed > 0 ? `, ${result.failed} gagal` : ''
        }.`,
      );
    } catch (e) {
      setError(apiErrorMessage(e, 'Gagal mengirim notifikasi uji. Coba lagi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const doBackup = async () => {
    if (!ACCOUNT_API || offline) return;
    setBusyAction('backup');
    setError(null);
    setNotice(null);
    try {
      const updatedAt = await ACCOUNT_API.pushSnapshot(players, sessions);
      setLastSynced(updatedAt);
      setNotice(`Cadangan tersimpan: ${players.length} pemain, ${sessions.length} sesi.`);
    } catch (e) {
      setError(apiErrorMessage(e, 'Gagal mencadangkan. Coba lagi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const applyRestore = async (snapshot: Snapshot, updatedAt: string | null) => {
    setBusyAction('restore');
    setError(null);
    setNotice(null);
    try {
      const storeError = await applySnapshot(snapshot.players, snapshot.sessions);
      if (storeError) {
        setError(storeError);
        return;
      }
      setLastSynced(updatedAt);
      setNotice(
        `Cadangan dipulihkan: ${snapshot.players.length} pemain, ${snapshot.sessions.length} sesi.`,
      );
    } finally {
      setBusyAction(null);
    }
  };

  const fetchRestore = async () => {
    if (!ACCOUNT_API || offline) return;
    setBusyAction('restore');
    setError(null);
    setNotice(null);
    try {
      const data = await ACCOUNT_API.pullSnapshot();
      const snapshot = parseSnapshot(data);
      if (snapshot.players.length === 0 && snapshot.sessions.length === 0) {
        setNotice('Belum ada cadangan di akun ini.');
        return;
      }
      setPendingRestore({ snapshot, updatedAt: data.updatedAt });
      setConfirm('applyRestore');
    } catch (e) {
      setError(apiErrorMessage(e, 'Gagal mengunduh cadangan. Coba lagi.'));
    } finally {
      setBusyAction(null);
    }
  };

  const confirmLogout = () => {
    if (busy) return;
    setConfirm('logout');
  };

  const confirmBackup = () => {
    if (!ACCOUNT_API || !signedIn || busy || offline) return;
    setConfirm('backup');
  };

  const confirmRestore = () => {
    if (!ACCOUNT_API || !signedIn || busy || offline) return;
    setConfirm('restore');
  };

  const closeConfirm = () => {
    setConfirm(null);
    if (confirm === 'applyRestore') setPendingRestore(null);
  };

  return (
    <View style={Common.screen}>
      <AppHeader title="Profil" subtitle="Profil pengguna & akun cloud" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled">
          <View style={Common.content}>
            {offline ? (
              <StatusBanner
                tone="offline"
                text="Kamu sedang offline. Data lokal tetap aman; keluar dan cadangan cloud butuh internet."
                style={styles.banner}
              />
            ) : null}
            {error ? <StatusBanner tone="error" text={error} style={styles.banner} /> : null}
            {notice ? <StatusBanner tone="success" text={notice} style={styles.banner} /> : null}

            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>
                Profil Pengguna
              </Text>
              <Text style={styles.mutedText}>
                Nama ini tampil di Home, Profil, dan Pengaturan.
              </Text>
              <View style={styles.profileEditRow}>
                <PlayerAvatar
                  name={profileNameOrFallback(displayName)}
                  avatar={{ type: 'initials', colorStyle: 'emerald' }}
                  size={44}
                />
                <TextInput
                  accessibilityLabel="Nama tampilan profil"
                  accessibilityHint="Nama ini juga tampil di Home dan Pengaturan"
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
                  style={[styles.input, styles.flex]}
                />
              </View>
              {profileSaveError ? (
                <Text accessibilityRole="alert" style={styles.fieldError}>
                  {profileSaveError}
                </Text>
              ) : (
                <Text style={styles.mutedText}>
                  {profileUpdatedAt
                    ? `Tersimpan otomatis ${formatDate(profileUpdatedAt)}.`
                    : 'Nama disimpan otomatis di perangkat.'}
                </Text>
              )}
              <AppButton
                label="Buka Pengaturan"
                variant="ghost"
                onPress={() => router.push('/settings')}
              />
            </View>

            {!configured ? (
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.cardTitle}>
                  Fitur akun cloud belum aktif
                </Text>
                <Text style={styles.mutedText}>
                  Build ini tidak memiliki konfigurasi Supabase. Atur
                  EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY saat membangun
                  aplikasi untuk mengaktifkan akun dan cadangan cloud.
                </Text>
              </View>
            ) : !signedIn ? (
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.cardTitle}>
                  Belum masuk
                </Text>
                <Text style={styles.mutedText}>
                  Masuk ke akun untuk mencadangkan dan memulihkan data pemain serta sesi.
                </Text>
                <AppButton
                  label="Ke Layar Masuk"
                  onPress={() => router.replace('/sign-in')}
                />
              </View>
            ) : (
              <>
                <View style={styles.card}>
                  <Text accessibilityRole="header" style={styles.cardTitle}>
                    Akun Cloud
                  </Text>
                  <View style={styles.profileRow}>
                    <View style={styles.profileIcon}>
                      <MaterialIcons name="person" size={26} color={Colors.accent} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.profileName}>{getDisplayName(user)}</Text>
                      <Text style={styles.profileEmail}>{user.email ?? ''}</Text>
                    </View>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>Masuk</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text accessibilityRole="header" style={styles.cardTitle}>
                    Notifikasi
                  </Text>
                  <Text style={styles.mutedText}>{pushStatusText(pushStatus)}</Text>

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
                    disabled={busy || offline}
                    disabledReason={
                      offline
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
                    disabled={busy || offline || pushStatus.kind !== 'registered'}
                    disabledReason={
                      offline
                        ? 'Pengiriman notifikasi butuh koneksi internet.'
                        : pushStatus.kind !== 'registered'
                          ? 'Aktifkan notifikasi terlebih dahulu.'
                          : 'Tunggu proses sebelumnya selesai.'
                    }
                    onPress={doSendTestPush}
                  />
                  {pushStatus.kind === 'denied' ? (
                    <AppButton
                      label="Buka Pengaturan"
                      variant="ghost"
                      onPress={() => {
                        void Linking.openSettings();
                      }}
                    />
                  ) : null}
                </View>

                <View style={styles.card}>
                  <Text accessibilityRole="header" style={styles.cardTitle}>
                    Cadangan Cloud
                  </Text>
                  <Text style={styles.mutedText}>
                    Data lokal: {players.length} pemain, {sessions.length} sesi.
                    {lastSynced ? ` Terakhir disinkronkan ${formatDate(lastSynced)}.` : ''}
                  </Text>
                  <AppButton
                    label="Cadangkan Sekarang"
                    loading={busyAction === 'backup'}
                    loadingLabel="Mencadangkan…"
                    disabled={busy || offline}
                    disabledReason={
                      offline ? 'Cadangan cloud butuh koneksi internet.' : 'Tunggu proses sebelumnya selesai.'
                    }
                    onPress={confirmBackup}
                  />
                  <AppButton
                    label="Pulihkan dari Cloud"
                    variant="ghost"
                    loading={busyAction === 'restore'}
                    loadingLabel="Memproses…"
                    disabled={busy || offline}
                    disabledReason={
                      offline ? 'Pemulihan cloud butuh koneksi internet.' : 'Tunggu proses sebelumnya selesai.'
                    }
                    onPress={confirmRestore}
                  />
                  <AppButton
                    label="Keluar dari Akun"
                    variant="danger"
                    loading={busyAction === 'logout'}
                    loadingLabel="Keluar…"
                    disabled={busy}
                    disabledReason="Tunggu proses sebelumnya selesai."
                    onPress={confirmLogout}
                  />
                </View>
              </>
            )}

            <View style={styles.infoCard}>
              <View style={styles.infoRow}>
                <MaterialIcons name="cloud-sync" size={18} color={Colors.accent} />
                <Text style={styles.infoText}>
                  Cadangan bersifat manual: tekan Cadangkan Sekarang kapan pun ingin menyimpan
                  salinan terbaru.
                </Text>
              </View>
              <View style={styles.infoRow}>
                <MaterialIcons name="photo" size={18} color={Colors.muted} />
                <Text style={styles.infoText}>
                  File foto avatar tidak ikut tersinkron. Setelah dipulihkan di perangkat lain,
                  avatar foto perlu dipilih ulang.
                </Text>
              </View>
              <View style={styles.infoRow}>
                <MaterialIcons name="lock" size={18} color={Colors.muted} />
                <Text style={styles.infoText}>
                  PIN aplikasi tetap tersimpan lokal di perangkat ini dan tidak dikirim ke server.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmSheet
        visible={confirm === 'logout'}
        title="Keluar dari akun?"
        message="Cadangan di cloud tetap tersimpan. Data di perangkat ini tidak dihapus."
        confirmLabel="Keluar"
        destructive
        onCancel={closeConfirm}
        onConfirm={async () => {
          setConfirm(null);
          await doLogout();
        }}
      />
      <ConfirmSheet
        visible={confirm === 'backup'}
        title="Cadangkan ke cloud?"
        message={`Cadangan berisi ${players.length} pemain dan ${sessions.length} sesi. Cadangan sebelumnya di akun ${user?.email ?? ''} akan diganti.`}
        confirmLabel="Cadangkan"
        onCancel={closeConfirm}
        onConfirm={async () => {
          setConfirm(null);
          await doBackup();
        }}
      />
      <ConfirmSheet
        visible={confirm === 'restore'}
        title="Pulihkan dari cloud?"
        message="Cadangan terakhir akun ini akan diunduh dulu. Data lokal baru diganti setelah kamu menyetujui."
        confirmLabel="Unduh"
        onCancel={closeConfirm}
        onConfirm={async () => {
          setConfirm(null);
          await fetchRestore();
        }}
      />
      <ConfirmSheet
        visible={confirm === 'applyRestore'}
        title="Ganti data lokal?"
        message={`Cadangan berisi ${pendingRestore?.snapshot.players.length ?? 0} pemain dan ${pendingRestore?.snapshot.sessions.length ?? 0} sesi. Data lokal saat ini akan diganti seluruhnya.`}
        confirmLabel="Pulihkan"
        destructive
        onCancel={closeConfirm}
        onConfirm={async () => {
          const pending = pendingRestore;
          setConfirm(null);
          setPendingRestore(null);
          if (pending) await applyRestore(pending.snapshot, pending.updatedAt);
        }}
      />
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
  banner: { marginBottom: 12 },
  profileEditRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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
  fieldError: { color: Colors.danger, fontFamily: FontFamily.bodyMedium, fontSize: 13 },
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
  profileEmail: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13 },
  badge: {
    backgroundColor: Soft.accentSoft,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { color: Colors.accent, fontFamily: FontFamily.bodySemi, fontSize: 11 },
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
