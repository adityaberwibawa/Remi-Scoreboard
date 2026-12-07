/**
 * Preferensi pengguna — satu sumber state (Zustand) yang dipakai Home, Profil,
 * dan Pengaturan. Nilai yang perlu bertahan disimpan ke AsyncStorage lewat
 * middleware `persist`, lalu dipulihkan saat aplikasi dibuka kembali.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const PREFERENCES_STORAGE_KEY = 'pentung.preferences.v1';
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 30;
export const DEFAULT_DISPLAY_NAME = 'Pemain';

/** Rapikan spasi berlebih tanpa mengubah huruf yang diketik pengguna. */
function collapseWhitespace(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/** Validasi nama tampilan; null berarti valid. */
export function validateDisplayName(raw: string): string | null {
  const name = collapseWhitespace(raw);
  if (!name) return 'Nama tampilan tidak boleh kosong.';
  if (name.length < DISPLAY_NAME_MIN) {
    return `Nama tampilan minimal ${DISPLAY_NAME_MIN} karakter.`;
  }
  if (name.length > DISPLAY_NAME_MAX) {
    return `Nama tampilan maksimal ${DISPLAY_NAME_MAX} karakter.`;
  }
  return null;
}

/** Bentuk akhir nama yang disimpan: tanpa spasi pinggir/berlebih. */
export function cleanDisplayName(raw: string): string {
  return collapseWhitespace(raw).slice(0, DISPLAY_NAME_MAX);
}

export interface PreferencesState {
  /** True setelah AsyncStorage selesai dibaca (berhasil maupun gagal). */
  hydrated: boolean;
  displayName: string;
  /** Tampilkan kartu sapaan tambahan di Home. */
  showGreeting: boolean;
  /** Kunci PIN otomatis saat aplikasi ditinggalkan (perilaku lama). */
  autoLockEnabled: boolean;
  /** Waktu ISO terakhir aplikasi kembali ke foreground. */
  lastActiveAt: string | null;
  setDisplayName: (raw: string) => string | null;
  setShowGreeting: (enabled: boolean) => void;
  setAutoLockEnabled: (enabled: boolean) => void;
  markActive: (at?: string) => void;
  resetPreferences: () => void;
  setHydrated: (hydrated: boolean) => void;
}

export const DEFAULT_PREFERENCES = {
  displayName: DEFAULT_DISPLAY_NAME,
  showGreeting: true,
  autoLockEnabled: true,
  lastActiveAt: null,
} as const;

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      hydrated: false,
      ...DEFAULT_PREFERENCES,

      setDisplayName: (raw) => {
        const error = validateDisplayName(raw);
        if (error) return error;
        set({ displayName: cleanDisplayName(raw) });
        return null;
      },

      setShowGreeting: (showGreeting) => set({ showGreeting }),

      setAutoLockEnabled: (autoLockEnabled) => set({ autoLockEnabled }),

      markActive: (at) => set({ lastActiveAt: at ?? new Date().toISOString() }),

      resetPreferences: () => set({ ...DEFAULT_PREFERENCES }),

      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: PREFERENCES_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      // `hydrated` sengaja tidak disimpan: nilainya hanya berlaku per sesi.
      partialize: (state) => ({
        displayName: state.displayName,
        showGreeting: state.showGreeting,
        autoLockEnabled: state.autoLockEnabled,
        lastActiveAt: state.lastActiveAt,
      }),
      // Jangan percaya isi storage: validasi ulang sebelum dipakai UI.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PreferencesState>;
        const savedName =
          typeof saved.displayName === 'string' && !validateDisplayName(saved.displayName)
            ? cleanDisplayName(saved.displayName)
            : current.displayName;
        return {
          ...current,
          displayName: savedName,
          showGreeting:
            typeof saved.showGreeting === 'boolean' ? saved.showGreeting : current.showGreeting,
          autoLockEnabled:
            typeof saved.autoLockEnabled === 'boolean'
              ? saved.autoLockEnabled
              : current.autoLockEnabled,
          lastActiveAt:
            typeof saved.lastActiveAt === 'string' ? saved.lastActiveAt : current.lastActiveAt,
        };
      },
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          // Storage rusak tidak boleh menahan splash selamanya; pakai default.
          usePreferences.setState({ hydrated: true });
          return;
        }
        state?.setHydrated(true);
      },
    },
  ),
);
