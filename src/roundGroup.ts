import { isValidCoordinate } from './location/geo';
import type { GameSession, Round, RoundGroup, RoundLocation } from './types';

export const MAX_LOCATION_LABEL_LENGTH = 120;

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function toPlayedAt(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString();
}

export function toRoundLocation(value: unknown): RoundLocation | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.label !== 'string') return null;
  const label = raw.label.trim().slice(0, MAX_LOCATION_LABEL_LENGTH);
  if (label.length === 0) return null;
  const latitude = raw.latitude;
  const longitude = raw.longitude;
  if (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    isValidCoordinate({ latitude, longitude })
  ) {
    return { label, latitude, longitude };
  }
  return { label };
}

export function formatPlayedAtId(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  const day = date.getDate();
  const month = MONTHS_ID[date.getMonth()];
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${date.getFullYear()}, ${hour}.${minute}`;
}

export function formatGroupMeta(group: Pick<RoundGroup, 'playedAt' | 'location'>): string {
  const parts = [formatPlayedAtId(group.playedAt), group.location?.label.trim() ?? ''].filter(
    Boolean,
  );
  return parts.length > 0 ? parts.join(' • ') : 'Atur waktu & lokasi';
}

export function nextGroupNumber(groups: Pick<RoundGroup, 'groupNumber'>[]): number {
  let max = 0;
  for (const group of groups) {
    if (group.groupNumber > max) max = group.groupNumber;
  }
  return max + 1;
}

export function groupRounds(
  rounds: Round[],
  groups: RoundGroup[],
): { group: RoundGroup; rounds: Round[] }[] {
  const byGroup = new Map<number, Round[]>();
  for (const round of rounds) {
    const list = byGroup.get(round.groupNumber);
    if (list) list.push(round);
    else byGroup.set(round.groupNumber, [round]);
  }
  return [...groups]
    .sort((a, b) => a.groupNumber - b.groupNumber)
    .flatMap((group) => {
      const grouped = byGroup.get(group.groupNumber);
      return grouped && grouped.length > 0 ? [{ group, rounds: grouped }] : [];
    });
}

export function formatUndoRoundMessage(session: Pick<GameSession, 'rounds' | 'groups'>): string {
  const last = session.rounds[session.rounds.length - 1];
  if (!last) return '';
  const sameGroup = session.rounds.filter((r) => r.groupNumber === last.groupNumber).length;
  if (sameGroup === 1) {
    return `Ronde ${last.roundNumber} (satu-satunya di Babak ${last.groupNumber}) beserta skornya akan dihapus, dan Babak ${last.groupNumber} ikut dihapus. Tindakan ini tidak bisa dibatalkan.`;
  }
  return `Ronde ${last.roundNumber} beserta semua skornya akan dihapus. Tindakan ini tidak bisa dibatalkan.`;
}
