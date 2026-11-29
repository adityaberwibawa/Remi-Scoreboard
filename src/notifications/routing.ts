/**
 * Parsing payload notifikasi → route expo-router.
 *
 * Backend boleh mengirim salah satu bentuk:
 * - data.url / data.route : "/game/abc123" atau "pentungscore://game/abc123"
 * - data.screen + data.sessionId / data.id
 * - data.sessionId saja (fallback ke /game/<id>)
 *
 * Hanya route yang dikenal yang diizinkan, sehingga payload tidak bisa
 * mengarahkan aplikasi ke URL eksternal atau skema berbahaya.
 */
const APP_SCHEME = 'pentungscore://';
const GAME_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const TAB_ROUTES: Record<string, string> = {
  home: '/(tabs)',
  index: '/(tabs)',
  saved: '/(tabs)/saved',
  players: '/(tabs)/players',
  location: '/(tabs)/location',
  account: '/(tabs)/account',
};

const STATIC_ROUTES = new Set([
  '/(tabs)',
  '/(tabs)/saved',
  '/(tabs)/players',
  '/(tabs)/location',
  '/(tabs)/account',
  '/create',
]);

function normalizePath(value: string): string | null {
  let path = value.trim();
  if (!path) return null;

  if (path.toLowerCase().startsWith(APP_SCHEME)) {
    path = path.slice(APP_SCHEME.length);
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(path)) {
    // Tolak http(s):, javascript:, file:, dan skema lain.
    return null;
  }

  if (!path.startsWith('/')) path = `/${path}`;
  if (path.startsWith('//')) return null;

  path = path.split(/[?#]/)[0];
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path;
}

function isValidTarget(path: string): boolean {
  if (STATIC_ROUTES.has(path)) return true;
  const match = /^\/game\/([^/]+)$/.exec(path);
  return Boolean(match && GAME_ID_PATTERN.test(match[1]));
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value.trim() : '';
}

function gameTarget(record: Record<string, unknown>): string | null {
  const id =
    readString(record, 'sessionId') ||
    readString(record, 'gameId') ||
    readString(record, 'id');
  return GAME_ID_PATTERN.test(id) ? `/game/${id}` : null;
}

/** null bila payload tidak berisi tujuan yang valid. */
export function parseNotificationTarget(data: unknown): string | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;

  for (const key of ['url', 'route']) {
    const value = readString(record, key);
    if (!value) continue;
    const path = normalizePath(value);
    if (path && isValidTarget(path)) return path;
  }

  const screen = readString(record, 'screen').toLowerCase();
  if (screen) {
    if (screen === 'game' || screen === 'session') return gameTarget(record);
    const tab = TAB_ROUTES[screen];
    if (tab) return tab;
    if (screen === 'create') return '/create';
  }

  // Fallback: payload hanya membawa ID sesi.
  return gameTarget(record);
}

interface NotificationResponseLike {
  notification: {
    request: {
      content: {
        data?: unknown;
      };
    };
  };
}

export function targetFromNotificationResponse(
  response: NotificationResponseLike | null | undefined,
): string | null {
  if (!response) return null;
  return parseNotificationTarget(response.notification.request.content.data);
}
