import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {cloudService} from '../cloud/gcp/server.mjs';
import {digest,keyFor} from '../cloud/gcp/catalog.mjs';
import {normalizeCommunityGame} from '../server/community.mjs';

test('whole works need author and reviewer, then regular review; cover visibility follows the version',async t=>{
  const games={},objects=new Map();
  const storage={read:async()=>({games}),update:async fn=>fn(games),metadata:async key=>objects.has(key)?{size:objects.get(key).length,generation:'1'}:null,
    bytes:async key=>objects.get(key),session:async()=>'https://storage.googleapis.com/upload/storage/v1/example',
    putCover:async(key,b)=>{objects.set(key,b);return '1';},remove:async key=>objects.delete(key)};
  const author='a'.repeat(36),reviewer='r'.repeat(36),headers={'X-GalHub-Invite':author,'Content-Type':'application/json'};
  const app=cloudService({mode:'catalog',storage,playOrigin:'https://player.example',creators:'creator:'+digest(author),reviewHash:digest(reviewer)});
  app.listen(0,'127.0.0.1');await once(app,'listening');t.after(()=>new Promise(resolve=>app.close(resolve)));
  const request=(path,opts)=>fetch('http://127.0.0.1:'+app.address().port+path,opts);
  const bytes=Buffer.from('<!doctype html><title>Complete edition</title>'),sha=digest(bytes);
  const body=JSON.stringify({projectId:'curated-film',releaseId:sha,sha256:sha,revision:1,size:bytes.length,title:'Film',authorName:'Studio',rightsConfirmed:true,wholeWork:true});
  assert.equal((await request('/v1/editions',{method:'POST',body,headers})).status,403);
  const ordinary=await(await request('/v1/submissions',{method:'POST',body,headers})).json();
  objects.set(keyFor(ordinary.id,ordinary.version),bytes);
  assert.equal((await request('/v1/submissions/'+ordinary.id+'/'+ordinary.version+'/finish',{method:'POST',headers})).status,422);
  const {id,version}=await(await request('/v1/editions',{method:'POST',body,headers:{...headers,'X-GalHub-Reviewer':reviewer}})).json();
  assert.notEqual(version,ordinary.version);objects.set(keyFor(id,version),bytes);
  const path=id+'/'+version,review='/v1/review/'+path,publicCover='/api/community/covers/'+path;
  assert.equal((await request('/v1/submissions/'+path+'/finish',{method:'POST',headers})).status,200);
  const cover=Buffer.from([255,216,255,224,0,255,217]),reviewHeaders={'X-GalHub-Invite':reviewer};
  assert.equal((await request(review+'/cover',{method:'PUT',headers,body:cover})).status,403);
  assert.equal((await request(review+'/cover',{method:'PUT',headers:reviewHeaders,body:'wrong format'})).status,400);
  assert.equal((await request(review+'/cover',{method:'PUT',headers:reviewHeaders,body:cover})).status,200);
  assert.equal((await request(publicCover)).status,404);
  const published=await(await request(review+'/approve',{method:'POST',headers:reviewHeaders})).json();
  const local=normalizeCommunityGame(published);assert.equal(local.coverUrl,publicCover);assert.equal(local.size,bytes.length);
  assert.deepEqual(Buffer.from(await(await request(publicCover)).arrayBuffer()),cover);
  await request(review+'/withdraw',{method:'POST',headers:reviewHeaders});assert.equal((await request(publicCover)).status,404);
});
