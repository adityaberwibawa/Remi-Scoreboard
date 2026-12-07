import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useProfileStore } from '../store';
import { useProfileLifecycle } from '../useProfileLifecycle';

const INITIAL_STATE = {
  hydrated: true,
  displayName: '',
  targetScoreEnabled: true,
  targetScore: 500,
  updatedAt: null,
  lastForegroundAt: null,
  saveError: null,
};

describe('useProfileLifecycle', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useProfileStore.setState(INITIAL_STATE);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('merespons foreground/background dan melepas listener saat unmount', async () => {
    let listener!: (state: AppStateStatus) => void;
    const remove = jest.fn();

    const addListener = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      listener = handler;
      return { remove };
    });
    const flush = jest.spyOn(useProfileStore.getState(), 'flush').mockResolvedValue(undefined);

    const { unmount } = await renderHook(() => useProfileLifecycle());

    expect(addListener).toHaveBeenCalledWith('change', expect.any(Function));

    useProfileStore.setState({ lastForegroundAt: null });
    listener('active');
    expect(useProfileStore.getState().lastForegroundAt).not.toBeNull();

    listener('background');
    expect(flush).toHaveBeenCalledTimes(1);

    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
