/** Lapisan SQLite: skema + CRUD. Sumber kebenaran persistensi (offline-first). */
import * as SQLite from 'expo-sqlite';
import { toPlayedAt, toRoundLocation } from './roundGroup';
import { buildDemoSeed, DEMO_SEED_KEY, shouldSeedDemoData } from './seed';
import { deriveStatsEffect, parseStatsEffectJson } from './sessionStats';
import type {
  AvatarColorStyle,
  GameSession,
  GeofenceEvent,
  GeofenceEventType,
  GeofenceZone,
  Participant,
  Player,
  Round,
  RoundGroup,
  SessionRules,
  Suit,
} from './types';

const AVATAR_STYLES: AvatarColorStyle[] = ['emerald', 'gold', 'crimson', 'slate'];

/** Jumlah maksimum riwayat geofence yang disimpan di perangkat. */
export const MAX_GEOFENCE_EVENTS = 200;

function toColorStyle(value: string | null): AvatarColorStyle {
  return AVATAR_STYLES.includes(value as AvatarColorStyle)
    ? (value as AvatarColorStyle)
    : 'emerald';
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('pentungscore.db')
      .then(async (db) => {
        await db.execAsync('PRAGMA journal_mode = WAL;');
        await db.execAsync('PRAGMA secure_delete = ON;');
        await migrate(db);
        return db;
      })
      .catch((error: unknown) => {
        // Jangan simpan promise yang sudah gagal: retry berikutnya harus membuka ulang DB.
        dbPromise = null;
        throw error;
      });
  }
  return dbPromise;
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      avatar_type TEXT NOT NULL,
      avatar_color TEXT,
      avatar_photo TEXT,
      suit TEXT NOT NULL,
      games_played INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      is_dealer INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL,
      target_enabled INTEGER NOT NULL DEFAULT 0,
      target_score INTEGER NOT NULL DEFAULT 500,
      winner_id TEXT,
      stats_effect_json TEXT
    );
    CREATE TABLE IF NOT EXISTS participants (
      session_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      seat_order INTEGER NOT NULL,
      is_dealer INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (session_id, player_id)
    );
    CREATE TABLE IF NOT EXISTS rounds (
      session_id TEXT NOT NULL,
      round_number INTEGER NOT NULL,
      scores_json TEXT NOT NULL,
      group_number INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (session_id, round_number)
    );
    CREATE TABLE IF NOT EXISTS round_groups (
      session_id TEXT NOT NULL,
      group_number INTEGER NOT NULL,
      played_at TEXT,
      location_label TEXT,
      location_latitude REAL,
      location_longitude REAL,
      PRIMARY KEY (session_id, group_number)
    );
    CREATE TABLE IF NOT EXISTS template_cache (
      id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS geofence_zone (
      id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
      name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      radius REAL NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS geofence_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_geofence_events_occurred_at
      ON geofence_events (occurred_at DESC, id DESC);
    CREATE TABLE IF NOT EXISTS geofence_state (
      id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
      zone_signature TEXT NOT NULL,
      inside INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
  const roundColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(rounds)');
  if (!roundColumns.some((column) => column.name === 'group_number')) {
    await db.execAsync('ALTER TABLE rounds ADD COLUMN group_number INTEGER NOT NULL DEFAULT 1');
  }
  const sessionColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(sessions)');
  if (!sessionColumns.some((column) => column.name === 'stats_effect_json')) {
    await db.execAsync('ALTER TABLE sessions ADD COLUMN stats_effect_json TEXT');
  }
  await db.execAsync(
    `INSERT OR IGNORE INTO round_groups
      (session_id, group_number, played_at, location_label, location_latitude, location_longitude)
     SELECT DISTINCT session_id, group_number, NULL, NULL, NULL, NULL FROM rounds`,
  );
  // Bersihkan riwayat lama dari versi sebelum pruning diperkenalkan.
  await pruneGeofenceEventsWithDb(db);
}

interface PlayerRow {
  id: string;
  name: string;
  avatar_type: string;
  avatar_color: string | null;
  avatar_photo: string | null;
  suit: string;
  games_played: number;
  wins: number;
  is_dealer: number;
  created_at: string;
}

function rowToPlayer(row: PlayerRow): Player {
  return {
    id: row.id,
    name: row.name,
    avatar:
      row.avatar_type === 'photo'
        ? { type: 'photo', photoUri: row.avatar_photo ?? '' }
        : { type: 'initials', colorStyle: toColorStyle(row.avatar_color) },
    suit: row.suit as Suit,
    gamesPlayed: row.games_played,
    wins: row.wins,
    isDealer: row.is_dealer === 1,
    createdAt: row.created_at,
  };
}

export async function fetchPlayers(): Promise<Player[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<PlayerRow>(
    'SELECT * FROM players ORDER BY created_at ASC',
  );
  return rows.map(rowToPlayer);
}

async function insertPlayerRow(db: SQLite.SQLiteDatabase, p: Player): Promise<void> {
  await db.runAsync(
    `INSERT INTO players (id, name, avatar_type, avatar_color, avatar_photo, suit, games_played, wins, is_dealer, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    p.id,
    p.name,
    p.avatar.type,
    p.avatar.type === 'initials' ? p.avatar.colorStyle : null,
    p.avatar.type === 'photo' ? p.avatar.photoUri : null,
    p.suit,
    p.gamesPlayed,
    p.wins,
    p.isDealer ? 1 : 0,
    p.createdAt,
  );
}

export async function insertPlayer(p: Player): Promise<void> {
  await insertPlayerRow(await getDb(), p);
}

async function updatePlayerRow(db: SQLite.SQLiteDatabase, p: Player): Promise<void> {
  await db.runAsync(
    `UPDATE players SET name = ?, avatar_type = ?, avatar_color = ?, avatar_photo = ?,
     suit = ?, games_played = ?, wins = ?, is_dealer = ? WHERE id = ?`,
    p.name,
    p.avatar.type,
    p.avatar.type === 'initials' ? p.avatar.colorStyle : null,
    p.avatar.type === 'photo' ? p.avatar.photoUri : null,
    p.suit,
    p.gamesPlayed,
    p.wins,
    p.isDealer ? 1 : 0,
    p.id,
  );
}

export async function updatePlayer(p: Player): Promise<void> {
  const db = await getDb();
  await updatePlayerRow(db, p);
}

export async function clearDealerExcept(playerId: string | null): Promise<void> {
  const db = await getDb();
  if (playerId) {
    await db.runAsync('UPDATE players SET is_dealer = CASE WHEN id = ? THEN 1 ELSE 0 END', playerId);
  } else {
    await db.runAsync('UPDATE players SET is_dealer = 0');
  }
}

export async function deletePlayerRow(playerId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM players WHERE id = ?', playerId);
}

interface SessionRow {
  id: string;
  title: string;
  created_at: string;
  status: string;
  target_enabled: number;
  target_score: number;
  winner_id: string | null;
  stats_effect_json: string | null;
}

interface ParticipantRow {
  player_id: string;
  seat_order: number;
  is_dealer: number;
  is_active: number;
}

interface RoundRow {
  round_number: number;
  scores_json: string;
  group_number: number;
}

interface RoundGroupRow {
  group_number: number;
  played_at: string | null;
  location_label: string | null;
  location_latitude: number | null;
  location_longitude: number | null;
}

export async function fetchSessions(): Promise<GameSession[]> {
  const db = await getDb();
  const sessionRows = await db.getAllAsync<SessionRow>(
    'SELECT * FROM sessions ORDER BY created_at DESC',
  );
  const sessions: GameSession[] = [];
  for (const s of sessionRows) {
    const partRows = await db.getAllAsync<ParticipantRow>(
      'SELECT player_id, seat_order, is_dealer, is_active FROM participants WHERE session_id = ? ORDER BY seat_order ASC',
      s.id,
    );
    const roundRows = await db.getAllAsync<RoundRow>(
      'SELECT round_number, scores_json, group_number FROM rounds WHERE session_id = ? ORDER BY round_number ASC',
      s.id,
    );
    const groupRows = await db.getAllAsync<RoundGroupRow>(
      `SELECT group_number, played_at, location_label, location_latitude, location_longitude
       FROM round_groups WHERE session_id = ? ORDER BY group_number ASC`,
      s.id,
    );
    const participants: Participant[] = partRows.map((r) => ({
      playerId: r.player_id,
      seatOrder: r.seat_order,
      isDealer: r.is_dealer === 1,
      isActive: r.is_active === 1,
    }));
    const rounds: Round[] = roundRows.map((r) => ({
      roundNumber: r.round_number,
      scores: JSON.parse(r.scores_json) as Record<string, number>,
      groupNumber: r.group_number,
    }));
    const groups: RoundGroup[] = groupRows.map((g) => ({
      groupNumber: g.group_number,
      playedAt: toPlayedAt(g.played_at),
      location: toRoundLocation({
        label: g.location_label,
        latitude: g.location_latitude,
        longitude: g.location_longitude,
      }),
    }));
    const rules: SessionRules = {
      targetScoreEnabled: s.target_enabled === 1,
      targetScore: s.target_score,
    };
    const winnerPlayerId = s.winner_id ?? undefined;
    const storedEffect = parseStatsEffectJson(s.stats_effect_json);
    const statsEffect =
      s.status === 'completed'
        ? storedEffect ?? deriveStatsEffect(rounds, winnerPlayerId)
        : null;
    sessions.push({
      id: s.id,
      title: s.title,
      createdAt: s.created_at,
      status: s.status as GameSession['status'],
      participants,
      rules,
      rounds,
      groups,
      winnerPlayerId,
      statsEffect,
    });
  }
  return sessions;
}

async function insertSessionRow(db: SQLite.SQLiteDatabase, s: GameSession): Promise<void> {
  await db.runAsync(
    `INSERT INTO sessions (id, title, created_at, status, target_enabled, target_score, winner_id, stats_effect_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    s.id,
    s.title,
    s.createdAt,
    s.status,
    s.rules.targetScoreEnabled ? 1 : 0,
    s.rules.targetScore,
    s.winnerPlayerId ?? null,
    s.statsEffect ? JSON.stringify(s.statsEffect) : null,
  );
  for (const p of s.participants) {
    await db.runAsync(
      `INSERT INTO participants (session_id, player_id, seat_order, is_dealer, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      s.id,
      p.playerId,
      p.seatOrder,
      p.isDealer ? 1 : 0,
      p.isActive ? 1 : 0,
    );
  }
}

export async function insertSession(s: GameSession): Promise<void> {
  await insertSessionRow(await getDb(), s);
}

async function updateSessionMetaRow(db: SQLite.SQLiteDatabase, s: GameSession): Promise<void> {
  await db.runAsync(
    'UPDATE sessions SET title = ?, status = ?, winner_id = ?, stats_effect_json = ? WHERE id = ?',
    s.title,
    s.status,
    s.winnerPlayerId ?? null,
    s.statsEffect ? JSON.stringify(s.statsEffect) : null,
    s.id,
  );
}

export async function updateSessionMeta(s: GameSession): Promise<void> {
  const db = await getDb();
  await updateSessionMetaRow(db, s);
}

async function insertRoundRow(
  db: SQLite.SQLiteDatabase,
  sessionId: string,
  roundNumber: number,
  scores: Record<string, number>,
  groupNumber: number,
): Promise<void> {
  await db.runAsync(
    'INSERT INTO rounds (session_id, round_number, scores_json, group_number) VALUES (?, ?, ?, ?)',
    sessionId,
    roundNumber,
    JSON.stringify(scores),
    groupNumber,
  );
}

async function insertRoundGroupRow(
  db: SQLite.SQLiteDatabase,
  sessionId: string,
  group: RoundGroup,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO round_groups (session_id, group_number, played_at, location_label, location_latitude, location_longitude)
     VALUES (?, ?, ?, ?, ?, ?)`,
    sessionId,
    group.groupNumber,
    group.playedAt,
    group.location?.label ?? null,
    group.location?.latitude ?? null,
    group.location?.longitude ?? null,
  );
}

export async function insertRoundGroupWithRound(
  sessionId: string,
  group: RoundGroup,
  roundNumber: number,
  scores: Record<string, number>,
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await insertRoundGroupRow(db, sessionId, group);
    await insertRoundRow(db, sessionId, roundNumber, scores, group.groupNumber);
  });
}

export async function insertRound(
  sessionId: string,
  roundNumber: number,
  scores: Record<string, number>,
  groupNumber: number,
): Promise<void> {
  const db = await getDb();
  await insertRoundRow(db, sessionId, roundNumber, scores, groupNumber);
}

export async function updateRoundGroupRow(sessionId: string, group: RoundGroup): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync(
    `UPDATE round_groups SET played_at = ?, location_label = ?, location_latitude = ?, location_longitude = ?
     WHERE session_id = ? AND group_number = ?`,
    group.playedAt,
    group.location?.label ?? null,
    group.location?.latitude ?? null,
    group.location?.longitude ?? null,
    sessionId,
    group.groupNumber,
  );
  if (result.changes === 0) throw new Error('Babak tidak ditemukan.');
}

export async function updateRound(
  sessionId: string,
  roundNumber: number,
  scores: Record<string, number>,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE rounds SET scores_json = ? WHERE session_id = ? AND round_number = ?',
    JSON.stringify(scores),
    sessionId,
    roundNumber,
  );
}

