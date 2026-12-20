import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  router,
  SplashScreen,
  Stack,
  useRootNavigationState,
  useSegments,
  type ErrorBoundaryProps,
} from 'expo-router';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { StatusBar } from 'expo-status-bar';
import { Colors, FontFamily, Radius } from '../theme';
import { useStore } from '../store';
import { useAuth } from '../auth/useAuth';
import { AuthProvider, useAuthSession } from '../auth/AuthContext';
import { AppButton } from '../components/AppButton';
import { NetworkBanner } from '../components/NetworkBanner';
import { StatusBanner } from '../components/StatusBanner';
import '../location/geofenceTask';
import { ensureGeofenceNotificationChannelAsync } from '../location/geofenceNotifications';
import { configureNotificationHandler } from '../notifications/setup';
import { useNotificationBridge } from '../notifications/useNotificationBridge';
import { usePushRegistration } from '../notifications/usePushRegistration';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Handler foreground dipasang sekali, sebelum root layout merender layar apa pun.
configureNotificationHandler();

/** Fallback level rute: menangkap error render agar aplikasi tidak menjadi layar putih. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.errorScreen}>
      <StatusBanner tone="error" text={error.message || 'Terjadi kesalahan tak terduga.'} />
      <AppButton label="Coba Lagi" onPress={retry} />
    </View>
  );
}

/** Format durasi absen untuk banner lifecycle. */
function formatAway(seconds: number): string {
  if (seconds < 60) return `${seconds} detik`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} menit`;
  return `${Math.round(minutes / 60)} jam`;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}

function RootNavigator() {
  const insets = useSafeAreaInsets();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_700Bold,
  });
  const [retryingLoad, setRetryingLoad] = useState(false);
  const ready = useStore((s) => s.ready);
  const hasLoadedOnce = useStore((s) => s.hasLoadedOnce);
  const loadError = useStore((s) => s.loadError);
  const loadAll = useStore((s) => s.loadAll);
  const segments = useSegments();
  const navReady = useRootNavigationState()?.key;
  const segKey = segments.join('/');
  const authInit = useAuth((s) => s.init);
  const authReady = useAuth((s) => s.initialized);
  const hasPin = useAuth((s) => s.hasPin);
  const locked = useAuth((s) => s.locked);
  const markBackground = useAuth((s) => s.markBackground);
  const checkAutoLock = useAuth((s) => s.checkAutoLock);
  const { configured, status: sessionStatus } = useAuthSession();
  const sessionLoading = configured && sessionStatus === 'loading';
  // Banner lifecycle: tampil saat kembali dari background, hilang otomatis.
  const [lifecycleNotice, setLifecycleNotice] = useState<string | null>(null);
  const backgroundedAtRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    loadAll().catch(() => undefined);
  }, [loadAll]);

  useEffect(() => {
    void ensureGeofenceNotificationChannelAsync();
  }, []);

  useEffect(() => {
    authInit().catch(() => undefined);
  }, [authInit]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        markBackground();
        backgroundedAtRef.current = Date.now();
      }
      if (state === 'active') {
        checkAutoLock();
        // Kembali dari background: segarkan data lokal agar UI tetap konsisten
        // dengan sumber kebenaran (SQLite) lalu umumkan lewat banner singkat.
        loadAll().catch(() => undefined);
        const awayAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        const awaySeconds = awayAt ? Math.max(1, Math.round((Date.now() - awayAt) / 1000)) : null;
        setLifecycleNotice(
          awaySeconds
            ? `Kembali setelah absen ${formatAway(awaySeconds)}. Data lokal disegarkan.`
            : 'Kembali ke aplikasi. Data lokal disegarkan.',
        );
        if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = setTimeout(() => setLifecycleNotice(null), 5000);
      }
    });
    return () => {
      sub.remove();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [markBackground, checkAutoLock, loadAll]);

  useEffect(() => {
    if (!authReady || !ready || !navReady || loadError || sessionLoading) return;
    const [group, screen] = segKey.split('/');

    // Lapis 1 — sesi Supabase: wajib masuk untuk seluruh aplikasi.
    // Dilewati bila env Supabase belum dikonfigurasi (mode lokal).
    if (configured) {
      if (sessionStatus === 'signedOut') {
        if (group !== '(public)') router.replace('/sign-in');
        return;
      }
      if (group === '(public)') {
        router.replace('/(tabs)');
        return;
      }
    }

    // Lapis 2 — kunci PIN perangkat, berlaku setelah sesi akun terverifikasi.
    if (!hasPin) {
      if (screen !== 'setup') router.replace('/(auth)/setup');
    } else if (locked) {
      if (screen !== 'unlock') router.replace('/(auth)/unlock');
    } else if (group === '(auth)') {
      router.replace('/(tabs)');
    }
  }, [
    authReady,
    ready,
    navReady,
    loadError,
    sessionLoading,
    configured,
    sessionStatus,
    hasPin,
    locked,
    segKey,
  ]);

  // Didaftarkan setelah guard agar redirect login/PIN menang lebih dulu,
  // lalu route dari notifikasi diterapkan setelah state benar-benar siap.
  usePushRegistration();
  useNotificationBridge({
    ready,
    loadError,
    authReady,
    navReady: Boolean(navReady),
    sessionLoading,
    configured,
    signedIn: sessionStatus === 'signedIn',
    hasPin,
    locked,
  });

  useEffect(() => {
    if ((fontsLoaded || fontError) && ready && authReady && !sessionLoading) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded, fontError, ready, authReady, sessionLoading]);

  if ((!fontsLoaded && !fontError) || !ready || !authReady || sessionLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          size="large"
          color={Colors.accent}
          accessibilityLabel="Memuat RemiScore"
        />
      </View>
    );
  }

  // Gagal membuka database: jangan tampilkan data kosong seolah semuanya hilang.
  if (loadError && !hasLoadedOnce) {
    return (
      <View style={styles.errorScreen}>
        <StatusBanner tone="error" text={loadError} />
        <Text style={styles.errorHint}>
          Data pemain dan sesi tetap tersimpan di perangkat. Muat ulang untuk mencoba lagi.
        </Text>
        <AppButton
          label="Coba Lagi"
          loading={retryingLoad}
          loadingLabel="Memuat…"
          onPress={() => {
            setRetryingLoad(true);
            void loadAll().finally(() => setRetryingLoad(false));
          }}
        />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <View style={styles.app}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.base },
            animation: 'fade',
          }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(public)" />
          <Stack.Screen
            name="create"
            options={{ presentation: 'card', gestureEnabled: true }}
          />
          <Stack.Screen
            name="game/[id]"
            options={{ presentation: 'card', gestureEnabled: true, animation: 'slide_from_right' }}
          />
        </Stack>
        {lifecycleNotice ? (
          <View pointerEvents="none" style={[styles.noticeWrap, { top: insets.top + 56 }]}>
            <View accessibilityRole="alert" style={styles.noticePill}>
              <MaterialIcons name="sync" size={14} color={Colors.accent} />
              <Text style={styles.noticeText}>{lifecycleNotice}</Text>
            </View>
          </View>
        ) : null}
        <NetworkBanner />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  noticeWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 30,
  },
  noticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: '100%',
  },
  noticeText: { color: Colors.accent, fontFamily: FontFamily.bodyMedium, fontSize: 12 },
  loading: {
    flex: 1,
    backgroundColor: Colors.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorScreen: {
    flex: 1,
    backgroundColor: Colors.base,
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  errorHint: {
    color: Colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});
