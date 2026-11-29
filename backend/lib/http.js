export function json(status, body) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Push-Secret',
      'Access-Control-Expose-Headers': 'Retry-After',
    },
  });
}

export function options() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Push-Secret',
      'Access-Control-Max-Age': '86400',
    },
  });
}

export async function readJson(request) {
  try {
    const value = await request.json();
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export function methodNotAllowed() {
  return json(405, { error: 'Metode request tidak didukung.' });
}

export function tooMany(retryAfterSeconds) {
  const response = json(429, {
    error: `Terlalu banyak percobaan. Coba lagi dalam ${retryAfterSeconds} detik.`,
  });
  response.headers.set('Retry-After', String(retryAfterSeconds));
  return response;
}