export async function deleteLastRound(sessionId: string, roundNumber: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{ group_number: number }>(
      'SELECT group_number FROM rounds WHERE session_id = ? AND round_number = ?',
      sessionId,
      roundNumber,
    );
    await db.runAsync(
      'DELETE FROM rounds WHERE session_id = ? AND round_number = ?',
      sessionId,
      roundNumber,
    );
    if (row) {
      await db.runAsync(
        `DELETE FROM round_groups WHERE session_id = ? AND group_number = ?
         AND NOT EXISTS (SELECT 1 FROM rounds WHERE session_id = ? AND group_number = ?)`,
        sessionId,
        row.group_number,
        sessionId,
        row.group_number,
      );
    }
  });
}

export interface RoundNumberChange {
  roundNumber: number;
  newRoundNumber: number;
}

export async function deleteRoundGroupAndSave(
  sessionId: string,
  groupNumber: number,
  renumbering: RoundNumberChange[],
  session: GameSession,
  changedPlayers: Player[],
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'DELETE FROM rounds WHERE session_id = ? AND group_number = ?',
      sessionId,
      groupNumber,
    );
    await db.runAsync(
      'DELETE FROM round_groups WHERE session_id = ? AND group_number = ?',
      sessionId,
      groupNumber,
    );
    const ordered = [...renumbering].sort((a, b) => a.roundNumber - b.roundNumber);
    for (const change of ordered) {
      await db.runAsync(
        'UPDATE rounds SET round_number = ? WHERE session_id = ? AND round_number = ?',
        change.newRoundNumber,
        sessionId,
        change.roundNumber,
      );
    }
    await updateSessionMetaRow(db, session);
    for (const player of changedPlayers) await updatePlayerRow(db, player);
  });
}

