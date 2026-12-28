import type { GameSession, Player } from '../types';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

interface FakeDbOptions {
  execAsync?: jest.Mock;
  runAsync?: jest.Mock;
  getAllAsync?: jest.Mock;
  getFirstAsync?: jest.Mock;
}

function makeFakeDb(options: FakeDbOptions = {}) {
  return {
    execAsync: options.execAsync ?? jest.fn().mockResolvedValue(undefined),
    runAsync:
      options.runAsync ?? jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 1 }),
    getAllAsync: options.getAllAsync ?? jest.fn().mockResolvedValue([]),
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

describe('db babak', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('memigrasikan kolom group_number dan membaca metadata babak', async () => {
    const sessionRow = {
      id: 's1',
      title: 'Remi Malam',
      created_at: '2026-12-28T10:00:00.000Z',
      status: 'completed',
      target_enabled: 0,
      target_score: 500,
      winner_id: 'p1',
      stats_effect_json: '{"playerIds":["p1"],"winnerId":"p1"}',
    };
    const getAllAsync = jest.fn(async (sql: string) => {
      if (sql.includes('PRAGMA table_info(rounds)')) {
        return [{ name: 'round_number' }, { name: 'scores_json' }];
      }
      if (sql.includes('PRAGMA table_info(sessions)')) return [{ name: 'winner_id' }];
      if (sql.includes('FROM sessions')) return [sessionRow];
      if (sql.includes('FROM participants')) return [];
      if (sql.includes('FROM rounds')) {
        return [{ round_number: 1, scores_json: '{"p1":40}', group_number: 2 }];
      }
      if (sql.includes('FROM round_groups')) {
        return [
          {
            group_number: 2,
            played_at: '2026-12-28T12:30:00.000Z',
            location_label: 'Rumah Andi',
            location_latitude: -7.9,
            location_longitude: 112.6,
          },
        ];
      }
      return [];
    });
    const execAsync = jest.fn().mockResolvedValue(undefined);
    const fakeDb = makeFakeDb({ getAllAsync, execAsync });
    const dbModule = loadDb(fakeDb);

    await dbModule.getDb();
    const sessions = await dbModule.fetchSessions();

    const executed = execAsync.mock.calls.map((call) => String(call[0]));
    expect(
      executed.some((sql) => sql.includes('ALTER TABLE rounds ADD COLUMN group_number')),
    ).toBe(true);
    expect(
      executed.some((sql) => sql.includes('ALTER TABLE sessions ADD COLUMN stats_effect_json')),
    ).toBe(true);
    expect(executed.some((sql) => sql.includes('INSERT OR IGNORE INTO round_groups'))).toBe(true);
    expect(sessions[0].rounds[0].groupNumber).toBe(2);
    expect(sessions[0].statsEffect).toEqual({ playerIds: ['p1'], winnerId: 'p1' });
    expect(sessions[0].groups).toEqual([
      {
        groupNumber: 2,
        playedAt: '2026-12-28T12:30:00.000Z',
        location: { label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 },
      },
    ]);
  });

  it('melempar error ketika updateRoundGroupRow tidak menemukan baris', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 0, lastInsertRowId: 0 });
    const fakeDb = makeFakeDb({ runAsync });
    const dbModule = loadDb(fakeDb);

    await expect(
      dbModule.updateRoundGroupRow('s1', { groupNumber: 1, playedAt: null, location: null }),
    ).rejects.toThrow('Babak tidak ditemukan.');
  });

  it('replaceAllData menghapus round_groups dan menulis babak sebelum ronde', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 1 });
    const fakeDb = makeFakeDb({ runAsync });
    const dbModule = loadDb(fakeDb);
    const session: GameSession = {
      id: 's1',
      title: 'Remi Malam',
      createdAt: '2026-12-28T10:00:00.000Z',
      status: 'ongoing',
      participants: [],
      rules: { targetScoreEnabled: false, targetScore: 0 },
      rounds: [{ roundNumber: 1, groupNumber: 1, scores: {} }],
      groups: [
        {
          groupNumber: 1,
          playedAt: '2026-12-28T12:30:00.000Z',
          location: { label: 'Rumah' },
        },
      ],
    };

    await dbModule.replaceAllData([], [session]);

    const calls = runAsync.mock.calls.map((call) => ({
      sql: String(call[0]),
      args: call.slice(1),
    }));
    expect(calls.some((call) => call.sql.includes('DELETE FROM round_groups'))).toBe(true);
    const groupIndex = calls.findIndex((call) => call.sql.includes('INSERT INTO round_groups'));
    const roundIndex = calls.findIndex((call) => call.sql.includes('INSERT INTO rounds'));
    expect(groupIndex).toBeGreaterThanOrEqual(0);
    expect(roundIndex).toBeGreaterThan(groupIndex);
    expect(calls[roundIndex].args).toEqual(['s1', 1, '{}', 1]);
  });

  it('deleteRoundGroupAndSave menghapus babak, renumber ronde, dan menyimpan sesi serta pemain', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 1 });
    const fakeDb = makeFakeDb({ runAsync });
    const dbModule = loadDb(fakeDb);
    const player: Player = {
      id: 'p1',
      name: 'Bowo',
      avatar: { type: 'initials', colorStyle: 'emerald' },
      suit: '♠',
      gamesPlayed: 2,
      wins: 1,
      isDealer: false,
      createdAt: '2026-12-28T00:00:00.000Z',
    };
    const session: GameSession = {
      id: 's1',
      title: 'Remi Malam',
      createdAt: '2026-12-28T10:00:00.000Z',
      status: 'completed',
      participants: [],
      rules: { targetScoreEnabled: true, targetScore: 100 },
      rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 40 } }],
      groups: [{ groupNumber: 1, playedAt: null, location: null }],
      winnerPlayerId: 'p1',
      statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
    };

    await dbModule.deleteRoundGroupAndSave(
      's1',
      2,
      [
        { roundNumber: 6, newRoundNumber: 4 },
        { roundNumber: 5, newRoundNumber: 3 },
      ],
      session,
      [player],
    );

    const calls = runAsync.mock.calls.map((call) => ({
      sql: String(call[0]),
      args: call.slice(1),
    }));
    expect(
      calls.some((call) => call.sql.includes('DELETE FROM rounds WHERE session_id = ? AND group_number = ?')),
    ).toBe(true);
    expect(
      calls.some(
        (call) => call.sql.includes('DELETE FROM round_groups WHERE session_id = ? AND group_number = ?'),
      ),
    ).toBe(true);
    const renumberCalls = calls.filter((call) =>
      call.sql.includes('UPDATE rounds SET round_number = ?'),
    );
    expect(renumberCalls.map((call) => call.args)).toEqual([
      [3, 's1', 5],
      [4, 's1', 6],
    ]);
    const sessionUpdate = calls.find((call) => call.sql.includes('UPDATE sessions SET title'));
    expect(sessionUpdate?.args).toEqual([
      'Remi Malam',
      'completed',
      'p1',
      '{"playerIds":["p1"],"winnerId":"p1"}',
      's1',
    ]);
    expect(calls.some((call) => call.sql.includes('UPDATE players SET name'))).toBe(true);
    expect(fakeDb.withTransactionAsync).toHaveBeenCalled();
  });

  it('resetSessionRounds mengosongkan jurnal statistik dan memperbarui pemain berubah', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 1 });
    const fakeDb = makeFakeDb({ runAsync });
    const dbModule = loadDb(fakeDb);
    const player: Player = {
      id: 'p1',
      name: 'Bowo',
      avatar: { type: 'initials', colorStyle: 'emerald' },
      suit: '♠',
      gamesPlayed: 1,
      wins: 0,
      isDealer: false,
      createdAt: '2026-12-28T00:00:00.000Z',
    };

    await dbModule.resetSessionRounds('s1', [player]);

    const calls = runAsync.mock.calls.map((call) => ({
      sql: String(call[0]),
      args: call.slice(1),
    }));
    const sessionUpdate = calls.find((call) => call.sql.includes('UPDATE sessions SET status'));
    expect(sessionUpdate?.args).toEqual(['ongoing', null, null, 's1']);
    expect(calls.some((call) => call.sql.includes('UPDATE players SET name'))).toBe(true);
  });
});
