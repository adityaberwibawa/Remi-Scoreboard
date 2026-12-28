import {
  appliedStatsEffect,
  deriveStatsEffect,
  normalizeStatsEffect,
  parseStatsEffectJson,
  reconcilePlayerStats,
} from '../sessionStats';
import type { GameSession, Player, Round, SessionStatsEffect } from '../types';

function makePlayer(id: string, gamesPlayed = 0, wins = 0): Player {
  return {
    id,
    name: `Pemain ${id}`,
    avatar: { type: 'initials', colorStyle: 'emerald' },
    suit: '♠',
    gamesPlayed,
    wins,
    isDealer: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeSession(overrides: Partial<GameSession> = {}): GameSession {
  return {
    id: 's1',
    title: 'Game #1',
    createdAt: '2026-01-01T00:00:00.000Z',
    status: 'ongoing',
    participants: [],
    rules: { targetScoreEnabled: false, targetScore: 0 },
    rounds: [],
    groups: [],
    ...overrides,
  };
}

describe('normalizeStatsEffect', () => {
  it('menyaring id duplikat, kosong, dan winner invalid', () => {
    expect(
      normalizeStatsEffect({
        playerIds: ['p1', 'p1', '', '  ', 42, 'p2'],
        winnerId: 'p1',
      }),
    ).toEqual({ playerIds: ['p1', 'p2'], winnerId: 'p1' });
    expect(normalizeStatsEffect({ playerIds: [], winnerId: '' })).toBeNull();
    expect(normalizeStatsEffect(null)).toBeNull();
    expect(normalizeStatsEffect({ playerIds: 'p1' })).toBeNull();
  });

  it('membaca JSON tersimpan dan menolak JSON rusak', () => {
    expect(parseStatsEffectJson('{"playerIds":["p1"],"winnerId":"p1"}')).toEqual({
      playerIds: ['p1'],
      winnerId: 'p1',
    });
    expect(parseStatsEffectJson('rusak')).toBeNull();
    expect(parseStatsEffectJson(null)).toBeNull();
  });
});

describe('deriveStatsEffect & appliedStatsEffect', () => {
  it('memakai ronde terakhir dan hanya mencatat winner bila ikut tercatat', () => {
    const rounds: Round[] = [
      { roundNumber: 2, groupNumber: 1, scores: { p1: 10, p2: 5 } },
      { roundNumber: 1, groupNumber: 1, scores: { p1: 99 } },
    ];
    expect(deriveStatsEffect(rounds, 'p1')).toEqual({
      playerIds: ['p1', 'p2'],
      winnerId: 'p1',
    });
    expect(deriveStatsEffect(rounds, 'p3')).toEqual({
      playerIds: ['p1', 'p2'],
      winnerId: undefined,
    });
    expect(deriveStatsEffect(rounds, undefined)).toBeNull();
  });

  it('memakai efek tersimpan dan fallback ronde untuk sesi selesai lama', () => {
    const stored: SessionStatsEffect = { playerIds: ['p1'], winnerId: 'p1' };
    expect(
      appliedStatsEffect(
        makeSession({
          status: 'completed',
          winnerPlayerId: 'p1',
          statsEffect: stored,
        }),
      ),
    ).toEqual(stored);
    expect(
      appliedStatsEffect(
        makeSession({
          status: 'completed',
          winnerPlayerId: 'p1',
          rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 40 } }],
        }),
      ),
    ).toEqual({ playerIds: ['p1'], winnerId: 'p1' });
    expect(
      appliedStatsEffect(makeSession({ status: 'ongoing', statsEffect: stored })),
    ).toBeNull();
  });
});

describe('reconcilePlayerStats', () => {
  it('menerapkan, mengganti pemenang, dan membalik efek tanpa menyentuh pemain lain', () => {
    const players = [makePlayer('p1', 2, 1), makePlayer('p2', 2, 0), makePlayer('p3', 9, 4)];
    const oldEffect = { playerIds: ['p1', 'p2'], winnerId: 'p1' };
    const newEffect = { playerIds: ['p1', 'p2'], winnerId: 'p2' };

    const switched = reconcilePlayerStats(players, oldEffect, newEffect);
    expect(switched.players).toEqual([
      makePlayer('p1', 2, 0),
      makePlayer('p2', 2, 1),
      makePlayer('p3', 9, 4),
    ]);
    expect(switched.changed).toHaveLength(2);

    const reverted = reconcilePlayerStats(switched.players, newEffect, null);
    expect(reverted.players).toEqual([
      makePlayer('p1', 1, 0),
      makePlayer('p2', 1, 0),
      makePlayer('p3', 9, 4),
    ]);
  });

  it('tidak membuat statistik negatif dan mengabaikan pemain yang tidak ada', () => {
    const players = [makePlayer('p1', 0, 0)];
    const result = reconcilePlayerStats(
      players,
      { playerIds: ['p1', 'hilang'], winnerId: 'hilang' },
      null,
    );
    expect(result.players).toEqual([makePlayer('p1', 0, 0)]);
    expect(result.changed).toEqual([]);
  });
});
