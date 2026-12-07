import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cloudService} from '../cloud/gcp/server.mjs';
import {digest,keyFor,memberHtmlLimit} from '../cloud/gcp/catalog.mjs';

test('a signed-in author submits a 50 MiB HTML, retries and cannot finish another author’s upload',async t=>{
  const rows={},objects=new Map(),users=new Map();
  const storage={read:async()=>({games:rows}),update:async fn=>fn(rows),session:async()=>'https://storage.googleapis.com/upload/storage/v1/test',
    metadata:async k=>objects.has(k)?{size:String(objects.get(k).length),generation:'1'}:null,
    bytes:async k=>objects.get(k),remove:async k=>objects.delete(k)};
  const accountStore={read:async k=>({games:users.get(k)||{}})};
  const headers=name=>{
    const id=digest(name),token='x'.repeat(43);
    users.set('accounts/'+id+'.json',{id,username:name,nickname:name,favorites:[],sessions:[{hash:digest(token),until:Date.now()+60000}]});
    return {'Content-Type':'application/json','X-GalHub-Request':'account','X-GalHub-Account':id,cookie:'__Host-galhub='+id+'.'+token};
  };
  const alice=headers('alice'),bob=headers('bob'),review='r'.repeat(43);
  async function serve(mode){
    const http=cloudService({mode,storage,accountStore,playOrigin:'https://play.invalid',reviewHash:digest(review)});
    await new Promise(ok=>http.listen(0,'127.0.0.1',ok));t.after(()=>http.close());return 'http://127.0.0.1:'+http.address().port;
  }
  const base=await serve('catalog'),player=await serve('player');
  const req=(path,body,headers=alice)=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)});
  const bytes=Buffer.alloc(memberHtmlLimit,32);bytes.write('<!-- game -->\n<html><body>Playable</body></html>');
  const metadata={filename:'game.HTML',title:'上传验收',size:bytes.length,sha256:digest(bytes),rightsConfirmed:true,authorName:'伪造署名'};
  const begin=(data,h)=>req('/v1/account/upload',data,h);
  assert.equal((await begin(metadata,{'Content-Type':'application/json','X-GalHub-Request':'account'})).status,401);
  assert.equal((await begin({...metadata,size:memberHtmlLimit+1})).status,413);
  assert.equal((await begin({...metadata,filename:'game.zip'})).status,400);
  assert.equal((await begin({...metadata,rightsConfirmed:false})).status,400);
  const bad=Buffer.from('invalid document');
  const invalid=await(await begin({...metadata,sha256:digest(bad),size:bad.length})).json();objects.set(keyFor(invalid.id,invalid.version),bad);
  const finish=(item,h)=>req('/v1/account/finishUpload',{id:item.id,version:item.version},h);
  assert.equal((await finish(invalid)).status,422);assert.ok(!objects.has(keyFor(invalid.id,invalid.version)));
  const first=await begin(metadata);assert.equal(first.status,201);const item=await first.json();assert.equal(item.authorName,'alice');
  assert.equal((await finish(item)).status,409);assert.equal((await finish(item,bob)).status,404);
  assert.equal((await(await begin(metadata)).json()).version,item.version);
  objects.set(keyFor(item.id,item.version),bytes);
  assert.equal((await(await finish(item)).json()).status,'pending');
  assert.equal((await(await begin(metadata)).json()).uploadUrl,undefined);
  assert.equal((await fetch(player+'/download/'+item.id)).status,404);
  assert.equal((await(await fetch(base+'/v1/account/submissions',{headers:bob})).json()).items.length,0);
  const route='/v1/review/'+item.id+'/'+item.version;
  const reviewer={'X-GalHub-Invite':review};
  async function verify(res){assert.equal(res.status,200);const h=createHash('sha256');for await(const chunk of res.body)h.update(chunk);assert.equal(h.digest('hex'),metadata.sha256);}
  await verify(await fetch(base+route+'/download',{headers:reviewer}));
  assert.equal((await req(route+'/approve',{},alice)).status,403);
  assert.equal((await req(route+'/approve',{},reviewer)).status,200);
  await verify(await fetch(player+'/download/'+item.id));
  const frame=await fetch(player+'/frame/'+item.id);let size=0,firstChunk;
  for await(const chunk of frame.body){size+=chunk.length;firstChunk??=Buffer.from(chunk).toString('utf8');}
  assert.match(firstChunk,/^<script>/);assert.ok(size>memberHtmlLimit);
  assert.match(frame.headers.get('content-security-policy'),/sandbox allow-scripts;/);
  const update={...metadata,title:'更名后的作品',workId:item.id};
  assert.equal((await begin(update,bob)).status,404);
  const newer=await (await begin(update)).json();assert.equal(newer.id,item.id);assert.notEqual(newer.version,item.version);
  const withdraw=h=>req('/v1/account/withdraw',{id:item.id,version:item.version},h);
  assert.equal((await withdraw(bob)).status,404);
  assert.equal((await withdraw({...alice,'X-GalHub-Account':bob['X-GalHub-Account']})).status,409);
  assert.equal((await (await withdraw(alice)).json()).status,'withdrawn');
  assert.equal((await withdraw(alice)).status,200);
  for(const action of ['play','frame','download']){
    for(const suffix of ['', '/'+item.version])assert.equal((await fetch(player+'/'+action+'/'+item.id+suffix)).status,404);
  }
  assert.equal((await (await fetch(base+'/v1/games')).json()).games.length,0);
});
