import {
  formatGroupMeta,
  formatPlayedAtId,
  formatUndoRoundMessage,
  groupRounds,
  nextGroupNumber,
  toPlayedAt,
  toRoundLocation,
} from '../roundGroup';
import type { Round, RoundGroup } from '../types';

const PLAYED_AT = new Date(2026, 11, 28, 19, 30).toISOString();

function makeGroup(groupNumber: number): RoundGroup {
  return { groupNumber, playedAt: null, location: null };
}

function makeRound(roundNumber: number, groupNumber: number): Round {
  return { roundNumber, groupNumber, scores: {} };
}

describe('toPlayedAt', () => {
  it('mengembalikan ISO untuk tanggal valid dan null untuk selainnya', () => {
    expect(toPlayedAt(PLAYED_AT)).toBe(PLAYED_AT);
    expect(toPlayedAt('2026-12-28T12:30:00.000Z')).toBe('2026-12-28T12:30:00.000Z');
    expect(toPlayedAt('bukan tanggal')).toBeNull();
    expect(toPlayedAt('')).toBeNull();
    expect(toPlayedAt(null)).toBeNull();
    expect(toPlayedAt(123)).toBeNull();
  });
});

describe('toRoundLocation', () => {
  it('menormalisasi label dan mempertahankan koordinat valid', () => {
    expect(
      toRoundLocation({ label: '  Rumah Andi ', latitude: -7.9, longitude: 112.6 }),
    ).toEqual({ label: 'Rumah Andi', latitude: -7.9, longitude: 112.6 });
  });

  it('memotong label panjang dan menolak label kosong', () => {
    expect(toRoundLocation({ label: 'x'.repeat(130) })).toEqual({ label: 'x'.repeat(120) });
    expect(toRoundLocation({ label: '   ' })).toBeNull();
    expect(toRoundLocation({})).toBeNull();
    expect(toRoundLocation(null)).toBeNull();
  });

  it('membuang koordinat di luar rentang atau parsial', () => {
    expect(toRoundLocation({ label: 'A', latitude: 91, longitude: 10 })).toEqual({ label: 'A' });
    expect(toRoundLocation({ label: 'A', latitude: -7.9 })).toEqual({ label: 'A' });
    expect(toRoundLocation({ label: 'A', latitude: 'x', longitude: 10 })).toEqual({ label: 'A' });
  });
});

describe('formatPlayedAtId', () => {
  it('memformat waktu lokal dan menangani nilai kosong', () => {
    expect(formatPlayedAtId(PLAYED_AT)).toBe('28 Des 2026, 19.30');
    expect(formatPlayedAtId(null)).toBe('');
    expect(formatPlayedAtId('invalid')).toBe('');
  });
});

describe('formatGroupMeta', () => {
  it('menggabungkan waktu dan lokasi dengan pemisah bullet', () => {
    expect(formatGroupMeta({ playedAt: PLAYED_AT, location: { label: 'Rumah Andi' } })).toBe(
      '28 Des 2026, 19.30 • Rumah Andi',
    );
    expect(formatGroupMeta({ playedAt: null, location: { label: 'Rumah Andi' } })).toBe(
      'Rumah Andi',
    );
    expect(formatGroupMeta({ playedAt: PLAYED_AT, location: null })).toBe('28 Des 2026, 19.30');
    expect(formatGroupMeta({ playedAt: null, location: null })).toBe('Atur waktu & lokasi');
  });
});

describe('nextGroupNumber', () => {
  it('mengambil nomor terbesar plus satu', () => {
    expect(nextGroupNumber([])).toBe(1);
    expect(nextGroupNumber([makeGroup(2), makeGroup(5)])).toBe(6);
  });
});

describe('groupRounds', () => {
  it('mengelompokkan ronde per babak berurutan dan membuang babak kosong', () => {
    const rounds = [
      makeRound(3, 2),
      makeRound(1, 1),
      makeRound(2, 2),
      makeRound(4, 1),
    ];
    const groups = [makeGroup(3), makeGroup(2), makeGroup(1)];
    const sections = groupRounds(rounds, groups);
    expect(sections.map((s) => s.group.groupNumber)).toEqual([1, 2]);
    expect(sections[0].rounds.map((r) => r.roundNumber)).toEqual([1, 4]);
    expect(sections[1].rounds.map((r) => r.roundNumber)).toEqual([3, 2]);
  });
});

describe('formatUndoRoundMessage', () => {
  it('menyebut babak ikut terhapus bila ronde sendirian di babaknya', () => {
    const session = {
      rounds: [makeRound(1, 1), makeRound(2, 2)],
      groups: [makeGroup(1), makeGroup(2)],
    };
    expect(formatUndoRoundMessage(session)).toBe(
      'Ronde 2 (satu-satunya di Babak 2) beserta skornya akan dihapus, dan Babak 2 ikut dihapus. Tindakan ini tidak bisa dibatalkan.',
    );
  });

  it('memakai pesan umum bila babak masih punya ronde lain', () => {
    const session = {
      rounds: [makeRound(1, 1), makeRound(2, 2), makeRound(3, 2)],
      groups: [makeGroup(1), makeGroup(2)],
    };
    expect(formatUndoRoundMessage(session)).toBe(
      'Ronde 3 beserta semua skornya akan dihapus. Tindakan ini tidak bisa dibatalkan.',
    );
  });
});
