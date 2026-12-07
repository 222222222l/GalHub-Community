import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {cloudService} from '../cloud/gcp/server.mjs';
import {digest} from '../cloud/gcp/catalog.mjs';
import {createPluginCatalog,pluginKey} from '../cloud/gcp/plugin-catalog.mjs';

function storage(){
  const docs=new Map(),files=new Map();
  return {files,docs,async read(key){return {games:structuredClone(docs.get(key)||{})};},async update(change,key){const copy=structuredClone(docs.get(key)||{}),result=change(copy);docs.set(key,copy);return result;},async session(key,size,origin,type){assert.equal(type,'application/octet-stream');return '/upload/'+key;},async metadata(key){return files.has(key)?{size:files.get(key).length,generation:'1'}:null;},async bytes(key){return files.get(key);},async remove(key,generation){assert.equal(generation,'1');files.delete(key);}};
}
const spec={rightsConfirmed:true,sourceKind:'github',title:'测试插件',description:'测试描述',category:'authoring',pluginId:'community-test',pluginVersion:'1.0.0',capabilities:['authoring.test'],repoUrl:'https://github.com/example/project.git/'};
const manifest={id:spec.pluginId,name:spec.title,version:spec.pluginVersion,engineApiVersion:1,capabilities:[{id:spec.capabilities[0],name:'测试'}]};
const raw=JSON.stringify({manifest,source:'export default {}'});
const packageSpec=(bytes)=>({...spec,sourceKind:'package',size:Buffer.byteLength(bytes),sha256:digest(bytes)});
test('member package lifecycle, official review gates, publication continuity and download isolation',async t=>{
  const store=storage(),mail=[],author=randomBytes(32).toString('hex'),review=randomBytes(32).toString('hex');
  const app=cloudService({mode:'catalog',accountStore:storage(),storage:store,deliverMail:async msg=>mail.push(msg),playOrigin:'https://play.example',creators:'staff:'+digest(author),reviewHash:digest(review)});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.address().port,account='/v1/account/',reviewer={'X-GalHub-Invite':review};
  const req=(path,data,headers={})=>fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-GalHub-Request':'account',...headers},body:JSON.stringify(data)});
  async function member(username){const input={username,email:username+'@example.org',password:randomBytes(12).toString('hex')+'A8'};assert.equal((await req(account+'requestActivation',input)).status,200);const res=await req(account+'register',{...input,emailCode:mail.at(-1).code});assert.equal(res.status,200);const Cookie=res.headers.get('set-cookie').split(';')[0],{user}=await (await req(account+'me',undefined,{Cookie})).json();return {Cookie,'X-GalHub-Account':user.id};}
  const owner=await member('plugin-owner'),other=await member('plugin-other');
  assert.equal((await req(account+'uploadPlugin',spec)).status,401);
  const res=await req(account+'uploadPlugin',{...packageSpec(raw),official:true,owner:'staff',authorName:'spoofed'},owner);assert.equal(res.status,201);
  const item=await res.json(),pair={id:item.id,version:item.version},path='/v1/plugin-review/'+item.id+'/'+item.version;
  assert.equal(item.official,false);assert.notEqual(item.authorName,'spoofed');assert.equal(item.status,'uploading');assert.equal(item.contentType,'application/octet-stream');store.files.set(item.uploadUrl.slice('/upload/'.length),Buffer.from(raw));
  assert.equal((await req(account+'finishPluginUpload',pair,other)).status,403);assert.equal((await (await req(account+'finishPluginUpload',pair,owner)).json()).status,'pending');
  assert.equal((await req('/v1/plugins/'+item.id+'/download')).status,404);assert.equal((await req(path+'/download',undefined,reviewer)).status,200);
  assert.equal((await req(path+'/approve',{},reviewer)).status,200);
  const list=await (await req('/v1/plugins?q=community-test&source=package&category=authoring&official=false')).json();assert.equal(list.plugins.length,1);
  const file=await req(list.plugins[0].downloadUrl);assert.equal(file.headers.get('content-type'),'application/octet-stream');assert.match(file.headers.get('content-disposition'),/attachment; filename="community-test-1.0.0.galhub-plugin"/);assert.equal(file.headers.get('x-content-type-options'),'nosniff');assert.equal(file.headers.get('content-security-policy'),"sandbox; default-src 'none'");assert.equal(await file.text(),raw);
  const next=await (await req(account+'uploadPlugin',{...spec,pluginVersion:'1.1.0',pluginEntryId:item.id},owner)).json();assert.equal(next.id,item.id);assert.equal(next.repoUrl,'https://github.com/example/project');
  const current=async()=>(await (await req('/api/community/plugins')).json()).plugins[0];assert.equal((await current()).version,item.version);assert.equal((await req('/v1/plugin-review/'+next.id+'/'+next.version+'/approve',{},reviewer)).status,200);assert.equal((await current()).version,next.version);
  assert.equal((await req(account+'withdrawPlugin',pair,other)).status,403);assert.equal((await req(account+'withdrawPlugin',pair,owner)).status,200);assert.equal((await req(list.plugins[0].downloadUrl)).status,404);
  const official={...spec,sourceKind:'builtin',pluginId:'studio-assistant',capabilities:['studio.assistant'],official:true};assert.equal((await req('/v1/plugin-editions',official,{'X-GalHub-Invite':author})).status,403);assert.equal((await req('/v1/plugin-editions',official,{'X-GalHub-Invite':author,'X-GalHub-Reviewer':review})).status,201);
  assert.equal(store.docs.has('registry/catalog.json'),false);
});
test('finish validates uploaded bytes, manifests and gameplay factories; deletes invalid generations',async()=>{
  const store=storage(),catalog=createPluginCatalog(store),game=JSON.parse(await readFile(new URL('../resources/plugins/light-slg/versions/1.0.0/manifest.json',import.meta.url)));game.id='custom-game';
  const gameplay={...spec,pluginId:game.id,capabilities:game.capabilities.map(cap=>cap.id)};
  async function finish(bytes,meta,valid=false){const item=await catalog.begin('owner',meta),key=pluginKey(item.id,item.version);store.files.set(key,Buffer.from(bytes));if(valid)assert.equal((await catalog.finish(item.id,item.version,'owner')).status,'pending');else{await assert.rejects(catalog.finish(item.id,item.version,'owner'),{status:400});assert.equal(store.files.has(key),false);}}
  await finish(raw,{...packageSpec(raw),sha256:digest('wrong')});await finish(raw,{...packageSpec(raw),size:1});await finish('{',packageSpec('{'));
  for(const pack of [{manifest:game},{manifest:game,playerSource:'export default function Demo(){return "</script>"}'},{manifest:{...manifest,format:'asset-processor/v1'},source:'export {}'}]){const bytes=JSON.stringify(pack);await finish(bytes,{...packageSpec(bytes),...(pack.manifest===game?{pluginId:gameplay.pluginId,capabilities:gameplay.capabilities}:{})});}
  const bytes=JSON.stringify({manifest:game,playerSource:'export default function Demo(host){return host;}'});await finish(bytes,{...packageSpec(bytes),pluginId:game.id,capabilities:gameplay.capabilities},true);
});
test('GitHub syntax, rights, official reservations and active owner quota are enforced',async()=>{
  const catalog=createPluginCatalog(storage());
  for(const repoUrl of ['https://bad.example/example/project','https://github.com/a/..','https://name@github.com/a/project','https://github.com/a/project?q=1','https://github.com/a/project#readme'])await assert.rejects(catalog.begin('owner',{...spec,repoUrl}),{status:400});
  for(const invalid of [{rightsConfirmed:false},{releaseTag:'../v1'},{sourceKind:'builtin'},{pluginId:'media-trim'},{capabilities:['prompt.enhance']},{format:'asset-processor/v1'}])await assert.rejects(catalog.begin('owner',{...spec,...invalid}),{status:400});
  for(let index=0;index<16;index++)await catalog.begin('owner',{...spec,pluginId:'plugin-'+index});await assert.rejects(catalog.begin('owner',spec),{status:429});assert.equal((await catalog.byOwner('owner')).items.length,16);
});

