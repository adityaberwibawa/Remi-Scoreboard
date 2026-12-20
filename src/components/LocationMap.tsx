import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Colors, FontFamily, Radius } from '../theme';
import type { GeoPoint } from '../location/geo';
import {
  buildMapHtml,
  buildMapUpdateScript,
  parseMapMessage,
} from '../location/leafletMap';
import { AppButton } from './AppButton';

interface Props {
  current: GeoPoint | null;
  center: GeoPoint | null;
  radius: number;
  onSelectCenter?: (point: GeoPoint) => void;
}

interface NavigationRequest {
  url: string;
}

const LOAD_ERROR_MESSAGE = 'Peta gagal dimuat. Periksa koneksi internet, lalu coba lagi.';

export function LocationMap({ current, center, radius, onSelectCenter }: Props) {
  const webRef = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapKey, setMapKey] = useState(0);
  const [html] = useState(() => buildMapHtml({ current, center, radius }));

  const currentLat = current?.latitude ?? null;
  const currentLng = current?.longitude ?? null;
  const centerLat = center?.latitude ?? null;
  const centerLng = center?.longitude ?? null;

  const source = useMemo(() => ({ html }), [html]);
  const updateScript = useMemo(
    () =>
      buildMapUpdateScript({
        current:
          currentLat !== null && currentLng !== null
            ? { latitude: currentLat, longitude: currentLng }
            : null,
        center:
          centerLat !== null && centerLng !== null
            ? { latitude: centerLat, longitude: centerLng }
            : null,
        radius,
      }),
    [centerLat, centerLng, currentLat, currentLng, radius],
  );

  useEffect(() => {
    if (!ready) return;
    webRef.current?.injectJavaScript(updateScript);
  }, [ready, updateScript]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const message = parseMapMessage(event.nativeEvent.data);
      if (!message) return;

      if (message.type === 'ready') {
        setReady(true);
        setError(null);
      } else if (message.type === 'tiles-ok') {
        setError(null);
      } else if (message.type === 'tile-error') {
        setError('Peta dasar gagal dimuat. Periksa koneksi internet, lalu coba lagi.');
      } else if (message.type === 'error') {
        setReady(false);
        setError(LOAD_ERROR_MESSAGE);
      } else if (message.type === 'select') {
        onSelectCenter?.({ latitude: message.latitude, longitude: message.longitude });
      }
    },
    [onSelectCenter],
  );

  const reloadMap = useCallback(() => {
    setReady(false);
    setError(null);
    setMapKey((key) => key + 1);
  }, []);

  const handleLoadError = useCallback(() => {
    setReady(false);
    setError(LOAD_ERROR_MESSAGE);
  }, []);

  const handleShouldStartLoad = useCallback((request: NavigationRequest) => {
    if (request.url.startsWith('about:') || request.url.startsWith('data:')) return true;
    if (request.url.startsWith('https://')) {
      void Linking.openURL(request.url).catch(() => undefined);
    }
    return false;
  }, []);

  return (
    // Tipe WebView v14 memakai default P = undefined yang membuat props menjadi never tanpa argumen tipe.
    <View style={styles.wrap}>
      <WebView<object>
        key={mapKey}
        ref={webRef}
        source={source}
        originWhitelist={['*']}
        style={styles.map}
        containerStyle={styles.map}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        nestedScrollEnabled
        overScrollMode="never"
        bounces={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        setSupportMultipleWindows={false}
        applicationNameForUserAgent="RemiScore/1.0"
        onMessage={handleMessage}
        onError={handleLoadError}
        onHttpError={handleLoadError}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        accessibilityLabel="Peta lokasi saat ini dan area geofence"
      />
      {error ? (
        <View style={styles.overlay}>
          <Text accessibilityRole="header" style={styles.errorTitle}>
            Peta gagal dimuat
          </Text>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton label="Coba Lagi" variant="ghost" onPress={reloadMap} />
        </View>
      ) : !ready ? (
        <View pointerEvents="none" style={styles.overlay}>
          <ActivityIndicator color={Colors.accent} />
          <Text style={styles.loadingText}>Memuat peta…</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 260,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.raised,
  },
  map: { flex: 1, backgroundColor: Colors.raised },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
    backgroundColor: Colors.raised,
  },
  loadingText: {
    color: Colors.muted,
    fontFamily: FontFamily.body,
    fontSize: 13,
  },
  errorTitle: {
    color: Colors.ink,
    fontFamily: FontFamily.display,
    fontSize: 16,
    textAlign: 'center',
  },
  errorText: {
    color: Colors.muted,
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});
