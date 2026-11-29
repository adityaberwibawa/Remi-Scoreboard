import { db, query } from './db.js';

/**
 * Layanan pengiriman push notification lewat Expo Push Service.
 *
 * Backend sengaja tidak memakai dependency tambahan: Node 20 sudah punya
 * `fetch`, dan Expo Push API hanya butuh HTTPS POST. Kredensial FCM/APNs tetap
 * disimpan di proyek Expo (EAS), bukan di server ini.
 */
export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const PUSH_CHANNEL_ID = 'pentungscore-push';

const MAX_BATCH = 100;
const REQUEST_TIMEOUT_MS = 10_000;
const TOKEN_PATTERN = /^Expo(nent)?PushToken\[[^\]]+\]$/;

/** Token Expo yang valid: ExponentPushToken[...] atau ExpoPushToken[...]. */
export function isValidExpoPushToken(token) {
  return typeof token === 'string' && TOKEN_PATTERN.test(token.trim());
}

function pushHeaders() {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

function toMessage(message) {
  return {
    to: message.to,
    title: message.title,
    body: message.body,
    data: message.data ?? {},
    sound: message.sound ?? 'default',
    priority: message.priority ?? 'high',
    channelId: message.channelId ?? PUSH_CHANNEL_ID,
  };
}

async function postPushBatch(batch) {
  const response = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: pushHeaders(),
    body: JSON.stringify(batch),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  return { response, payload };
}

/**
 * Kirim pesan ke Expo Push API dalam batch maksimal 100.
 * Hasil selalu dipetakan kembali ke token asal agar pemanggil bisa menghapus
 * token yang sudah tidak terdaftar (DeviceNotRegistered).
 */
export async function sendExpoPushMessages(messages) {
  const valid = (Array.isArray(messages) ? messages : []).filter((message) =>
    isValidExpoPushToken(message?.to),
  );
  const results = [];
  const errors = [];

  if (valid.length === 0) {
    return {
      results,
      errors: [{ code: 'NO_VALID_TOKENS', message: 'Tidak ada token Expo yang valid.' }],
    };
  }

  for (let offset = 0; offset < valid.length; offset += MAX_BATCH) {
    const batch = valid.slice(offset, offset + MAX_BATCH);
    try {
      const { response, payload } = await postPushBatch(batch.map(toMessage));
      if (!response.ok) {
        const message =
          Array.isArray(payload?.errors) && payload.errors[0]?.message
            ? payload.errors[0].message
            : `Expo Push API menolak permintaan (HTTP ${response.status}).`;
        errors.push({ code: `HTTP_${response.status}`, message });
        continue;
      }

      const tickets = Array.isArray(payload?.data) ? payload.data : [];
      batch.forEach((message, index) => {
        results.push({ to: message.to, ticket: tickets[index] ?? null });
      });
      if (Array.isArray(payload?.errors)) errors.push(...payload.errors);
    } catch (error) {
      errors.push({
        code: 'NETWORK',
        message: error instanceof Error ? error.message : 'Gagal menghubungi Expo Push API.',
      });
    }
  }

  return { results, errors };
}

/** Tampilkan token dalam bentuk aman untuk respons API/log. */
export function maskExpoPushToken(token) {
  if (typeof token !== 'string') return '';
  const match = /^(Expo(?:nent)?PushToken)\[(.+)\]$/.exec(token.trim());
  if (!match) return '***';
  const body = match[2];
  if (body.length <= 8) return `${match[1]}[${body}]`;
  return `${match[1]}[${body.slice(0, 4)}…${body.slice(-4)}]`;
}

/** Token perangkat milik user, opsional difilter per device atau token. */
export async function getPushTokensForUser(userId, { deviceId, token } = {}) {
  const filters = {
    user_id: `eq.${userId}`,
    select: 'device_id,expo_push_token,platform,device_name,updated_at',
  };
  if (deviceId) filters.device_id = `eq.${deviceId}`;
  if (token) filters.expo_push_token = `eq.${token}`;

  const rows = await db('push_tokens', { query: query(filters) });
  return Array.isArray(rows) ? rows : [];
}

function summarize(results, errors) {
  const sent = results.filter((entry) => entry.ticket?.status === 'ok').length;
  const failed = results.length - sent;
  return {
    sent,
    failed,
    tickets: results.map((entry) => ({
      to: maskExpoPushToken(entry.to),
      status: entry.ticket?.status ?? 'unknown',
      ...(entry.ticket?.status === 'error'
        ? {
            message: entry.ticket?.message ?? 'Pengiriman gagal.',
            error: entry.ticket?.details?.error ?? null,
          }
        : {}),
    })),
    errors,
  };
}

/** Hapus token yang dilaporkan Expo sebagai DeviceNotRegistered. */
async function removeDeadTokens(userId, results) {
  const dead = results
    .filter(
      (entry) =>
        entry.ticket?.status === 'error' &&
        entry.ticket?.details?.error === 'DeviceNotRegistered',
    )
    .map((entry) => entry.to);

  if (dead.length === 0) return;

  await Promise.allSettled(
    dead.map((token) =>
      db('push_tokens', {
        method: 'DELETE',
        query: query({ user_id: `eq.${userId}`, expo_push_token: `eq.${token}` }),
      }),
    ),
  );
}

/** Kirim ke daftar token eksplisit (dipakai mode admin per token). */
export async function sendPushToTokens(tokens, payload) {
  const unique = [
    ...new Set((Array.isArray(tokens) ? tokens : []).filter(isValidExpoPushToken)),
  ];
  const messages = unique.map((token) => ({
    to: token,
    title: payload.title,
    body: payload.body,
    data: payload.data ?? {},
    channelId: PUSH_CHANNEL_ID,
  }));
  const { results, errors } = await sendExpoPushMessages(messages);
  return summarize(results, errors);
}

/** Kirim ke seluruh perangkat milik user (atau satu deviceId bila diberikan). */
export async function sendPushToUser(userId, payload, { deviceId, token } = {}) {
  const rows = await getPushTokensForUser(userId, { deviceId, token });
  const unique = [
    ...new Set(
      rows.map((row) => row.expo_push_token).filter(isValidExpoPushToken),
    ),
  ];

  if (unique.length === 0) {
    return { sent: 0, failed: 0, tickets: [], errors: [] };
  }

  const messages = unique.map((value) => ({
    to: value,
    title: payload.title,
    body: payload.body,
    data: payload.data ?? {},
    channelId: PUSH_CHANNEL_ID,
  }));
  const { results, errors } = await sendExpoPushMessages(messages);
  await removeDeadTokens(userId, results);
  return summarize(results, errors);
}
