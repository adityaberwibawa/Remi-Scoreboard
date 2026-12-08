import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Location from 'expo-location';
import {
  clearGeofenceEvents,
  clearGeofenceState,
  deleteGeofenceZone,
  fetchGeofenceEvents,
  readGeofenceZone,
  recordGeofenceTransition,
  saveGeofenceZone,
} from '../db';
import type { GeofenceEvent, GeofenceZone } from '../types';
import { geofenceSnapshot, type GeoPoint } from '../location/geo';
import { geofenceAreaSignature } from '../location/geofenceState';
import {
  applyGeofenceMonitoring,
  type GeofenceMonitoringResult,
} from '../location/geofenceTask';
import {
  getGeofenceNotificationPermissionAsync,
  notifyGeofenceTransition,
  requestGeofenceNotificationPermissionAsync,
  type GeofenceNotificationPermission,
} from '../location/geofenceNotifications';

export function useGeofence(current: GeoPoint | null) {
  const [zone, setZoneState] = useState<GeofenceZone | null>(null);
  const [events, setEvents] = useState<GeofenceEvent[]>([]);
  const [monitoring, setMonitoring] = useState<GeofenceMonitoringResult>({ mode: 'off' });
  const [notificationPermission, setNotificationPermission] =
    useState<GeofenceNotificationPermission>('undetermined');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lastInsideRef = useRef<boolean | null>(null);
  const lastZoneSignatureRef = useRef<string | null>(null);
  const zoneRef = useRef<GeofenceZone | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const checkNotificationPermission = useCallback(async () => {
    const result = await getGeofenceNotificationPermissionAsync();
    if (aliveRef.current) setNotificationPermission(result);
    return result;
  }, []);

  const syncMonitoring = useCallback(async (next: GeofenceZone | null) => {
    const result = await applyGeofenceMonitoring(next);
    if (aliveRef.current) setMonitoring(result);
    return result;
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [saved, latest] = await Promise.all([
        readGeofenceZone(),
        fetchGeofenceEvents(20),
      ]);
      if (!aliveRef.current) return;
      zoneRef.current = saved;
      setZoneState(saved);
      setEvents(latest);
      setError(null);
      if (!saved || !saved.enabled) {
        lastInsideRef.current = null;
        lastZoneSignatureRef.current = null;
        await clearGeofenceState().catch(() => undefined);
        if (!aliveRef.current) return;
      }
      await syncMonitoring(saved);
      void checkNotificationPermission();
    } catch {
      if (aliveRef.current) setError('Gagal memuat area geofence. Coba lagi.');
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [checkNotificationPermission, syncMonitoring]);

  const save = useCallback(
    async (next: GeofenceZone): Promise<boolean> => {
      setSaving(true);
      setError(null);
      setNotice(null);
      try {
        const previous = zoneRef.current;
        await saveGeofenceZone(next);
        if (!aliveRef.current) return false;

        const areaChanged =
          !previous ||
          geofenceAreaSignature(previous) !== geofenceAreaSignature(next);
        if (!next.enabled || areaChanged) {
          await clearGeofenceState();
          if (!aliveRef.current) return false;
        }

        zoneRef.current = next;
        setZoneState(next);
        lastInsideRef.current = null;
        lastZoneSignatureRef.current = geofenceAreaSignature(next);

        const result = await syncMonitoring(next);
        if (!aliveRef.current) return false;
        let notification = notificationPermission;
        if (next.enabled) {
          notification = await requestGeofenceNotificationPermissionAsync();
          if (!aliveRef.current) return false;
          setNotificationPermission(notification);
        }

        const notificationHint =
          next.enabled && notification !== 'granted'
            ? notification === 'unavailable'
              ? ' Notifikasi tidak tersedia di perangkat ini.'
              : ' Izin notifikasi belum diberikan; riwayat tetap tercatat.'
            : '';

        if (result.mode === 'background') {
          setNotice(`Area tersimpan dan dipantau di latar belakang.${notificationHint}`);
        } else if (result.mode === 'foreground') {
          setNotice(`Area tersimpan. Geofence dicek saat aplikasi terbuka.${notificationHint}`);
        } else {
          setNotice(`Area tersimpan. Geofence dalam keadaan nonaktif.${notificationHint}`);
        }
        return true;
      } catch {
        if (aliveRef.current) setError('Gagal menyimpan area geofence. Coba lagi.');
        return false;
      } finally {
        if (aliveRef.current) setSaving(false);
      }
    },
    [notificationPermission, syncMonitoring],
  );

  const remove = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await deleteGeofenceZone();
      if (!aliveRef.current) return false;
      zoneRef.current = null;
      setZoneState(null);
      setEvents([]);
      lastInsideRef.current = null;
      lastZoneSignatureRef.current = null;
      await syncMonitoring(null);
      if (!aliveRef.current) return false;
      setNotice('Area geofence dihapus.');
      return true;
    } catch {
      if (aliveRef.current) setError('Gagal menghapus area geofence. Coba lagi.');
      return false;
    } finally {
      if (aliveRef.current) setSaving(false);
    }
  }, [syncMonitoring]);

  const clearHistory = useCallback(async (): Promise<boolean> => {
    try {
      await clearGeofenceEvents();
      if (!aliveRef.current) return false;
      setEvents([]);
      setNotice('Riwayat geofence dibersihkan.');
      return true;
    } catch {
      if (aliveRef.current) setError('Gagal membersihkan riwayat geofence.');
      return false;
    }
  }, []);

  const requestBackground = useCallback(async (): Promise<GeofenceMonitoringResult> => {
    setError(null);
    setNotice(null);
    try {
      let foreground = await Location.getForegroundPermissionsAsync();
      if (!aliveRef.current) return { mode: 'off' };
      if (foreground.status !== 'granted') {
        foreground = await Location.requestForegroundPermissionsAsync();
        if (!aliveRef.current) return { mode: 'off' };
      }
      if (foreground.status !== 'granted') {
        setNotice('Izin lokasi dasar diperlukan sebelum mengaktifkan latar belakang.');
        return syncMonitoring(zoneRef.current);
      }
      const background = await Location.requestBackgroundPermissionsAsync();
      if (!aliveRef.current) return { mode: 'off' };
      const result = await syncMonitoring(zoneRef.current);
      if (!aliveRef.current) return result;
      if (background.status === 'granted' && result.mode === 'background') {
        setNotice('Pemantauan latar belakang aktif.');
      } else if (background.status !== 'granted') {
        setNotice('Izin latar belakang tidak diberikan. Geofence tetap dicek saat aplikasi terbuka.');
      } else if (result.reason === 'expo-go') {
        setNotice('Expo Go tidak mendukung geofencing latar belakang. Gunakan development build.');
      } else if (result.reason === 'unsupported') {
        setNotice('Perangkat ini tidak mendukung geofencing latar belakang.');
      } else {
        setNotice('Pemantauan latar belakang belum bisa diaktifkan. Geofence tetap dicek saat aplikasi terbuka.');
      }
      return result;
    } catch {
      if (aliveRef.current) setError('Gagal meminta izin lokasi latar belakang.');
      return { mode: 'foreground', reason: 'error' };
    }
  }, [syncMonitoring]);

  const requestNotifications = useCallback(async (): Promise<GeofenceNotificationPermission> => {
    setError(null);
    setNotice(null);
    const result = await requestGeofenceNotificationPermissionAsync();
    if (!aliveRef.current) return result;
    setNotificationPermission(result);
    if (result === 'granted') {
      setNotice('Notifikasi area bermain aktif.');
    } else if (result === 'denied') {
      setNotice('Izin notifikasi ditolak. Riwayat tetap tercatat.');
    } else if (result === 'unavailable') {
      setNotice('Notifikasi tidak tersedia di perangkat ini.');
    }
    return result;
  }, []);

  useEffect(() => {
    if (!zone || !zone.enabled || !current) {
      lastInsideRef.current = null;
      lastZoneSignatureRef.current = null;
      return;
    }

    const signature = geofenceAreaSignature(zone);
    if (lastZoneSignatureRef.current !== signature) {
      lastZoneSignatureRef.current = signature;
      lastInsideRef.current = null;
    }

    const snapshot = geofenceSnapshot(current, zone);
    if (!Number.isFinite(snapshot.distance)) return;
    if (lastInsideRef.current === snapshot.inside) return;
    lastInsideRef.current = snapshot.inside;

    const eventPoint = {
      latitude: current.latitude,
      longitude: current.longitude,
      occurredAt: new Date().toISOString(),
    };
    void recordGeofenceTransition({
      zoneSignature: signature,
      inside: snapshot.inside,
      ...eventPoint,
    })
      .then((inserted) => {
        if (!inserted || !aliveRef.current) return;
        void notifyGeofenceTransition(inserted, zone.name);
        return fetchGeofenceEvents(20).then((next) => {
          if (aliveRef.current) setEvents(next);
        });
      })
      .catch(() => {
        if (aliveRef.current) setError('Gagal mencatat event geofence.');
      });
  }, [current, zone]);

  const status = useMemo(() => {
    if (!zone || !current) return null;
    return geofenceSnapshot(current, zone);
  }, [current, zone]);

  return {
    zone,
    events,
    monitoring,
    notificationPermission,
    status,
    loading,
    saving,
    error,
    notice,
    reload,
    save,
    remove,
    clearHistory,
    requestBackground,
    requestNotifications,
    setError,
    setNotice,
  };
}
