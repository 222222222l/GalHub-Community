import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,saveWebgalScript,projectSummary} from '../server/engine.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {createWebgalBuilds} from '../server/webgal-builds.mjs';
import {createStudioAgent} from './helpers/studio-assistant.mjs';
const source={version:1,entry:'game/scene/start.txt',speakers:['旁白'],files:[{path:'game/scene/start.txt',text:'changeBg:old.png;\ncallScene:sub.txt;\n旁白:old.png 台词;\nend;\n'},{path:'game/scene/sub.txt',text:'return;\n'}],resources:[{path:'game/background/old.png',data:'YQ=='}]};
async function fixture(t){const root=await mkdtemp(join(tmpdir(),'studio-webgal-tools-')),store=new Store(root);await store.init();const p=await createProject(store,{title:'测试',premise:'测试',characters:[]}),saved=await saveWebgalScript(store,p.id,{revision:0,baseHash:null,document:source});const builds=createWebgalBuilds(store,{workerUrl:new URL('data:text/javascript,setInterval(()=>{},1000)')});t.after(async()=>{await builds.stop();await rm(root,{recursive:true,force:true});});const options={store,builds,owner:'alice',projectId:p.id,role:'admin',scope:'project',getSettings:()=>({}),guard:()=>{}};return {store,p:saved.project,options,run:createStudioTools(options),builds};}
test('assistant rename proposals preserve resource bytes/IDs and require the owning user and revision',async t=>{
  const {store,p,options,run}=await fixture(t),read=await run('game_webgal_script',{operation:'inspect'});assert.equal(read.resources[0].references.length,1);
  const proposed=await run('game_webgal_script',{operation:'rename-resource',revision:1,from:'game/background/old.png',to:'game/background/new.png'});assert.equal(proposed.changes[0].references,1);assert.equal((await store.get('projects',p.id)).revision,1);
  await assert.rejects(createStudioTools({...options,owner:'bob'})('game_webgal_script',{operation:'apply',revision:1,proposalId:proposed.proposalId}),e=>e.status===403);
  const result=await run('game_webgal_script',{operation:'apply',revision:1,proposalId:proposed.proposalId});assert.equal(result.revision,2);const after=await store.get('projects',p.id);assert.equal(after.webgal.resources[0].sha256,p.webgal.resources[0].sha256);assert.deepEqual(after.webgal.files[0].commandIds,p.webgal.files[0].commandIds);assert.match(after.webgal.files[0].text,/旁白:old.png 台词/);
  const scene=await run('game_webgal_script',{operation:'rename-scene',revision:2,from:'game/scene/sub.txt',to:'game/scene/子目录/回忆.txt'});await run('game_webgal_script',{operation:'apply',revision:2,proposalId:scene.proposalId});assert.match((await store.get('projects',p.id)).webgal.files[0].text,/callScene:子目录\/回忆.txt/);
});

test('assistant asset binding proposes local project bytes, rejects foreign assets and verifies hashes',async t=>{
  const {store,p,run,options}=await fixture(t),catalog=await run('game_inspect',{section:'assets'}),asset=catalog.items[0];
  const args={operation:'bind-asset',revision:1,assetId:asset.id,path:'game/background/copy.png'};
  const proposal=await run('game_webgal_script',args);assert.equal((await store.get('projects',p.id)).revision,1);assert(!JSON.stringify(proposal).includes('YQ=='));
  await assert.rejects(createStudioTools({...options,owner:'bob'})('game_webgal_script',{operation:'apply',revision:1,proposalId:proposal.proposalId}),e=>e.status===403);
  await run('game_webgal_script',{operation:'apply',revision:1,proposalId:proposal.proposalId});const after=await store.get('projects',p.id);assert.equal(after.webgal.resources[1].sha256,p.webgal.resources[0].sha256);assert.deepEqual(after.webgal.files,p.webgal.files);
  await assert.rejects(run('game_webgal_script',{...args,revision:2}),/replace=true/);
  await assert.rejects(run('game_webgal_script',{...args,revision:2,path:'game/bgm/wrong.png'}),/目录与扩展名/);
  const foreign=await createProject(store,{title:'other',premise:'other',characters:[]});const saved=await saveWebgalScript(store,foreign.id,{revision:0,baseHash:null,document:{...source,resources:[{path:'game/background/old.png',data:'Yg=='}]}});
  await assert.rejects(run('game_webgal_script',{...args,revision:2,assetId:'background:'+saved.project.webgal.resources[0].asset.filename}),e=>e.status===403);
  await writeFile(join(store.root,'assets',asset.asset.filename),'corrupt');await assert.rejects(run('game_webgal_script',{...args,revision:2,replace:true}),/哈希校验/);
});

