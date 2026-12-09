import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker, { jpegDimensions, cleanText } from '../worker/api.mjs';
const ORIGIN = 'https://alepp23.github.io';
const jpeg = new Uint8Array([255,216,255,192,0,11,8,4,0,4,0,1,1,17,0,255,217]);
function environment() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../drizzle/0000_archives.sql', import.meta.url), 'utf8'));
  const images = new Map();
  return { sql, images, DB: { prepare(query) { let args=[]; return { bind(...values) {args=values; return this;}, async first() {return sql.prepare(query).get(...args) || null;}, async all() {return {results:sql.prepare(query).all(...args)};}, async run() {return sql.prepare(query).run(...args);} }; } }, BUCKET: { async put(key, bytes) {images.set(key,bytes);}, async get(key) {return images.has(key)?{body:images.get(key)}:null;}, async delete(key) {images.delete(key);} } };
}
function call(env, path, options={}) {
  const headers = new Headers(options.headers);
  headers.set('Origin', ORIGIN);
  headers.set('CF-Connecting-IP', '192.0.2.20');
  return worker.fetch(new Request('https://archives.test'+path, {...options,headers}), env);
}
async function session(env) { const response=await call(env,'/api/guest',{method:'POST'}); assert.equal(response.status,201); return (await response.json()).token; }
function artwork(bytes=jpeg, type='image/jpeg') {
 const form=new FormData(); form.set('name',' Fuego '); form.set('author',''); form.set('description','My original mask'); form.set('image',new Blob([bytes],{type}),'mask.jpg'); return form;
}
test('guest upload is shared, persists, serves JPG, and can only be removed by its guest', async()=>{
 const env=environment(), token=await session(env);
 const published=await call(env,'/api/masks',{method:'POST',headers:{Authorization:'Bearer '+token},body:artwork()});
 assert.equal(published.status,201); const mask=await published.json(); assert.equal(mask.name,'Fuego'); assert.equal(mask.author,'Guest');
 const list=await (await call(env,'/api/masks')).json(); assert.equal(list.masks[0].id,mask.id);
 assert.equal(JSON.stringify(list).includes(token),false); assert.equal(JSON.stringify(list).includes('guest_id'),false);
 const image=await call(env,mask.image); assert.equal(image.headers.get('content-type'),'image/jpeg'); assert.deepEqual(new Uint8Array(await image.arrayBuffer()),jpeg);
 const stranger=await session(env);
 assert.equal((await call(env,'/api/masks/'+mask.id,{method:'DELETE',headers:{Authorization:'Bearer '+stranger}})).status,404);
 assert.equal((await call(env,'/api/masks/'+mask.id,{method:'DELETE',headers:{Authorization:'Bearer '+token}})).status,200);
 assert.equal((await (await call(env,'/api/masks')).json()).masks.length,0); assert.equal(env.images.size,0);
});
test('upload requires a server-issued guest session; origins and preflights are checked', async()=>{
 const env=environment();
 assert.equal((await call(env,'/api/masks',{method:'POST',body:artwork()})).status,401);
 const rejected=await worker.fetch(new Request('https://archives.test/api/guest',{method:'POST',headers:{Origin:'https://other.test'}}),env);
 assert.equal(rejected.status,403);
 const preflight=await call(env,'/api/masks',{method:'OPTIONS'}); assert.equal(preflight.status,204); assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),ORIGIN);
});
test('bad image types, oversized uploads, wrong dimensions, and malformed cursors fail',async()=>{
 const env=environment(),token=await session(env); const headers={Authorization:'Bearer '+token};
 assert.equal((await call(env,'/api/masks',{method:'POST',headers,body:artwork(new TextEncoder().encode('<svg/>'),'image/svg+xml')})).status,400);
 const wrong=jpeg.slice(); wrong[7]=0;
 assert.equal((await call(env,'/api/masks',{method:'POST',headers,body:artwork(wrong)})).status,400);
 assert.equal((await call(env,'/api/masks',{method:'POST',headers,body:artwork(new Uint8Array(550000))})).status,413);
 assert.equal((await call(env,'/api/masks?cursor=bad')).status,400);
 assert.equal(env.images.size,0);
 assert.equal(jpegDimensions(new Uint8Array([1,2,3])),null);
 assert.equal(cleanText('\u0000 Fuego ',60),'Fuego');
});
test('pagination returns every mask once when timestamps match', async()=>{
 const env=environment(); const insert=env.sql.prepare('INSERT INTO masks VALUES (?, ?, ?, ?, ?, ?)');
 for(let i=0;i<30;i++) insert.run(crypto.randomUUID(),'test','Mask '+i,'Guest','',1700000000000);
 const first=await (await call(env,'/api/masks')).json(); assert.equal(first.masks.length,24); assert.ok(first.nextCursor);
 const second=await (await call(env,'/api/masks?cursor='+first.nextCursor)).json(); assert.equal(second.masks.length,6); assert.equal(second.nextCursor,null);
 assert.equal(new Set([...first.masks,...second.masks].map(mask=>mask.id)).size,30);
});
test('guest session creation is rate limited',async()=>{
 const env=environment(); for(let i=0;i<20;i++) await session(env);
 assert.equal((await call(env,'/api/guest',{method:'POST'})).status,429);
});
