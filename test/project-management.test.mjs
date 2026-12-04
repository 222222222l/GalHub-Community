import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Store } from '../server/store.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import { createProject, addManualTurn, appendEvent, forkSession, restoreProject, manageProject, duplicateProject, copyProjectAssets } from '../server/engine.mjs';
import { registerLibraryAsset, saveAssetChapter } from '../server/library.mjs';
import { exportProjectPackage, inspectProjectPackage, installPackageResources } from '../server/project-package.mjs';
import { assetLibrary } from '../server/assets.mjs';
import {decodePackageEnvelope} from '../server/package-records.mjs';
import { hash } from '../server/util.mjs';
import { importFont, updateFont, fontLibrary } from '../server/fonts.mjs';
const scene={title:'雨夜',location:'车站',lines:[{speaker:'narrator',text:'雨落在窗边。'}],choices:[{label:'等候'},{label:'离开'}],stateDelta:{},media:{}};
async function workspace(t){const root=await mkdtemp(join(tmpdir(),'gal-project-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();return store;}
async function material(store,value,ext='.wav'){const bytes=Buffer.from(value),filename=hash(bytes)+ext;await writeFile(join(store.root,'assets',filename),bytes);return {filename,hash:hash(bytes),mime:ext==='.wav'?'audio/wav':'image/png',url:'/assets/'+filename,bytes:bytes.length};}
async function fixture(store){let p=await createProject(store,{title:'完整工程',premise:'雨夜车站',characters:[]});p=await addManualTurn(store,p.id,{sessionId:p.sessions[0].id,revision:p.revision,scene});p=await forkSession(store,p.id,{sessionId:p.sessions[0].id,revision:p.revision,index:0,name:'另一条线'});p=await store.get('projects',p.id);const chapter=saveAssetChapter(p,{name:'第一章'});const assets=[];for(const value of ['历史雨声','当前雨声','未使用音效','仅生成未入库'])assets.push(await material(store,value));for(const asset of assets.slice(0,2))appendEvent(p.sessions[0],'asset.attached',{turnId:p.sessions[0].events[0].data.id,kind:'sfx',asset});registerLibraryAsset(p,'sfx',assets[2],{name:'开门',scope:'chapter',chapterId:chapter.id});await store.put('projects',p);await store.put('jobs',{id:'legacy-ready',projectId:p.id,kind:'sfx',status:'ready',asset:assets[3]});return {p,assets};}

test('chunked v2 archives preserve complete history and reject missing, corrupted and extra records',async t=>{
 const source=await workspace(t),target=await workspace(t),{p,assets}=await fixture(source);
 const packed=await exportProjectPackage(source,p,{chunked:true}),raw=gunzipSync(packed),envelope=decodePackageEnvelope(raw);assert.equal(envelope.version,2);assert.deepEqual(envelope.project,p);assert.equal(envelope.resources.length,4);
 const prepared=await inspectProjectPackage(target,packed);await installPackageResources(target,prepared);const restored=await restoreProject(target,prepared.project,{extras:prepared.extras});assert.deepEqual((await target.get('projects',restored.id)).sessions,p.sessions);for(const a of assets)assert.deepEqual(await readFile(join(source.root,'assets',a.filename)),await readFile(join(target.root,'assets',a.filename)));
 const lines=raw.toString('utf8').trimEnd().split('\n');
 for(const change of [xs=>xs.slice(0,-1),xs=>[...xs,xs[1]],xs=>{const r=JSON.parse(xs[1]);r.resource.data='YmFk';xs[1]=JSON.stringify(r);return xs;},xs=>{const h=JSON.parse(xs[0]);h.project.title='tampered';xs[0]=JSON.stringify(h);return xs;}])await assert.rejects(inspectProjectPackage(target,gzipSync(change([...lines]).join('\n')+'\n')));
 await assert.rejects(inspectProjectPackage(target,gzipSync(raw.subarray(0,raw.length-1))));
});
test('portable project restores branches, historic and unused assets into empty workspace, without overwriting source',async t=>{
  const source=await workspace(t),target=await workspace(t),{p,assets}=await fixture(source),before=await readFile(source.file('projects',p.id));
  await source.atomic(join(source.root,'settings.json'),{provider:'demo',comfy:{baseUrl:'http://127.0.0.1:1'}});
  const packed=await exportProjectPackage(source,p),envelope=JSON.parse(gunzipSync(packed));assert.equal(envelope.format,'ai-galgame-studio');assert.equal(envelope.resources.length,4);assert.equal(envelope.settings,undefined);assert.equal(envelope.jobs,undefined);
  const prepared=await inspectProjectPackage(target,packed);assert.equal(prepared.summary.sessions,2);assert.equal(prepared.summary.scenes,2);assert.equal(prepared.summary.assets,4);assert.deepEqual(await target.list('projects'),[]);
  await installPackageResources(target,prepared);const result=await restoreProject(target,prepared.project,{extras:prepared.extras,title:'恢复工程'});
  assert.notEqual(result.id,p.id);assert.equal(result.title,'恢复工程');const raw=await target.get('projects',result.id);assert.deepEqual(raw.sessions,p.sessions);assert.equal(raw.projectEvents.at(-1).type,'project.imported');assert.equal(raw.assetChapters[0].name,'第一章');assert.equal(raw.libraryAssets.find(a=>a.name==='开门').scope,'chapter');
  for(const a of assets)assert.deepEqual(await readFile(join(target.root,'assets',a.filename)),await readFile(join(source.root,'assets',a.filename)));
  assert.equal((await assetLibrary(target)).items.length,4);assert.deepEqual(await readFile(source.file('projects',p.id)),before);
  const again=await exportProjectPackage(target,raw);assert.equal((await inspectProjectPackage(source,again)).summary.assets,4);
});
test('corrupt, missing, unsupported, unsafe and legacy incomplete imports leave projects untouched',async t=>{
  const store=await workspace(t),empty=await workspace(t),{p}=await fixture(store),packed=await exportProjectPackage(store,p),original=JSON.parse(gunzipSync(packed));
  for(const mutate of [e=>e.version=999,e=>{e.project.uiEvents=[{id:'bad-ui',seq:1,type:'ui.configured',data:{previous:{startButtons:42}}}];e.checksum=hash({project:e.project,extras:e.extras});},e=>e.project.title='tampered',e=>e.resources.pop(),e=>e.resources[0].data='YmFk',e=>e.resources[0].filename='../outside.wav',e=>{e.project.sessions=[];e.checksum=hash({project:e.project,extras:e.extras});},e=>{e.project.settings={};e.checksum=hash({project:e.project,extras:e.extras});}]){const e=structuredClone(original);mutate(e);await assert.rejects(inspectProjectPackage(empty,gzipSync(JSON.stringify(e))));}
  await assert.rejects(inspectProjectPackage(empty,Buffer.from('{bad')));await assert.rejects(inspectProjectPackage(empty,Buffer.from(JSON.stringify(p))),/旧备份缺少素材/);
  const legacy=await inspectProjectPackage(store,Buffer.from(JSON.stringify(p)));assert.equal(legacy.summary.legacy,true);assert.equal(legacy.summary.assets,3);
  assert.deepEqual(await empty.list('projects'),[]);assert.deepEqual(await readdir(join(empty.root,'assets')),[]);
});
test('portable fonts keep licenses and reject unlicensed embedding',async t=>{
  const source=await workspace(t),target=await workspace(t);let p=await createProject(source,{title:'字体',premise:'test'});
  const bytes=Buffer.alloc(32);bytes.writeUInt32BE(0x10000,0);bytes.writeUInt16BE(1,4);bytes.writeUInt32BE(28,20);bytes.writeUInt32BE(4,24);
  const f=await importFont(source,{filename:'test.ttf',name:'自定义字体',base64:bytes.toString('base64'),embed:false});
  p=await source.get('projects',p.id);p.gameUI={enabled:false,theme:{fontId:f.id}};await source.put('projects',p);
  await assert.rejects(exportProjectPackage(source,p),/字体未获准/);await updateFont(source,f.id,{embed:true,licenseText:'Author grants redistribution of this synthetic test font.'});
  const prepared=await inspectProjectPackage(target,await exportProjectPackage(source,p));assert.equal(prepared.summary.fonts,1);await installPackageResources(target,prepared);await restoreProject(target,prepared.project);
  const imported=(await fontLibrary(target)).find(a=>a.id===f.id);assert.equal(imported.embed,true);assert.match(imported.licenseText,/redistribution/);assert.deepEqual(await readFile(join(target.root,'fonts',imported.filename)),bytes);
});
test('management is revision-safe, reversible, and duplicates independently',async t=>{
  const store=await workspace(t),{p}=await fixture(store),before=structuredClone(p.sessions);
  const pinned=await manageProject(store,p.id,{revision:p.revision,title:'新名字',pinned:true});assert.equal(pinned.pinned,true);
  await assert.rejects(manageProject(store,p.id,{revision:p.revision,archived:true}),e=>e.status===409);
  const archived=await manageProject(store,p.id,{revision:pinned.revision,archived:true});assert.ok(archived.archivedAt);
  const restored=await manageProject(store,p.id,{revision:archived.revision,archived:false});assert.equal(restored.archivedAt,null);
  const copy=await duplicateProject(store,p.id,{revision:restored.revision});assert.notEqual(copy.id,p.id);assert.equal(copy.pinned,false);assert.equal(copy.archivedAt,null);assert.equal(copy.libraryAssets.length,4);
  await manageProject(store,copy.id,{revision:copy.revision,title:'独立副本'});const source=await store.get('projects',p.id);assert.equal(source.title,'新名字');assert.deepEqual(source.sessions,before);assert.equal(source.projectEvents.length,3);
});
test('batch cross-project copy keeps source and scene, renames collisions, skips repeats, rejects foreign assets and stale revisions',async t=>{
  const store=await workspace(t),{p,assets}=await fixture(store);let target=await createProject(store,{title:'目标',premise:'test'});target=await store.get('projects',target.id);const chapter=saveAssetChapter(target,{name:'第二章'});registerLibraryAsset(target,'sfx',await material(store,'别的开门声'),{name:'开门',scope:'chapter',chapterId:chapter.id});await store.put('projects',target);
  const sourceBefore=await store.get('projects',p.id),scenes=structuredClone(target.sessions),assetIds=['sfx:'+assets[2].filename];
  const result=await copyProjectAssets(store,target.id,{revision:target.revision,sourceProjectId:p.id,assetIds,scope:'chapter',chapterId:chapter.id});assert.equal(result.copied.length,1);assert.equal(result.project.libraryAssets.at(-1).name,'开门 (2)');
  const again=await copyProjectAssets(store,target.id,{revision:result.project.revision,sourceProjectId:p.id,assetIds,scope:'common'});assert.equal(again.copied.length,0);assert.equal(again.skipped.length,1);assert.equal(again.project.libraryAssets.at(-1).chapterId,chapter.id);
  await assert.rejects(copyProjectAssets(store,target.id,{revision:0,sourceProjectId:p.id,assetIds}),e=>e.status===409);
  await assert.rejects(copyProjectAssets(store,target.id,{revision:again.project.revision,sourceProjectId:p.id,assetIds:[assetIds[0],'sfx:'+target.libraryAssets[0].asset.filename]}),/不属于来源/);
  const after=await store.get('projects',target.id);assert.equal(after.revision,again.project.revision);assert.deepEqual(after.sessions,scenes);assert.deepEqual(await store.get('projects',p.id),sourceBefore);assert.equal(after.projectEvents.at(-1).type,'project.assets.copied');
});
test('HTTP import preview, export and management require token and report persistence',async t=>{
  const store=await workspace(t),app=await createApp({dataDir:store.root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));});const base='http://127.0.0.1:'+app.server.address().port,{p}=await fixture(store),boot=await(await fetch(base+'/api/bootstrap')).json();assert.equal(boot.capabilities.projectManagement,true);
  const exported=await fetch(base+'/api/projects/'+p.id+'/export-package');assert.equal(exported.status,200);assert.match(exported.headers.get('content-disposition'),/galgame/);const bytes=Buffer.from(await exported.arrayBuffer());
  const request=(path,body,token=true)=>fetch(base+'/api/'+path,{method:'POST',headers:token?{'X-Studio-Token':boot.token}:{},body});
  assert.equal((await request('project-import',bytes,false)).status,403);
  const preview=await request('project-import/inspect',bytes);assert.equal(preview.status,200);assert.equal((await preview.json()).assets,4);assert.equal((await store.list('projects')).length,1);
  const response=await request('project-import?title='+encodeURIComponent('API 导入'),bytes);assert.equal(response.status,201);const imported=await response.json();assert.equal(imported.title,'API 导入');assert.ok((await store.get('projects',imported.id)).projectEvents.length);
  const bad=await request('project-import',Buffer.from('{}'));assert.equal(bad.status,400);
});

test('character variants, UI and archived image history survive native export; compatibility ZIP carries portraits and safe UTF-8 paths',async t=>{
  const source=await workspace(t),target=await workspace(t);let p=await createProject(source,{title:'中文作品',premise:'test',characters:[{id:'hero',name:'角色',description:'test'}]});p=await source.get('projects',p.id);p.sessions[0].name='../另一条/世界线';
  const portrait=await material(source,'portrait','.png'),variant=await material(source,'variant','.png'),history=await material(source,'history-ui','.png');p.characters[0].portrait=portrait;p.characters[0].portraitVariants=[{id:'smile',label:'微笑',asset:variant}];p.uiEvents=[];appendEvent({events:p.uiEvents},'ui.asset.attached',{asset:history});p.gameUI={enabled:true,title:{background:portrait}};await source.put('projects',p);
  const prepared=await inspectProjectPackage(target,await exportProjectPackage(source,p));assert.equal(prepared.summary.assets,3);await installPackageResources(target,prepared);const imported=await restoreProject(target,prepared.project,{extras:prepared.extras});assert.equal(imported.characters[0].portraitVariants[0].asset.filename,variant.filename);assert.equal(imported.gameUI.title.background.filename,portrait.filename);const catalog=(await assetLibrary(target)).items;assert.ok(catalog.some(a=>a.kind==='ui'&&a.asset.filename===history.filename&&a.references.some(r=>r.projectId===imported.id)));assert.ok(catalog.some(a=>a.kind==='ui'&&a.asset.filename===portrait.filename));
  const {exportOriginalProject}=await import('../server/project-export.mjs');const zip=await exportOriginalProject(source,p,p.sessions[0].id),names=[];let offset=0;
  while(zip.readUInt32LE(offset)===0x04034b50){assert.equal(zip.readUInt16LE(offset+6)&0x0800,0x0800);const nameLength=zip.readUInt16LE(offset+26),extra=zip.readUInt16LE(offset+28),length=zip.readUInt32LE(offset+18);names.push(zip.toString('utf8',offset+30,offset+30+nameLength));offset+=30+nameLength+extra+length;}
  assert.ok(names.includes('assets/'+portrait.filename));assert.ok(names.includes('assets/'+variant.filename));assert.ok(names.some(n=>n.startsWith('chapters/')&&n.includes('另一条')));assert.ok(names.every(n=>!n.split('/').includes('..')));
});
