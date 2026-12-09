const PAGE_SIZE = 24;
const MAX_IMAGE = 512 * 1024;
const MAX_BODY = MAX_IMAGE + 12000;
const UUID = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const WEBSITE = 'https://alepp23.github.io';

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function jpegDimensions(bytes) {
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return null;
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset++] !== 255) return null;
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (marker === 218 || marker === 217) break;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return null;
    if ([192, 193, 194].includes(marker)) {
      return { height: bytes[offset + 3] * 256 + bytes[offset + 4], width: bytes[offset + 5] * 256 + bytes[offset + 6] };
    }
    offset += length;
  }
  return null;
}

export function cleanText(value, maximum, fallback = '') {
  return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, maximum) || fallback : fallback;
}

async function hash(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2, '0')).join('');
}

async function quota(env, request, kind, maximum, duration) {
  const now = Date.now();
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const key = await hash(`${kind}:${ip}`);
  const row = await env.DB.prepare(`INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
    reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END RETURNING count`)
    .bind(key, now + duration, now, now, now + duration).first();
  if (row.count > maximum) throw new ApiError(429, 'Please wait a little before sharing another mask.');
  await env.DB.prepare('DELETE FROM rate_limits WHERE reset_at < ?').bind(now).run();
}

async function guest(env, request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
  if (!/^[a-f\d-]{36}\.[a-f\d-]{36}$/i.test(token)) throw new ApiError(401, 'Your guest session expired. Please try again.');
  const record = await env.DB.prepare('SELECT id FROM guests WHERE token_hash = ? AND expires_at > ?').bind(await hash(token), Date.now()).first();
  if (!record) throw new ApiError(401, 'Your guest session expired. Please try again.');
  return record.id;
}

async function boundedBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY) throw new ApiError(413, 'The mask image is too large. Please try saving it again.');
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, 'Choose a mask to share.');
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BODY) { await reader.cancel(); throw new ApiError(413, 'The mask image is too large.'); }
    chunks.push(value);
  }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
  return output;
}

async function api(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const json = (value, status = 200) => Response.json(value, { status });
  if (request.method === 'GET' && path === '/') return json({ name: 'Máscara Guest Archives', website: 'https://alepp23.github.io/Mascara/', guestUploads: true });
  if (request.method === 'POST' && path === '/api/guest') {
    await quota(env, request, 'sessions', 20, 3600000);
    const token = `${crypto.randomUUID()}.${crypto.randomUUID()}`;
    const id = crypto.randomUUID();
    const expiry = Date.now() + 365 * 86400000;
    await env.DB.prepare('INSERT INTO guests (id, token_hash, expires_at) VALUES (?, ?, ?)').bind(id, await hash(token), expiry).run();
    return json({ token }, 201);
  }
  if (request.method === 'GET' && path === '/api/masks') {
    const cursor = url.searchParams.get('cursor');
    let query = 'SELECT id, name, author, description, created_at FROM masks';
    let values = [];
    if (cursor) {
      const match = /^(\d{13})\.([a-f\d-]{36})$/i.exec(cursor);
      if (!match || !UUID.test(match[2])) throw new ApiError(400, 'Invalid collection page.');
      query += ' WHERE created_at < ? OR (created_at = ? AND id < ?)';
      values = [Number(match[1]), Number(match[1]), match[2]];
    }
    const { results } = await env.DB.prepare(`${query} ORDER BY created_at DESC, id DESC LIMIT ?`).bind(...values, PAGE_SIZE + 1).all();
    const rows = results.slice(0, PAGE_SIZE);
    const last = rows.at(-1);
    return json({ masks: rows.map(row => ({ id: row.id, name: row.name, author: row.author, description: row.description, createdAt: row.created_at, image: `/api/masks/${row.id}/image` })), nextCursor: results.length > PAGE_SIZE ? `${last.created_at}.${last.id}` : null });
  }
  const imageRoute = /^\/api\/masks\/([a-f\d-]{36})\/image$/i.exec(path);
  if (request.method === 'GET' && imageRoute && UUID.test(imageRoute[1])) {
    const object = await env.BUCKET.get(`${imageRoute[1]}.jpg`);
    if (!object) throw new ApiError(404, 'Mask image not found.');
    return new Response(object.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
  }
  if (request.method === 'POST' && path === '/api/masks') {
    const guestId = await guest(env, request);
    if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) throw new ApiError(415, 'Please share a JPG mask.');
    await quota(env, request, 'uploads', 10, 3600000);
    const body = await boundedBody(request);
    let form;
    try { form = await new Response(body, { headers: { 'Content-Type': request.headers.get('content-type') } }).formData(); }
    catch { throw new ApiError(400, 'The mask could not be read. Please try again.'); }
    if (form.get('website')) throw new ApiError(400, 'Could not publish mask.');
    const file = form.get('image');
    if (!file || typeof file.arrayBuffer !== 'function' || file.size > MAX_IMAGE || file.type !== 'image/jpeg') throw new ApiError(400, 'Please share a JPG smaller than 512 KB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const dimensions = jpegDimensions(bytes);
    if (!dimensions || dimensions.width !== 1024 || dimensions.height !== 1024) throw new ApiError(400, 'Please use a 1024 × 1024 JPG from the mask creator.');
    const name = cleanText(form.get('name'), 60, 'Untitled mask');
    const author = cleanText(form.get('author'), 40, 'Guest');
    const description = cleanText(form.get('description'), 500);
    const id = crypto.randomUUID();
    const now = Date.now();
    await env.BUCKET.put(`${id}.jpg`, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
    try {
      await env.DB.prepare('INSERT INTO masks (id, guest_id, name, author, description, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, guestId, name, author, description, now).run();
    } catch (error) { await env.BUCKET.delete(`${id}.jpg`); throw error; }
    return json({ id, name, author, description, createdAt: now, image: `/api/masks/${id}/image` }, 201);
  }
  const deleteRoute = /^\/api\/masks\/([a-f\d-]{36})$/i.exec(path);
  if (request.method === 'DELETE' && deleteRoute && UUID.test(deleteRoute[1])) {
    const guestId = await guest(env, request);
    const owner = await env.DB.prepare('SELECT guest_id FROM masks WHERE id = ?').bind(deleteRoute[1]).first();
    if (!owner || owner.guest_id !== guestId) throw new ApiError(404, 'This mask is not part of your guest session.');
    await env.DB.prepare('DELETE FROM masks WHERE id = ? AND guest_id = ?').bind(deleteRoute[1], guestId).run();
    await env.BUCKET.delete(`${deleteRoute[1]}.jpg`);
    return json({ removed: true });
  }
  throw new ApiError(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    const allowed = origin === WEBSITE || origin === url.origin;
    const headers = { 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
    if (allowed) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers });
    if (!['GET', 'HEAD'].includes(request.method) && !allowed) return Response.json({ error: 'Open Máscara to share a mask.' }, { status: 403, headers });
    try {
      const response = await api(request, env);
      for (const [key, value] of Object.entries(headers)) if (!response.headers.has(key)) response.headers.set(key, value);
      return response;
    } catch (error) {
      if (!(error instanceof ApiError)) console.error('Archives API failed', error);
      return Response.json({ error: error instanceof ApiError ? error.message : 'The collection is unavailable right now. Please try again.' }, { status: error.status || 500, headers });
    }
  },
};
