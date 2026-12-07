import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../server/store.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {createApp} from '../server/index.mjs';
import {hash} from '../server/util.mjs';

const manifest={id:'custom-test',name:'测试扩展',version:'1.0.0',engineApiVersion:1,capabilities:[{id:'authoring.demo',name:'演示'}]};
const source='export function activate(){return {}}';
const bundle=JSON.stringify({manifest,source}), sourceUrl='https://github.com/example/demo';
async function temp(){return mkdtemp(join(tmpdir(),'galhub-plugin-'));}
test('trusted import is durable across restarts, toggles, upgrades, and uninstall',async t=>{
  const root=await temp();t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();let manager=await createPlugins(store);
  const item=()=>manager.list().plugins.find(row=>row.id===manifest.id);
  await manager.importCommunityBundle({bundle,sourceUrl,trustConfirmed:true});assert.equal(item().thirdParty,true);assert.equal(item().origin,'社区导入');assert.equal(item().category,'authoring');assert.equal(item().sourceUrl,sourceUrl);assert.equal(item().sha256,hash(bundle));
  await manager.setEnabled(manifest.id,false,'1.0.0');manager=await createPlugins(store);assert.equal(item().enabled,false);await manager.setEnabled(manifest.id,true,'1.0.0');assert.equal(manager.has('authoring.demo'),true);
  await manager.importCommunityBundle({bundle:JSON.stringify({manifest:{...manifest,version:'1.1.0'},source}),trustConfirmed:true});assert.equal(item().installedVersion,'1.1.0');await manager.change(manifest.id,'remove','1.1.0');manager=await createPlugins(store);assert.equal(item(),undefined);assert.equal(Object.hasOwn(JSON.parse(await readFile(join(root,'plugins','installed.json'))),manifest.id),false);
});
test('custom gameplay factory is validated and restored without executing its player',async t=>{
  const root=await temp();t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();let manager=await createPlugins(store);
  const game=JSON.parse(await readFile(new URL('../resources/plugins/light-slg/versions/1.0.0/manifest.json',import.meta.url)));game.id='demo-gameplay';game.name='演示玩法';game.capabilities[0].id='gameplay.demo';const player='export default function Demo(host){return host;}';
  for(const invalid of [{manifest:game},{manifest:game,playerSource:player+'// </script>'},{manifest:game,playerSource:'export default function Demo(!!'}])await assert.rejects(manager.importCommunityBundle({bundle:JSON.stringify(invalid),trustConfirmed:true}),{status:400});
  await manager.importCommunityBundle({bundle:JSON.stringify({manifest:game,assets:{'player.mjs':Buffer.from(player).toString('base64')}}),trustConfirmed:true});manager=await createPlugins(store);assert.equal(manager.gameplayPlayer('gameplay.demo',game.version),player.slice(15));await manager.change(game.id,false,game.version);assert.equal(manager.gameplayPlayer('gameplay.demo',game.version),undefined);
});
test('import rejects missing trust, official identities, unsafe packages and source locations',async t=>{
  const root=await temp();t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();const manager=await createPlugins(store);
  await assert.rejects(manager.importCommunityBundle({bundle}),{status:400});
  for(const patch of [{id:'studio-assistant'},{capabilities:[{id:'asset.image-edit'}]},{format:'asset-processor/v1'},{version:'01.2.3'},{engineApiVersion:2}])await assert.rejects(manager.importCommunityBundle({bundle:JSON.stringify({manifest:{...manifest,...patch},source}),trustConfirmed:true}),err=>[400,409].includes(err.status));
  for(const assets of [{'../bad':'YQ=='},{'bad\\path':'YQ=='},{'/path':'YQ=='},{file:'!'}])await assert.rejects(manager.importCommunityBundle({bundle:JSON.stringify({manifest,assets,source}),trustConfirmed:true}),{status:400});
  for(const sourceUrl of ['http://example.org/demo','https://foo@github.com/example/demo'])await assert.rejects(manager.importCommunityBundle({bundle,trustConfirmed:true,sourceUrl}),{status:400});
});
test('HTTP plugin import is admin-only and returns the management catalog',async t=>{
  const root=await temp(),app=await createApp({dataDir:root,seedExample:false});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(async()=>{app.queue.stop();app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));await rm(root,{recursive:true,force:true});});
  const req=(path,data,headers={})=>fetch('http://127.0.0.1:'+app.server.address().port+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  async function login(token){const res=await req('/api/auth/login',{token});assert.equal(res.status,200);const Cookie=res.headers.get('set-cookie').split(';')[0];return {Cookie,'X-Studio-Token':(await (await req('/api/auth/me',undefined,{Cookie})).json()).token};}
  const admin=await login((await readFile(join(root,'initial-admin-token.txt'),'utf8')).trim()),editor=await login((await (await req('/api/auth/tokens',{name:'editor',role:'editor'},admin)).json()).token),path='/api/plugins/import',input={bundle,trustConfirmed:true};
  assert.equal((await req(path,input)).status,401);assert.equal((await req(path,input,editor)).status,403);assert.equal((await req(path,{bundle},admin)).status,400);const res=await req(path,input,admin);assert.equal(res.status,200);const installed=await res.json();assert.equal(installed.canManage,true);assert.ok(installed.plugins.some(row=>row.id===manifest.id&&row.installed));
});

test('market upgrade preserves disabled state and supports verified offline rollback across restart',async t=>{
  const {installedReleases,compareVersions}=await import('../server/market-versions.mjs');
  const root=await temp();t.after(()=>rm(root,{recursive:true,force:true}));
  const store=new Store(root);await store.init();
  let manager=await createPlugins(store);
  const plugin=()=>manager.describe([],true).plugins.find(p=>p.id===manifest.id);
  const origin='https://market.example',listing='a'.repeat(32);
  function edition(version,tag){
    const bytes=JSON.stringify({manifest:{...manifest,version},source});
    return {origin,bundle:bytes,item:{id:listing,version:tag.repeat(32),pluginId:manifest.id,pluginVersion:version,
      sourceKind:'package',official:false,format:'',capabilities:['authoring.demo'],downloadUrl:'/download',sha256:hash(bytes),size:Buffer.byteLength(bytes)}};
  }
  const old=edition('1.0.0','b'),next=edition('1.1.0','c');
  const feed=[{...next.item,editions:[old.item,next.item]}];
  await manager.switchEdition(manifest.id,{...old,expected:null});
  assert.equal(installedReleases([plugin()],feed,false,origin)[0].newer,true);
  await manager.setEnabled(manifest.id,false);
  await manager.switchEdition(manifest.id,{...next,expected:'1.0.0'});
  assert.equal(plugin().installedVersion,'1.1.0');assert.equal(plugin().enabled,false);
  await assert.rejects(manager.switchEdition(manifest.id,{...old,expected:'1.0.0'}),{status:409});
  manager=await createPlugins(store);
  const {key}=plugin().history.find(h=>h.version==='1.0.0');
  await manager.switchEdition(manifest.id,{restore:key,expected:'1.1.0'});
  manager=await createPlugins(store);
  assert.equal(plugin().installedVersion,'1.0.0');assert.equal(plugin().enabled,false);
  assert.equal(plugin().sha256,old.item.sha256);
  assert.ok(compareVersions('1.10.0','1.9.9')>0 && compareVersions('1.0.0','1.0.0-beta.9')>0);
});
