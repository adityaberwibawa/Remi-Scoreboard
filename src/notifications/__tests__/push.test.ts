import * as Notifications from 'expo-notifications';
import { requestPushRegistration, resetPushRegistrationCache } from '../push';

const mockDevice = { isDevice: true };
const mockExpoGo = { value: false };
const mockConstants: {
  expoConfig: { extra: { eas?: { projectId?: string } }; version?: string } | null;
  easConfig: { projectId?: string } | null;
} = {
  expoConfig: { extra: { eas: { projectId: 'project-1' } }, version: '1.0.0' },
  easConfig: { projectId: 'project-1' },
};

jest.mock('expo-device', () => ({
  __esModule: true,
  get isDevice() {
    return mockDevice.isDevice;
  },
}));
jest.mock('expo', () => ({ isRunningInExpoGo: () => mockExpoGo.value }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  get default() {
    return mockConstants;
  },
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));
jest.mock('../deviceId', () => ({
  getPushDeviceId: jest.fn(async () => 'device-12345678'),
}));
jest.mock('../setup', () => ({
  ensurePushNotificationChannelAsync: jest.fn(async () => undefined),
}));

const getPermissions = jest.mocked(Notifications.getPermissionsAsync);
const requestPermissions = jest.mocked(Notifications.requestPermissionsAsync);
const getExpoPushToken = jest.mocked(Notifications.getExpoPushTokenAsync);

function permission(
  overrides: Partial<Notifications.NotificationPermissionsStatus>,
): Notifications.NotificationPermissionsStatus {
  return {
    status: 'granted' as Notifications.NotificationPermissionsStatus['status'],
    granted: true,
    canAskAgain: true,
    expires: 'never',
    ...overrides,
  } as Notifications.NotificationPermissionsStatus;
}

function status(
  value: 'granted' | 'denied' | 'undetermined',
): Notifications.NotificationPermissionsStatus['status'] {
  return value as Notifications.NotificationPermissionsStatus['status'];
}

describe('requestPushRegistration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetPushRegistrationCache();
    mockDevice.isDevice = true;
    mockExpoGo.value = false;
    mockConstants.expoConfig = {
      extra: { eas: { projectId: 'project-1' } },
      version: '1.0.0',
    };
    mockConstants.easConfig = { projectId: 'project-1' };

    getPermissions.mockResolvedValue(permission({}));
    requestPermissions.mockResolvedValue(permission({}));
    getExpoPushToken.mockResolvedValue({
      type: 'expo',
      data: 'ExponentPushToken[test-token]',
    });
  });

  it('mengembalikan token dan deviceId saat izin granted', async () => {
    await expect(requestPushRegistration()).resolves.toEqual({
      status: 'registered',
      token: 'ExponentPushToken[test-token]',
      deviceId: 'device-12345678',
    });
    expect(getExpoPushToken).toHaveBeenCalledWith({ projectId: 'project-1' });
  });

  it('meminta izin bila status masih undetermined', async () => {
    getPermissions.mockResolvedValue(
      permission({ status: status('undetermined'), granted: false }),
    );
    requestPermissions.mockResolvedValue(permission({}));

    await expect(requestPushRegistration()).resolves.toMatchObject({
      status: 'registered',
    });
    expect(requestPermissions).toHaveBeenCalledTimes(1);
  });

  it('mengembalikan denied tanpa mengambil token', async () => {
    getPermissions.mockResolvedValue(
      permission({ status: status('denied'), granted: false, canAskAgain: false }),
    );
    requestPermissions.mockResolvedValue(
      permission({ status: status('denied'), granted: false, canAskAgain: false }),
    );

    await expect(requestPushRegistration()).resolves.toEqual({ status: 'denied' });
    expect(getExpoPushToken).not.toHaveBeenCalled();
  });

  it('fallback di emulator', async () => {
    mockDevice.isDevice = false;
    await expect(requestPushRegistration()).resolves.toEqual({
      status: 'unsupported',
      reason: 'emulator',
    });
  });

  it('fallback di Expo Go', async () => {
    mockExpoGo.value = true;
    await expect(requestPushRegistration()).resolves.toEqual({
      status: 'unsupported',
      reason: 'expo-go',
    });
    expect(getExpoPushToken).not.toHaveBeenCalled();
  });

  it('fallback bila projectId tidak ditemukan', async () => {
    mockConstants.expoConfig = { extra: {}, version: '1.0.0' };
    mockConstants.easConfig = null;

    await expect(requestPushRegistration()).resolves.toEqual({
      status: 'unsupported',
      reason: 'no-project-id',
    });
  });

  it('melaporkan error bila pengambilan token gagal', async () => {
    getExpoPushToken.mockRejectedValue(new Error('network down'));

    await expect(requestPushRegistration()).resolves.toEqual({
      status: 'error',
      message: 'network down',
    });
  });

  it('memakai cache kecuali force diminta', async () => {
    await requestPushRegistration();
    await requestPushRegistration();
    expect(getExpoPushToken).toHaveBeenCalledTimes(1);

    await requestPushRegistration({ force: true });
    expect(getExpoPushToken).toHaveBeenCalledTimes(2);
  });
});
