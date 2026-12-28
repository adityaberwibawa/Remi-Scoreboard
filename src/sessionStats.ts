import type { GameSession, Player, Round, SessionStatsEffect } from './types';

type StatsEffectCarrier = Pick<
  GameSession,
  'status' | 'rounds' | 'winnerPlayerId' | 'statsEffect'
>;

export function normalizeStatsEffect(value: unknown): SessionStatsEffect | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.playerIds)) return null;
  const playerIds: string[] = [];
  const seen = new Set<string>();
  for (const id of raw.playerIds) {
    if (typeof id !== 'string' || id.trim().length === 0 || seen.has(id)) continue;
    seen.add(id);
    playerIds.push(id);
  }
  const winnerId =
    typeof raw.winnerId === 'string' && raw.winnerId.trim().length > 0
      ? raw.winnerId
      : undefined;
  if (playerIds.length === 0 && !winnerId) return null;
  return winnerId ? { playerIds, winnerId } : { playerIds };
}

export function parseStatsEffectJson(raw: string | null | undefined): SessionStatsEffect | null {
  if (!raw) return null;
  try {
    return normalizeStatsEffect(JSON.parse(raw));
  } catch {
    return null;
  }
}

function finalRoundOf(rounds: Round[]): Round | null {
  let last: Round | null = null;
  for (const round of rounds) {
    if (!last || round.roundNumber > last.roundNumber) last = round;
  }
  return last;
}

/** Efek statistik yang diterapkan saat sesi selesai pada ronde terakhirnya. */
export function deriveStatsEffect(
  rounds: Round[],
  winnerPlayerId?: string,
): SessionStatsEffect | null {
  if (!winnerPlayerId) return null;
  const last = finalRoundOf(rounds);
  if (!last) return null;
  const playerIds = Object.keys(last.scores);
  if (playerIds.length === 0) return null;
  return {
    playerIds,
    winnerId: playerIds.includes(winnerPlayerId) ? winnerPlayerId : undefined,
  };
}

/** Efek statistik yang sedang melekat pada sesi (termasuk fallback sesi lama). */
export function appliedStatsEffect(session: StatsEffectCarrier): SessionStatsEffect | null {
  if (session.status !== 'completed') return null;
  return (
    normalizeStatsEffect(session.statsEffect) ??
    deriveStatsEffect(session.rounds, session.winnerPlayerId)
  );
}

/** Sesuaikan gamesPlayed/wins pemain dengan selisih efek lama dan efek baru. */
export function reconcilePlayerStats(
  players: Player[],
  oldEffect: SessionStatsEffect | null,
  newEffect: SessionStatsEffect | null,
): { players: Player[]; changed: Player[] } {
  const oldPlayers = new Set(oldEffect?.playerIds ?? []);
  const newPlayers = new Set(newEffect?.playerIds ?? []);
  const affected = new Set<string>([...oldPlayers, ...newPlayers]);
  if (oldEffect?.winnerId) affected.add(oldEffect.winnerId);
  if (newEffect?.winnerId) affected.add(newEffect.winnerId);

  const changed: Player[] = [];
  const updated = players.map((player) => {
    if (!affected.has(player.id)) return player;
    const gamesDelta =
      (newPlayers.has(player.id) ? 1 : 0) - (oldPlayers.has(player.id) ? 1 : 0);
    const winsDelta =
      (newEffect?.winnerId === player.id ? 1 : 0) -
      (oldEffect?.winnerId === player.id ? 1 : 0);
    if (gamesDelta === 0 && winsDelta === 0) return player;
    const next: Player = {
      ...player,
      gamesPlayed: Math.max(0, player.gamesPlayed + gamesDelta),
      wins: Math.max(0, player.wins + winsDelta),
    };
    if (next.gamesPlayed === player.gamesPlayed && next.wins === player.wins) return player;
    changed.push(next);
    return next;
  });

  return { players: changed.length > 0 ? updated : players, changed };
}
