import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { GeofenceEvent } from '../types';
import {
  getNotificationPermissionAsync,
  requestNotificationPermissionAsync,
  type NotificationPermission,
} from '../notifications/permissions';

export const GEOFENCE_CHANNEL_ID = 'pentungscore-geofence';

export type GeofenceNotificationPermission = NotificationPermission;

/** Buat channel Android sebelum meminta izin POST_NOTIFICATIONS. */
export async function ensureGeofenceNotificationChannelAsync(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(GEOFENCE_CHANNEL_ID, {
      name: 'Area bermain',
      description: 'Pemberitahuan saat masuk atau keluar area bermain.',
      importance: 6 as Notifications.AndroidImportance,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#34D399',
      sound: 'default',
    });
  } catch {
    // Channel bisa gagal dibuat pada lingkungan tanpa modul native.
  }
}

export async function getGeofenceNotificationPermissionAsync(): Promise<GeofenceNotificationPermission> {
  return getNotificationPermissionAsync();
}

export async function requestGeofenceNotificationPermissionAsync(): Promise<GeofenceNotificationPermission> {
  if (Platform.OS === 'web') return 'unavailable';
  await ensureGeofenceNotificationChannelAsync();
  return requestNotificationPermissionAsync();
}

/** Kirim notifikasi lokal; kegagalan tidak boleh mengganggu pencatatan riwayat. */
export async function notifyGeofenceTransition(
  event: GeofenceEvent,
  zoneName: string,
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const permission = await getGeofenceNotificationPermissionAsync();
    if (permission !== 'granted') return;

    const areaName = zoneName.trim() || 'area bermain';
    const entered = event.type === 'enter';
    await Notifications.scheduleNotificationAsync({
      content: {
        title: entered ? 'Masuk area bermain' : 'Keluar area bermain',
        body: entered
          ? `Kamu masuk ke ${areaName}.`
          : `Kamu keluar dari ${areaName}.`,
        sound: 'default',
        data: {
          url: '/(tabs)/location',
          eventType: event.type,
          occurredAt: event.occurredAt,
        },
      },
      trigger: { channelId: GEOFENCE_CHANNEL_ID },
    });
  } catch {
    // Izin/modul notifikasi bisa tidak tersedia; riwayat tetap tersimpan.
  }
}
