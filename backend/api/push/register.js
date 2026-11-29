import { bearerUser } from '../../lib/auth.js';
import { db, query } from '../../lib/db.js';
import { json, methodNotAllowed, options, readJson } from '../../lib/http.js';

const TOKEN_PATTERN = /^Expo(nent)?PushToken\[[^\]]+\]$/;
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
const PLATFORMS = new Set(['ios', 'android', 'web', 'unknown']);
const MAX_DEVICE_NAME = 120;
const MAX_APP_VERSION = 40;

function normalizePlatform(value) {
  return typeof value === 'string' && PLATFORMS.has(value) ? value : 'unknown';
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text ? text.slice(0, maxLength) : null;
}

function maskToken(token) {
  if (typeof token !== 'string') return '';
  const match = /^(Expo(?:nent)?PushToken)\[(.+)\]$/.exec(token.trim());
  if (!match) return '***';
  const body = match[2];
  return body.length <= 8
    ? `${match[1]}[${body}]`
    : `${match[1]}[${body.slice(0, 4)}…${body.slice(-4)}]`;
}

/**
 * Registrasi token Expo Push per perangkat.
 *
 * POST   → upsert idempoten berdasarkan (user_id, device_id)
 * DELETE → hapus token perangkat milik user (dipanggil saat logout)
 * GET    → daftar perangkat terdaftar (token di-mask)
 */
export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return options();

    const user = await bearerUser(request);
    if (!user) return json(401, { error: 'Token tidak valid atau sudah kedaluwarsa.' });

    if (request.method === 'GET') {
      try {
        const rows = await db('push_tokens', {
          query: query({
            user_id: `eq.${user.id}`,
            select:
              'device_id,platform,device_name,app_version,expo_push_token,updated_at,last_seen_at',
            order: 'updated_at.desc',
          }),
        });
        return json(200, {
          devices: (Array.isArray(rows) ? rows : []).map((row) => ({
            deviceId: row.device_id,
            platform: row.platform,
            deviceName: row.device_name,
            appVersion: row.app_version,
            tokenPreview: maskToken(row.expo_push_token),
            updatedAt: row.updated_at,
            lastSeenAt: row.last_seen_at,
          })),
        });
      } catch (error) {
        console.error('Push token list failed:', error);
        return json(500, { error: 'Gagal memuat perangkat terdaftar. Coba lagi nanti.' });
      }
    }

    if (request.method === 'POST') {
      const body = await readJson(request);
      const expoPushToken =
        typeof body?.expoPushToken === 'string' ? body.expoPushToken.trim() : '';
      const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';

      if (!TOKEN_PATTERN.test(expoPushToken)) {
        return json(400, { error: 'expoPushToken tidak valid.' });
      }
      if (!DEVICE_ID_PATTERN.test(deviceId)) {
        return json(400, { error: 'deviceId tidak valid.' });
      }

      const platform = normalizePlatform(body?.platform);
      const deviceName = cleanText(body?.deviceName, MAX_DEVICE_NAME);
      const appVersion = cleanText(body?.appVersion, MAX_APP_VERSION);
      const now = new Date().toISOString();

      try {
        // Token Expo hanya boleh dimiliki satu baris. Bila token yang sama masih
        // tercatat pada device/akun lain (ganti akun atau token berputar), hapus
        // baris lama agar unique constraint tidak bentrok.
        await db('push_tokens', {
          method: 'DELETE',
          query: query({
            expo_push_token: `eq.${expoPushToken}`,
            device_id: `neq.${deviceId}`,
          }),
        });

        const rows = await db('push_tokens', {
          method: 'POST',
          query: query({ on_conflict: 'user_id,device_id' }),
          body: {
            user_id: user.id,
            device_id: deviceId,
            expo_push_token: expoPushToken,
            platform,
            device_name: deviceName,
            app_version: appVersion,
            updated_at: now,
            last_seen_at: now,
          },
          returning: true,
          prefer: 'resolution=merge-duplicates',
        });
        const row = Array.isArray(rows) ? rows[0] : null;
        return json(200, {
          ok: true,
          device: {
            deviceId: row?.device_id ?? deviceId,
            platform: row?.platform ?? platform,
            updatedAt: row?.updated_at ?? now,
          },
        });
      } catch (error) {
        console.error('Push token register failed:', error);
        return json(500, { error: 'Gagal menyimpan token notifikasi. Coba lagi nanti.' });
      }
    }

    if (request.method === 'DELETE') {
      const body = await readJson(request);
      const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';
      if (!DEVICE_ID_PATTERN.test(deviceId)) {
        return json(400, { error: 'deviceId tidak valid.' });
      }

      try {
        await db('push_tokens', {
          method: 'DELETE',
          query: query({ user_id: `eq.${user.id}`, device_id: `eq.${deviceId}` }),
        });
        return json(200, { ok: true });
      } catch (error) {
        console.error('Push token delete failed:', error);
        return json(500, { error: 'Gagal menghapus token notifikasi. Coba lagi nanti.' });
      }
    }

    return methodNotAllowed();
  },
};