export async function resetSessionRounds(
  sessionId: string,
  changedPlayers: Player[] = [],
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM rounds WHERE session_id = ?', sessionId);
    await db.runAsync('DELETE FROM round_groups WHERE session_id = ?', sessionId);
    await db.runAsync(
      'UPDATE sessions SET status = ?, winner_id = ?, stats_effect_json = ? WHERE id = ?',
      'ongoing',
      null,
      null,
      sessionId,
    );
    for (const player of changedPlayers) await updatePlayerRow(db, player);
  });
}

export async function deleteSessionRow(
  sessionId: string,
  changedPlayers: Player[] = [],
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM rounds WHERE session_id = ?', sessionId);
    await db.runAsync('DELETE FROM round_groups WHERE session_id = ?', sessionId);
    await db.runAsync('DELETE FROM participants WHERE session_id = ?', sessionId);
    await db.runAsync('DELETE FROM sessions WHERE id = ?', sessionId);
    for (const player of changedPlayers) await updatePlayerRow(db, player);
  });
}

/** Cache JSON daftar template terakhir agar bagian template tetap tampil offline. */
export interface TemplateCacheEntry {
  payload: string;
  updatedAt: string;
}

export async function readTemplateCache(): Promise<TemplateCacheEntry | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string; updated_at: string }>(
    'SELECT payload, updated_at FROM template_cache WHERE id = 1',
  );
  if (!row) return null;
  return { payload: row.payload, updatedAt: row.updated_at };
}

