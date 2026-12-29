import { buildDemoSeed, shouldSeedDemoData } from '../seed';
import { ranking, totals } from '../scoring';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

interface FakeDbOptions {
  getFirstAsync?: jest.Mock;
}

function makeFakeDb(options: FakeDbOptions = {}) {
  return {
    execAsync: jest.fn().mockResolvedValue(undefined),
    runAsync: jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 1 }),
    getAllAsync: jest.fn().mockResolvedValue([]),
    getFirstAsync: options.getFirstAsync ?? jest.fn().mockResolvedValue(null),
    withTransactionAsync: jest.fn(async (task: () => Promise<void>) => {
      await task();
    }),
  };
}

function loadDb(fakeDb: ReturnType<typeof makeFakeDb>) {
  const sqlite = jest.requireMock('expo-sqlite') as { openDatabaseAsync: jest.Mock };
  sqlite.openDatabaseAsync.mockResolvedValue(fakeDb);
  return jest.requireActual<typeof import('../db')>('../db');
}

describe('buildDemoSeed', () => {
  const seed = buildDemoSeed();

  it('menyediakan data awal yang cukup untuk semua modul utama', () => {
    expect(seed.players.length).toBeGreaterThanOrEqual(5);
    expect(seed.sessions.length).toBeGreaterThanOrEqual(5);
    expect(seed.events.length).toBeGreaterThanOrEqual(5);
    expect(seed.templates).toHaveLength(6);
    expect(new Set(seed.players.map((p) => p.name)).size).toBe(seed.players.length);
  });

  it('konsisten antara sesi, ronde, pemenang, dan statistik pemain', () => {
    const playerIds = new Set(seed.players.map((p) => p.id));
    const games = new Map<string, number>();
    const wins = new Map<string, number>();

    for (const session of seed.sessions) {
      expect(session.rounds.length).toBeGreaterThan(0);
      session.rounds.forEach((round, index) => expect(round.roundNumber).toBe(index + 1));
      const groupNumbers = new Set(session.groups.map((g) => g.groupNumber));
      for (const round of session.rounds) {
        expect(groupNumbers.has(round.groupNumber)).toBe(true);
        for (const id of Object.keys(round.scores)) expect(playerIds.has(id)).toBe(true);
      }
      for (const participant of session.participants) {
        expect(playerIds.has(participant.playerId)).toBe(true);
      }
      if (session.status !== 'completed') {
        expect(session.winnerPlayerId).toBeUndefined();
        continue;
      }
      expect(session.winnerPlayerId).toBeTruthy();
      expect(ranking(session)[0].playerId).toBe(session.winnerPlayerId);
      expect(session.statsEffect?.winnerId).toBe(session.winnerPlayerId);
      if (session.rules.targetScoreEnabled) {
        const maxTotal = Math.max(...Object.values(totals(session)));
        expect(maxTotal).toBeGreaterThanOrEqual(session.rules.targetScore);
      }
      for (const id of session.statsEffect?.playerIds ?? []) {
        games.set(id, (games.get(id) ?? 0) + 1);
      }
      if (session.winnerPlayerId) {
        wins.set(session.winnerPlayerId, (wins.get(session.winnerPlayerId) ?? 0) + 1);
      }
    }

    for (const player of seed.players) {
      expect(player.gamesPlayed).toBe(games.get(player.id) ?? 0);
      expect(player.wins).toBe(wins.get(player.id) ?? 0);
    }
  });

  it('hanya mengizinkan seed saat belum ditandai dan semua tabel kosong', () => {
    expect(shouldSeedDemoData({ seeded: false, players: 0, sessions: 0, zones: 0 })).toBe(true);
    expect(shouldSeedDemoData({ seeded: true, players: 0, sessions: 0, zones: 0 })).toBe(false);
    expect(shouldSeedDemoData({ seeded: false, players: 1, sessions: 0, zones: 0 })).toBe(false);
    expect(shouldSeedDemoData({ seeded: false, players: 0, sessions: 1, zones: 0 })).toBe(false);
    expect(shouldSeedDemoData({ seeded: false, players: 0, sessions: 0, zones: 1 })).toBe(false);
  });
});

describe('seedDemoDataIfNeeded', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('tidak menimpa data yang sudah ada dan hanya menulis marker', async () => {
    const getFirstAsync = jest.fn(async (sql: string) => {
      if (sql.includes('FROM app_meta')) return null;
      if (sql.includes('COUNT(*)')) return { players: 2, sessions: 1, zones: 1 };
      return null;
    });
    const fakeDb = makeFakeDb({ getFirstAsync });
    const dbModule = loadDb(fakeDb);

    await dbModule.seedDemoDataIfNeeded();

    const sqls = fakeDb.runAsync.mock.calls.map((call) => String(call[0]));
    expect(sqls.some((sql) => sql.includes('INSERT INTO players'))).toBe(false);
    expect(sqls.some((sql) => sql.includes('INSERT OR IGNORE INTO app_meta'))).toBe(true);
    expect(fakeDb.withTransactionAsync).not.toHaveBeenCalled();
  });

  it('melewati seed sepenuhnya bila marker sudah ada', async () => {
    const getFirstAsync = jest.fn(async (sql: string) => {
      if (sql.includes('FROM app_meta')) return { value: '2026-01-01T00:00:00.000Z' };
      if (sql.includes('COUNT(*)')) return { players: 0, sessions: 0, zones: 0 };
      return null;
    });
    const fakeDb = makeFakeDb({ getFirstAsync });
    const dbModule = loadDb(fakeDb);

    await dbModule.seedDemoDataIfNeeded();

    const sqls = fakeDb.runAsync.mock.calls.map((call) => String(call[0]));
    expect(sqls.some((sql) => sql.includes('INSERT INTO players'))).toBe(false);
    expect(sqls.some((sql) => sql.includes('INSERT OR IGNORE INTO app_meta'))).toBe(false);
    expect(fakeDb.withTransactionAsync).not.toHaveBeenCalled();
  });

  it('mengisi semua modul saat database kosong', async () => {
    const getFirstAsync = jest.fn(async (sql: string) => {
      if (sql.includes('COUNT(*)')) return { players: 0, sessions: 0, zones: 0 };
      return null;
    });
    const fakeDb = makeFakeDb({ getFirstAsync });
    const dbModule = loadDb(fakeDb);

    await dbModule.seedDemoDataIfNeeded();

    expect(fakeDb.withTransactionAsync).toHaveBeenCalledTimes(1);
    const sqls = fakeDb.runAsync.mock.calls.map((call) => String(call[0]));
    expect(sqls.some((sql) => sql.includes('INSERT INTO players'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('INSERT INTO sessions'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('INSERT INTO round_groups'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('INSERT INTO rounds'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('INSERT INTO geofence_zone'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('INSERT INTO geofence_events'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('INSERT INTO template_cache'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('INSERT INTO app_meta'))).toBe(true);
  });
});