test('blank WebGAL inspection distinguishes uninitialized documents from missing files',async t=>{
  const {store,options}=await fixture(t),p=await createProject(store,{title:'blank',premise:'blank',characters:[]}),run=createStudioTools({...options,projectId:p.id});
  const index=await run('game_webgal_script',{operation:'inspect'});assert.equal(index.initialized,false);assert.deepEqual(index.files,[]);assert(index.commands.length>0);
  const missing=await run('game_webgal_script',{operation:'inspect',path:'game/scene/start.txt'});assert.equal(missing.file,null);assert.equal(missing.commands,undefined);
  await assert.rejects(run('game_webgal_script',{operation:'propose',revision:0,files:[{path:'game/start.txt',text:'旁白:错放的剧本;\nend;'}]}),/场景 TXT 必须放在/);
});
test('assistant publishing shares queue ownership and guards start/cancel without mutating project',async t=>{
  const {p,options,run,builds,store}=await fixture(t),read=await run('game_webgal_script',{operation:'inspect'});
  await assert.rejects(run('game_webgal_publish',{operation:'start',revision:1,baseHash:'wrong'}),e=>e.status===409);
  const task=await run('game_webgal_publish',{operation:'start',revision:1,baseHash:read.baseHash});assert.equal(task.status,'queued');assert.equal(task.downloadUrl,undefined);
  assert.equal((await builds.get(task.id,p.id,'alice')).status,'running');assert.equal((await run('game_webgal_publish',{operation:'start',revision:1,baseHash:read.baseHash})).reused,true);
  await assert.rejects(createStudioTools({...options,owner:'bob'})('game_webgal_publish',{operation:'get',taskId:task.id}),e=>e.status===404);
  await assert.rejects(run('game_webgal_publish',{operation:'list',projectId:'other'}),e=>e.status===403);
  assert.equal((await run('game_webgal_publish',{operation:'cancel',taskId:task.id})).status,'cancelled');assert.equal((await store.get('projects',p.id)).revision,1);
});
test('assistant follows HTTP settings and isolates pi message history when switching transports',async t=>{
  const {store,p,options}=await fixture(t);let settings={provider:'pi',piCli:'fixture',piProvider:'fixture',piModel:'fixture'},histories=[];
  const agent=await createStudioAgent({...options,getSettings:()=>settings,runner:async({history,onEvent})=>{histories.push(history);onEvent({type:'done',text:'done',messages:[{role:'assistant',content:'fixture'}]});}});t.after(()=>agent.stop());const user={tokenId:'alice',role:'admin'},chat=await agent.create({projectId:p.id,scope:'project'},user);
  await agent.start(chat.id,{requestId:'pi-request-01',text:'read'},user,async()=>{});await agent.wait();settings={provider:'openai-chat',model:'qwen3.8-flash',baseUrl:'http://127.0.0.1:1'};
  assert.equal((await agent.info()).model,'qwen3.8-flash');await agent.start(chat.id,{requestId:'http-request-02',text:'read'},user,async()=>{});await agent.wait();assert.deepEqual(histories,[[],[]]);assert.equal((await agent.get(chat.id,user)).turns[1].model,'openai-chat/qwen3.8-flash');
  settings={...settings,provider:'anthropic'};assert.equal((await agent.info()).available,false);await assert.rejects(agent.start(chat.id,{requestId:'unsupported-03',text:'read'},user,async()=>{}),/尚未接入/);
});

test('source-only works report real scene counts and cannot silently write native UI or export empty HTML',async t=>{
  const {store,p,run}=await fixture(t),before=await store.get('projects',p.id);
  const summary=await run('game_inspect',{section:'summary'});
  assert.equal(summary.content.kind,'source');assert.equal(summary.content.sourceScenes,2);
  assert.equal(projectSummary(before).scenes,2);
  await assert.rejects(run('game_export',{format:'html'}),/game_webgal_publish/);
  await assert.rejects(run('game_ui',{revision:p.revision,config:{enabled:true}}),/场景剧情/);
  const backup=await run('game_export',{format:'package'});assert.match(backup.url,/export-package$/);
  assert.deepEqual(await store.get('projects',p.id),before);
});