export async function writeTemplateCache(payload: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO template_cache (id, payload, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
    payload,
    new Date().toISOString(),
  );
}

interface GeofenceZoneRow {
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
  enabled: number;
  updated_at: string;
}

export async function readGeofenceZone(): Promise<GeofenceZone | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<GeofenceZoneRow>(
    'SELECT name, latitude, longitude, radius, enabled, updated_at FROM geofence_zone WHERE id = 1',
  );
  if (!row) return null;
  return {
    name: row.name,
    latitude: row.latitude,
    longitude: row.longitude,
    radius: row.radius,
    enabled: row.enabled === 1,
    updatedAt: row.updated_at,
  };
}

async function saveGeofenceZoneRow(
  db: SQLite.SQLiteDatabase,
  zone: GeofenceZone,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO geofence_zone (id, name, latitude, longitude, radius, enabled, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       latitude = excluded.latitude,
       longitude = excluded.longitude,
       radius = excluded.radius,
       enabled = excluded.enabled,
       updated_at = excluded.updated_at`,
    zone.name,
    zone.latitude,
    zone.longitude,
    zone.radius,
    zone.enabled ? 1 : 0,
    zone.updatedAt,
  );
}

export async function saveGeofenceZone(zone: GeofenceZone): Promise<void> {
  await saveGeofenceZoneRow(await getDb(), zone);
}

export async function deleteGeofenceZone(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM geofence_zone WHERE id = 1');
    await db.runAsync('DELETE FROM geofence_events');
    await db.runAsync('DELETE FROM geofence_state');
  });
}

interface GeofenceEventRow {
  id: number;
  type: string;
  latitude: number;
  longitude: number;
  occurred_at: string;
}

interface GeofenceStateRow {
  zone_signature: string;
  inside: number;
  updated_at: string;
}

export interface GeofenceTransitionInput {
  /** Signature area; berubah saat pusat/radius berubah. */
  zoneSignature: string;
  /** Status setelah transisi. */
  inside: boolean;
  latitude: number;
  longitude: number;
  occurredAt: string;
}

async function writeGeofenceState(
  db: SQLite.SQLiteDatabase,
  signature: string,
  inside: boolean,
  updatedAt: string,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO geofence_state (id, zone_signature, inside, updated_at)
     VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       zone_signature = excluded.zone_signature,
       inside = excluded.inside,
       updated_at = excluded.updated_at`,
    signature,
    inside ? 1 : 0,
    updatedAt,
  );
}

