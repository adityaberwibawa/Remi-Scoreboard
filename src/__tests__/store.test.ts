import {
  clearDealerExcept,
  deleteLastRound,
  deleteRoundGroupAndSave,
  deleteSessionRow,
  fetchPlayers,
  fetchSessions,
  getDb,
  insertPlayer,
  insertRound,
  insertRoundGroupWithRound,
  replaceAllData,
  resetSessionRounds,
  seedDemoDataIfNeeded,
  updatePlayer,
  updateRoundGroupRow,
  updateSessionMeta,
} from '../db';
import { useStore } from '../store';
import type { GameSession, Player } from '../types';

jest.mock('../db', () => ({
  clearDealerExcept: jest.fn(),
  deleteLastRound: jest.fn(),
  deletePlayerRow: jest.fn(),
  deleteRoundGroupAndSave: jest.fn(),
  deleteSessionRow: jest.fn(),
  fetchPlayers: jest.fn(),
  fetchSessions: jest.fn(),
  getDb: jest.fn(),
  insertPlayer: jest.fn(),
  insertRound: jest.fn(),
  insertRoundGroupWithRound: jest.fn(),
  insertSession: jest.fn(),
  replaceAllData: jest.fn(),
  resetSessionRounds: jest.fn(),
  seedDemoDataIfNeeded: jest.fn(),
  updatePlayer: jest.fn(),
  updateRound: jest.fn(),
  updateRoundGroupRow: jest.fn(),
  updateSessionMeta: jest.fn(),
}));

const mockedGetDb = jest.mocked(getDb);
const mockedFetchPlayers = jest.mocked(fetchPlayers);
const mockedFetchSessions = jest.mocked(fetchSessions);
const mockedInsertPlayer = jest.mocked(insertPlayer);
const mockedDeleteSessionRow = jest.mocked(deleteSessionRow);
const mockedReplaceAllData = jest.mocked(replaceAllData);
const mockedDeleteLastRound = jest.mocked(deleteLastRound);
const mockedDeleteRoundGroupAndSave = jest.mocked(deleteRoundGroupAndSave);
const mockedInsertRound = jest.mocked(insertRound);
const mockedInsertRoundGroupWithRound = jest.mocked(insertRoundGroupWithRound);
const mockedResetSessionRounds = jest.mocked(resetSessionRounds);
const mockedSeedDemoData = jest.mocked(seedDemoDataIfNeeded);
const mockedUpdateRoundGroupRow = jest.mocked(updateRoundGroupRow);
const mockedUpdateSessionMeta = jest.mocked(updateSessionMeta);
const mockedClearDealerExcept = jest.mocked(clearDealerExcept);
const mockedUpdatePlayer = jest.mocked(updatePlayer);

const PLAYER: Player = {
  id: 'p1',
  name: 'Bowo',
  avatar: { type: 'initials', colorStyle: 'emerald' },
  suit: '♠',
  gamesPlayed: 0,
  wins: 0,
  isDealer: true,
  createdAt: '2026-10-01T10:00:00.000Z',
};

const SESSION: GameSession = {
  id: 's1',
  title: 'Remi Malam',
  createdAt: '2026-10-01T10:00:00.000Z',
  status: 'ongoing',
  participants: [{ playerId: 'p1', seatOrder: 0, isDealer: true, isActive: true }],
  rules: { targetScoreEnabled: false, targetScore: 0 },
  rounds: [],
  groups: [],
};

const PLAYED_AT = '2026-12-28T12:30:00.000Z';
const LOCATION = { label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 };

