import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalog,digest,keyFor} from '../cloud/gcp/catalog.mjs';
import {uploadGame} from '../server/community-publish.mjs';

function memoryStorage(){
  const games={},objects=new Map();
  return {objects,remove:async key=>objects.delete(key),read:async()=>({games}),update:async change=>change(games),
    metadata:async key=>objects.has(key)?{size:objects.get(key).length,generation:'1'}:null,
    bytes:async key=>objects.get(key),session:async()=> 'https://storage.googleapis.com/upload/storage/v1/b/example/o?uploadType=resumable'};
}
test('a frozen file becomes public only after owner upload, integrity check and review; withdrawal closes pinned links',async()=>{
  const store=memoryStorage(),catalog=createCatalog(store,'https://play.example.com');
  const bytes=Buffer.from('<!doctype html><script type="application/json" id="story-data">'+JSON.stringify({episode:{status:'release',contentHash:'1'.repeat(64),versionId:'v1'},frames:[{}]})+'</script>');
  const input={rightsConfirmed:true,releaseId:'1'.repeat(64),projectId:'chapter-123',sha256:digest(bytes),revision:4,size:bytes.length,title:'Chapter',authorName:'Author'};
  await assert.rejects(catalog.begin('owner',{...input,rightsConfirmed:false}),{status:400});
  const row=await catalog.begin('owner',input);
  const {id,version}=row;
  assert.equal((await catalog.begin('owner',input)).version,version);
  await assert.rejects(catalog.finish(id,version,'other'),{status:404});
  await assert.rejects(catalog.change(id,version,'approve',null),{status:409});
  store.objects.set(keyFor(id,version),Buffer.alloc(bytes.length));
  await assert.rejects(catalog.finish(id,version,'owner'),{status:422});
  const raw=Buffer.from('<!doctype html><p>draft</p>');
  const draft=await catalog.begin('owner',{...input,sha256:digest(raw),size:raw.length});
  store.objects.set(keyFor(id,draft.version),raw);
  await assert.rejects(catalog.finish(id,draft.version,'owner'),{status:422});
  assert.equal(store.objects.has(keyFor(id,draft.version)),false);
  store.objects.set(keyFor(id,version),bytes);
  assert.equal((await catalog.finish(id,version,'owner')).status,'pending');
  assert.equal((await catalog.browse(new URLSearchParams())).games.length,0);
  assert.equal((await catalog.pending()).items.length,1);
  await catalog.change(id,version,'approve',null);
  assert.equal((await catalog.publicRelease(id)).summary.version,version);
  const updated=await catalog.begin('owner',{...input,revision:5});
  store.objects.set(keyFor(id,updated.version),bytes);
  await catalog.finish(id,updated.version,'owner');await catalog.change(id,updated.version,'approve',null);
  assert.equal((await catalog.publicRelease(id)).summary.version,updated.version);
  assert.equal((await catalog.publicRelease(id,version)).summary.version,version);
  await assert.rejects(catalog.change(id,version,'withdraw','other'),{status:404});
  await catalog.change(id,version,'withdraw','owner');
  await assert.rejects(catalog.publicRelease(id,version),{status:404});
  assert.equal((await catalog.publicRelease(id)).summary.version,updated.version);
});
test('resumable upload reconciles an uncertain write before sending remaining bytes',async()=>{
  const chunk=4*1024*1024,bytes=Buffer.alloc(chunk+11),sent=[];
  let calls=0;
  const fetcher=async(url,options)=>{
    sent.push([options.headers['Content-Range'],options.body.length]);calls++;
    if(calls===1)return new Response(null,{status:308});
    if(calls===2)throw Error('connection closed after GCS accepted the chunk');
    if(calls===3)return new Response(null,{status:308,headers:{range:'bytes=0-'+(chunk-1)}});
    return new Response(null,{status:200});
  };
  await uploadGame('https://storage.googleapis.com/upload/storage/v1/b/example/o?uploadType=resumable',bytes,fetcher);
  assert.deepEqual(sent,[['bytes */'+bytes.length,0],['bytes 0-'+(chunk-1)+'/'+bytes.length,chunk],['bytes */'+bytes.length,0],['bytes '+chunk+'-'+(bytes.length-1)+'/'+bytes.length,11]]);
  await assert.rejects(uploadGame('https://example.org/upload',bytes,fetcher),{status:502});
});
