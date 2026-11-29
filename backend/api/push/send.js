import { bearerUser } from '../../lib/auth.js';
import { json, methodNotAllowed, options, readJson } from '../../lib/http.js';
import {
  isValidExpoPushToken,
  sendPushToTokens,
  sendPushToUser,
} from '../../lib/push.js';

const MAX_TITLE = 100;
const MAX_BODY = 500;
const MAX_DATA_BYTES = 3000;
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

/** Perbandingan constant-time sederhana untuk secret admin. */
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function parsePayload(body) {
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const text = typeof body?.body === 'string' ? body.body.trim() : '';

  if (!title || title.length > MAX_TITLE) {
    return { error: `Judul notifikasi wajib diisi (maks. ${MAX_TITLE} karakter).` };
  }
  if (!text || text.length > MAX_BODY) {
    return { error: `Isi notifikasi wajib diisi (maks. ${MAX_BODY} karakter).` };
  }

  const data = body?.data ?? {};
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { error: 'data notifikasi harus berupa objek.' };
  }

  let size = 0;
  try {
    size = Buffer.byteLength(JSON.stringify(data), 'utf8');
  } catch {
    return { error: 'data notifikasi tidak valid.' };
  }
  if (size > MAX_DATA_BYTES) {
    return { error: 'data notifikasi terlalu besar (maks. 3 KB).' };
  }

  return { title, body: text, data };
}

/**
 * Kirim notifikasi push.
 *
 * Mode user (Authorization: Bearer <access token Supabase>):
 *   hanya mengirim ke perangkat milik user tersebut.
 *
 * Mode admin (X-Push-Secret: <PUSH_ADMIN_SECRET>):
 *   wajib menyertakan `userId` atau `token` eksplisit.
 */
export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return options();
    if (request.method !== 'POST') return methodNotAllowed();

    const body = await readJson(request);
    const payload = parsePayload(body);
    if (payload.error) return json(400, { error: payload.error });

    const adminSecret = process.env.PUSH_ADMIN_SECRET?.trim() ?? '';
    const providedSecret = request.headers.get('x-push-secret') ?? '';
    const isAdmin = adminSecret.length > 0 && safeEqual(adminSecret, providedSecret);

    try {
      if (isAdmin) {
        const token = typeof body?.token === 'string' ? body.token.trim() : '';
        if (token) {
          if (!isValidExpoPushToken(token)) {
            return json(400, { error: 'token tidak valid.' });
          }
          const result = await sendPushToTokens([token], payload);
          return json(200, { ok: true, mode: 'admin-token', ...result });
        }

        const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
        if (!userId) {
          return json(400, { error: 'userId atau token wajib diisi untuk mode admin.' });
        }
        const result = await sendPushToUser(userId, payload);
        return json(200, { ok: true, mode: 'admin-user', ...result });
      }

      const user = await bearerUser(request);
      if (!user) {
        return json(401, { error: 'Token tidak valid atau sudah kedaluwarsa.' });
      }

      const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';
      if (deviceId && !DEVICE_ID_PATTERN.test(deviceId)) {
        return json(400, { error: 'deviceId tidak valid.' });
      }

      const result = await sendPushToUser(user.id, payload, {
        deviceId: deviceId || undefined,
      });
      if (result.sent === 0 && result.failed === 0) {
        return json(409, {
          error: 'Belum ada perangkat terdaftar. Aktifkan notifikasi terlebih dahulu.',
        });
      }
      return json(200, { ok: true, mode: 'self', ...result });
    } catch (error) {
      console.error('Push send failed:', error);
      return json(500, { error: 'Gagal mengirim notifikasi. Coba lagi nanti.' });
    }
  },
};
