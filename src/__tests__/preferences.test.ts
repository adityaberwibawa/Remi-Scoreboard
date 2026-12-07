import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  cleanDisplayName,
  DEFAULT_DISPLAY_NAME,
  PREFERENCES_STORAGE_KEY,
  usePreferences,
  validateDisplayName,
} from '../preferences/store';

const DEFAULTS = {
  hydrated: true,
  displayName: DEFAULT_DISPLAY_NAME,
  showGreeting: true,
  autoLockEnabled: true,
  lastActiveAt: null,
};

beforeEach(async () => {
  await AsyncStorage.clear();
  usePreferences.setState(DEFAULTS);
});

describe('validateDisplayName', () => {
  it('menolak nama kosong, terlalu pendek, dan terlalu panjang', () => {
    expect(validateDisplayName('   ')).toContain('kosong');
    expect(validateDisplayName('A')).toContain('minimal');
    expect(validateDisplayName('x'.repeat(31))).toContain('maksimal');
  });

  it('menerima nama valid dan merapikan spasi berlebih', () => {
    expect(validateDisplayName('  Budi   Santoso ')).toBeNull();
    expect(cleanDisplayName('  Budi   Santoso ')).toBe('Budi Santoso');
  });
});

describe('usePreferences', () => {
  it('menyimpan nama tampilan yang sudah dirapikan', () => {
    const error = usePreferences.getState().setDisplayName('  Sari   Wijaya ');

    expect(error).toBeNull();
    expect(usePreferences.getState().displayName).toBe('Sari Wijaya');
  });

  it('menolak nama tidak valid tanpa mengubah state', () => {
    usePreferences.getState().setDisplayName('Budi');

    const error = usePreferences.getState().setDisplayName('A');

    expect(error).toContain('minimal');
    expect(usePreferences.getState().displayName).toBe('Budi');
  });

  it('menulis preferensi ke AsyncStorage tanpa ikut menyimpan flag hydrated', async () => {
    usePreferences.getState().setDisplayName('Budi');
    usePreferences.getState().setShowGreeting(false);
    usePreferences.getState().setAutoLockEnabled(false);
    usePreferences.getState().markActive('2026-12-01T08:00:00.000Z');

    // Persist menulis ke storage secara asinkron setelah state berubah.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const raw = await AsyncStorage.getItem(PREFERENCES_STORAGE_KEY);
    const saved = JSON.parse(raw ?? '{}');
    expect(saved.state).toMatchObject({
      displayName: 'Budi',
      showGreeting: false,
      autoLockEnabled: false,
      lastActiveAt: '2026-12-01T08:00:00.000Z',
    });
    expect(saved.state).not.toHaveProperty('hydrated');
  });

  it('memulihkan preferensi dari AsyncStorage saat rehydrate', async () => {
    await AsyncStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        state: {
          displayName: 'Sari',
          showGreeting: false,
          autoLockEnabled: false,
          lastActiveAt: '2026-11-30T10:15:00.000Z',
        },
        version: 1,
      }),
    );

    await usePreferences.persist.rehydrate();

    const state = usePreferences.getState();
    expect(state.displayName).toBe('Sari');
    expect(state.showGreeting).toBe(false);
    expect(state.autoLockEnabled).toBe(false);
    expect(state.lastActiveAt).toBe('2026-11-30T10:15:00.000Z');
    expect(state.hydrated).toBe(true);
  });

  it('mengabaikan nama rusak dari storage dan kembali ke default', async () => {
    await AsyncStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ state: { displayName: 'A' }, version: 1 }),
    );

    await usePreferences.persist.rehydrate();

    expect(usePreferences.getState().displayName).toBe(DEFAULT_DISPLAY_NAME);
  });

  it('mengembalikan semua preferensi ke nilai awal', () => {
    usePreferences.getState().setDisplayName('Budi');
    usePreferences.getState().setShowGreeting(false);
    usePreferences.getState().setAutoLockEnabled(false);
    usePreferences.getState().markActive('2026-12-01T08:00:00.000Z');

    usePreferences.getState().resetPreferences();

    const state = usePreferences.getState();
    expect(state.displayName).toBe(DEFAULT_DISPLAY_NAME);
    expect(state.showGreeting).toBe(true);
    expect(state.autoLockEnabled).toBe(true);
    expect(state.lastActiveAt).toBeNull();
  });
});
