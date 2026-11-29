#!/usr/bin/env node
/**
 * Kirim notifikasi uji langsung ke Expo Push API (tanpa lewat backend).
 *
 * Pemakaian:
 *   EXPO_PUSH_TOKEN="ExponentPushToken[...]" node scripts/send-test-push.mjs
 *
 * Variabel opsional:
 *   TITLE, BODY, DATA (JSON string), CHANNEL_ID, EXPO_ACCESS_TOKEN
 */
const token = process.env.EXPO_PUSH_TOKEN?.trim();
if (!token) {
  console.error('EXPO_PUSH_TOKEN wajib diisi (contoh: ExponentPushToken[xxxx]).');
  process.exit(1);
}

let data = { url: '/(tabs)/saved' };
if (process.env.DATA) {
  try {
    data = JSON.parse(process.env.DATA);
  } catch {
    console.error('DATA harus berupa JSON yang valid.');
    process.exit(1);
  }
}

const message = {
  to: token,
  title: process.env.TITLE ?? 'Tes PentungScore',
  body: process.env.BODY ?? 'Notifikasi uji dari script backend.',
  sound: 'default',
  priority: 'high',
  channelId: process.env.CHANNEL_ID ?? 'pentungscore-push',
  data,
};

const headers = {
  Accept: 'application/json',
  'Content-Type': 'application/json',
};
if (process.env.EXPO_ACCESS_TOKEN) {
  headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
}

const response = await fetch('https://exp.host/--/api/v2/push/send', {
  method: 'POST',
  headers,
  body: JSON.stringify(message),
});

const text = await response.text();
console.log(`HTTP ${response.status}`);
console.log(text);

if (!response.ok) process.exit(1);
