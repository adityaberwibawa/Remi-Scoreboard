import { renderHook } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { usePushRegistration } from '../usePushRegistration';

const mockExpoGo = { value: true };
const mockSession = { configured: true, status: 'signedIn' as const };

jest.mock('expo', () => ({ isRunningInExpoGo: () => mockExpoGo.value }));

jest.mock('expo-notifications', () => ({
  addPushTokenListener: jest.fn(),
}));

jest.mock('../../auth/AuthContext', () => ({
  useAuthSession: () => mockSession,
}));

jest.mock('../registration', () => ({
  registerPushForCurrentUser: jest.fn(async () => ({ kind: 'idle' })),
}));

const addListener = jest.mocked(Notifications.addPushTokenListener);
const removeListener = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockExpoGo.value = true;
  addListener.mockReturnValue({
    remove: removeListener,
  } as unknown as ReturnType<typeof Notifications.addPushTokenListener>);
});

describe('usePushRegistration', () => {
  it('tidak mendaftarkan listener token di Expo Go Android', async () => {
    await renderHook(() => usePushRegistration());

    expect(addListener).not.toHaveBeenCalled();
  });

  it('mendaftarkan dan melepas listener token di development build', async () => {
    mockExpoGo.value = false;

    const { unmount } = await renderHook(() => usePushRegistration());

    expect(addListener).toHaveBeenCalledTimes(1);

    await unmount();

    expect(removeListener).toHaveBeenCalledTimes(1);
  });
});
