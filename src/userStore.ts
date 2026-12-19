/**
 * Store profil & preferensi pengguna — satu sumber data untuk Home, Profil, dan
 * Pengaturan (Global State). Dipersist ke AsyncStorage sehingga pulih setelah
 * aplikasi ditutup (Persistence), dengan pola write-through: setiap perubahan
 * langsung disimpan.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { validateTargetScore } from './scoring';

export const DEFAULT_DISPLAY_NAME = 'Pemain';
export const DEFAULT_TARGET_SCORE = 500;
export const MAX_DISPLAY_NAME_LENGTH = 24;

/** Validasi nama tampilan. Mengembalikan pesan error, atau null bila valid. */
export function validateDisplayName(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Nama tampilan tidak boleh kosong.';
  if (trimmed.length > MAX_DISPLAY_NAME_LENGTH) {
    return `Nama maksimal ${MAX_DISPLAY_NAME_LENGTH} karakter.`;
  }
  return null;
}

interface UserPrefs {
  /** Nama yang tampil di Home, Profil, dan Pengaturan. */
  displayName: string;
  /** Target skor bawaan untuk permainan baru. */
  defaultTargetScore: number;
}

interface UserState extends UserPrefs {
  /** Simpan nama tampilan. Mengembalikan pesan error, atau null bila berhasil. */
  setDisplayName: (name: string) => string | null;
  /** Simpan target skor bawaan. Mengembalikan pesan error, atau null bila berhasil. */
  setDefaultTargetScore: (score: number) => string | null;
}

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      displayName: DEFAULT_DISPLAY_NAME,
      defaultTargetScore: DEFAULT_TARGET_SCORE,
      setDisplayName: (name) => {
        const error = validateDisplayName(name);
        if (error) return error;
        set({ displayName: name.trim() });
        return null;
      },
      setDefaultTargetScore: (score) => {
        const error = validateTargetScore(score);
        if (error) return error;
        set({ defaultTargetScore: score });
        return null;
      },
    }),
    {
      name: 'pentung-user-prefs',
      storage: createJSONStorage(() => AsyncStorage),
      // Hanya data yang dipersist; fungsi action tidak ikut diserialisasi.
      partialize: (state) => ({
        displayName: state.displayName,
        defaultTargetScore: state.defaultTargetScore,
      }),
    },
  ),
);
