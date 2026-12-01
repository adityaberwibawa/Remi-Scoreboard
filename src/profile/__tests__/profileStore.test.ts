import AsyncStorage from '@react-native-async-storage/async-storage';
import { PROFILE_STORAGE_KEY } from '../model';
import { useProfileStore } from '../store';

const INITIAL_STATE = {
  hydrated: false,
  displayName: '',
  targetScoreEnabled: true,
  targetScore: 500,
  updatedAt: null,
  lastForegroundAt: null,
  saveError: null,
};

describe('useProfileStore', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useProfileStore.setState(INITIAL_STATE);
  });

  afterEach(async () => {
    await useProfileStore.getState().flush();
  });

  it('memuat profil dan preferensi tersimpan saat aplikasi dibuka', async () => {
    await AsyncStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        displayName: 'Bowo',
        targetScoreEnabled: false,
        targetScore: 1000,
        updatedAt: '2026-10-01T10:00:00.000Z',
      }),
    );

    await useProfileStore.getState().hydrate();

    const state = useProfileStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.displayName).toBe('Bowo');
    expect(state.targetScoreEnabled).toBe(false);
    expect(state.targetScore).toBe(1000);
    expect(state.updatedAt).toBe('2026-10-01T10:00:00.000Z');
  });

  it('kembali ke nilai default bila data tersimpan rusak', async () => {
    await AsyncStorage.setItem(PROFILE_STORAGE_KEY, '{bukan-json');

    await useProfileStore.getState().hydrate();

    const state = useProfileStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.displayName).toBe('');
    expect(state.targetScoreEnabled).toBe(true);
    expect(state.targetScore).toBe(500);
  });

  it('menjepit target skor di luar rentang yang valid', async () => {
    await AsyncStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({ displayName: 'Bowo', targetScoreEnabled: true, targetScore: 999999 }),
    );

    await useProfileStore.getState().hydrate();

    expect(useProfileStore.getState().targetScore).toBe(5000);
  });

  it('mempertahankan nama dan preferensi setelah restart', async () => {
    await useProfileStore.getState().hydrate();
    const store = useProfileStore.getState();
    store.setDisplayName('Bowo');
    store.setTargetScore(750);
    await useProfileStore.getState().flush();

    const raw = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
    const saved = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    expect(saved.displayName).toBe('Bowo');
    expect(saved.targetScore).toBe(750);
    expect(typeof saved.updatedAt).toBe('string');

    useProfileStore.setState(INITIAL_STATE);
    await useProfileStore.getState().hydrate();

    const restored = useProfileStore.getState();
    expect(restored.displayName).toBe('Bowo');
    expect(restored.targetScore).toBe(750);
  });

  it('membatasi panjang nama tampilan', () => {
    useProfileStore.getState().setDisplayName('Nama yang sengaja dibuat sangat panjang sekali');

    expect(useProfileStore.getState().displayName).toHaveLength(30);
  });
});
