import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,writeSceneSequence,viewProject,forkSession,composeStage} from '../server/engine.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {resolveStage} from '../web/staging.mjs';
import {exportHtml} from '../server/export.mjs';
import {createApp,fetch} from './helpers/auth.mjs';

async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'gal-sequence-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const store=new Store(dir);await store.init();let p=await createProject(store,{title:'预编排',premise:'海边',characters:['mio','rin'].map(id=>({id,name:id,description:'',appearance:''}))});
 const assets={};for(const [key,kind,letter] of [['mio','portrait','a'],['rin','portrait','b'],['smile','portrait','c'],['bg','background','d'],['music','bgm','e'],['sound','sfx','f']]){
  const audio=['bgm','sfx'].includes(kind),asset={filename:letter.repeat(64)+(audio?'.mp3':'.png'),mime:audio?'audio/mpeg':'image/png'};assets[key]=asset;
  await writeFile(join(dir,'assets',asset.filename),'fixture');await store.put('jobs',{id:key,projectId:p.id,kind,status:'ready',asset});
 }
 let raw=await store.get('projects',p.id);raw.characters[0].portrait=assets.mio;raw.characters[1].portrait=assets.rin;raw.characters[0].portraitVariants=[{id:'smile',label:'微笑',asset:assets.smile}];await store.put('projects',raw);
 const catalog=(await assetLibrary(store)).items,sid=p.sessions[0].id;
 const input={revision:0,sessionId:sid,operation:'append',defaults:{location:'海边',background:assets.bg.filename,bgm:assets.music.filename,cast:[{characterId:'mio'},{characterId:'rin'}]},shots:[{title:'来信',lines:[{speaker:'mio',text:'你来了。'}],sfx:assets.sound.filename},{title:'等候',lines:[{speaker:'narrator',text:'风停了。'}]},{title:'回应',lines:[{speaker:'rin',text:'久等了。'}]}]};
 const execute=createStudioTools({store,queue:{},getSettings:()=>({}),projectId:p.id,scope:'project',role:'admin'});
 return {dir,store,p,assets,catalog,sid,input,execute,raw:()=>store.get('projects',p.id)};
}
test('preview and append agree; one revision, stable cast, transient SFX, sparse transitions and offline export',async t=>{
 const f=await fixture(t),before=await readFile(f.store.file('projects',f.p.id),'utf8');
 const preview=await f.execute('game_scene_sequence',{...f.input,operation:'preview'});assert.equal(preview.valid,true);assert.equal(preview.ok,undefined);assert.equal(await readFile(f.store.file('projects',f.p.id),'utf8'),before);
 const done=await f.execute('game_scene_sequence',f.input);assert.equal(done.revision,1);assert.deepEqual(done.shots.map(({turnId,...s})=>s),preview.shots);assert.equal(new Set(done.shots.map(s=>s.turnId)).size,3);
 let p=viewProject(await f.raw()),frames=p.sessions[0].frames;assert.deepEqual(frames.map(f=>f.effects?.length||0),[1,0,0]);
 assert.deepEqual(frames.map(f=>f.composition.actors.map(a=>a.x)),[[100/3,200/3],[100/3,200/3],[100/3,200/3]]);
 assert.equal(frames[1].composition.sfx,null);assert.equal(frames[2].composition.bgm.filename,f.assets.music.filename);assert.equal(resolveStage(frames,2,0,undefined,p.characters).actors.length,2);
 const html=await exportHtml(f.store,await f.raw(),f.sid);assert.match(html,/你来了/);assert.match(html,/久等了/);assert(html.includes('data:image/png;base64'));
 await assert.rejects(f.execute('game_scene_sequence',f.input),/项目已更新/);assert.equal(viewProject(await f.raw()).sessions[0].frames.length,3);
});
test('differences persist; closeup and CG, explicit clears and one-shot transitions',async t=>{
 const f=await fixture(t);f.input.shots=[
  {lines:[{speaker:'mio',text:'微笑'}],preset:'closeup',cast:[{characterId:'mio',variantId:'smile'}]},
  {lines:[{speaker:'mio',text:'继续'}]},
  {lines:[{speaker:'narrator',text:'远处'}],preset:'cg',bgm:'',transition:'black'},
  {lines:[{speaker:'mio',text:'返回'}],preset:'dialogue',cast:[{characterId:'mio'}],background:'',transition:'none'}];
 const r=await writeSceneSequence(f.store,f.p.id,f.input,f.catalog);assert.equal(r.shots[0].actors[0].scale,1.15);assert.equal(r.shots[1].actors[0].variantId,'smile');assert.equal(r.shots[1].transition,'none');assert.equal(r.shots[2].actors.length,0);assert.equal(r.shots[2].bgm,null);assert.equal(r.shots[3].background,null);assert.equal(r.shots[3].bgm,null);assert.equal(r.shots[3].actors[0].scale,1);
});
test('late validation failures and missing portraits never partially write',async t=>{
 const f=await fixture(t),before=await f.raw();
 for(const patch of [{background:'missing.png'},{cast:[{characterId:'mio',variantId:'missing'}]},{preset:'closeup'},{lines:[{speaker:'unknown',text:'坏'}]}]){
  const input=structuredClone(f.input);Object.assign(input.shots[2],patch);await assert.rejects(writeSceneSequence(f.store,f.p.id,input,f.catalog));assert.deepEqual(await f.raw(),before);
 }
 const missing=await f.raw();delete missing.characters[0].portrait;await f.store.put('projects',missing);
 const preview=await writeSceneSequence(f.store,f.p.id,{...f.input,operation:'preview'},f.catalog);assert.equal(preview.valid,false);assert(preview.diagnostics.some(d=>d.characterId==='mio'));
 await assert.rejects(writeSceneSequence(f.store,f.p.id,f.input,f.catalog),/缺少演出立绘/);assert.deepEqual(await f.raw(),missing);
});
test('choice entry is explicit and endings stop a sequence; forks retain compiled stages',async t=>{
 const f=await fixture(t);f.input.shots=[{lines:[{speaker:'narrator',text:'去哪？'}],choices:['海边','车站']},{lines:[{speaker:'mio',text:'海边'}],entryChoice:'海边',ending:'终'}];
 const bad=structuredClone(f.input);delete bad.shots[1].entryChoice;await assert.rejects(writeSceneSequence(f.store,f.p.id,bad,f.catalog),/entryChoice/);
 const done=await writeSceneSequence(f.store,f.p.id,f.input,f.catalog);assert.equal(done.shots[1].entryChoice,'1');assert.equal(done.warnings[0].code,'check-branches');
 await assert.rejects(writeSceneSequence(f.store,f.p.id,{...f.input,revision:1},f.catalog),/结局/);
 const p=await forkSession(f.store,f.p.id,{revision:1,sessionId:f.sid,index:0,name:'另一线'});const fork=p.sessions.at(-1);const old=structuredClone(fork.frames[0].composition);
 await composeStage(f.store,f.p.id,{revision:p.revision,sessionId:f.sid,turnId:done.shots[0].turnId,composition:{...old,background:null}},f.catalog);
 assert.deepEqual(viewProject(await f.raw()).sessions.at(-1).frames[0].composition,old);
});
test('current-project asset scope, source-only guard, schema and count limits',async t=>{
 const f=await fixture(t),other=await createProject(f.store,{title:'other',premise:'other',characters:[]});
 await assert.rejects(f.execute('game_scene_sequence',{...f.input,projectId:other.id}),/访问权限/);
 await assert.rejects(f.execute('game_scene_sequence',{...f.input,defaults:{unexpected:'bad'}}),/不是支持/);
 await assert.rejects(writeSceneSequence(f.store,f.p.id,{...f.input,shots:Array(51).fill(f.input.shots[0])},f.catalog),/1–50/);
 const foreign=f.catalog.map(a=>({...a,references:[{projectId:other.id}]}));await assert.rejects(writeSceneSequence(f.store,f.p.id,f.input,foreign),/不在资源库/);
 const raw=await f.raw();raw.webgal={entry:'game/scene/start.txt',files:[{path:'game/scene/start.txt',text:'旁白:hello;'}],resources:[]};await f.store.put('projects',raw);
 await assert.rejects(f.execute('game_scene_sequence',f.input),/导入的场景剧情/);
});
test('HTTP sequence route shares engine preview and atomic write',async t=>{
 const f=await fixture(t),app=await createApp({dataDir:f.dir,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));});
 const url='http://127.0.0.1:'+app.server.address().port+'/api/projects/'+f.p.id+'/scene-sequence';
 const me=await (await fetch(new URL('/api/auth/me',url))).json();
 const post=body=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':me.token},body:JSON.stringify(body)});
 let response=await post({...f.input,operation:'preview'});assert.equal(response.status,200,await response.clone().text());assert.equal((await response.json()).valid,true);assert.equal((await f.raw()).revision,0);
 response=await post(f.input);assert.equal(response.status,200);assert.equal((await response.json()).revision,1);
 response=await post(f.input);assert.equal(response.status,409);
});

test('automatic casting enters speakers progressively, preserves silent cast and resets at location boundaries',async t=>{
 const f=await fixture(t);delete f.input.defaults.cast;
 f.input.shots=[{lines:[{speaker:'mio',text:'先到'}]},{lines:[{speaker:'narrator',text:'等候'}]},{lines:[{speaker:'rin',text:'后来'}]},{location:'车站',lines:[{speaker:'rin',text:'独行'}]},{cast:[],lines:[{speaker:'mio',text:'电话'}]},{lines:[{speaker:'mio',text:'仍在电话里'}]}];
 const r=await writeSceneSequence(f.store,f.p.id,f.input,f.catalog);
 assert.deepEqual(r.shots.map(s=>s.cast.map(c=>c.characterId)),[['mio'],['mio'],['mio','rin'],['rin'],[],[]]);
 assert.deepEqual(r.shots.map(s=>s.transition),['dissolve','none','none','dissolve','none','none']);
});
