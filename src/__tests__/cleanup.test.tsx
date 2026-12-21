/**
 * Regresi kebocoran memori saat unmount.
 *
 * Memastikan listener, timer, dan pembaruan state setelah await dibersihkan
 * ketika layar/hook dilepas, sehingga navigasi berulang tidak menumpuk timer
 * atau memori.
 */
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import {
  fetchGeofenceEvents,
  readGeofenceZone,
  recordGeofenceTransition,
} from '../db';
import { useGeofence } from '../hooks/useGeofence';
import { useLockoutCountdown } from '../hooks/useLockoutCountdown';
import { useReverseGeocode } from '../hooks/useReverseGeocode';
import { useNotificationBridge } from '../notifications/useNotificationBridge';
import { useNotificationStore } from '../notifications/store';
import type { GeofenceEvent, GeofenceZone } from '../types';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
  },
}));

jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'default',
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
}));

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
}));

jest.mock('../location/reverseGeocode', () => ({
  reverseGeocodeAddress: jest.fn(async () => 'Jl. Uji No. 1'),
}));

jest.mock('../db', () => ({
  clearGeofenceEvents: jest.fn(),
  clearGeofenceState: jest.fn(async () => undefined),
  deleteGeofenceZone: jest.fn(),
  fetchGeofenceEvents: jest.fn(async () => []),
  readGeofenceZone: jest.fn(async () => null),
  recordGeofenceTransition: jest.fn(async () => null),
  saveGeofenceZone: jest.fn(),
}));

jest.mock('../location/geofenceTask', () => ({
  applyGeofenceMonitoring: jest.fn(async () => ({ mode: 'off' })),
}));

jest.mock('../location/geofenceNotifications', () => ({
  getGeofenceNotificationPermissionAsync: jest.fn(async () => 'undetermined'),
  notifyGeofenceTransition: jest.fn(async () => undefined),
  requestGeofenceNotificationPermissionAsync: jest.fn(async () => 'granted'),
}));

describe('useReverseGeocode', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('membersihkan timer debounce saat unmount', async () => {
    const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout');
    const clearTimeoutSpy = jest.spyOn(globalThis, 'clearTimeout');
    const point = { latitude: -6.2, longitude: 106.8 };

    const { unmount } = await renderHook(() => useReverseGeocode(point));

    // Timer debounce 0 ms milik hook harus dibuat, lalu dibersihkan saat unmount.
    const timerIndex = setTimeoutSpy.mock.calls.findIndex(([, delay]) => delay === 0);
    expect(timerIndex).toBeGreaterThanOrEqual(0);
    const timerId = setTimeoutSpy.mock.results[timerIndex].value;

    await unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledWith(timerId);
  });
});

describe('useNotificationBridge', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    useNotificationStore.setState({ pendingRoute: null, lastNotification: null });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('membersihkan listener dan timer navigasi saat unmount', async () => {
    const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout');
    const clearTimeoutSpy = jest.spyOn(globalThis, 'clearTimeout');
    useNotificationStore.setState({ pendingRoute: '/create' });

    const options = {
      ready: true,
      loadError: null,
      authReady: true,
      navReady: true,
      hasPin: false,
      locked: false,
    };
    const { unmount } = await renderHook(() => useNotificationBridge(options));

    expect(router.push).toHaveBeenCalledWith('/create');
    const timerIndex = setTimeoutSpy.mock.calls.findIndex(([, delay]) => delay === 500);
    expect(timerIndex).toBeGreaterThanOrEqual(0);
    const timerId = setTimeoutSpy.mock.results[timerIndex].value;

    await unmount();

    expect(clearTimeoutSpy).toHaveBeenCalledWith(timerId);
    const received = jest.mocked(Notifications.addNotificationReceivedListener).mock
      .results[0]?.value as unknown as { remove: jest.Mock };
    const response = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock
      .results[0]?.value as unknown as { remove: jest.Mock };
    expect(received.remove).toHaveBeenCalledTimes(1);
    expect(response.remove).toHaveBeenCalledTimes(1);
  });

  it('menahan target notifikasi saat PIN terkunci lalu meneruskannya setelah terbuka', async () => {
    useNotificationStore.setState({ pendingRoute: '/game/abc' });
    const base = {
      ready: true,
      loadError: null,
      authReady: true,
      navReady: true,
      hasPin: true,
      locked: true,
    };
    const { rerender } = await renderHook(
      (props: typeof base) => useNotificationBridge(props),
      { initialProps: base },
    );

    expect(router.push).not.toHaveBeenCalled();

    await rerender({ ...base, locked: false });

    expect(router.push).toHaveBeenCalledWith('/game/abc');
  });
});

describe('useGeofence', () => {
  const zone: GeofenceZone = {
    name: 'Area Uji',
    latitude: -6.2,
    longitude: 106.8,
    radius: 250,
    enabled: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const point = { latitude: -6.2, longitude: 106.8 };

  beforeEach(() => {
    jest.mocked(readGeofenceZone).mockResolvedValue(zone);
    jest.mocked(fetchGeofenceEvents).mockResolvedValue([]);
    jest.mocked(recordGeofenceTransition).mockResolvedValue(null);
  });

  it('tidak memuat ulang riwayat setelah unmount', async () => {
    let resolveTransition: ((event: GeofenceEvent | null) => void) | null = null;
    jest.mocked(recordGeofenceTransition).mockImplementation(
      () =>
        new Promise<GeofenceEvent | null>((resolve) => {
          resolveTransition = resolve;
        }),
    );

    const { result, unmount } = await renderHook(() => useGeofence(point));
    await act(async () => {
      await result.current.reload();
    });
    await waitFor(() => expect(recordGeofenceTransition).toHaveBeenCalledTimes(1));

    jest.mocked(fetchGeofenceEvents).mockClear();
    await unmount();

    await act(async () => {
      resolveTransition?.({
        id: 1,
        type: 'enter',
        latitude: point.latitude,
        longitude: point.longitude,
        occurredAt: '2026-01-01T00:00:01.000Z',
      });
      await Promise.resolve();
    });

    expect(fetchGeofenceEvents).not.toHaveBeenCalled();
  });
});

describe('useLockoutCountdown', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('menghentikan interval setelah masa kunci habis', async () => {
    let now = 1_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
    const clearIntervalSpy = jest.spyOn(globalThis, 'clearInterval');

    const { result, unmount } = await renderHook(() => useLockoutCountdown(1_600, 1_000));
    const intervalId = setIntervalSpy.mock.results[0]?.value;
    expect(intervalId).toBeDefined();
    expect(result.current).toBe(600);

    await act(async () => {
      now = 2_000;
      jest.advanceTimersByTime(500);
    });

    expect(result.current).toBe(0);
    expect(clearIntervalSpy).toHaveBeenCalledWith(intervalId);

    await unmount();
  });
});
