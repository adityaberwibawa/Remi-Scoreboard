import { create } from 'zustand';
import {
  clampTargetScore,
  DEFAULT_PROFILE,
  MAX_PROFILE_NAME_LENGTH,
  type StoredProfile,
} from './model';
import { loadStoredProfile, saveStoredProfile } from './storage';

interface ProfileState {
  hydrated: boolean;
  displayName: string;
  targetScoreEnabled: boolean;
  targetScore: number;
  updatedAt: string | null;
  lastForegroundAt: string | null;
  saveError: string | null;
  hydrate: () => Promise<void>;
  setDisplayName: (name: string) => void;
  setTargetScoreEnabled: (enabled: boolean) => void;
  setTargetScore: (score: number) => void;
  markForeground: () => void;
  flush: () => Promise<void>;
}

const SAVE_DELAY_MS = 250;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saveChain: Promise<void> = Promise.resolve();

function buildPayload(updatedAt: string | null): StoredProfile {
  const state = useProfileStore.getState();
  return {
    displayName: state.displayName,
    targetScoreEnabled: state.targetScoreEnabled,
    targetScore: state.targetScore,
    updatedAt: updatedAt ?? new Date().toISOString(),
  };
}

function persist(updatedAt: string | null = null): Promise<void> {
  const payload = buildPayload(updatedAt);
  saveChain = saveChain
    .catch(() => undefined)
    .then(async () => {
      try {
        await saveStoredProfile(payload);
        useProfileStore.setState({ updatedAt: payload.updatedAt, saveError: null });
      } catch {
        useProfileStore.setState({ saveError: 'Gagal menyimpan profil. Coba lagi.' });
      }
    });
  return saveChain;
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persist();
  }, SAVE_DELAY_MS);
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  hydrated: false,
  displayName: DEFAULT_PROFILE.displayName,
  targetScoreEnabled: DEFAULT_PROFILE.targetScoreEnabled,
  targetScore: DEFAULT_PROFILE.targetScore,
  updatedAt: DEFAULT_PROFILE.updatedAt,
  lastForegroundAt: null,
  saveError: null,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const stored = await loadStoredProfile();
      const profile = stored ?? DEFAULT_PROFILE;
      set({
        hydrated: true,
        displayName: profile.displayName,
        targetScoreEnabled: profile.targetScoreEnabled,
        targetScore: profile.targetScore,
        updatedAt: profile.updatedAt,
        lastForegroundAt: new Date().toISOString(),
        saveError: null,
      });
    } catch {
      set({
        hydrated: true,
        displayName: DEFAULT_PROFILE.displayName,
        targetScoreEnabled: DEFAULT_PROFILE.targetScoreEnabled,
        targetScore: DEFAULT_PROFILE.targetScore,
        updatedAt: DEFAULT_PROFILE.updatedAt,
        lastForegroundAt: new Date().toISOString(),
        saveError: null,
      });
    }
  },

  setDisplayName: (name) => {
    set({ displayName: name.slice(0, MAX_PROFILE_NAME_LENGTH), saveError: null });
    scheduleSave();
  },

  setTargetScoreEnabled: (enabled) => {
    set({ targetScoreEnabled: enabled, saveError: null });
    scheduleSave();
  },

  setTargetScore: (score) => {
    if (!Number.isFinite(score)) return;
    set({ targetScore: clampTargetScore(score), saveError: null });
    scheduleSave();
  },

  markForeground: () => {
    set({ lastForegroundAt: new Date().toISOString() });
  },

  flush: async () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    await persist();
  },
}));
