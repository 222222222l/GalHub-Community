import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,viewProject} from '../server/engine.mjs';
import {createStudioTools,studioSystemPrompt} from '../server/studio-tools.mjs';
import {createStudioAgent} from './helpers/studio-assistant.mjs';
import {createApp} from '../server/index.mjs';

test('assistant creates playable authored routes and rejects invalid entry choices atomically',async t=>{
  const f=await fixture(t),sid=f.p.sessions[0].id;let r=await f.run('game_scene_write',{revision:0,sessionId:sid,mode:'append',lines:[{speaker:'narrator',text:'和谁一起？'}],choices:['去海边','去书房','去天台']});
  const tid=(await f.run('game_inspect',{section:'scenes',sessionId:sid})).items[0].id;
  for(let i=1;i<=3;i++){
    r=await f.run('game_branch',{revision:r.revision,sessionId:sid,turnId:tid,operation:'fork',name:'route'+i});const branch=r.sessions.at(-1).id;
    await assert.rejects(f.run('game_scene_write',{revision:r.revision,sessionId:branch,mode:'append',entryChoice:'invalid',lines:[{speaker:'narrator',text:'wrong'}],ending:'wrong'}),/入口选项/);
    r=await f.run('game_scene_write',{revision:r.revision,sessionId:branch,mode:'append',entryChoice:String(i),lines:[{speaker:'narrator',text:'结局'+i}],ending:'结局'+i});
  }
  const play=await f.run('game_inspect',{section:'playback',sessionId:sid});assert.equal(play.sessions.length,4);assert.equal(play.sessions.flatMap(s=>s.endings).length,3);assert(play.sessions[0].choices.every(c=>c.target));
  const originalTargets=play.sessions[0].choices.map(c=>c.target);
  r=await f.run('game_scene_write',{revision:r.revision,sessionId:sid,turnId:tid,mode:'edit',choices:['海边散步','书房读书','天台看星']});
  assert.deepEqual((await f.run('game_inspect',{section:'playback',sessionId:sid})).sessions[0].choices.map(c=>c.target),originalTargets);
});

