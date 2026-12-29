/** Data contoh yang diisi sekali saat database lokal masih kosong (pameran/demo). */
import { mapServerTemplateList, type SessionTemplate } from './api/dto';
import { MOCK_SERVER_TEMPLATES } from './api/mock';
import { deriveStatsEffect } from './sessionStats';
import type {
  AvatarColorStyle,
  GameSession,
  GeofenceEvent,
  GeofenceZone,
  Player,
  Round,
  RoundGroup,
  RoundLocation,
  Suit,
} from './types';

export const DEMO_SEED_KEY = 'demo_seeded_v1';

export interface SeedCheck {
  seeded: boolean;
  players: number;
  sessions: number;
  zones: number;
}

export function shouldSeedDemoData(check: SeedCheck): boolean {
  return !check.seeded && check.players === 0 && check.sessions === 0 && check.zones === 0;
}

const DAY_MS = 86_400_000;
const DEMO_ZONE_CENTER = { latitude: -7.953, longitude: 112.614 };

const PLAYER_SEEDS: { name: string; color: AvatarColorStyle }[] = [
  { name: 'Budi', color: 'emerald' },
  { name: 'Sari', color: 'gold' },
  { name: 'Andi', color: 'crimson' },
  { name: 'Maya', color: 'slate' },
  { name: 'Rizky', color: 'emerald' },
  { name: 'Dewi', color: 'gold' },
  { name: 'Agus', color: 'crimson' },
  { name: 'Putri', color: 'slate' },
];

function playerId(index: number): string {
  return `demo-p${index + 1}`;
}