test('listing translations and feeds follow the published edition, with cumulative public downloads',async()=>{
  const store=storage(),catalog=createPluginCatalog(store);
  async function stage(version,prev){
    const bytes=JSON.stringify({manifest:{...manifest,version},source:'export default {}'});
    const item=await catalog.begin('creator',{...packageSpec(bytes),pluginVersion:version,pluginEntryId:prev});
    store.files.set(pluginKey(item.id,item.version),Buffer.from(bytes));
    await catalog.finish(item.id,item.version,'creator');return item;
  }
  const first=await stage('1.0.0');
  const en={title:'Example',description:'A sample extension',tags:['utility']};
  await catalog.translate(first.id,first.version,{en});
  await catalog.change(first.id,first.version,'approve');
  const second=await stage('1.1.0',first.id),other=await stage('1.0.0');
  await catalog.change(other.id,other.version,'approve');
  assert.equal((await catalog.editions(first.id)).editions.length,1);
  assert.equal((await catalog.reviewMetadata(second.id,second.version)).translations,undefined);
  await catalog.countDownload(first.id,first.version);await catalog.change(first.id,second.version,'approve');
  const page=await catalog.browse(new URLSearchParams({sort:'downloads'}));
  assert.equal(page.plugins[0].id,first.id);assert.equal(page.plugins[0].downloads,1);
  assert.equal((await catalog.editions(first.id)).editions.find(e=>e.version===first.version).translations.en.title,'Example');
  await catalog.change(first.id,second.version,'withdraw');
  assert.equal((await catalog.feed()).find(e=>e.id===first.id).editions.length,1);
});