async function fixture(t){const root=await mkdtemp(join(tmpdir(),'gal-studio-agent-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();const p=await createProject(store,{title:'海边来信',premise:'海边小城',characters:[]});const other=await createProject(store,{title:'另一部作品',premise:'PRIVATE_OTHER',characters:[]});const settings={piCli:'fixture',piProvider:'fixture',piModel:'fixture',comfy:{assignments:{}},media:{profiles:[],assignments:{}}};let queued=0;const queue={enqueue:async(projectId,sid,tid,kind)=>{queued++;return {id:'queued',projectId,kind,status:'queued'};}};const options={store,queue,getSettings:()=>settings,projectId:p.id,scope:'project',role:'admin'};return {root,store,p,other,options,run:createStudioTools(options),queued:()=>queued};}

test('assistant title art forwards title and canvas to the shared queue without treating it as an atlas',async t=>{
 const f=await fixture(t);let submitted;
 const run=createStudioTools({...f.options,queue:{enqueue:async(...args)=>{submitted=args;return {id:'title-art',kind:'ui',status:'queued'};}}});
 const input={revision:0,kind:'ui',target:'library',uiComponent:'titleArt',workflowId:'builtin-qwen-image21-title-art',prompt:'冷色纸感标题'};
 await assert.rejects(run('game_media',input),/titleText/);assert.equal(submitted,undefined);
 await run('game_media',{...input,titleText:'雨夜电台'});
 const overrides=submitted[5];assert.equal(overrides.uiSlot,'titleArt');assert.equal(overrides.titleText,'雨夜电台');assert.equal(overrides.width,1536);assert.equal(overrides.height,512);assert.equal(overrides.uiGeneration,undefined);
});

test('UI inspection supplies usable layouts and actionable corrections for unsupported element kinds',async t=>{
 const f=await fixture(t),ui=await f.run('game_inspect',{section:'ui'});
 const config={screens:Object.fromEntries(Object.entries(ui.authoring.templates).map(([screen,elements])=>[screen,{elements}]))};
 const saved=await f.run('game_ui',{revision:ui.revision,config});
 const read=await f.run('game_inspect',{section:'ui'});assert.equal(read.revision,saved.revision);assert.ok(read.gameUI.screens.ingame.elements.some(e=>e.kind==='text'&&e.action==='dialogue'));
 const invalid=structuredClone(config);invalid.screens.ingame.elements[0].kind='panel';
 await assert.rejects(f.run('game_ui',{revision:read.revision,config:invalid}),/image.*text.*button/);
 await assert.rejects(f.run('game_ui',{revision:read.revision,config:{}}),/不能为空/);
 assert.equal((await f.run('game_inspect',{section:'ui'})).revision,read.revision);
});

test('in-app UI skill is injected on demand and a complete preset uses the existing game_ui transaction',async t=>{
 const f=await fixture(t),before=await f.run('game_inspect',{section:'ui'});
 assert.equal(before.authoring.presets.length,13);
 assert.equal(before.authoring.styleRecipes.length,13);
 const saved=await f.run('game_ui',{revision:before.revision,designPresetId:'summer-air'});
 assert.equal(saved.designAudit?.pass??true,true);
 const styled=await f.run('game_style',{revision:saved.revision,presetId:'summer-air',letterSpacing:0.5});
 const after=await f.run('game_inspect',{section:'ui'});
 assert.equal(after.revision,styled.revision);
 assert.equal(after.gameUI.designPresetId,'summer-air');
 assert.equal(after.dialogueStyle.backgroundColor,'#0e293d');
 assert.equal(after.dialogueStyle.typography.letterSpacing,0.5);
 assert.equal(after.gameUI.screens.title.elements.filter(e=>e.action==='new').length,1);
 assert.equal(after.gameUI.screens.ingame.elements.filter(e=>e.action==='dialogue').length,1);
 assert.equal(after.designAudit.pass,true);
 await assert.rejects(f.run('game_ui',{revision:after.revision,config:{designPresetId:'foreign'}}),/必须为/);
 const user={tokenId:'owner',role:'admin'},systems=[];
 const runner=async({system,onEvent})=>{systems.push(system);onEvent({type:'done',text:'完成'});};
 const manager=await createStudioAgent({...f.options,runner}),chat=await manager.create({projectId:f.p.id},user);
 await manager.start(chat.id,{requestId:'ui-design-guide-01',text:'为这部视觉小说制作精致的游戏界面'},user,()=>{});
 await manager.wait();
 await manager.start(chat.id,{requestId:'voice-not-ui-01',text:'优化角色配音'},user,()=>{});
 await manager.wait();
 assert.match(systems[0],/内置 Galgame UI 设计技能/);
 assert.doesNotMatch(systems[1],/内置 Galgame UI 设计技能/);
});

test('single-session inspection resolves omitted ID and ambiguous sessions require selection',async t=>{
 const f=await fixture(t),sid=f.p.sessions[0].id;
 let r=await f.run('game_scene_write',{revision:0,sessionId:sid,mode:'append',lines:[{speaker:'narrator',text:'雨停了。'}]});
 const scenes=await f.run('game_inspect',{section:'scenes'});assert.equal(scenes.sessionId,sid);
 assert.equal((await f.run('game_inspect',{section:'scene',turnId:scenes.items[0].id})).sessionId,sid);
 await f.run('game_branch',{revision:r.revision,sessionId:sid,operation:'fork',name:'另一条线'});
 await assert.rejects(f.run('game_inspect',{section:'scenes'}),/请提供 sessionId/);
 await f.store.put('workflows',{id:'duration-fixture',name:'no duration',kind:'bgm',bindings:[{source:'prompt'}]});
 const catalog=await f.run('game_inspect',{section:'workflows'});assert.deepEqual(catalog.items[0].supportedParameters,['prompt']);assert.match(catalog.items[0].readiness,/未探测/);
});

test('assistant activity retains public pi deltas, tool order and final text after reload or failure',async t=>{
 const f=await fixture(t),user={tokenId:'owner',role:'admin'};let fail=false;
 const runner=async({execute,onEvent})=>{onEvent({type:'assistant_start'});onEvent({type:'text',delta:'先读取工程。'});await execute('game_inspect',{section:'summary'},'inspect-progress');onEvent({type:'assistant_start'});onEvent({type:'text',delta:'读取完成。'});if(fail)throw Error('达到次数上限');onEvent({type:'done',text:'读取完成。'});};
 const manager=await createStudioAgent({...f.options,runner}),chat=await manager.create({projectId:f.p.id},user);
 await manager.start(chat.id,{requestId:'progress-success-01',text:'检查工程'},user,()=>{});await manager.wait();let state=await manager.get(chat.id,user),turn=state.turns[0];assert.deepEqual(turn.activity.map(a=>a.type),['text','tool','text']);assert.equal(turn.activity[0].text,'先读取工程。');assert.equal(turn.assistant,'读取完成。');assert.equal(turn.progress.requests,2);
 fail=true;await manager.start(chat.id,{requestId:'progress-failure-01',text:'再次检查'},user,()=>{});await manager.wait();const restored=await createStudioAgent(f.options);state=await restored.get(chat.id,user);turn=state.turns.at(-1);assert.equal(turn.status,'failed');assert.equal(turn.activity[0].text,'先读取工程。');assert.match(turn.error,/2 次模型请求、1 次工具调用/);assert(!Object.hasOwn(turn,'modelMessages'));
});

test('studio tools create character and scenes, edit, split, merge, branch and preserve revisions',async t=>{
  const f=await fixture(t),sid=f.p.sessions[0].id;let r=await f.run('game_inspect',{section:'summary'});
  r=await f.run('game_character',{revision:r.revision,characterId:'mei',name:'小梅'});
  r=await f.run('game_scene_write',{revision:r.revision,mode:'append',sessionId:sid,title:'来信',lines:[{speaker:'narrator',text:'海风吹过。'},{speaker:'mei',text:'欢迎回来。'}]});
  let scenes=await f.run('game_inspect',{section:'scenes',sessionId:sid});const tid=scenes.items[0].id;
  await assert.rejects(f.run('game_project_update',{revision:0,title:'stale'}),/项目已更新/);
  r=await f.run('game_shot',{revision:r.revision,sessionId:sid,turnId:tid,operation:'split',afterLineIndex:0});
  scenes=await f.run('game_inspect',{section:'scenes',sessionId:sid});assert.equal(scenes.total,2);
  r=await f.run('game_shot',{revision:r.revision,sessionId:sid,turnId:scenes.items[0].id,operation:'merge'});
  r=await f.run('game_branch',{revision:r.revision,sessionId:sid,operation:'fork',name:'新的开始'});assert.equal(r.sessions.length,2);
  r=await f.run('game_style',{revision:r.revision,fontColor:'#112233',fontSize:28});
  const project=await f.store.get('projects',f.p.id);assert.equal(project.dialogueStyle.typography.color,'#112233');assert.equal(viewProject(project).sessions[0].frames[0].scene.lines[1].text,'欢迎回来。');
});

test('project capability denies other projects, assets, jobs, extra parameters and arbitrary HTTP',async t=>{
  const f=await fixture(t),secret='b'.repeat(64)+'.png',asset={filename:secret,mime:'image/png'};
  await f.store.put('jobs',{id:'other-job',projectId:f.other.id,kind:'background',status:'ready',asset});
  await assert.rejects(f.run('game_inspect',{section:'summary',projectId:f.other.id}),/没有该项目/);
  await assert.rejects(f.run('game_job',{jobId:'other-job',operation:'get'}),/没有该项目/);
  await assert.rejects(f.run('game_projects',{operation:'create',title:'bad',premise:'bad'}),/不允许创建/);
  await assert.rejects(f.run('game_project_update',{revision:0,title:'bad',url:'http://evil'}),/不是支持/);
  await assert.rejects(f.run('fetch',{url:'http://evil'}),/未知/);
  const assets=await f.run('game_inspect',{section:'assets'});assert.equal(assets.total,0);assert.ok(!JSON.stringify(assets).includes(f.other.id));
  await assert.rejects(f.run('game_media',{revision:0,kind:'background',target:'library',prompt:'sea',reference:secret}),/不属于授权/);assert.equal(f.queued(),0);
  await assert.rejects(f.run('game_ui',{revision:0,config:{title:{background:secret}}}),/不在本地素材库/);
  assert.throws(()=>createStudioTools({...f.options,scope:'all',role:'editor'}),/仅管理员/);
  const all=createStudioTools({...f.options,scope:'all'});assert.equal((await all('game_projects',{operation:'list'})).projects.length,2);
  assert.equal((await all('game_inspect',{section:'summary',projectId:f.other.id})).title,f.other.title);
});

test('tool scope, schema errors and source fields remain safe when catalogs share assets',async t=>{
  const f=await fixture(t),asset={filename:'c'.repeat(64)+'.png',mime:'image/png'};
  for(const [id,projectId,prompt] of [['other',f.other.id,'SECRET_OTHER'],['own',f.p.id,'OWN']])await f.store.put('jobs',{id,projectId,kind:'background',status:'ready',asset,originalParams:{prompt}});
  const items=(await f.run('game_inspect',{section:'assets'})).items;assert.equal(items.length,1);assert.ok(!JSON.stringify(items).includes('SECRET_OTHER'));assert.ok(!JSON.stringify(items).includes(f.other.id));
  await assert.rejects(f.run('game_ui',{revision:0,config:JSON.parse('{"theme":{"__proto__":{"polluted":true}}}')}),/保留字段/);assert.equal({}.polluted,undefined);
  const prompt=studioSystemPrompt({scope:'project',project:{id:f.p.id},selection:{}});assert.match(prompt,/修订|revision/);assert.match(prompt,/没有文件系统/);assert.match(prompt,/narrator/);
});

test('stage edits preserve automatically placed actors and missing audio IDs cannot remove bindings',async t=>{
  const f=await fixture(t),sid=f.p.sessions[0].id,asset={filename:'d'.repeat(64)+'.png',mime:'image/png'};await writeFile(join(f.root,'assets',asset.filename),'fixture');
  let r=await f.run('game_character',{revision:0,characterId:'mei',name:'小梅'});
  await f.store.transaction(f.p.id,r.revision,p=>{p.characters[0].portrait=asset;});
  r=await f.run('game_inspect',{section:'summary'});r=await f.run('game_scene_write',{revision:r.revision,sessionId:sid,mode:'append',lines:[{speaker:'mei',text:'你好'}]});
  const scene=(await f.run('game_inspect',{section:'scenes',sessionId:sid})).items[0];
  r=await f.run('game_stage',{revision:r.revision,sessionId:sid,turnId:scene.id,bgmVolume:.3});
  const detail=await f.run('game_inspect',{section:'scene',sessionId:sid,turnId:scene.id});assert.equal(detail.composition.actors.length,1);assert.equal(detail.composition.actors[0].characterId,'mei');
  await assert.rejects(f.run('game_audio',{revision:r.revision,sessionId:sid,turnId:scene.id,lineIndex:0,kind:'voice',operation:'bind'}),/assetId/);
});

test('server receipt reports unsuccessful writes even if model claims completion',async t=>{
  const f=await fixture(t),user={tokenId:'owner',role:'admin'};
  const runner=async({execute,onEvent})=>{try{await execute('game_style',{revision:99,fontSize:28});}catch{}onEvent({type:'done',text:'已完成所有修改'});};
  const manager=await createStudioAgent({...f.options,runner}),chat=await manager.create({projectId:f.p.id},user);
  await manager.start(chat.id,{requestId:'false-success-001',text:'修改样式'},user,()=>{});await manager.wait();const state=await manager.get(chat.id,user);
  assert.equal(state.status,'partial');assert.match(state.turns[0].error,/仍有工具未成功/);assert.equal((await f.store.get('projects',f.p.id)).revision,0);
});

test('assistant forwards expression and audio controls and exposes current portrait coverage',async t=>{
 const f=await fixture(t);let r=await f.run('game_character',{revision:0,characterId:'lead',name:'主角'}),captured;
 f.options.queue.enqueue=async(...args)=>{captured=args;return{id:'media',projectId:f.p.id,kind:args[3],status:'queued'};};
 await f.run('game_media',{revision:r.revision,kind:'portrait',target:'character',characterId:'lead',prompt:'smile',workflowId:'fixture',variantId:'smile',variantLabel:'微笑',removeBackground:true,enhancePrompt:false});
 assert.deepEqual(captured[5].variant,{id:'smile',label:'微笑'});assert.equal(captured[5].removeBackground,true);assert.equal(captured[5].enhancePrompt,false);
 await f.run('game_media',{revision:r.revision,kind:'bgm',target:'library',prompt:'instrumental',workflowId:'fixture',lyrics:'',durationSeconds:40});assert.equal(captured[5].lyrics,'');assert.equal(captured[5].durationSeconds,40);
 await f.run('game_media',{revision:r.revision,kind:'voice',target:'library',prompt:'こんにちは',workflowId:'fixture',sourceText:'你好',caption:'落ち着いた女性'});assert.equal(captured[5].caption,'落ち着いた女性');assert.equal(captured[5].sourceText,'你好');
 const matteCalls=[];f.options.queue.enqueueBackgroundRemoval=async(...args)=>{matteCalls.push(args);return{id:'matte',projectId:f.p.id,kind:'portrait',status:'queued',workflow:{graph:{matte:{class_type:'easy imageRemBg',inputs:{rem_mode:'BEN2',refine_foreground:true}}}}};};
 const matte=await f.run('game_portrait_matte',{revision:r.revision,characterId:'lead',sourceFilename:'current.png',variantId:'smile'});assert.equal(matteCalls[0][1].variantId,'smile');assert.deepEqual(matte.matting,{model:'BEN2',refineForeground:true});
 await assert.rejects(f.run('game_portrait_matte',{projectId:f.other.id,revision:0,characterId:'lead',sourceFilename:'current.png'}),/权限/);assert.equal(matteCalls.length,1);
 await assert.rejects(f.run('game_portrait_matte',{revision:0,characterId:'lead',sourceFilename:'current.png'}),/项目已更新/);
 const c=(await f.run('game_inspect',{section:'characters'})).items[0];assert.equal(c.portrait,null);assert.deepEqual(c.variants,[]);
 const translated=await f.run('game_voice_translate',{text:'こんにちは',sourceLanguage:'ja',targetLanguage:'ja',kind:'dialogue'});assert.equal(translated.text,'こんにちは');
 await assert.rejects(f.run('game_voice_translate',{projectId:f.other.id,text:'private',sourceLanguage:'ja',targetLanguage:'ja',kind:'dialogue'}),/权限/);
});

test('durable chats enforce owner, idempotent messages and recover interrupted runs without replay',async t=>{
  const f=await fixture(t),user={tokenId:'owner',role:'admin'};let calls=0;
  const runner=async({execute,onEvent})=>{calls++;const p=await execute('game_inspect',{section:'summary'});await execute('game_project_update',{revision:p.revision,title:'完成'});onEvent({type:'done',text:'已更新作品名'});};
  const manager=await createStudioAgent({...f.options,runner});const c=await manager.create({projectId:f.p.id},user);
  await assert.rejects(manager.get(c.id,{tokenId:'intruder',role:'admin'}),/无权/);
  await manager.start(c.id,{requestId:'request-001',text:'改作品名'},user,()=>{});await manager.wait();
  await manager.start(c.id,{requestId:'request-001',text:'改作品名'},user,()=>{});assert.equal(calls,1);
  const done=await manager.get(c.id,user);assert.equal(done.status,'done');assert.equal(done.turns[0].tools.length,2);assert.equal((await f.store.get('projects',f.p.id)).title,'完成');
  const file=join(f.root,'studio-agent/chats',c.id+'.json'),stored=JSON.parse(await readFile(file,'utf8'));stored.status='running';stored.turns[0].status='running';await f.store.atomic(file,stored);
  const restored=await createStudioAgent({...f.options,runner});assert.equal((await restored.get(c.id,user)).status,'interrupted');assert.equal(calls,1);
});

test('cancellation prevents subsequent tools and does not roll back committed events',async t=>{
  const f=await fixture(t),user={tokenId:'owner',role:'admin'};let reached;const first=new Promise(r=>reached=r);
  const runner=async({execute,signal})=>{const p=await execute('game_inspect',{section:'summary'});await execute('game_project_update',{revision:p.revision,title:'已提交'});reached();await new Promise(r=>signal.addEventListener('abort',r,{once:true}));await execute('game_project_update',{revision:1,title:'不应提交'});};
  const manager=await createStudioAgent({...f.options,runner}),chat=await manager.create({projectId:f.p.id},user);
  await manager.start(chat.id,{requestId:'cancel-001',text:'测试停止'},user,()=>{});await first;await manager.cancel(chat.id,user);await manager.wait();
  assert.equal((await manager.get(chat.id,user)).status,'cancelled');assert.equal((await f.store.get('projects',f.p.id)).title,'已提交');
});

test('studio HTTP APIs retain CSRF, owner and viewer/editor scope permissions',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-studio-http-'));const app=await createApp({dataDir:root,seedExample:false});await app.queue.plugins.change('studio-assistant',true);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{app.studioAgent.stop();await app.studioAgent.wait();app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});});
  const p=await createProject(app.store,{title:'test',premise:'test',characters:[]}),base='http://127.0.0.1:'+app.server.address().port;
  async function login(token){const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});const Cookie=response.headers.get('set-cookie').split(';')[0],me=await(await fetch(base+'/api/auth/me',{headers:{Cookie}})).json();return {Cookie,'X-Studio-Token':me.token,'Content-Type':'application/json'};}
  const admin=await login((await readFile(join(root,'initial-admin-token.txt'),'utf8')).trim());
  const post=(path,body,headers=admin)=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal((await post('/api/studio-agent/chats',{projectId:p.id},{Cookie:admin.Cookie})).status,403);
  const issue=async role=>(await(await post('/api/auth/tokens',{name:role,role})).json()).token;
  const editor=await login(await issue('editor')),viewer=await login(await issue('viewer'));
  assert.equal((await fetch(base+'/api/studio-agent/info',{headers:viewer})).status,403);
  assert.equal((await post('/api/studio-agent/chats',{projectId:p.id,scope:'all'},editor)).status,403);
  const chat=await(await post('/api/studio-agent/chats',{projectId:p.id},editor)).json();
  assert.equal((await fetch(base+'/api/studio-agent/chats/'+chat.id,{headers:admin})).status,403);
  const sent=await post('/api/studio-agent/chats/'+chat.id+'/tool',{requestId:'http-tool-001',name:'game_project_update',args:{revision:0,title:'编辑者工具改名'}},editor);assert.equal(sent.status,202);await app.studioAgent.wait();assert.equal((await app.store.get('projects',p.id)).title,'编辑者工具改名');
});

