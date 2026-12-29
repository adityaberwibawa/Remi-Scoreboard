/** Store Zustand: state UI + tulis-melalui ke SQLite. */
import { create } from 'zustand';
import {
  clearDealerExcept,
  deleteLastRound,
  deletePlayerRow,
  deleteRoundGroupAndSave,
  deleteSessionRow,
  fetchPlayers,
  fetchSessions,
  getDb,
  insertPlayer,
  insertRound,
  insertRoundGroupWithRound,
  insertSession,
  replaceAllData,
  resetSessionRounds,
  seedDemoDataIfNeeded,
  updatePlayer,
  updateRound,
  updateRoundGroupRow,
  updateSessionMeta,
  type RoundNumberChange,
} from './db';
import { nextGroupNumber, toPlayedAt, toRoundLocation } from './roundGroup';
import {
  checkTargetReached,
  defaultSessionTitle,
  MIN_PLAYERS,
  nextSuit,
  validatePlayerName,
} from './scoring';
import { appliedStatsEffect, deriveStatsEffect, reconcilePlayerStats } from './sessionStats';
import {
  Avatar,
  GameSession,
  newId,
  Player,
  RoundGroup,
  RoundGroupInput,
  RoundGroupMetadata,
  SessionRules,
  Suit,
} from './types';

interface CreateSessionInput {
  title?: string;
  playerIds: string[];
  dealerPlayerId?: string;
  rules: SessionRules;
}

export interface SaveRoundOptions {
  editRoundNumber?: number;
  newGroup?: RoundGroupInput;
}

interface RemiState {
  ready: boolean;
  /** True setelah data lokal pernah berhasil dimuat minimal sekali. */
  hasLoadedOnce: boolean;
  loadError: string | null;
  players: Player[];
  sessions: GameSession[];
  loadAll: () => Promise<void>;
  addPlayer: (name: string, avatar: Avatar) => Promise<string | null>;
  renamePlayer: (id: string, name: string) => Promise<string | null>;
  updateAvatar: (id: string, avatar: Avatar) => Promise<string | null>;
  cycleSuit: (id: string) => Promise<string | null>;
  setDealer: (id: string) => Promise<string | null>;
  removePlayer: (id: string) => Promise<string | null>;
  movePlayer: (id: string, direction: -1 | 1) => Promise<string | null>;
  createSession: (input: CreateSessionInput) => Promise<{ id?: string; error?: string }>;
  renameSession: (id: string, title: string) => Promise<string | null>;
  saveRound: (
    sessionId: string,
    scores: Record<string, number>,
    options?: SaveRoundOptions,
  ) => Promise<{ completed: boolean; winnerName?: string; error?: string }>;
  updateRoundGroup: (
    sessionId: string,
    groupNumber: number,
    metadata: RoundGroupMetadata,
  ) => Promise<string | null>;
  deleteRoundGroup: (sessionId: string, groupNumber: number) => Promise<string | null>;
  undoLastRound: (sessionId: string) => Promise<{ undone: boolean; error?: string }>;
  resetSession: (sessionId: string) => Promise<{ reset: boolean; error?: string }>;
  deleteSession: (sessionId: string) => Promise<string | null>;
  /** Ganti seluruh data lokal dengan snapshot cloud (pulihkan cadangan). */
  applySnapshot: (players: Player[], sessions: GameSession[]) => Promise<string | null>;
}

function suitForSeat(seatIndex: number): Suit {
  return nextSuit(seatIndex);
}

