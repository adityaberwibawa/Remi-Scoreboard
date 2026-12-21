/**
 * Pengingat lokal mingguan tiap Sabtu malam untuk nongkrong dan main kartu.
 * Tidak bergantung akun atau backend; status aktif dibaca dari notifikasi terjadwal OS.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  getNotificationPermissionAsync,
  requestNotificationPermissionAsync,
} from './permissions';
import { ensurePushNotificationChannelAsync, PUSH_CHANNEL_ID } from './setup';

export const WEEKLY_REMINDER_KIND = 'weekly-reminder';
/** 1 = Minggu, jadi 7 = Sabtu. */
export const WEEKLY_REMINDER_WEEKDAY = 7;
export const WEEKLY_REMINDER_HOUR = 19;
export const WEEKLY_REMINDER_MINUTE = 0;

export function isWeeklyReminderSupported(): boolean {
  return Platform.OS !== 'web';
}

function isWeeklyReminder(request: Notifications.NotificationRequest): boolean {
  return request.content.data?.kind === WEEKLY_REMINDER_KIND;
}

async function cancelWeeklyRemindersAsync(): Promise<void> {
  const requests = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    requests
      .filter(isWeeklyReminder)
      .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );
}

export async function getWeeklyReminderEnabledAsync(): Promise<boolean> {
  if (!isWeeklyReminderSupported()) return false;
  try {
    const requests = await Notifications.getAllScheduledNotificationsAsync();
    return requests.some(isWeeklyReminder);
  } catch {
    return false;
  }
}

export async function setWeeklyReminderEnabledAsync(enabled: boolean): Promise<void> {
  if (!isWeeklyReminderSupported()) {
    throw new Error('Pengingat lokal hanya tersedia di aplikasi mobile.');
  }
  await cancelWeeklyRemindersAsync();
  if (!enabled) return;

  await ensurePushNotificationChannelAsync();
  let permission = await getNotificationPermissionAsync();
  if (permission !== 'granted') {
    permission = await requestNotificationPermissionAsync();
  }
  if (permission === 'unavailable') {
    throw new Error('Notifikasi tidak tersedia di perangkat ini.');
  }
  if (permission !== 'granted') {
    throw new Error('Izin notifikasi ditolak. Aktifkan dari pengaturan perangkat.');
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Malam Minggu!',
      body: 'Waktunya nongkrong dan main kartu bareng teman. Buka RemiScore dan mulai sesi!',
      sound: 'default',
      data: { kind: WEEKLY_REMINDER_KIND, route: '/(tabs)' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: WEEKLY_REMINDER_WEEKDAY,
      hour: WEEKLY_REMINDER_HOUR,
      minute: WEEKLY_REMINDER_MINUTE,
      channelId: PUSH_CHANNEL_ID,
    },
  });
}