describe('useStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useStore.setState({
      ready: false,
      hasLoadedOnce: false,
      loadError: null,
      players: [],
      sessions: [],
    });
    mockedGetDb.mockResolvedValue({} as never);
    mockedFetchPlayers.mockResolvedValue([]);
    mockedFetchSessions.mockResolvedValue([]);
    mockedInsertPlayer.mockResolvedValue(undefined);
    mockedDeleteSessionRow.mockResolvedValue(undefined);
    mockedDeleteRoundGroupAndSave.mockResolvedValue(undefined);
    mockedReplaceAllData.mockResolvedValue(undefined);
    mockedDeleteLastRound.mockResolvedValue(undefined);
    mockedInsertRound.mockResolvedValue(undefined);
    mockedInsertRoundGroupWithRound.mockResolvedValue(undefined);
    mockedResetSessionRounds.mockResolvedValue(undefined);
    mockedSeedDemoData.mockResolvedValue(undefined);
    mockedUpdateRoundGroupRow.mockResolvedValue(undefined);
    mockedUpdateSessionMeta.mockResolvedValue(undefined);
  });

  it('menandai load sukses dan menyimpan data', async () => {
    mockedFetchPlayers.mockResolvedValue([PLAYER]);
    mockedFetchSessions.mockResolvedValue([SESSION]);

    await useStore.getState().loadAll();

    const state = useStore.getState();
    expect(state.ready).toBe(true);
    expect(state.hasLoadedOnce).toBe(true);
    expect(state.loadError).toBeNull();
    expect(state.players).toEqual([PLAYER]);
    expect(state.sessions).toEqual([SESSION]);
    expect(mockedSeedDemoData).toHaveBeenCalledTimes(1);
  });

  it('melaporkan loadError saat database gagal dibuka', async () => {
    mockedGetDb.mockRejectedValue(new Error('db rusak'));

    await useStore.getState().loadAll();

    const state = useStore.getState();
    expect(state.ready).toBe(true);
    expect(state.hasLoadedOnce).toBe(false);
    expect(state.loadError).toMatch(/Gagal memuat data tersimpan/);
  });

  it('tetap menandai hasLoadedOnce setelah load pertama sukses', async () => {
    await useStore.getState().loadAll();
    mockedGetDb.mockRejectedValue(new Error('db rusak'));

    await useStore.getState().loadAll();

    expect(useStore.getState().hasLoadedOnce).toBe(true);
    expect(useStore.getState().loadError).toMatch(/Gagal memuat/);
  });

  it('mengembalikan pesan saat gagal menambah pemain', async () => {
    mockedInsertPlayer.mockRejectedValue(new Error('disk penuh'));

    const error = await useStore.getState().addPlayer('Bowo', {
      type: 'initials',
      colorStyle: 'emerald',
    });

    expect(error).toMatch(/Gagal menambah pemain/);
    expect(useStore.getState().players).toHaveLength(0);
  });

  it('mengembalikan pesan saat gagal menghapus sesi dan data tetap ada', async () => {
    useStore.setState({ sessions: [SESSION] });
    mockedDeleteSessionRow.mockRejectedValue(new Error('gagal'));

    const error = await useStore.getState().deleteSession(SESSION.id);

    expect(error).toMatch(/Gagal menghapus sesi/);
    expect(useStore.getState().sessions).toEqual([SESSION]);
  });

  it('tidak mengganti data lokal bila restore gagal', async () => {
    useStore.setState({ players: [PLAYER] });
    mockedReplaceAllData.mockRejectedValue(new Error('gagal'));

    const error = await useStore.getState().applySnapshot([], []);

    expect(error).toMatch(/Gagal memulihkan cadangan/);
    expect(useStore.getState().players).toEqual([PLAYER]);
  });

  it('mengembalikan error saat undo gagal', async () => {
    useStore.setState({
      sessions: [{ ...SESSION, rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 10 } }] }],
    });
    mockedDeleteLastRound.mockRejectedValue(new Error('gagal'));

    const result = await useStore.getState().undoLastRound(SESSION.id);

    expect(result.undone).toBe(false);
    expect(result.error).toMatch(/Gagal menghapus ronde/);
    expect(useStore.getState().sessions[0].rounds).toHaveLength(1);
  });

  it('mengembalikan error saat menyimpan ronde gagal', async () => {
    useStore.setState({ players: [PLAYER], sessions: [SESSION] });
    mockedInsertRoundGroupWithRound.mockRejectedValue(new Error('gagal'));

    const result = await useStore.getState().saveRound(SESSION.id, { p1: 10 });

    expect(result.completed).toBe(false);
    expect(result.error).toMatch(/Gagal menyimpan ronde/);
    expect(useStore.getState().sessions[0].rounds).toHaveLength(0);
  });

  it('menyimpan ronde pertama dengan babak baru', async () => {
    useStore.setState({ players: [PLAYER], sessions: [SESSION] });

    const result = await useStore.getState().saveRound(
      SESSION.id,
      { p1: 10 },
      { newGroup: { playedAt: PLAYED_AT, location: LOCATION } },
    );

    expect(result.error).toBeUndefined();
    expect(mockedInsertRoundGroupWithRound).toHaveBeenCalledWith(
      SESSION.id,
      { groupNumber: 1, playedAt: PLAYED_AT, location: LOCATION },
      1,
      { p1: 10 },
    );
    const session = useStore.getState().sessions[0];
    expect(session.groups).toEqual([
      { groupNumber: 1, playedAt: PLAYED_AT, location: LOCATION },
    ]);
    expect(session.rounds).toEqual([{ roundNumber: 1, groupNumber: 1, scores: { p1: 10 } }]);
  });

  it('menambah ronde tanpa babak baru ke babak aktif terakhir', async () => {
    const sessionWithGroups: GameSession = {
      ...SESSION,
      rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 5 } }],
      groups: [
        { groupNumber: 1, playedAt: null, location: null },
        { groupNumber: 2, playedAt: null, location: null },
      ],
    };
    useStore.setState({ players: [PLAYER], sessions: [sessionWithGroups] });

    await useStore.getState().saveRound(SESSION.id, { p1: 7 });

    expect(mockedInsertRound).toHaveBeenCalledWith(SESSION.id, 2, { p1: 7 }, 2);
    expect(mockedInsertRoundGroupWithRound).not.toHaveBeenCalled();
    const session = useStore.getState().sessions[0];
    expect(session.groups).toHaveLength(2);
    expect(session.rounds[1]).toEqual({ roundNumber: 2, groupNumber: 2, scores: { p1: 7 } });
  });

  it('membuat babak 1 otomatis saat ronde pertama tanpa newGroup', async () => {
    useStore.setState({ players: [PLAYER], sessions: [SESSION] });

    await useStore.getState().saveRound(SESSION.id, { p1: 10 });

    expect(mockedInsertRoundGroupWithRound).toHaveBeenCalledWith(
      SESSION.id,
      expect.objectContaining({ groupNumber: 1, playedAt: expect.any(String), location: null }),
      1,
      { p1: 10 },
    );
    expect(useStore.getState().sessions[0].groups).toHaveLength(1);
  });

  it('menolak newGroup dengan waktu tidak valid tanpa menyentuh DB', async () => {
    useStore.setState({ players: [PLAYER], sessions: [SESSION] });

    const result = await useStore.getState().saveRound(
      SESSION.id,
      { p1: 10 },
      { newGroup: { playedAt: 'rusak', location: null } },
    );

    expect(result).toEqual({ completed: false, error: 'Waktu babak tidak valid.' });
    expect(mockedInsertRoundGroupWithRound).not.toHaveBeenCalled();
    expect(mockedInsertRound).not.toHaveBeenCalled();
  });

  it('updateRoundGroup pada sesi selesai memperbarui metadata babak', async () => {
    const completed: GameSession = {
      ...SESSION,
      status: 'completed',
      winnerPlayerId: 'p1',
      rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 10 } }],
      groups: [{ groupNumber: 1, playedAt: null, location: null }],
    };
    useStore.setState({ players: [PLAYER], sessions: [completed] });

    const error = await useStore.getState().updateRoundGroup(SESSION.id, 1, {
      playedAt: PLAYED_AT,
      location: LOCATION,
    });

    expect(error).toBeNull();
    expect(mockedUpdateRoundGroupRow).toHaveBeenCalledWith(SESSION.id, {
      groupNumber: 1,
      playedAt: PLAYED_AT,
      location: LOCATION,
    });
    const session = useStore.getState().sessions[0];
    expect(session.groups[0]).toEqual({ groupNumber: 1, playedAt: PLAYED_AT, location: LOCATION });
    expect(session.status).toBe('completed');
  });

  it('updateRoundGroup menolak waktu tidak valid dan tidak mengubah state', async () => {
    const withGroup: GameSession = {
      ...SESSION,
      groups: [{ groupNumber: 1, playedAt: null, location: null }],
    };
    useStore.setState({ players: [PLAYER], sessions: [withGroup] });
    const before = useStore.getState().sessions;

    const error = await useStore.getState().updateRoundGroup(SESSION.id, 1, {
      playedAt: 'rusak',
      location: null,
    });

    expect(error).toBe('Waktu babak tidak valid.');
    expect(mockedUpdateRoundGroupRow).not.toHaveBeenCalled();
    expect(useStore.getState().sessions).toEqual(before);
  });

  it('undoLastRound membuang babak yang tidak lagi punya ronde', async () => {
    const session: GameSession = {
      ...SESSION,
      rounds: [
        { roundNumber: 1, groupNumber: 1, scores: { p1: 5 } },
        { roundNumber: 2, groupNumber: 2, scores: { p1: 10 } },
      ],
      groups: [
        { groupNumber: 1, playedAt: null, location: { label: 'Babak 1' } },
        { groupNumber: 2, playedAt: null, location: { label: 'Babak 2' } },
      ],
    };
    useStore.setState({ players: [PLAYER], sessions: [session] });

    const result = await useStore.getState().undoLastRound(SESSION.id);

    expect(result.undone).toBe(true);
    const updated = useStore.getState().sessions[0];
    expect(updated.rounds.map((r) => r.roundNumber)).toEqual([1]);
    expect(updated.groups).toEqual([session.groups[0]]);
  });

  it('resetSession mengosongkan babak, ronde, dan membalik statistik', async () => {
    const statPlayer = { ...PLAYER, gamesPlayed: 3, wins: 2 };
    const session: GameSession = {
      ...SESSION,
      status: 'completed',
      winnerPlayerId: 'p1',
      statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
      rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 10 } }],
      groups: [{ groupNumber: 1, playedAt: PLAYED_AT, location: LOCATION }],
    };
    useStore.setState({ players: [statPlayer], sessions: [session] });

    const result = await useStore.getState().resetSession(SESSION.id);

    expect(result.reset).toBe(true);
    const updated = useStore.getState().sessions[0];
    expect(updated.rounds).toEqual([]);
    expect(updated.groups).toEqual([]);
    expect(updated.status).toBe('ongoing');
    expect(updated.winnerPlayerId).toBeUndefined();
    expect(updated.statsEffect).toBeNull();
    expect(useStore.getState().players[0]).toMatchObject({ gamesPlayed: 2, wins: 1 });
    expect(mockedResetSessionRounds).toHaveBeenCalledWith(SESSION.id, [
      expect.objectContaining({ id: 'p1', gamesPlayed: 2, wins: 1 }),
    ]);
  });

  it('saveRound mencatat statsEffect dan statistik saat target tercapai', async () => {
    const targetSession: GameSession = {
      ...SESSION,
      rules: { targetScoreEnabled: true, targetScore: 10 },
    };
    useStore.setState({ players: [PLAYER], sessions: [targetSession] });

    const result = await useStore.getState().saveRound(SESSION.id, { p1: 10 });

    expect(result).toEqual({ completed: true, winnerName: 'Bowo' });
    const updated = useStore.getState().sessions[0];
    expect(updated.status).toBe('completed');
    expect(updated.winnerPlayerId).toBe('p1');
    expect(updated.statsEffect).toEqual({ playerIds: ['p1'], winnerId: 'p1' });
    expect(useStore.getState().players[0]).toMatchObject({ gamesPlayed: 1, wins: 1 });
    expect(mockedUpdatePlayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'p1', gamesPlayed: 1, wins: 1 }),
    );
    expect(mockedUpdateSessionMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
      }),
    );
  });

  it('deleteRoundGroup mempertahankan sesi selesai dan renumber ronde', async () => {
    const session: GameSession = {
      ...SESSION,
      status: 'completed',
      winnerPlayerId: 'p1',
      statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
      rules: { targetScoreEnabled: true, targetScore: 100 },
      rounds: [
        { roundNumber: 1, groupNumber: 1, scores: { p1: 60 } },
        { roundNumber: 2, groupNumber: 1, scores: { p1: 60 } },
        { roundNumber: 3, groupNumber: 2, scores: { p1: 50 } },
        { roundNumber: 4, groupNumber: 3, scores: { p1: 30 } },
      ],
      groups: [
        { groupNumber: 1, playedAt: null, location: null },
        { groupNumber: 2, playedAt: null, location: null },
        { groupNumber: 3, playedAt: null, location: null },
      ],
    };
    const statPlayer = { ...PLAYER, gamesPlayed: 3, wins: 1 };
    useStore.setState({ players: [statPlayer], sessions: [session] });

    const error = await useStore.getState().deleteRoundGroup(SESSION.id, 2);

    expect(error).toBeNull();
    const updated = useStore.getState().sessions[0];
    expect(updated.status).toBe('completed');
    expect(updated.winnerPlayerId).toBe('p1');
    expect(updated.groups.map((g) => g.groupNumber)).toEqual([1, 3]);
    expect(updated.rounds).toEqual([
      { roundNumber: 1, groupNumber: 1, scores: { p1: 60 } },
      { roundNumber: 2, groupNumber: 1, scores: { p1: 60 } },
      { roundNumber: 3, groupNumber: 3, scores: { p1: 30 } },
    ]);
    expect(updated.statsEffect).toEqual({ playerIds: ['p1'], winnerId: 'p1' });
    expect(useStore.getState().players[0]).toEqual(statPlayer);
    expect(mockedDeleteRoundGroupAndSave).toHaveBeenCalledWith(
      SESSION.id,
      2,
      [{ roundNumber: 4, newRoundNumber: 3 }],
      expect.objectContaining({ status: 'completed', winnerPlayerId: 'p1' }),
      [],
    );
  });

  it('deleteRoundGroup membuka kembali sesi dan mengembalikan statistik bila target tidak tercapai', async () => {
    const session: GameSession = {
      ...SESSION,
      status: 'completed',
      winnerPlayerId: 'p1',
      statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
      rules: { targetScoreEnabled: true, targetScore: 100 },
      rounds: [
        { roundNumber: 1, groupNumber: 1, scores: { p1: 60 } },
        { roundNumber: 2, groupNumber: 2, scores: { p1: 50 } },
      ],
      groups: [
        { groupNumber: 1, playedAt: null, location: null },
        { groupNumber: 2, playedAt: null, location: null },
      ],
    };
    const statPlayer = { ...PLAYER, gamesPlayed: 3, wins: 1 };
    useStore.setState({ players: [statPlayer], sessions: [session] });

    const error = await useStore.getState().deleteRoundGroup(SESSION.id, 1);

    expect(error).toBeNull();
    const updated = useStore.getState().sessions[0];
    expect(updated.status).toBe('ongoing');
    expect(updated.winnerPlayerId).toBeUndefined();
    expect(updated.statsEffect).toBeNull();
    expect(updated.groups.map((g) => g.groupNumber)).toEqual([2]);
    expect(updated.rounds).toEqual([
      { roundNumber: 1, groupNumber: 2, scores: { p1: 50 } },
    ]);
    expect(useStore.getState().players[0]).toMatchObject({ gamesPlayed: 2, wins: 0 });
    expect(mockedDeleteRoundGroupAndSave).toHaveBeenCalledWith(
      SESSION.id,
      1,
      [{ roundNumber: 2, newRoundNumber: 1 }],
      expect.objectContaining({ status: 'ongoing', winnerPlayerId: undefined }),
      [expect.objectContaining({ id: 'p1', gamesPlayed: 2, wins: 0 })],
    );
  });

  it('deleteRoundGroup memindahkan kemenangan ke pemenang baru', async () => {
    const p2: Player = {
      ...PLAYER,
      id: 'p2',
      name: 'Andi',
      isDealer: false,
    };
    const session: GameSession = {
      ...SESSION,
      status: 'completed',
      winnerPlayerId: 'p1',
      statsEffect: { playerIds: ['p1', 'p2'], winnerId: 'p1' },
      rules: { targetScoreEnabled: true, targetScore: 100 },
      participants: [
        { playerId: 'p1', seatOrder: 1, isDealer: true, isActive: true },
        { playerId: 'p2', seatOrder: 2, isDealer: false, isActive: true },
      ],
      rounds: [
        { roundNumber: 1, groupNumber: 1, scores: { p1: 50, p2: 0 } },
        { roundNumber: 2, groupNumber: 2, scores: { p1: 70, p2: 60 } },
        { roundNumber: 3, groupNumber: 3, scores: { p1: 0, p2: 50 } },
      ],
      groups: [
        { groupNumber: 1, playedAt: null, location: null },
        { groupNumber: 2, playedAt: null, location: null },
        { groupNumber: 3, playedAt: null, location: null },
      ],
    };
    const p1 = { ...PLAYER, gamesPlayed: 5, wins: 2 };
    const p2Stats = { ...p2, gamesPlayed: 5, wins: 1 };
    useStore.setState({ players: [p1, p2Stats], sessions: [session] });

    const error = await useStore.getState().deleteRoundGroup(SESSION.id, 1);

    expect(error).toBeNull();
    const updated = useStore.getState().sessions[0];
    expect(updated.status).toBe('completed');
    expect(updated.winnerPlayerId).toBe('p2');
    expect(updated.statsEffect).toEqual({ playerIds: ['p1', 'p2'], winnerId: 'p2' });
    expect(updated.groups.map((g) => g.groupNumber)).toEqual([2, 3]);
    expect(updated.rounds.map((r) => r.roundNumber)).toEqual([1, 2]);
    const players = useStore.getState().players;
    expect(players.find((p) => p.id === 'p1')).toMatchObject({ gamesPlayed: 5, wins: 1 });
    expect(players.find((p) => p.id === 'p2')).toMatchObject({ gamesPlayed: 5, wins: 2 });
    expect(mockedDeleteRoundGroupAndSave).toHaveBeenCalledWith(
      SESSION.id,
      1,
      [
        { roundNumber: 2, newRoundNumber: 1 },
        { roundNumber: 3, newRoundNumber: 2 },
      ],
      expect.objectContaining({ winnerPlayerId: 'p2' }),
      expect.arrayContaining([
        expect.objectContaining({ id: 'p1', wins: 1 }),
        expect.objectContaining({ id: 'p2', wins: 2 }),
      ]),
    );
  });

  it('deleteRoundGroup mengembalikan error bila babak tidak ditemukan', async () => {
    useStore.setState({ players: [PLAYER], sessions: [SESSION] });

    const error = await useStore.getState().deleteRoundGroup(SESSION.id, 99);

    expect(error).toBe('Babak tidak ditemukan.');
    expect(mockedDeleteRoundGroupAndSave).not.toHaveBeenCalled();
  });

  it('deleteSession membalik statistik pemain untuk sesi selesai', async () => {
    const statPlayer = { ...PLAYER, gamesPlayed: 2, wins: 1 };
    const completed: GameSession = {
      ...SESSION,
      status: 'completed',
      winnerPlayerId: 'p1',
      statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
      rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 10 } }],
      groups: [{ groupNumber: 1, playedAt: null, location: null }],
    };
    useStore.setState({ players: [statPlayer], sessions: [completed] });

    await expect(useStore.getState().deleteSession(SESSION.id)).resolves.toBeNull();

    expect(useStore.getState().players[0]).toMatchObject({ gamesPlayed: 1, wins: 0 });
    expect(useStore.getState().sessions).toEqual([]);
    expect(mockedDeleteSessionRow).toHaveBeenCalledWith(SESSION.id, [
      expect.objectContaining({ id: 'p1', gamesPlayed: 1, wins: 0 }),
    ]);
  });

  it('memakai write DB untuk aksi yang berhasil', async () => {
    useStore.setState({ players: [PLAYER], sessions: [SESSION] });

    await expect(useStore.getState().cycleSuit(PLAYER.id)).resolves.toBeNull();
    expect(mockedUpdatePlayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: PLAYER.id, suit: '♥' }),
    );

    await expect(useStore.getState().setDealer(PLAYER.id)).resolves.toBeNull();
    expect(mockedClearDealerExcept).toHaveBeenCalledWith(PLAYER.id);

    await expect(useStore.getState().renameSession(SESSION.id, 'Baru')).resolves.toBeNull();
    expect(mockedUpdateSessionMeta).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Baru' }),
    );
  });
});
