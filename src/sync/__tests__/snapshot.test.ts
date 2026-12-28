import { parseSnapshot } from '../snapshot';

const validPlayer = {
  id: 'p1',
  name: 'Andi',
  avatar: { type: 'initials', colorStyle: 'gold' },
  suit: '♥',
  gamesPlayed: 2,
  wins: 1,
  isDealer: true,
  createdAt: '2024-01-01T00:00:00.000Z',
};

const validSession = {
  id: 's1',
  title: 'Game #1',
  createdAt: '2024-01-02T00:00:00.000Z',
  status: 'completed',
  participants: [{ playerId: 'p1', seatOrder: 1, isDealer: true, isActive: true }],
  rules: { targetScoreEnabled: true, targetScore: 500 },
  rounds: [{ roundNumber: 1, scores: { p1: 40 } }],
  winnerPlayerId: 'p1',
};

describe('parseSnapshot', () => {
  it('mengembalikan pemain & sesi valid', () => {
    const snapshot = parseSnapshot({ players: [validPlayer], sessions: [validSession] });
    expect(snapshot.players).toHaveLength(1);
    expect(snapshot.players[0].avatar).toEqual({ type: 'initials', colorStyle: 'gold' });
    expect(snapshot.sessions[0].rounds[0].scores).toEqual({ p1: 40 });
    expect(snapshot.sessions[0].winnerPlayerId).toBe('p1');
    expect(snapshot.sessions[0].statsEffect).toEqual({ playerIds: ['p1'], winnerId: 'p1' });
  });

  it('mempertahankan statsEffect baru dan membuangnya untuk sesi berjalan', () => {
    const snapshot = parseSnapshot({
      players: [validPlayer],
      sessions: [
        {
          ...validSession,
          statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
        },
        {
          ...validSession,
          id: 's2',
          status: 'ongoing',
          winnerPlayerId: undefined,
          statsEffect: { playerIds: ['p1'], winnerId: 'p1' },
        },
      ],
    });
    expect(snapshot.sessions.find((s) => s.id === 's1')?.statsEffect).toEqual({
      playerIds: ['p1'],
      winnerId: 'p1',
    });
    expect(snapshot.sessions.find((s) => s.id === 's2')?.statsEffect).toBeNull();
  });

  it('menurunkan statsEffect dari ronde bila jurnal snapshot rusak', () => {
    const snapshot = parseSnapshot({
      players: [validPlayer],
      sessions: [{ ...validSession, statsEffect: { playerIds: 'rusak' } }],
    });
    expect(snapshot.sessions[0].statsEffect).toEqual({ playerIds: ['p1'], winnerId: 'p1' });
  });

  it('mempertahankan babak, waktu, dan koordinat pada snapshot baru', () => {
    const playedAt = '2026-12-28T12:30:00.000Z';
    const snapshot = parseSnapshot({
      players: [validPlayer],
      sessions: [
        {
          ...validSession,
          groups: [
            {
              groupNumber: 1,
              playedAt,
              location: { label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 },
            },
            { groupNumber: 2, playedAt: null, location: { label: 'Area Bermain' } },
          ],
          rounds: [
            { roundNumber: 1, groupNumber: 1, scores: { p1: 40 } },
            { roundNumber: 2, groupNumber: 2, scores: { p1: -5 } },
          ],
        },
      ],
    });
    const session = snapshot.sessions[0];
    expect(session.groups).toEqual([
      {
        groupNumber: 1,
        playedAt,
        location: { label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 },
      },
      { groupNumber: 2, playedAt: null, location: { label: 'Area Bermain' } },
    ]);
    expect(session.rounds.map((r) => ({ n: r.roundNumber, g: r.groupNumber }))).toEqual([
      { n: 1, g: 1 },
      { n: 2, g: 2 },
    ]);
  });

  it('menormalkan snapshot lama tanpa babak menjadi satu babak kosong', () => {
    const snapshot = parseSnapshot({ players: [validPlayer], sessions: [validSession] });
    expect(snapshot.sessions[0].groups).toEqual([
      { groupNumber: 1, playedAt: null, location: null },
    ]);
    expect(snapshot.sessions[0].rounds.every((r) => r.groupNumber === 1)).toBe(true);
  });

  it('membuang koordinat tidak valid dan metadata rusak tanpa membuang label', () => {
    const snapshot = parseSnapshot({
      players: [validPlayer],
      sessions: [
        {
          ...validSession,
          groups: [
            {
              groupNumber: 1,
              playedAt: 'rusak',
              location: { label: 'Rumah', latitude: 91, longitude: 10 },
            },
            {
              groupNumber: 2,
              playedAt: '2026-12-28T12:30:00.000Z',
              location: { label: '   ' },
            },
            {
              groupNumber: 3,
              playedAt: null,
              location: { label: 'Parsial', latitude: -7.9 },
            },
          ],
          rounds: [
            { roundNumber: 1, groupNumber: 1, scores: { p1: 1 } },
            { roundNumber: 2, groupNumber: 2, scores: { p1: 2 } },
            { roundNumber: 3, groupNumber: 3, scores: { p1: 3 } },
          ],
        },
      ],
    });
    expect(snapshot.sessions[0].groups).toEqual([
      { groupNumber: 1, playedAt: null, location: { label: 'Rumah' } },
      {
        groupNumber: 2,
        playedAt: '2026-12-28T12:30:00.000Z',
        location: null,
      },
      { groupNumber: 3, playedAt: null, location: { label: 'Parsial' } },
    ]);
  });

  it('membuang babak kosong dan duplikat, membuat placeholder, serta kosong tanpa ronde', () => {
    const snapshot = parseSnapshot({
      players: [validPlayer],
      sessions: [
        {
          ...validSession,
          id: 's1',
          groups: [
            { groupNumber: 1, playedAt: null, location: { label: 'Pertama' } },
            { groupNumber: 1, playedAt: null, location: { label: 'Duplikat' } },
            { groupNumber: 9, playedAt: null, location: { label: 'Kosong' } },
          ],
          rounds: [
            { roundNumber: 1, groupNumber: 1, scores: { p1: 1 } },
            { roundNumber: 2, groupNumber: 4, scores: { p1: 2 } },
          ],
        },
        {
          ...validSession,
          id: 's2',
          groups: [{ groupNumber: 1, playedAt: null, location: { label: 'Kosong' } }],
          rounds: [],
        },
      ],
    });
    const first = snapshot.sessions.find((s) => s.id === 's1');
    const second = snapshot.sessions.find((s) => s.id === 's2');
    expect(first?.groups).toEqual([
      { groupNumber: 1, playedAt: null, location: { label: 'Pertama' } },
      { groupNumber: 4, playedAt: null, location: null },
    ]);
    expect(second?.groups).toEqual([]);
  });

  it('memakai nomor babak terkecil yang valid sebagai fallback ronde tanpa babak', () => {
    const snapshot = parseSnapshot({
      players: [validPlayer],
      sessions: [
        {
          ...validSession,
          groups: [
            { groupNumber: 5, playedAt: null, location: null },
            { groupNumber: 2, playedAt: null, location: { label: 'Dua' } },
          ],
          rounds: [{ roundNumber: 1, scores: { p1: 1 } }],
        },
      ],
    });
    expect(snapshot.sessions[0].rounds[0].groupNumber).toBe(2);
    expect(snapshot.sessions[0].groups).toEqual([
      { groupNumber: 2, playedAt: null, location: { label: 'Dua' } },
    ]);
  });

  it('menolak payload yang bukan objek dengan dua array', () => {
    expect(() => parseSnapshot(null)).toThrow('tidak valid');
    expect(() => parseSnapshot({ players: [] })).toThrow('tidak valid');
  });

  it('menyaring item rusak, duplikat, dan peserta tanpa pemain', () => {
    const snapshot = parseSnapshot({
      players: [
        validPlayer,
        { ...validPlayer, name: 'Duplikat' },
        { id: 'p2', name: '   ' },
        { ...validPlayer, id: 'p3', gamesPlayed: -4, avatar: { type: 'photo', photoUri: '' } },
      ],
      sessions: [
        {
          ...validSession,
          participants: [
            { playerId: 'p1', seatOrder: 1, isDealer: false, isActive: true },
            { playerId: 'hilang', seatOrder: 2, isDealer: false, isActive: true },
          ],
          rounds: [
            { roundNumber: 1, scores: { p1: 10 } },
            { roundNumber: 1, scores: { p1: 99 } },
            { roundNumber: 0, scores: { p1: 5 } },
          ],
          winnerPlayerId: 'hilang',
        },
        { ...validSession, id: 's1', title: 'Duplikat sesi' },
      ],
    });

    expect(snapshot.players.map((p) => p.id)).toEqual(['p1', 'p3']);
    expect(snapshot.players[1].gamesPlayed).toBe(0);
    expect(snapshot.players[1].avatar).toEqual({ type: 'initials', colorStyle: 'emerald' });
    expect(snapshot.sessions).toHaveLength(1);
    expect(snapshot.sessions[0].participants.map((p) => p.playerId)).toEqual(['p1']);
    expect(snapshot.sessions[0].rounds).toHaveLength(1);
    expect(snapshot.sessions[0].winnerPlayerId).toBeUndefined();
  });
});