async function pruneGeofenceEventsWithDb(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.runAsync(
    `DELETE FROM geofence_events
     WHERE id NOT IN (
       SELECT id FROM geofence_events
       ORDER BY occurred_at DESC, id DESC
       LIMIT ?
     )`,
    MAX_GEOFENCE_EVENTS,
  );
}

/**
 * Catat transisi hanya bila status benar-benar berubah dari state terakhir.
 * Basis state disimpan di SQLite agar foreground dan background tidak
 * menghasilkan event ganda. Observasi pertama hanya menjadi baseline.
 */
export async function recordGeofenceTransition(
  input: GeofenceTransitionInput,
): Promise<GeofenceEvent | null> {
  if (!input.zoneSignature) return null;
  const db = await getDb();
  let inserted: GeofenceEvent | null = null;

  await db.withTransactionAsync(async () => {
    const state = await db.getFirstAsync<GeofenceStateRow>(
      'SELECT zone_signature, inside, updated_at FROM geofence_state WHERE id = 1',
    );
    if (!state || state.zone_signature !== input.zoneSignature) {
      await writeGeofenceState(db, input.zoneSignature, input.inside, input.occurredAt);
      return;
    }
    if ((state.inside === 1) === input.inside) return;

    const type: GeofenceEventType = input.inside ? 'enter' : 'exit';
    const result = await db.runAsync(
      'INSERT INTO geofence_events (type, latitude, longitude, occurred_at) VALUES (?, ?, ?, ?)',
      type,
      input.latitude,
      input.longitude,
      input.occurredAt,
    );
    inserted = {
      id: Number(result.lastInsertRowId),
      type,
      latitude: input.latitude,
      longitude: input.longitude,
      occurredAt: input.occurredAt,
    };
    await writeGeofenceState(db, input.zoneSignature, input.inside, input.occurredAt);
    await pruneGeofenceEventsWithDb(db);
  });

  return inserted;
}

