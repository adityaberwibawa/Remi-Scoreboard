import * as Notifications from 'expo-notifications';
import {
  getNotificationPermissionAsync,
  requestNotificationPermissionAsync,
} from '../permissions';
import { ensurePushNotificationChannelAsync } from '../setup';
import {
  WEEKLY_REMINDER_KIND,
  getWeeklyReminderEnabledAsync,
  setWeeklyReminderEnabledAsync,
} from '../weeklyReminder';

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
}));
jest.mock('../permissions', () => ({
  getNotificationPermissionAsync: jest.fn(),
  requestNotificationPermissionAsync: jest.fn(),
}));
jest.mock('../setup', () => ({
  PUSH_CHANNEL_ID: 'RemiScore-push',
  ensurePushNotificationChannelAsync: jest.fn(async () => undefined),
}));

const getAllScheduled = jest.mocked(Notifications.getAllScheduledNotificationsAsync);
const cancelScheduled = jest.mocked(Notifications.cancelScheduledNotificationAsync);
const scheduleNotification = jest.mocked(Notifications.scheduleNotificationAsync);
const getPermission = jest.mocked(getNotificationPermissionAsync);
const requestPermission = jest.mocked(requestNotificationPermissionAsync);
const ensureChannel = jest.mocked(ensurePushNotificationChannelAsync);

function schedulerRequest(identifier: string, kind?: string) {
  return {
    identifier,
    content: { data: kind ? { kind } : {} },
    trigger: {},
  } as unknown as Notifications.NotificationRequest;
}

beforeEach(() => {
  jest.clearAllMocks();
  getAllScheduled.mockResolvedValue([]);
  cancelScheduled.mockResolvedValue(undefined);
  scheduleNotification.mockResolvedValue('notif-id');
  getPermission.mockResolvedValue('granted');
  requestPermission.mockResolvedValue('granted');
  ensureChannel.mockResolvedValue(undefined);
});

describe('pengingat Malam Minggu', () => {
  it('membaca status aktif dari notifikasi terjadwal', async () => {
    getAllScheduled.mockResolvedValue([
      schedulerRequest('lain'),
      schedulerRequest('mingguan', WEEKLY_REMINDER_KIND),
    ]);
    await expect(getWeeklyReminderEnabledAsync()).resolves.toBe(true);

    getAllScheduled.mockResolvedValue([schedulerRequest('lain')]);
    await expect(getWeeklyReminderEnabledAsync()).resolves.toBe(false);
  });

  it('menjadwalkan pengingat Sabtu 19.00 saat diaktifkan', async () => {
    getAllScheduled.mockResolvedValue([
      schedulerRequest('reminder-lama', WEEKLY_REMINDER_KIND),
      schedulerRequest('lain'),
    ]);

    await setWeeklyReminderEnabledAsync(true);

    expect(cancelScheduled).toHaveBeenCalledTimes(1);
    expect(cancelScheduled).toHaveBeenCalledWith('reminder-lama');
    expect(ensureChannel).toHaveBeenCalledTimes(1);
    expect(scheduleNotification).toHaveBeenCalledTimes(1);
    const request = scheduleNotification.mock.calls[0][0];
    expect(request.trigger).toEqual({
      type: 'weekly',
      weekday: 7,
      hour: 19,
      minute: 0,
      channelId: 'RemiScore-push',
    });
    expect(request.content.data).toEqual({
      kind: WEEKLY_REMINDER_KIND,
      route: '/(tabs)',
    });
  });

  it('meminta izin bila belum diberikan sebelum menjadwalkan', async () => {
    getPermission.mockResolvedValue('undetermined');
    requestPermission.mockResolvedValue('granted');

    await setWeeklyReminderEnabledAsync(true);

    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(scheduleNotification).toHaveBeenCalledTimes(1);
  });

  it('menolak saat izin notifikasi ditolak tanpa menjadwalkan', async () => {
    getPermission.mockResolvedValue('denied');
    requestPermission.mockResolvedValue('denied');

    await expect(setWeeklyReminderEnabledAsync(true)).rejects.toThrow(
      'Izin notifikasi ditolak',
    );
    expect(scheduleNotification).not.toHaveBeenCalled();
  });

  it('membatalkan pengingat terjadwal saat dimatikan', async () => {
    getAllScheduled.mockResolvedValue([
      schedulerRequest('mingguan', WEEKLY_REMINDER_KIND),
      schedulerRequest('lain'),
    ]);

    await setWeeklyReminderEnabledAsync(false);

    expect(cancelScheduled).toHaveBeenCalledTimes(1);
    expect(cancelScheduled).toHaveBeenCalledWith('mingguan');
    expect(getPermission).not.toHaveBeenCalled();
    expect(scheduleNotification).not.toHaveBeenCalled();
  });
});
