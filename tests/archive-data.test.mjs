import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMask, fetchArchivePage, publishMask, ownsMask, removeMask, archiveOrigin } from '../archive-data.mjs';
const mask={id:'01234567-89ab-cdef-0123-456789abcdef',name:'Fuego',author:'Guest',description:'My mask',image:'https://evil.test/image.jpg'};
test('mask data uses the trusted API image route and keeps text as text',()=>{
 assert.equal(parseMask(mask).image,archiveOrigin+'/api/masks/'+mask.id+'/image');
 assert.equal(parseMask({...mask,name:'<script>alert(1)</script>'}).name,'<script>alert(1)</script>');
 assert.equal(parseMask({...mask,id:'../../other'}),null);
});
test('collection uses cursor pagination and rejects unavailable or malformed results',async()=>{
 const result=await fetchArchivePage('cursor-example',async(url)=>{assert.equal(new URL(url).searchParams.get('cursor'),'cursor-example');return Response.json({masks:[mask,{}],nextCursor:'next'});});
 assert.equal(result.masks.length,1); assert.equal(result.nextCursor,'next');
 await assert.rejects(fetchArchivePage(null,async()=>Response.json({error:'Offline'},{status:503})),/Offline/);
 await assert.rejects(fetchArchivePage(null,async()=>Response.json({masks:{}})),/could not be read/);
});
test('publishing creates a guest session, retries an expired session, and tracks ownership',async()=>{
 let sessions=0, uploads=0;
 const fetcher=async(url,options)=>{
   if(url.endsWith('/api/guest')) { sessions++; return Response.json({token:'guest-token-'+sessions}); }
   assert.equal(options.method,'POST'); assert.ok(options.body instanceof FormData); uploads++;
   if(uploads===1) return Response.json({error:'expired'},{status:401});
   assert.equal(options.headers.Authorization,'Bearer guest-token-2'); return Response.json(mask,{status:201});
 };
 const published=await publishMask({image:new Blob(['jpg'],{type:'image/jpeg'}),name:'Fuego',author:''},fetcher);
 assert.equal(sessions,2); assert.equal(uploads,2); assert.ok(ownsMask(published.id));
 await removeMask(published.id,async(url,options)=>{assert.equal(options.method,'DELETE');assert.equal(options.headers.Authorization,'Bearer guest-token-2');return Response.json({removed:true});});
});