export const useStore = create<RemiState>((set, get) => ({
  ready: false,
  hasLoadedOnce: false,
  loadError: null,
  players: [],
  sessions: [],

  loadAll: async () => {
    try {
      await getDb();
      await seedDemoDataIfNeeded().catch(() => undefined);
      const [players, sessions] = await Promise.all([fetchPlayers(), fetchSessions()]);
      set({ players, sessions, ready: true, hasLoadedOnce: true, loadError: null });
    } catch {
      set({ ready: true, loadError: 'Gagal memuat data tersimpan. Coba lagi.' });
    }
  },

  addPlayer: async (name, avatar) => {
    const { players } = get();
    const error = validatePlayerName(name, players);
    if (error) return error;
    const player: Player = {
      id: newId(),
      name: name.trim(),
      avatar,
      suit: suitForSeat(players.length),
      gamesPlayed: 0,
      wins: 0,
      isDealer: players.length === 0,
      createdAt: new Date().toISOString(),
    };
    try {
      await insertPlayer(player);
    } catch {
      return 'Gagal menambah pemain. Coba lagi.';
    }
    set({ players: [...get().players, player] });
    return null;
  },

  renamePlayer: async (id, name) => {
    const { players } = get();
    const error = validatePlayerName(name, players, id);
    if (error) return error;
    const updated = players.map((p) => (p.id === id ? { ...p, name: name.trim() } : p));
    const target = updated.find((p) => p.id === id);
    try {
      if (target) await updatePlayer(target);
    } catch {
      return 'Gagal mengganti nama pemain. Coba lagi.';
    }
    set({ players: updated });
    return null;
  },

  updateAvatar: async (id, avatar) => {
    const updated = get().players.map((p) => (p.id === id ? { ...p, avatar } : p));
    const target = updated.find((p) => p.id === id);
    try {
      if (target) await updatePlayer(target);
    } catch {
      return 'Gagal menyimpan avatar. Coba lagi.';
    }
    set({ players: updated });
    return null;
  },

  cycleSuit: async (id) => {
    const order: Suit[] = ['♠', '♥', '♦', '♣'];
    const updated = get().players.map((p) => {
      if (p.id !== id) return p;
      const next = order[(order.indexOf(p.suit) + 1) % order.length];
      return { ...p, suit: next };
    });
    const target = updated.find((p) => p.id === id);
    try {
      if (target) await updatePlayer(target);
    } catch {
      return 'Gagal mengganti simbol pemain. Coba lagi.';
    }
    set({ players: updated });
    return null;
  },

  setDealer: async (id) => {
    try {
      await clearDealerExcept(id);
    } catch {
      return 'Gagal menetapkan dealer. Coba lagi.';
    }
    set({ players: get().players.map((p) => ({ ...p, isDealer: p.id === id })) });
    return null;
  },

  removePlayer: async (id) => {
    const { players, sessions } = get();
    const inOngoing = sessions.some(
      (s) => s.status === 'ongoing' && s.participants.some((p) => p.playerId === id),
    );
    if (inOngoing) return 'Pemain ini ikut game yang sedang berjalan.';
    const remaining = players.filter((p) => p.id !== id);
    const needsNewDealer = remaining.length > 0 && !remaining.some((p) => p.isDealer);
    if (needsNewDealer) {
      remaining[0] = { ...remaining[0], isDealer: true };
    }
    try {
      await deletePlayerRow(id);
      if (needsNewDealer) await updatePlayer(remaining[0]);
    } catch {
      return 'Gagal menghapus pemain. Coba lagi.';
    }
    set({ players: remaining });
    return null;
  },

  /** Pindah posisi pemain (naik/turun) — roster disimpan terurut. */
  movePlayer: async (id, direction) => {
    const players = [...get().players];
    const index = players.findIndex((p) => p.id === id);
    const swapWith = index + direction;
    if (index < 0 || swapWith < 0 || swapWith >= players.length) return null;
    [players[index], players[swapWith]] = [players[swapWith], players[index]];
    set({ players });
    return null;
  },

  createSession: async (input) => {
    const { players, sessions } = get();
    if (input.playerIds.length < MIN_PLAYERS) {
      return { error: `Minimal ${MIN_PLAYERS} pemain untuk memulai permainan.` };
    }
    const byId = new Map(players.map((p) => [p.id, p]));
    if (input.playerIds.some((id) => !byId.has(id))) {
      return { error: 'Ada pemain yang tidak dikenal.' };
    }
    const session: GameSession = {
      id: newId(),
      title: input.title?.trim() || defaultSessionTitle(sessions.length),
      createdAt: new Date().toISOString(),
      status: 'ongoing',
      participants: input.playerIds.map((playerId, index) => ({
        playerId,
        seatOrder: index + 1,
        isDealer: playerId === (input.dealerPlayerId ?? input.playerIds[0]),
        isActive: true,
      })),
      rules: input.rules,
      rounds: [],
      groups: [],
      statsEffect: null,
    };
    try {
      await insertSession(session);
    } catch {
      return { error: 'Gagal menyimpan sesi baru. Coba lagi.' };
    }
    set({ sessions: [session, ...get().sessions] });
    return { id: session.id };
  },

  renameSession: async (id, title) => {
    const clean = title.trim();
    if (!clean) return null;
    const sessions = get().sessions.map((s) => (s.id === id ? { ...s, title: clean } : s));
    const target = sessions.find((s) => s.id === id);
    try {
      if (target) await updateSessionMeta(target);
    } catch {
      return 'Gagal mengganti nama sesi. Coba lagi.';
    }
    set({ sessions });
    return null;
  },

  saveRound: async (sessionId, scores, options) => {
    const { sessions, players } = get();
    const session = sessions.find((s) => s.id === sessionId);
    if (!session || session.status !== 'ongoing') return { completed: false };
    const editRoundNumber = options?.editRoundNumber;
    let pendingGroup: { playedAt: string; location: RoundGroup['location'] } | null = null;
    if (editRoundNumber == null && options?.newGroup) {
      const playedAt = toPlayedAt(options.newGroup.playedAt);
      if (!playedAt) return { completed: false, error: 'Waktu babak tidak valid.' };
      pendingGroup = { playedAt, location: toRoundLocation(options.newGroup.location) };
    }
    try {
      let rounds = session.rounds;
      let groups = session.groups;
      if (editRoundNumber != null) {
        const existing = session.rounds.find((r) => r.roundNumber === editRoundNumber);
        rounds = rounds.map((r) =>
          r.roundNumber === editRoundNumber ? { ...r, scores: { ...r.scores, ...scores } } : r,
        );
        await updateRound(sessionId, editRoundNumber, {
          ...existing?.scores,
          ...scores,
        });
      } else {
        const roundNumber = rounds.length + 1;
        if (pendingGroup) {
          const group: RoundGroup = {
            groupNumber: nextGroupNumber(groups),
            playedAt: pendingGroup.playedAt,
            location: pendingGroup.location,
          };
          await insertRoundGroupWithRound(sessionId, group, roundNumber, scores);
          groups = [...groups, group];
          rounds = [...rounds, { roundNumber, scores, groupNumber: group.groupNumber }];
        } else if (groups.length === 0) {
          const group: RoundGroup = {
            groupNumber: 1,
            playedAt: new Date().toISOString(),
            location: null,
          };
          await insertRoundGroupWithRound(sessionId, group, roundNumber, scores);
          groups = [group];
          rounds = [...rounds, { roundNumber, scores, groupNumber: group.groupNumber }];
        } else {
          const active = groups.reduce((max, group) =>
            group.groupNumber > max.groupNumber ? group : max,
          );
          await insertRound(sessionId, roundNumber, scores, active.groupNumber);
          rounds = [...rounds, { roundNumber, scores, groupNumber: active.groupNumber }];
        }
      }
      let updated: GameSession = { ...session, rounds, groups, statsEffect: null };
      const winnerId = checkTargetReached(updated);
      if (winnerId) {
        const newEffect = deriveStatsEffect(updated.rounds, winnerId);
        const reconciled = reconcilePlayerStats(players, null, newEffect);
        updated = {
          ...updated,
          status: 'completed',
          winnerPlayerId: winnerId,
          statsEffect: newEffect,
        };
        for (const p of reconciled.changed) await updatePlayer(p);
        await updateSessionMeta(updated);
        set({
          players: reconciled.players,
          sessions: get().sessions.map((s) => (s.id === sessionId ? updated : s)),
        });
        const winner = players.find((p) => p.id === winnerId);
        return { completed: true, winnerName: winner?.name };
      }
      await updateSessionMeta(updated);
      set({ sessions: get().sessions.map((s) => (s.id === sessionId ? updated : s)) });
      return { completed: false };
    } catch {
      return { completed: false, error: 'Gagal menyimpan ronde. Coba lagi.' };
    }
  },

  updateRoundGroup: async (sessionId, groupNumber, metadata) => {
    const { sessions } = get();
    const session = sessions.find((s) => s.id === sessionId);
    const existing = session?.groups.find((g) => g.groupNumber === groupNumber);
    if (!session || !existing) return 'Babak tidak ditemukan.';
    let playedAt: string | null = null;
    if (metadata.playedAt !== null) {
      playedAt = toPlayedAt(metadata.playedAt);
      if (!playedAt) return 'Waktu babak tidak valid.';
    }
    const group: RoundGroup = {
      groupNumber,
      playedAt,
      location: toRoundLocation(metadata.location),
    };
    try {
      await updateRoundGroupRow(sessionId, group);
    } catch {
      return 'Gagal menyimpan info babak. Coba lagi.';
    }
    const updated: GameSession = {
      ...session,
      groups: session.groups.map((g) => (g.groupNumber === groupNumber ? group : g)),
    };
    set({ sessions: get().sessions.map((s) => (s.id === sessionId ? updated : s)) });
    return null;
  },

  deleteRoundGroup: async (sessionId, groupNumber) => {
    const { sessions, players } = get();
    const session = sessions.find((s) => s.id === sessionId);
    const group = session?.groups.find((g) => g.groupNumber === groupNumber);
    if (!session || !group) return 'Babak tidak ditemukan.';
    const oldEffect = appliedStatsEffect(session);
    const remaining = session.rounds
      .filter((r) => r.groupNumber !== groupNumber)
      .sort((a, b) => a.roundNumber - b.roundNumber);
    const renumbering: RoundNumberChange[] = [];
    const rounds = remaining.map((round, index) => {
      const newRoundNumber = index + 1;
      if (round.roundNumber === newRoundNumber) return round;
      renumbering.push({ roundNumber: round.roundNumber, newRoundNumber });
      return { ...round, roundNumber: newRoundNumber };
    });
    const groups = session.groups
      .filter((g) => g.groupNumber !== groupNumber)
      .sort((a, b) => a.groupNumber - b.groupNumber);
    const base: GameSession = { ...session, rounds, groups };
    let winnerId: string | undefined;
    let nextStatus: GameSession['status'] = session.status;
    if (session.status === 'completed') {
      const remainingWinner = checkTargetReached(base);
      winnerId = remainingWinner ?? undefined;
      nextStatus = remainingWinner ? 'completed' : 'ongoing';
    }
    const newEffect = nextStatus === 'completed' ? deriveStatsEffect(rounds, winnerId) : null;
    const updated: GameSession = {
      ...base,
      status: nextStatus,
      winnerPlayerId: winnerId,
      statsEffect: newEffect,
    };
    const reconciled = reconcilePlayerStats(players, oldEffect, newEffect);
    try {
      await deleteRoundGroupAndSave(
        sessionId,
        groupNumber,
        renumbering,
        updated,
        reconciled.changed,
      );
    } catch {
      return 'Gagal menghapus babak. Coba lagi.';
    }
    set({
      players: reconciled.players,
      sessions: get().sessions.map((s) => (s.id === sessionId ? updated : s)),
    });
    return null;
  },

  undoLastRound: async (sessionId) => {
    const { sessions } = get();
    const session = sessions.find((s) => s.id === sessionId);
    if (!session || session.rounds.length === 0 || session.status !== 'ongoing') {
      return { undone: false };
    }
    const last = session.rounds[session.rounds.length - 1];
    try {
      await deleteLastRound(sessionId, last.roundNumber);
    } catch {
      return { undone: false, error: 'Gagal menghapus ronde terakhir. Coba lagi.' };
    }
    const remainingRounds = session.rounds.slice(0, -1);
    const remainingGroupNumbers = new Set(remainingRounds.map((r) => r.groupNumber));
    const updated: GameSession = {
      ...session,
      rounds: remainingRounds,
      groups: session.groups.filter((g) => remainingGroupNumbers.has(g.groupNumber)),
    };
    set({ sessions: sessions.map((s) => (s.id === sessionId ? updated : s)) });
    return { undone: true };
  },

  resetSession: async (sessionId) => {
    const { sessions, players } = get();
    const session = sessions.find((s) => s.id === sessionId);
    if (!session || session.rounds.length === 0) {
      return { reset: false };
    }
    const oldEffect = appliedStatsEffect(session);
    const reconciled = reconcilePlayerStats(players, oldEffect, null);
    try {
      await resetSessionRounds(sessionId, reconciled.changed);
    } catch {
      return { reset: false, error: 'Gagal mengreset sesi. Coba lagi.' };
    }
    const updated: GameSession = {
      ...session,
      rounds: [],
      groups: [],
      status: 'ongoing',
      winnerPlayerId: undefined,
      statsEffect: null,
    };
    set({
      players: reconciled.players,
      sessions: sessions.map((s) => (s.id === sessionId ? updated : s)),
    });
    return { reset: true };
  },

  deleteSession: async (sessionId) => {
    const { sessions, players } = get();
    const session = sessions.find((s) => s.id === sessionId);
    const oldEffect = session ? appliedStatsEffect(session) : null;
    const reconciled = reconcilePlayerStats(players, oldEffect, null);
    try {
      await deleteSessionRow(sessionId, reconciled.changed);
    } catch {
      return 'Gagal menghapus sesi. Coba lagi.';
    }
    set({
      players: reconciled.players,
      sessions: get().sessions.filter((s) => s.id !== sessionId),
    });
    return null;
  },

  applySnapshot: async (players, sessions) => {
    try {
      await replaceAllData(players, sessions);
    } catch {
      return 'Gagal memulihkan cadangan. Data lokal tidak diubah.';
    }
    set({ players, sessions, loadError: null });
    return null;
  },
}));

/** Selektor: sesi aktif berdasarkan id. */
export function selectSession(sessions: GameSession[], id: string | undefined) {
  return sessions.find((s) => s.id === id);
}

/** Nama pemain berdasarkan id (fallback '-'). */
export function playerName(players: Player[], id: string): string {
  return players.find((p) => p.id === id)?.name ?? '-';
}
