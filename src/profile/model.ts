import { MAX_TARGET, MIN_TARGET } from '../scoring';
import type { Avatar } from '../types';

export const PROFILE_STORAGE_KEY = 'pentung.profile.v1';
export const PROFILE_AVATAR: Avatar = { type: 'initials', colorStyle: 'emerald' };
export const MAX_PROFILE_NAME_LENGTH = 30;
export const DEFAULT_DISPLAY_NAME = 'Pemain';
export const DEFAULT_TARGET_SCORE = 500;

export interface StoredProfile {
  displayName: string;
  targetScoreEnabled: boolean;
  targetScore: number;
  updatedAt: string | null;
}

export const DEFAULT_PROFILE: StoredProfile = {
  displayName: '',
  targetScoreEnabled: true,
  targetScore: DEFAULT_TARGET_SCORE,
  updatedAt: null,
};

export function clampTargetScore(value: number): number {
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.trunc(value)));
}

export function profileNameOrFallback(name: string): string {
  return name.trim() || DEFAULT_DISPLAY_NAME;
}

export function parseStoredProfile(raw: string | null): StoredProfile | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;

  const displayName =
    typeof record.displayName === 'string'
      ? record.displayName.slice(0, MAX_PROFILE_NAME_LENGTH)
      : DEFAULT_PROFILE.displayName;
  const targetScoreEnabled =
    typeof record.targetScoreEnabled === 'boolean'
      ? record.targetScoreEnabled
      : DEFAULT_PROFILE.targetScoreEnabled;
  const rawScore =
    typeof record.targetScore === 'number'
      ? record.targetScore
      : Number.parseInt(String(record.targetScore ?? ''), 10);
  const targetScore = Number.isFinite(rawScore)
    ? clampTargetScore(rawScore)
    : DEFAULT_PROFILE.targetScore;
  const updatedAt =
    typeof record.updatedAt === 'string' && record.updatedAt.length > 0
      ? record.updatedAt
      : null;

  return { displayName, targetScoreEnabled, targetScore, updatedAt };
}
