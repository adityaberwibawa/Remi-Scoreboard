import {
  clearDealerExcept,
  deleteLastRound,
  deleteSessionRow,
  fetchPlayers,
  fetchSessions,
  getDb,
  insertPlayer,
  insertRound,
  insertRoundGroupWithRound,
  replaceAllData,
  resetSessionRounds,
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
const mockedInsertRound = jest.mocked(insertRound);
const mockedInsertRoundGroupWithRound = jest.mocked(insertRoundGroupWithRound);
const mockedResetSessionRounds = jest.mocked(resetSessionRounds);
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
    mockedReplaceAllData.mockResolvedValue(undefined);
    mockedDeleteLastRound.mockResolvedValue(undefined);
    mockedInsertRound.mockResolvedValue(undefined);
    mockedInsertRoundGroupWithRound.mockResolvedValue(undefined);
    mockedResetSessionRounds.mockResolvedValue(undefined);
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

  it('resetSession mengosongkan babak dan ronde', async () => {
    const session: GameSession = {
      ...SESSION,
      status: 'completed',
      winnerPlayerId: 'p1',
      rounds: [{ roundNumber: 1, groupNumber: 1, scores: { p1: 10 } }],
      groups: [{ groupNumber: 1, playedAt: PLAYED_AT, location: LOCATION }],
    };
    useStore.setState({ players: [PLAYER], sessions: [session] });

    const result = await useStore.getState().resetSession(SESSION.id);

    expect(result.reset).toBe(true);
    const updated = useStore.getState().sessions[0];
    expect(updated.rounds).toEqual([]);
    expect(updated.groups).toEqual([]);
    expect(updated.status).toBe('ongoing');
    expect(updated.winnerPlayerId).toBeUndefined();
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
