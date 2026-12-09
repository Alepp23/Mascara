export const archiveOrigin = 'https://mascara-guest-archives.alifshahmi56.chatgpt.site';
const TOKEN_KEY = 'mascara-guest-token-v1';
const OWNED_KEY = 'mascara-owned-masks-v1';
let memoryToken;
const memoryOwned = new Set();

function saved(key) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key, value) { try { localStorage.setItem(key, value); } catch { /* The session still works with browser storage disabled. */ } }
export function ownsMask(id) {
  try { return memoryOwned.has(id) || JSON.parse(saved(OWNED_KEY) || '[]').includes(id); } catch { return memoryOwned.has(id); }
}
function remember(id) {
  memoryOwned.add(id);
  let ids;
  try { ids = JSON.parse(saved(OWNED_KEY) || '[]'); } catch { ids = []; }
  save(OWNED_KEY, JSON.stringify([...new Set([...(Array.isArray(ids) ? ids : []), ...memoryOwned])].slice(-200)));
}

async function request(path, options = {}, fetcher = fetch) {
  const response = await fetcher(new URL(path, archiveOrigin).href, { ...options, signal: AbortSignal.timeout(20000) });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(typeof body.error === 'string' ? body.error : 'The collection is unavailable. Please try again.');
    error.status = response.status;
    throw error;
  }
  return body;
}

export function parseMask(mask) {
  if (!mask || typeof mask.id !== 'string' || !/^[a-f\d-]{36}$/i.test(mask.id) || typeof mask.name !== 'string' || typeof mask.author !== 'string') return null;
  const image = new URL(`/api/masks/${mask.id}/image`, archiveOrigin).href;
  return { id: mask.id, name: mask.name.slice(0, 60), author: mask.author.slice(0, 40), description: typeof mask.description === 'string' ? mask.description.slice(0, 500) : '', image };
}

export async function fetchArchivePage(cursor = null, fetcher = fetch) {
  const path = '/api/masks' + (cursor ? `?cursor=${encodeURIComponent(cursor)}` : '');
  const body = await request(path, {}, fetcher);
  if (!Array.isArray(body.masks)) throw new Error('The collection could not be read. Please try again.');
  return { masks: body.masks.map(parseMask).filter(Boolean), nextCursor: typeof body.nextCursor === 'string' ? body.nextCursor : null };
}

async function token(fetcher) {
  memoryToken ||= saved(TOKEN_KEY);
  if (!memoryToken) {
    const session = await request('/api/guest', { method: 'POST' }, fetcher);
    if (typeof session.token !== 'string') throw new Error('Could not start your guest session. Please try again.');
    memoryToken = session.token;
    save(TOKEN_KEY, memoryToken);
  }
  return memoryToken;
}

export async function publishMask({ image, name, author, description, website }, fetcher = fetch) {
  const form = new FormData();
  form.set('image', image, 'mascara-mask.jpg');
  form.set('name', name);
  form.set('author', author || 'Guest');
  form.set('description', description || '');
  form.set('website', website || '');
  const send = async () => request('/api/masks', { method: 'POST', headers: { Authorization: `Bearer ${await token(fetcher)}` }, body: form }, fetcher);
  let result;
  try { result = await send(); }
  catch (error) {
    if (error.status !== 401) throw error;
    memoryToken = undefined;
    save(TOKEN_KEY, '');
    result = await send();
  }
  const mask = parseMask(result);
  if (!mask) throw new Error('Could not confirm the published mask. Refresh Archives before trying again.');
  remember(mask.id);
  return mask;
}

export async function removeMask(id, fetcher = fetch) {
  const session = memoryToken || saved(TOKEN_KEY);
  if (!session) throw new Error('Open this mask in the browser you used to share it.');
  await request(`/api/masks/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session}` } }, fetcher);
}