function daysAgo(days: number, hour: number, minute = 0): string {
  const date = new Date(Date.now() - days * DAY_MS);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function makeRounds(
  participantIds: string[],
  scoreRows: number[][],
  groupNumbers?: number[],
): Round[] {
  return scoreRows.map((scores, index) => ({
    roundNumber: index + 1,
    scores: Object.fromEntries(participantIds.map((id, i) => [id, scores[i] ?? 0])),
    groupNumber: groupNumbers?.[index] ?? 1,
  }));
}

interface SessionSeed {
  id: string;
  title: string;
  createdAt: string;
  status: GameSession['status'];
  participantIds: string[];
  rules: GameSession['rules'];
  rounds: number[][];
  groupNumbers?: number[];
  groups: RoundGroup[];
  winnerId?: string;
}

function buildSession(seed: SessionSeed): GameSession {
  const rounds = makeRounds(seed.participantIds, seed.rounds, seed.groupNumbers);
  const completed = seed.status === 'completed';
  return {
    id: seed.id,
    title: seed.title,
    createdAt: seed.createdAt,
    status: seed.status,
    participants: seed.participantIds.map((id, index) => ({
      playerId: id,
      seatOrder: index + 1,
      isDealer: index === 0,
      isActive: true,
    })),
    rules: seed.rules,
    rounds,
    groups: seed.groups,
    winnerPlayerId: completed ? seed.winnerId : undefined,
    statsEffect: completed ? deriveStatsEffect(rounds, seed.winnerId) : null,
  };
}

function buildSessions(): GameSession[] {
  const rumahBudi: RoundLocation = {
    label: 'Rumah Budi',
    latitude: DEMO_ZONE_CENTER.latitude,
    longitude: DEMO_ZONE_CENTER.longitude,
  };
  const seeds: SessionSeed[] = [
    {
      id: 'demo-s1',
      title: 'Remi Keluarga Minggu',
      createdAt: daysAgo(25, 10),
      status: 'completed',
      participantIds: ['demo-p1', 'demo-p2', 'demo-p3', 'demo-p4'],
      rules: { targetScoreEnabled: true, targetScore: 500 },
      rounds: [
        [120, 80, 95, 60],
        [130, 100, 85, 110],
        [140, 70, 105, 90],
        [150, 115, 80, 70],
      ],
      groups: [{ groupNumber: 1, playedAt: daysAgo(25, 10, 15), location: rumahBudi }],
      winnerId: 'demo-p1',
    },
    {
      id: 'demo-s2',
      title: 'Mabar Komunitas',
      createdAt: daysAgo(18, 11, 30),
      status: 'completed',
      participantIds: ['demo-p2', 'demo-p3', 'demo-p5', 'demo-p6', 'demo-p7'],
      rules: { targetScoreEnabled: true, targetScore: 500 },
      rounds: [
        [90, 110, 75, 120, 60],
        [100, 95, 130, 85, 105],
        [115, 80, 90, 110, 125],
        [120, 105, 100, 95, 90],
        [110, 115, 95, 100, 105],
      ],
      groups: [
        {
          groupNumber: 1,
          playedAt: daysAgo(18, 11, 45),
          location: { label: 'Kafe Tepi Kota' },
        },
      ],
      winnerId: 'demo-p2',
    },
    {
      id: 'demo-s3',
      title: 'Turnamen Remi Kampus',
      createdAt: daysAgo(14, 13),
      status: 'completed',
      participantIds: ['demo-p1', 'demo-p4', 'demo-p5', 'demo-p8'],
      rules: { targetScoreEnabled: true, targetScore: 700 },
      rounds: [
        [120, 100, 90, 80],
        [110, 130, 85, 95],
        [100, 90, 125, 115],
        [130, 110, 95, 90],
        [115, 120, 100, 105],
        [125, 95, 110, 100],
      ],
      groups: [
        {
          groupNumber: 1,
          playedAt: daysAgo(14, 13, 10),
          location: { label: 'Gedung Student Center UMM' },
        },
      ],
      winnerId: 'demo-p1',
    },
    {
      id: 'demo-s4',
      title: 'Remi Santai Akhir Pekan',
      createdAt: daysAgo(10, 9),
      status: 'completed',
      participantIds: ['demo-p2', 'demo-p4', 'demo-p6', 'demo-p8'],
      rules: { targetScoreEnabled: true, targetScore: 250 },
      rounds: [
        [80, 95, 110, 70],
        [100, 85, 90, 105],
        [75, 100, 85, 95],
      ],
      groups: [{ groupNumber: 1, playedAt: daysAgo(10, 9, 20), location: null }],
      winnerId: 'demo-p6',
    },
    {
      id: 'demo-s5',
      title: 'Remi Malam Minggu',
      createdAt: daysAgo(7, 19, 30),
      status: 'completed',
      participantIds: ['demo-p1', 'demo-p3', 'demo-p6', 'demo-p7'],
      rules: { targetScoreEnabled: true, targetScore: 400 },
      rounds: [
        [100, 115, 80, 90],
        [95, 105, 120, 85],
        [110, 90, 95, 130],
        [120, 100, 85, 90],
      ],
      groups: [
        {
          groupNumber: 1,
          playedAt: daysAgo(7, 19, 40),
          location: { label: 'Rumah Maya' },
        },
      ],
      winnerId: 'demo-p1',
    },
    {
      id: 'demo-s6',
      title: 'Sesi Latihan Strategi',
      createdAt: daysAgo(3, 15),
      status: 'completed',
      participantIds: ['demo-p2', 'demo-p5', 'demo-p7', 'demo-p8'],
      rules: { targetScoreEnabled: true, targetScore: 800 },
      rounds: [
        [150, 120, 180, 140],
        [130, 160, 140, 170],
        [170, 150, 160, 130],
        [160, 140, 150, 190],
        [240, 180, 170, 160],
      ],
      groupNumbers: [1, 1, 2, 2, 2],
      groups: [
        {
          groupNumber: 1,
          playedAt: daysAgo(3, 15, 5),
          location: { label: 'Rumah Andi' },
        },
        {
          groupNumber: 2,
          playedAt: daysAgo(3, 16, 30),
          location: { label: 'Rumah Andi' },
        },
      ],
      winnerId: 'demo-p2',
    },
    {
      id: 'demo-s7',
      title: 'Remi Malam Ini',
      createdAt: daysAgo(1, 19, 30),
      status: 'ongoing',
      participantIds: ['demo-p1', 'demo-p2', 'demo-p3', 'demo-p4'],
      rules: { targetScoreEnabled: false, targetScore: 500 },
      rounds: [
        [110, 95, 120, 85],
        [105, 130, 90, 100],
      ],
      groups: [{ groupNumber: 1, playedAt: daysAgo(1, 19, 35), location: rumahBudi }],
    },
  ];
  return seeds.map(buildSession);
}

function buildPlayers(sessions: GameSession[]): Player[] {
  const stats = new Map<string, { games: number; wins: number }>();
  for (const session of sessions) {
    const effect = session.status === 'completed' ? session.statsEffect : null;
    if (!effect) continue;
    for (const id of effect.playerIds) {
      const entry = stats.get(id) ?? { games: 0, wins: 0 };
      entry.games += 1;
      stats.set(id, entry);
    }
    if (effect.winnerId) {
      const entry = stats.get(effect.winnerId) ?? { games: 0, wins: 0 };
      entry.wins += 1;
      stats.set(effect.winnerId, entry);
    }
  }
  const suits: Suit[] = ['♠', '♥', '♦', '♣'];
  return PLAYER_SEEDS.map((seed, index) => {
    const id = playerId(index);
    const entry = stats.get(id) ?? { games: 0, wins: 0 };
    return {
      id,
      name: seed.name,
      avatar: { type: 'initials', colorStyle: seed.color },
      suit: suits[index % suits.length],
      gamesPlayed: entry.games,
      wins: entry.wins,
      isDealer: index === 0,
      createdAt: new Date(Date.now() - (40 - index) * DAY_MS).toISOString(),
    };
  });
}

function buildZone(): GeofenceZone {
  return {
    name: 'Area Bermain Malang',
    latitude: DEMO_ZONE_CENTER.latitude,
    longitude: DEMO_ZONE_CENTER.longitude,
    radius: 300,
    enabled: true,
    updatedAt: new Date().toISOString(),
  };
}

function buildEvents(): Omit<GeofenceEvent, 'id'>[] {
  const offsets = [0.0004, -0.0003, 0.0002, -0.0005, 0.0003, -0.0002];
  const types: GeofenceEvent['type'][] = ['enter', 'exit', 'enter', 'exit', 'enter', 'exit'];
  return offsets.map((offset, index) => ({
    type: types[index],
    latitude: DEMO_ZONE_CENTER.latitude + offset,
    longitude: DEMO_ZONE_CENTER.longitude - offset,
    occurredAt: daysAgo(5 - Math.floor(index / 2), 19 + (index % 2), 10 + index * 5),
  }));
}

export interface DemoSeed {
  players: Player[];
  sessions: GameSession[];
  zone: GeofenceZone;
  events: Omit<GeofenceEvent, 'id'>[];
  templates: SessionTemplate[];
}

export function buildDemoSeed(): DemoSeed {
  const sessions = buildSessions();
  return {
    players: buildPlayers(sessions),
    sessions,
    zone: buildZone(),
    events: buildEvents(),
    templates: mapServerTemplateList(MOCK_SERVER_TEMPLATES),
  };
}
