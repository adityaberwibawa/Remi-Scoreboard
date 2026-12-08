import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_DISPLAY_NAME,
  DEFAULT_TARGET_SCORE,
  MAX_DISPLAY_NAME_LENGTH,
  useUserStore,
  validateDisplayName,
} from '../userStore';

describe('userStore (sumber data profil & preferensi)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useUserStore.setState({
      displayName: DEFAULT_DISPLAY_NAME,
      defaultTargetScore: DEFAULT_TARGET_SCORE,
    });
  });

  it('memiliki nilai awal bawaan', () => {
    expect(useUserStore.getState().displayName).toBe(DEFAULT_DISPLAY_NAME);
    expect(useUserStore.getState().defaultTargetScore).toBe(DEFAULT_TARGET_SCORE);
  });

  it('menyimpan nama tampilan yang valid dengan rapi', () => {
    const error = useUserStore.getState().setDisplayName('  Budi  ');
    expect(error).toBeNull();
    expect(useUserStore.getState().displayName).toBe('Budi');
  });

  it('menolak nama kosong dan nama yang terlalu panjang', () => {
    expect(useUserStore.getState().setDisplayName('   ')).not.toBeNull();
    expect(useUserStore.getState().displayName).toBe(DEFAULT_DISPLAY_NAME);

    const tooLong = 'x'.repeat(MAX_DISPLAY_NAME_LENGTH + 1);
    expect(useUserStore.getState().setDisplayName(tooLong)).not.toBeNull();
    expect(useUserStore.getState().displayName).toBe(DEFAULT_DISPLAY_NAME);
  });

  it('membuktikan satu sumber data: perubahan terbaca lewat selector', () => {
    useUserStore.getState().setDisplayName('Rina');
    const readFromHome = useUserStore.getState().displayName;
    const readFromSettings = useUserStore.getState().displayName;
    expect(readFromHome).toBe('Rina');
    expect(readFromSettings).toBe(readFromHome);
  });

  it('memvalidasi target skor dalam rentang yang diizinkan', () => {
    expect(useUserStore.getState().setDefaultTargetScore(250)).toBeNull();
    expect(useUserStore.getState().defaultTargetScore).toBe(250);

    expect(useUserStore.getState().setDefaultTargetScore(0)).not.toBeNull();
    expect(useUserStore.getState().setDefaultTargetScore(99_999)).not.toBeNull();
    expect(useUserStore.getState().defaultTargetScore).toBe(250);
  });

  it('mempersist perubahan ke AsyncStorage agar pulih setelah restart', async () => {
    useUserStore.getState().setDisplayName('Rina');
    useUserStore.getState().setDefaultTargetScore(1000);
    // flush microtask agar tulisan persist selesai dieksekusi
    await Promise.resolve();
    await Promise.resolve();

    const raw = await AsyncStorage.getItem('pentung-user-prefs');
    expect(raw).not.toBeNull();
    expect(raw).toContain('Rina');
    expect(raw).toContain('1000');
  });

  it('validateDisplayName mengembalikan null untuk nama valid', () => {
    expect(validateDisplayName('Pemain Dua')).toBeNull();
    expect(validateDisplayName('')).not.toBeNull();
    expect(validateDisplayName('   ')).not.toBeNull();
  });
});
