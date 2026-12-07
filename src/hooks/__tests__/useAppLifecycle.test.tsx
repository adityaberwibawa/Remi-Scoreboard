import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useAppLifecycle } from '../useAppLifecycle';

const mockLoadAll = jest.fn().mockResolvedValue(undefined);
const mockMarkBackground = jest.fn();
const mockCheckAutoLock = jest.fn();
const mockMarkActive = jest.fn();
let mockAutoLockEnabled = true;

jest.mock('../../store', () => ({
  useStore: (selector: (state: { loadAll: typeof mockLoadAll }) => unknown) =>
    selector({ loadAll: mockLoadAll }),
}));

jest.mock('../../auth/useAuth', () => ({
  useAuth: (
    selector: (state: {
      markBackground: typeof mockMarkBackground;
      checkAutoLock: typeof mockCheckAutoLock;
    }) => unknown,
  ) => selector({ markBackground: mockMarkBackground, checkAutoLock: mockCheckAutoLock }),
}));

jest.mock('../../preferences/store', () => ({
  usePreferences: (
    selector: (state: {
      markActive: typeof mockMarkActive;
      autoLockEnabled: boolean;
    }) => unknown,
  ) => selector({ markActive: mockMarkActive, autoLockEnabled: mockAutoLockEnabled }),
}));

const removeListener = jest.fn();
const addListener = jest.spyOn(AppState, 'addEventListener');

function emitAppState(state: AppStateStatus) {
  const handler = addListener.mock.calls[0]?.[1] as ((next: AppStateStatus) => void) | undefined;
  expect(handler).toBeDefined();
  return act(() => handler?.(state));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAutoLockEnabled = true;
  addListener.mockReturnValue({ remove: removeListener });
});

afterAll(() => {
  addListener.mockRestore();
});

describe('useAppLifecycle', () => {
  it('mendaftarkan satu listener dan melepasnya saat unmount', async () => {
    const { unmount } = await renderHook(() => useAppLifecycle());

    expect(addListener).toHaveBeenCalledTimes(1);
    expect(addListener).toHaveBeenCalledWith('change', expect.any(Function));

    await unmount();

    expect(removeListener).toHaveBeenCalledTimes(1);
  });

  it('saat foreground mencatat waktu aktif, cek auto-lock, dan memuat ulang data', async () => {
    await renderHook(() => useAppLifecycle());

    await emitAppState('active');

    expect(mockMarkActive).toHaveBeenCalledTimes(1);
    expect(mockMarkActive.mock.calls[0][0]).toEqual(expect.any(String));
    expect(mockCheckAutoLock).toHaveBeenCalledTimes(1);
    expect(mockLoadAll).toHaveBeenCalledTimes(1);
  });

  it('saat background menandai waktu background untuk auto-lock', async () => {
    await renderHook(() => useAppLifecycle());

    await emitAppState('background');

    expect(mockMarkBackground).toHaveBeenCalledTimes(1);
    expect(mockCheckAutoLock).not.toHaveBeenCalled();
    expect(mockLoadAll).not.toHaveBeenCalled();
  });

  it('tetap menyegarkan UI saat auto-lock dimatikan, tanpa menyentuh state auth', async () => {
    mockAutoLockEnabled = false;
    await renderHook(() => useAppLifecycle());

    await emitAppState('active');
    await emitAppState('background');

    expect(mockMarkActive).toHaveBeenCalledTimes(1);
    expect(mockLoadAll).toHaveBeenCalledTimes(1);
    expect(mockCheckAutoLock).not.toHaveBeenCalled();
    expect(mockMarkBackground).not.toHaveBeenCalled();
  });
});