export async function fetchGeofenceEvents(limit = 20): Promise<GeofenceEvent[]> {
  const db = await getDb();
  const safeLimit = Number.isFinite(limit)
    ? Math.min(MAX_GEOFENCE_EVENTS, Math.max(1, Math.floor(limit)))
    : 20;
  const rows = await db.getAllAsync<GeofenceEventRow>(
    'SELECT id, type, latitude, longitude, occurred_at FROM geofence_events ORDER BY occurred_at DESC, id DESC LIMIT ?',
    safeLimit,
  );
  return rows.map((row) => ({
    id: row.id,
    type: row.type as GeofenceEventType,
    latitude: row.latitude,
    longitude: row.longitude,
    occurredAt: row.occurred_at,
  }));
}

export async function clearGeofenceEvents(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM geofence_events');
}

export async function clearGeofenceState(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM geofence_state');
}

/**
 * Isi data contoh sekali saat database lokal masih kosong. Marker di app_meta
 * mencegah pengisian ulang setelah pengguna menghapus data.
 */
export async function seedDemoDataIfNeeded(): Promise<void> {
  const db = await getDb();
  const marker = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_meta WHERE key = ?',
    DEMO_SEED_KEY,
  );
  const counts = await db.getFirstAsync<{ players: number; sessions: number; zones: number }>(
    `SELECT
      (SELECT COUNT(*) FROM players) AS players,
      (SELECT COUNT(*) FROM sessions) AS sessions,
      (SELECT COUNT(*) FROM geofence_zone) AS zones`,
  );
  const shouldSeed = shouldSeedDemoData({
    seeded: Boolean(marker),
    players: Number(counts?.players ?? 0),
    sessions: Number(counts?.sessions ?? 0),
    zones: Number(counts?.zones ?? 0),
  });
  if (!shouldSeed) {
    if (!marker) {
      await db.runAsync(
        'INSERT OR IGNORE INTO app_meta (key, value) VALUES (?, ?)',
        DEMO_SEED_KEY,
        new Date().toISOString(),
      );
    }
    return;
  }

  const seed = buildDemoSeed();
  await db.withTransactionAsync(async () => {
    for (const player of seed.players) await insertPlayerRow(db, player);
    for (const session of seed.sessions) {
      await insertSessionRow(db, session);
      for (const group of session.groups) await insertRoundGroupRow(db, session.id, group);
      for (const round of session.rounds) {
        await insertRoundRow(db, session.id, round.roundNumber, round.scores, round.groupNumber);
      }
    }
    await saveGeofenceZoneRow(db, seed.zone);
    for (const event of seed.events) {
      await db.runAsync(
        'INSERT INTO geofence_events (type, latitude, longitude, occurred_at) VALUES (?, ?, ?, ?)',
        event.type,
        event.latitude,
        event.longitude,
        event.occurredAt,
      );
    }
    await db.runAsync(
      `INSERT INTO template_cache (id, payload, updated_at) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      JSON.stringify(seed.templates),
      new Date().toISOString(),
    );
    await db.runAsync(
      'INSERT INTO app_meta (key, value) VALUES (?, ?)',
      DEMO_SEED_KEY,
      new Date().toISOString(),
    );
  });
}

/** Ganti seluruh data lokal dengan snapshot cloud (pulihkan cadangan). */
export async function replaceAllData(players: Player[], sessions: GameSession[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM rounds');
    await db.runAsync('DELETE FROM round_groups');
    await db.runAsync('DELETE FROM participants');
    await db.runAsync('DELETE FROM sessions');
    await db.runAsync('DELETE FROM players');
  });
  for (const player of players) await insertPlayer(player);
  for (const session of sessions) {
    await insertSession(session);
    for (const group of session.groups) await insertRoundGroupRow(db, session.id, group);
    for (const round of session.rounds) {
      await insertRound(session.id, round.roundNumber, round.scores, round.groupNumber);
    }
  }
}
