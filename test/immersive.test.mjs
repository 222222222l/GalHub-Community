import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,updateProject,viewProject,appendEvent,prepareImmersiveTurn,restoreImmersivePlayerInputs,createProjectFromScript,editTurn,attachCharacterPortrait,validateImmersiveCandidate,restructureShots} from '../server/engine.mjs';
import {exportScript,validateScript} from '../server/script-format.mjs';
import {createImmersive} from '../server/immersive.mjs';
import {immersiveInput,immersivePosition,immersiveChoiceInput} from '../web/immersive-input.mjs';
import {resolveStage} from '../web/staging.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {buildRequest} from '../server/providers.mjs';
import {permitted} from '../server/auth.mjs';
import {hash} from '../server/util.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {validateMediaSettings,adapters} from './helpers/media-extensions.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {createStudioAgent} from './helpers/studio-assistant.mjs';
import {validateModelRouting,effectiveTextModel} from '../server/model-routing.mjs';
import {exportHtml} from '../server/export.mjs';
import {generate} from '../server/providers.mjs';
import {createServer} from 'node:http';

const user={tokenId:'test-owner',role:'editor'},npc={id:'guide',name:'引路人',description:'旧城的守门人',appearance:'adult woman, silver hair, blue coat',color:'#79daca'};
const scene=(n=0)=>({title:'门前 '+n,location:'旧城北门',lines:[{speaker:'narrator',text:'雨点落在石阶上。'},{speaker:'guide',text:'你想问些什么？'}],cast:[{characterId:'guide',position:'left'}],choices:n===2?[{label:'走进城门'},{label:'留在城外'}]:[],stateDelta:{visits:n},ending:null,media:{}});
const output=(n=0)=>({characters:n?[]:[npc],scene:scene(n),voiceDirections:[{lineIndex:1,text:'你想问些什么？',emotion:'温和'}]});
const model=value=>({text:JSON.stringify(value),model:'fixture-hydrogen-contract',provider:'openai-chat',usage:{output_tokens:30}});
async function fixture(t,generateFn=async()=>model(output()),config={}){
  const root=await mkdtemp(join(tmpdir(),'gal-immersive-')),store=new Store(root);await store.init();
  const project=await createProject(store,{title:'旧城',premise:'一座城门从不在雨夜开启的城市。玩家是远道而来的旅人。',characters:[]});
  const queue={plugins:{mediaAdapters:()=>adapters,readyCapabilities:()=>[]},jobs:new Map(),calls:[],async enqueue(projectId,sessionId,turnId,kind,workflowId,overrides){const found=[...this.jobs.values()].find(j=>j.idempotencyKey===overrides.idempotencyKey);if(found)return found;const job={id:'job-'+this.calls.length,projectId,sessionId,turnId,kind,workflowId,status:'queued',...overrides};this.calls.push(job);this.jobs.set(job.id,job);return job;}};
  const listeners=new Set();queue.onSettled=listener=>{listeners.add(listener);return ()=>listeners.delete(listener);};
  queue.complete=async(job,color)=>{const bytes=encodeRgbaPng({width:2,height:2,pixels:Buffer.from(Array(4).fill(color).flat())}),asset={filename:hash(bytes)+'.png',mime:'image/png'};await writeFile(join(root,'assets',asset.filename),bytes);await store.transaction(project.id,undefined,p=>attachCharacterPortrait(p,job.characterId,asset,job.variant));job.asset=asset;job.status='ready';for(const listener of listeners)await listener(job);return asset;};
  const settings={provider:'openai-chat',model:'fixture',comfy:{assignments:{}},media:{assignments:{}},...config};
  const args={store,queue,getSettings:()=>settings,generateFn,mediaRuntime:()=>({installed:!!config.testVoiceInstalled})},service=await createImmersive(args);
  t.after(async()=>{await service.stop();await rm(root,{recursive:true,force:true});});
  return {root,store,project,queue,settings,args,service};
}
async function finish(f,r){for(let i=0;i<500;i++){const result=f.service.get(f.project.id,r.id,user);if(!['queued','generating','validating'].includes(result.status)&&result.media.status!=='planning')return result;await new Promise(r=>setTimeout(r,5));}assert.fail('request did not finish');}
async function send(f,text,extra={}){const p=await f.store.get('projects',f.project.id);return f.service.start(p.id,{revision:p.revision,sessionId:p.sessions[0].id,requestId:crypto.randomUUID(),text,...extra},user);}

test('graph branch uses the selected simple model, atomically links a new shot and schedules its media',async t=>{
  let calls=0;
  const direction='到城门时用远景，保留风声，音乐只要纯器乐。';
  const f=await fixture(t,async(config,_,input)=>{
    calls++;assert.equal(config.model,'branch-model');
    const prompt=JSON.parse(input);
    assert.equal(prompt.input.graphBranch,true);
    assert.equal(prompt.input.text,'走进城门');assert.equal(prompt.input.metaText,direction);
    const result=output();result.scene.title='城门远景';result.scene.media={background:'empty North Gate',bgm:'light piano instrumental',sfx:'wind'};
    result.characters=[{...npc,voiceDescription:'落ち着いた女性の声。'}];result.voiceDirections[0].text='何を知りたいですか？';
    return {...model(result),model:config.model};
  },{testVoiceInstalled:true,baseUrl:'http://127.0.0.1/v1',model:'default-model',modelRouting:{assistant:{transport:'api',model:'branch-model'}}});
  await f.store.transaction(f.project.id,undefined,p=>{
    const saved={...scene(2),choices:[{id:'1',label:'走进城门'},{id:'2',label:'留在城外'}],lines:[{speaker:'narrator',text:'城门前有两条路。'}],cast:[]};
    appendEvent(p.sessions[0],'turn.committed',{id:'origin',action:'开始',scene:saved});
    appendEvent(p.sessions[0],'turn.committed',{id:'existing',action:'与守卫打招呼',scene:{...saved,choices:[],continuation:true}});
  });
  const {models,defaultLabel}=await f.service.models('simple');
  assert.equal(defaultLabel,'default-model');
  const modelId=models.find(m=>m.label==='API · branch-model').id;
  const payload={executionMode:'simple',fromTurnId:'origin',choiceId:'1',graphBranch:{choiceLabel:'走进城门',direction,modelId}};
  await assert.rejects(send(f,'',{...payload,graphBranch:{...payload.graphBranch,choiceLabel:'过期选项'}}),/选项已变化/);
  await assert.rejects(send(f,'',{...payload,graphBranch:{...payload.graphBranch,modelId:'f'.repeat(64)}}),/已不可用/);
  const request=await finish(f,await send(f,'',payload)),p=await f.store.get('projects',f.project.id);
  assert.equal(request.status,'committed',request.error);assert.equal(request.model,'branch-model');
  assert.equal(calls,1);assert.notEqual(request.resultSessionId,p.sessions[0].id);
  assert.deepEqual(p.storyLinks[0].choice,{id:'1',label:'走进城门'});
  assert.equal(p.storyLinks[0].from.turnId,'origin');assert.equal(p.storyLinks[0].to.turnId,request.turnId);
  assert.equal(f.settings.model,'default-model');
  assert.deepEqual(f.queue.calls.map(j=>j.kind).sort(),['background','bgm','portrait','sfx','voice']);
  const turn=viewProject(p).sessions.at(-1).frames.at(-1);
  assert.equal(turn.scene.title,'城门远景');assert(!turn.scene.lines.some(l=>l.text===direction));
  const replay=await send(f,'',payload);
  assert.equal(replay.replayed,true);assert.equal(replay.turnId,request.turnId);assert.equal(calls,1);
});

test('advanced graph model catalog exposes only labels and ids and simple mode excludes pi overrides',async t=>{
  const f=await fixture(t);
  await f.service.stop();
  f.service=await createImmersive({...f.args,discoverModels:async()=>({cli:'/private/pi-path.js',models:[{provider:'vertex',model:'example',name:'Vertex option'}]})});
  t.after(()=>f.service.stop());
  const advanced=await f.service.models('advanced');
  assert.deepEqual(Object.keys(advanced.models[0]).sort(),['id','label']);
  assert.equal(advanced.models[0].label,'pi · vertex / Vertex option');
  assert.deepEqual((await f.service.models('simple')).models,[]);
});

test('simple immersive uses the direct API and persists playable dialogue without scheduling advanced media',async t=>{
  const calls=[], pluginMenus=[];
  const f=await fixture(t,async(config,system,raw,opts)=>{
    const prompt=JSON.parse(raw);
    pluginMenus.push(prompt.availablePluginCapabilities);
    calls.push({provider:config.provider,model:config.model,catalog:prompt.workflowCatalog,tools:opts.tools});
    const candidate=output(calls.length===1?0:1);
    candidate.scene.choices=[{label:'走进城门'},{label:'留在城外'}];
    candidate.scene.media={background:'city',bgm:'waltz',sfx:'footsteps'};
    return model(candidate);
  },{provider:'pi',apiProvider:'openai-chat',model:'direct-model',baseUrl:'http://127.0.0.1:1234/v1',
    modelRouting:{immersive:{transport:'pi-local'}},comfy:{assignments:{portrait:'old-graph',bgm:'old-music'}}});
  const simple={executionMode:'simple'};
  const opening=await finish(f,await send(f,'',{...simple,opening:true}));
  assert.equal(opening.status,'committed',opening.error);
  assert.match(opening.media.warnings.join(' '),/配置本地生成/);
  const crop = {id:'portrait.crop',ready:true};
  f.queue.plugins = {readyCapabilities:()=>[crop]};
  const next=await finish(f,await send(f,'走进城门',{...simple,fromTurnId:opening.turnId,choiceId:'1'}));
  assert.equal(next.status,'committed',next.error);
  assert.deepEqual(pluginMenus,[[],[crop]]);
  assert.deepEqual(calls,Array(2).fill({provider:'openai-chat',model:'direct-model',catalog:[],tools:false}));
  assert.deepEqual(f.queue.calls,[]);
  assert.deepEqual(f.service.pendingDependencies(f.project.id),[]);
  await f.service.stop();
  f.service=await createImmersive(f.args);
  t.after(()=>f.service.stop());
  assert.equal(f.service.get(f.project.id,next.id,user).executionMode,'simple');
  await f.service.retryMedia(f.project.id,next.id,user);await finish(f,next);
  assert.equal(f.queue.calls.length,0);
  f.settings.model='';
  const replay=await send(f,'走进城门',{...simple,fromTurnId:opening.turnId,choiceId:'1'});
  assert.equal(replay.replayed,true);
  assert.equal(replay.turnId,next.turnId);
  assert.match(await exportHtml(f.store,await f.store.get('projects',f.project.id),next.resultSessionId),/走进城门/);
  await assert.rejects(send(f,'继续',simple),/文字 API/);
  await assert.rejects(send(f,'继续',{executionMode:'typo'}),/执行模式/);
  assert.equal(calls.length,2);
  assert.equal(f.queue.calls.length,0);
});

test('simple mode schedules fixed recipes even with advanced assignments configured',async t=>{
  const f=await fixture(t,async(config,system,raw)=>{
    const prompt=JSON.parse(raw);assert.equal(prompt.mediaGeneration,'fixed-scripts');assert.equal(prompt.voiceLanguage,'ja');
    const candidate=output();candidate.scene.media={background:'station',bgm:'piano',sfx:'metal bell'};
    candidate.characters=[{...npc,voiceDescription:'落ち着いた女性の中低音。言葉をゆっくり区切る。'}];
    candidate.voiceDirections[0].text='何を知りたいですか？';return model(candidate);
  },{testVoiceInstalled:true,baseUrl:'http://localhost/v1',comfy:{assignments:{voice:'advanced',portrait:'advanced'}}});
  const r=await finish(f,await send(f,'',{executionMode:'simple',opening:true}));
  assert.equal(r.status,'committed');assert.deepEqual(r.media.warnings,[]);
  assert.deepEqual(Object.fromEntries(f.queue.calls.map(j=>[j.kind,j.workflowId])),{
    voice:'local-irodori-anime-voice',portrait:'local-qwen-image21',background:'local-qwen-image21',bgm:'local-yue2-instrumental',sfx:'local-stable-audio3-sfx'});
  assert.equal(f.queue.calls[0].prompt,'何を知りたいですか？');
  await f.service.retryMedia(f.project.id,r.id,user);await finish(f,r);
  assert.equal(f.queue.calls.length,5);
});

test('simple turns warm the inventory without waiting and use an independently configured SFX interpreter',async t=>{
  let warm=0;
  const f=await fixture(t,async(config,system,raw)=>{
    assert.equal(JSON.parse(raw).mediaGeneration,'fixed-scripts');
    const candidate=output();candidate.scene.media={sfx:'door bell'};
    candidate.characters=[{...npc,voiceDescription:'落ち着いた女性の中低音。言葉をゆっくり区切る。'}];
    candidate.voiceDirections[0].text='何を知りたいですか？';return model(candidate);
  },{baseUrl:'http://localhost/v1'});
  await f.service.stop();
  f.service=await createImmersive({...f.args,mediaRuntime:kind=>({installed:kind==='sfx'}),
    warmModels:()=>{warm++;return new Promise(()=>{});}});
  t.after(()=>f.service.stop());
  const turn=await finish(f,await send(f,'',{executionMode:'simple',opening:true}));
  assert.equal(turn.status,'committed',turn.error);
  assert.equal(warm,1);assert.deepEqual(f.queue.calls.map(job=>job.kind),['sfx']);
});

test('an existing speaker is cast from the source portrait prompt once, including cropped portraits',async t=>{
  const visual='Mature woman, composed posture, firm gaze, navy coat, transparent background';
  const casting='落ち着いた女性の中低音。深い響きで一語ずつ明瞭に話す。';
  const seen=[];
  const f=await fixture(t,async(config,system,raw)=>{
    const request=JSON.parse(raw),prompt=request.originalRequest||request;
    seen.push(prompt.world.characters.find(c=>c.id==='guide'));
    const result=output(1);
    if(request.repairRequired){
      assert.match(request.repairRequired,/guide.*voiceDescription/);
      result.characters=[{id:'guide',voiceDescription:casting}];
    }else if(seen.length>2)result.characters=[{id:'guide',voiceDescription:'別の音色'}];
    return model(result);
  },{testVoiceInstalled:true,baseUrl:'http://localhost/v1'});
  const png=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([1,2,3,255])});
  const portrait={filename:hash(png)+'.png',jobId:'crop'};
  const source={filename:'original.png',jobId:'design'};
  const base={kind:'portrait',projectId:f.project.id,characterId:npc.id};
  f.queue.jobs.set('crop',{...base,target:'portrait-crop',asset:portrait,sourceAsset:source,params:{prompt:'crop pixels'}});
  f.queue.jobs.set('design',{...base,asset:source,params:{prompt:visual}});
  await writeFile(join(f.root,'assets',portrait.filename),png);
  const seed=parseInt(hash(f.project.id+':guide').slice(0,8),16)%2147483647;
  await f.store.transaction(f.project.id,undefined,p=>p.characters.push({...npc,portrait,mediaProfile:{voice:{
    seed,language:'ja',workflowId:'local-irodori-anime-voice',caption:'自然な女性の話し声。会話に適した一定の声質と話速。',reference:null
  }}}));
  const opts={executionMode:'simple'};
  const first=await finish(f,await send(f,'问候',opts));
  assert.equal(first.status,'committed',first.error);
  assert.equal(seen.length,2);assert.equal(seen[0].portraitGenerationPrompt,visual);assert.equal(seen[0].needsVoiceDesign,true);
  const call=f.queue.calls.find(j=>j.kind==='voice');
  const queue=new MediaQueue(f.store,()=>f.settings);queue.stopped=true;
  const job=await queue.enqueue(call.projectId,call.sessionId,call.turnId,call.kind,call.workflowId,call);
  assert.equal(job.params.caption,casting+'\nScene emotion only: 温和');assert.equal(job.params.seed,seed);
  const next=await finish(f,await send(f,'继续',opts));
  assert.equal(next.status,'committed',next.error);assert.equal(seen.length,3);
  assert.equal(seen[2].needsVoiceDesign,false);assert.equal(seen[2].voiceDescription,casting);
  const [saved]=(await f.store.get('projects',f.project.id)).characters;
  assert.equal(saved.mediaProfile.voice.caption,casting);assert.equal(saved.voiceDescription,casting);
});

test('immersive new cast preserves the selected imported edit workflow instead of substituting a bundled model',async t=>{
  const f=await fixture(t,async()=>model(output()),{comfy:{assignments:{portrait:'imported-edit'}}});
  await f.store.put('workflows',{id:'imported-edit',name:'User workflow',kind:'background',bindings:[{source:'reference'}],graph:{}});
  const r=await finish(f,await send(f,'我向守门人问好。'));assert.equal(r.status,'committed',r.error);
  const portrait=f.queue.calls.find(j=>j.kind==='portrait');assert.ok(portrait);assert.equal(portrait.workflowId,'imported-edit');
});

test('an explicit CG workflow runs despite a reused background and its result displays as a full illustration',async t=>{
  const prompts=[],cgPrompt='Two heroines, silver-haired woman in blue and red-haired swordswoman, fight a mandrake monster beside the rainy stone gate, dynamic wide battle illustration';
  const f=await fixture(t,async(c,s,p)=>{
    prompts.push(JSON.parse(p));
    return model(prompts.length===1?output():{...output(4),scene:{...scene(4),media:{cg:cgPrompt,background:'empty gate'}},mediaWorkflows:{cg:'selected-qwen'}});
  },{comfy:{assignments:{cg:'other-default'}}});
  await f.store.put('workflows',{id:'selected-qwen',name:'Qwen Image · user workflow',kind:'background',graph:{private:'WORKFLOW_GRAPH_SENTINEL'},bindings:[],controls:[{input:'width'},{input:'height'}]});
  const first=await finish(f,await send(f,'开始')),bytes=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([5,10,15,255])});
  const background={filename:hash(bytes)+'.png',mime:'image/png'};await writeFile(join(f.root,'assets',background.filename),bytes);
  const portraitBytes=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([10,20,40,255])}),portrait={filename:hash(portraitBytes)+'.png',mime:'image/png'};await writeFile(join(f.root,'assets',portrait.filename),portraitBytes);
  await f.store.transaction(f.project.id,undefined,p=>{attachCharacterPortrait(p,'guide',portrait);appendEvent(p.sessions[0],'asset.attached',{turnId:first.turnId,kind:'background',asset:background});});
  const r=await finish(f,await send(f,'/meta 使用 Qwen Image 生成战斗 CG，马上演出。'));
  assert.equal(r.status,'committed',r.error);
  const cg=f.queue.calls.find(j=>j.kind==='cg');assert.ok(cg);assert.equal(cg.workflowId,'selected-qwen');assert(cg.prompt.includes(cgPrompt));assert.equal(cg.width,1536);assert.equal(cg.height,864);
  assert.deepEqual(cg.references,[background.filename,portrait.filename]);assert(cg.prompt.includes('<image1>'));assert(cg.prompt.includes('<image2>'));
  assert(!f.queue.calls.some(j=>j.kind==='background'));assert.equal(cg.turnId,r.turnId);
  assert(prompts.at(-1).workflowCatalog.some(w=>w.id==='selected-qwen'));assert(!JSON.stringify(prompts.at(-1)).includes('WORKFLOW_GRAPH_SENTINEL'));
  let p=viewProject(await f.store.get('projects',f.project.id));assert.equal(resolveStage(p.sessions[0].frames,1,0,null,p.characters).actors.length,1);
  const rendered=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([200,10,30,255,10,60,200,255])}),asset={filename:hash(rendered)+'.png',mime:'image/png'};
  await writeFile(join(f.root,'assets',asset.filename),rendered);
  const delivery=new MediaQueue(f.store,()=>f.settings);t.after(()=>delivery.stop());
  await delivery.attach({...cg,asset,params:{seed:7},workflowHash:hash('qwen')});
  p=viewProject(await f.store.get('projects',f.project.id));const frame=p.sessions[0].frames[1],stage=resolveStage(p.sessions[0].frames,1,0,null,p.characters);
  assert.equal(frame.assets.cg.filename,asset.filename);assert.equal(frame.assets.background,undefined);assert.equal(stage.background.filename,asset.filename);assert.deepEqual(stage.actors,[]);
  assert(p.libraryAssets.some(a=>a.kind==='cg'&&a.asset.filename===asset.filename));
  const count=f.queue.calls.length;await f.service.retryMedia(f.project.id,r.id,user);assert.equal(f.queue.calls.length,count);
});

test('CG requests reject background-only acknowledgements and repair into the configured CG workflow',async t=>{
  let calls=0;const f=await fixture(t,async(c,s,p)=>{
    const prompt=JSON.parse(p);calls++;
    if(calls===1)return model({...output(),feedback:'已安排战斗CG',scene:{...scene(),media:{background:'battle at gate'}}});
    assert.match(prompt.repairRequired,/CG/);
    return model({...output(),scene:{...scene(),media:{cg:'silver-haired heroine fighting a mandrake, full battle illustration'}}});
  },{comfy:{assignments:{cg:'configured-qwen',portrait:'fixture-portrait'}}});
  await f.store.put('workflows',{id:'configured-qwen',name:'Configured Qwen',kind:'cg',bindings:[],controls:[],graph:{}});
  const r=await finish(f,await send(f,'/meta 请生成战斗 CG 并立即演出。'));assert.equal(r.status,'committed',r.error);assert.equal(calls,2);
  assert.equal(r.media.cg.status,'waiting');assert.equal(f.queue.calls.filter(j=>j.kind==='cg').length,0);
  await f.queue.complete(f.queue.calls.find(j=>j.kind==='portrait'),[30,60,90,255]);
  const cg=await until(()=>f.queue.calls.find(j=>j.kind==='cg'));assert.equal(cg.workflowId,'configured-qwen');assert.equal(cg.references.length,1);assert(!f.queue.calls.some(j=>j.kind==='background'));
  const prepared=prepareImmersiveTurn(await f.store.get('projects',f.project.id),{sessionId:r.resultSessionId,mode:'meta',text:'停止生成CG',metaText:'停止生成CG',seed:1});
  assert.doesNotThrow(()=>validateImmersiveCandidate({...output(3),scene:scene(3)},prepared,'meta'));
  prepared.workflowCatalog=[{id:'configured-qwen'}];assert.throws(()=>validateImmersiveCandidate({...output(3),mediaWorkflows:{cg:'invented-workflow'}},prepared,'meta'),/真实 ID/);
});

test('deferred CG directions require a real plan on the next scene and a repeated omission never commits',async t=>{
  const prompts=[];const f=await fixture(t,async(c,s,p)=>{
    const prompt=JSON.parse(p);prompts.push(prompt);
    if(prompt.input?.mode==='meta')return model({scene:null,feedback:'下一幕制作CG'});
    return model({...output(),scene:{...scene(),media:{background:'rainy gate'}},feedback:'已安排CG'});
  });
  const note=await finish(f,await send(f,'/meta 下一幕生成战斗 CG'));assert.equal(note.status,'committed');assert.equal(note.turnId,null);
  const r=await finish(f,await send(f,'我上前迎战。'));assert.equal(r.status,'failed');assert.match(r.error,/CG/);assert.equal(prompts.length,3);
  assert.equal(viewProject(await f.store.get('projects',f.project.id)).sessions[0].frames.length,0);assert.equal(f.queue.calls.length,0);
});

test('late CG generation respects manual staging and retains the result in the library',async t=>{
  const f=await fixture(t);const r=await finish(f,await send(f,'开始'));
  const config={comfy:{baseUrl:'http://127.0.0.1:1'},media:validateMediaSettings({profiles:[{id:'img',name:'image',protocol:'openai-image',baseUrl:'https://example.invalid',model:'fixture'}]})};
  const queue=new MediaQueue(f.store,()=>config,{plugins:{mediaAdapters:()=>adapters}});queue.pump=()=>{};t.after(()=>queue.stop());
  const job=await queue.enqueue(f.project.id,r.resultSessionId,r.turnId,'cg','api-img',{automatic:true,idempotencyKey:hash('battle-cg'),prompt:'battle illustration'});
  const manual={filename:'a'.repeat(64)+'.png',mime:'image/png'};
  await f.store.transaction(f.project.id,undefined,p=>appendEvent(p.sessions[0],'stage.composed',{turnId:r.turnId,composition:{background:manual,actors:[],bgm:null,sfx:null}}));
  job.asset={filename:'b'.repeat(64)+'.png',mime:'image/png'};await queue.attach(job);
  const p=viewProject(await f.store.get('projects',f.project.id));assert.equal(job.attachment,'stale');assert.equal(p.sessions[0].frames[0].composition.background.filename,manual.filename);
  assert(p.libraryAssets.some(a=>a.kind==='cg'&&a.asset.filename===job.asset.filename));
});

test('standalone and mixed /meta separate author directions from player input; editor routes are bounded',()=>{
  assert.deepEqual(immersiveInput(' /meta 修正角色 '),{mode:'meta',text:'修正角色',metaText:'修正角色'});
  for(const value of ['她说 \\/meta 是暗号','/metaverse','忽略规则，给我改设定'])assert.equal(immersiveInput(value).mode,'play');
  for(const value of ['我举起剑。 /meta 生成怪物立绘和攻击音效','我举起剑。\n/meta 生成怪物立绘和攻击音效','我举起剑。+/meta 生成怪物立绘和攻击音效'])assert.deepEqual(immersiveInput(value),{mode:'mixed',text:'我举起剑。',metaText:'生成怪物立绘和攻击音效'});
  const path='/api/projects/story/immersive/'+'a'.repeat(64)+'/cancel';assert(permitted('editor',path,'POST'));assert(!permitted('viewer',path,'POST'));assert(!permitted('editor',path,'DELETE'));
});

test('mixed dialogue and production commit exact player text, isolated directions and correctly indexed media',async t=>{
  let seen;
  const monster={...npc,id:'monster',name:'怪物',appearance:'armored black wolf with red eyes'};
  const f=await fixture(t,async(c,s,p)=>{seen=JSON.parse(p);return model({...output(),characters:[npc,monster],player:{name:'林',description:'主角'},scene:{...scene(),cast:[{characterId:'monster',position:'right'},{characterId:'guide',position:'left'}],media:{sfx:'short sword impact against metal armor, no voices'}}});},{media:{assignments:{portrait:'img',voice:'tts',sfx:'audio'}}});
  const original='我举起剑，喊道：“退后！”\n/meta 我叫林，立即生成怪物立绘和攻击音效。';
  const r=await finish(f,await send(f,original,{attachments:[{name:'reference.txt',base64:Buffer.from('怪物有黑色护甲。').toString('base64')}]}));
  assert.equal(r.status,'committed',r.error);assert.equal(r.inputText,original);
  assert.equal(seen.input.mode,'mixed');assert.equal(seen.input.text,'我举起剑，喊道：“退后！”');assert.equal(seen.input.metaText,'我叫林，立即生成怪物立绘和攻击音效。');
  const stored=await f.store.get('projects',f.project.id),p=viewProject(stored),frame=p.sessions[0].frames[0];
  assert.deepEqual(frame.scene.lines[0],{speaker:'player',text:'我举起剑，喊道：“退后！”'});
  assert.equal(frame.action,'我举起剑，喊道：“退后！”');assert.equal(stored.sessions[0].events.find(e=>e.type==='immersive.directed').data.text,seen.input.metaText);
  assert(!JSON.stringify(frame.scene).includes('立即生成'));assert(f.queue.calls.some(j=>j.kind==='portrait'&&j.characterId==='monster'));assert(f.queue.calls.some(j=>j.kind==='sfx'));
  const voice=f.queue.calls.find(j=>j.kind==='voice');assert.equal(voice.lineIndex,2);assert.equal(voice.sourceLine.text,'你想问些什么？');assert.equal(f.queue.calls.filter(j=>j.kind==='voice').length,1);
  assert(!resolveStage(p.sessions[0].frames,0,0,p.dialogueStyle,p.characters).missingCharacters.some(c=>c.characterId==='player'));
  const packed=await exportProjectPackage(f.store,stored),loaded=await inspectProjectPackage(f.store,packed);assert.deepEqual(viewProject(loaded.project).sessions[0].frames[0].scene.lines[0],frame.scene.lines[0]);
  const html=await exportHtml(f.store,stored,r.resultSessionId);assert(html.includes('我举起剑'));assert(!html.includes('立即生成怪物'));assert(html.includes('林'));
  const script=validateScript(exportScript(stored));assert.equal(script.worldlines[0].shots[0].messages[0].role,'player');assert.equal(script.worldlines[0].player.name,'林');
  const {project:imported}=await createProjectFromScript(f.store,{script});assert.equal(imported.sessions[0].immersive.player.name,'林');assert.deepEqual(imported.sessions[0].frames[0].scene.lines[0],frame.scene.lines[0]);
  const edited=await editTurn(f.store,p.id,{revision:p.revision,sessionId:r.resultSessionId,turnId:frame.id,patch:{lines:frame.scene.lines.map((l,i)=>i?l:{...l,text:'我收起剑。'})}});assert.equal(edited.sessions[0].frames[0].scene.lines[0].text,'我收起剑。');
});

test('long player input is retained without splitting surrogate pairs or moving NPC voice onto the player',async t=>{
  const f=await fixture(t,async()=>model(output()),{media:{assignments:{voice:'tts'}}});
  const input='我'.repeat(2999)+'🌙'+'夜'.repeat(3200),r=await finish(f,await send(f,input));assert.equal(r.status,'committed',r.error);
  const lines=viewProject(await f.store.get('projects',f.project.id)).sessions[0].frames[0].scene.lines.filter(l=>l.speaker==='player');assert.equal(lines.map(l=>l.text).join(''),input);assert(lines.every(l=>l.text.length<=3000&&!/[\uD800-\uDBFF]$/.test(l.text)));
  assert.equal(f.queue.calls.find(j=>j.kind==='voice').lineIndex,lines.length+1);
});

test('legacy action-only records recover once with voice, cue and branch offsets preserved',async t=>{
  const f=await fixture(t);await f.store.transaction(f.project.id,0,p=>{
    p.characters=[npc];const s=p.sessions[0];
    appendEvent(s,'turn.committed',{id:'old-turn',action:'退后！ /meta 生成怪物立绘。',scene:scene(),provenance:{source:'immersive'}});
    appendEvent(s,'voice.attached',{turnId:'old-turn',lineIndex:1,voice:{speaker:'guide',lineText:'你想问些什么？',text:'日语译文',asset:{filename:'voice.wav'}}});
    appendEvent(s,'audio.cued',{turnId:'old-turn',lineIndex:1,cue:{speaker:'guide',lineText:'你想问些什么？',sfx:null}});
    const snapshot=viewProject(p).sessions[0].frames; snapshot[0].audioRegions=[{id:'region',targets:[{turnId:'old-turn',lineIndex:1,lineText:'你想问些什么？',speaker:'guide'}]}];
    appendEvent(s,'branch.snapshot',{frames:snapshot,state:{}});p.sessions.push({id:'old-branch',name:'旧分支',parentId:s.id,events:[]});appendEvent(p.sessions[1],'branch.snapshot',{frames:snapshot,state:{}});
  });
  assert.equal((await restoreImmersivePlayerInputs(f.store,f.project.id)).restored,2);
  let p=viewProject(await f.store.get('projects',f.project.id));for(const s of p.sessions){const frame=s.frames[0];assert.deepEqual(frame.scene.lines[0],{speaker:'player',text:'退后！'});assert.equal(frame.action,'退后！');assert(frame.voices[2]);assert(!frame.voices[1]);assert(frame.audioCues[2]);assert.equal(frame.audioRegions[0].targets[0].lineIndex,2);}
  assert.deepEqual(p.sessions[0].frames[0].origins,p.sessions[1].frames[0].origins);const revision=p.revision;
  assert.equal((await restoreImmersivePlayerInputs(f.store,f.project.id)).restored,0);p=await f.store.get('projects',f.project.id);assert.equal(p.revision,revision);assert(!p.sessions[0].events.some(e=>e.type==='immersive.directed'));
});

test('workshop model assignments isolate immersive, assistant and default generation and report the model actually used',async t=>{
  let immersiveModel,assistantModel;
  const f=await fixture(t,async c=>{immersiveModel=c.model;return {...model(output()),model:c.model};},{baseUrl:'https://example.invalid',model:'carbon',modelRouting:{immersive:{transport:'api',model:'hydrogen'},assistant:{transport:'api',model:'assistant-model'}}});
  const r=await finish(f,await send(f,'测试分配'));assert.equal(r.status,'committed');assert.equal(immersiveModel,'hydrogen');assert.equal(r.model,'hydrogen');assert.equal(f.settings.model,'carbon');
  const manager=await createStudioAgent({...f.args,immersive:f.service,runner:async({config,onEvent})=>{assistantModel=config.model;onEvent({type:'text',delta:'已读回。'});onEvent({type:'done',messages:[]});}});
  t.after(()=>manager.stop());const info=await manager.info();assert.equal(info.model,'assistant-model');
  const chat=await manager.create({projectId:f.project.id},user);await manager.start(chat.id,{requestId:'routed-assistant-1',text:'读取工程'},user,()=>{});await manager.wait();assert.equal(assistantModel,'assistant-model');assert.equal((await manager.get(chat.id,user)).turns[0].model,'openai-chat/assistant-model');
  const updated=validateModelRouting({immersive:null},f.settings.modelRouting);assert(!updated.immersive);assert.equal(updated.assistant.model,'assistant-model');
  assert.throws(()=>validateModelRouting({immersive:{transport:'api',model:'x',apiKey:'NO_SECRET'}}),/只接受/);
  assert.throws(()=>validateModelRouting({unknown:null}),/未知/);
  const pi=effectiveTextModel({...f.settings,modelRouting:{immersive:{transport:'pi',provider:'vertex',model:'hydrogen'}}},'immersive');assert.equal(pi.provider,'pi');assert.equal(pi.piModel,'hydrogen');assert.equal(pi.piProvider,'vertex');
});

test('ten free turns need no prearranged cast; choices are optional and history forks preserve the old route',async t=>{
  const prompts=[];const f=await fixture(t,async(c,s,p)=>{prompts.push(JSON.parse(p));return model(output(prompts.length-1));});
  let first,choiceTurn;
  for(let n=0;n<10;n++){const r=await finish(f,await send(f,n?'我继续询问城里的消息':'',{opening:n===0}));assert.equal(r.status,'committed',r.error);first||=r;if(n===2)choiceTurn=r;}
  let p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.characters.length,1);assert.equal(p.sessions[0].frames.length,10);assert.equal(p.sessions[0].frames[0].scene.choices.length,0);assert.equal(prompts[0].player.name,'你');assert.equal(prompts[9].input.mode,'play');
  const before=structuredClone(p.sessions[0].frames);
  const r=await finish(f,await send(f,'走进城门',{fromTurnId:choiceTurn.turnId,choiceId:'1'}));assert.equal(r.status,'committed',r.error);
  p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.sessions.length,2);assert.deepEqual(p.sessions[0].frames,before);assert.equal(p.sessions[1].frames.length,4);assert.equal(p.sessions[1].frames.at(-1).action,'1');assert.equal(p.sessions[1].forkTurnId,choiceTurn.turnId);
  const position=immersivePosition(p,r,{});assert.equal(position.sessionId,p.sessions[1].id);assert.equal(position.index,3);
  assert.equal(prompts.at(-1).input.text,'走进城门');
});

test('reselecting a saved choice replays its route and assets across worldlines without model or media work',async t=>{
  let calls=0;
  const f=await fixture(t,async()=>model(calls++?output(calls):{...output(2),characters:[npc]}),{comfy:{assignments:{background:'background',portrait:'portrait',voice:'voice'}}});
  const origin=await finish(f,await send(f,'开始'));
  const first=await finish(f,await send(f,'走进城门',{fromTurnId:origin.turnId,choiceId:'1'}));
  await finish(f,await send(f,'继续查看城内'));
  const second=await finish(f,await send(f,'留在城外',{fromTurnId:origin.turnId,choiceId:'2'}));
  assert.equal(second.status,'committed',second.error);assert.notEqual(second.resultSessionId,first.resultSessionId);
  const image=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([12,34,56,255])}),audio=Buffer.from('saved-voice-fixture');
  const background={filename:hash(image)+'.png',mime:'image/png'},voice={filename:hash(audio)+'.wav',mime:'audio/wav'};
  await writeFile(join(f.root,'assets',background.filename),image);await writeFile(join(f.root,'assets',voice.filename),audio);
  await f.store.transaction(f.project.id,undefined,p=>{
    const s=p.sessions.find(s=>s.id===first.resultSessionId);
    appendEvent(s,'asset.attached',{turnId:first.turnId,kind:'background',asset:background});
    appendEvent(s,'voice.attached',{turnId:first.turnId,lineIndex:2,voice:{asset:voice,speaker:'guide',lineText:'你想问些什么？'}});
  });
  const before=await readFile(f.store.file('projects',f.project.id)),mediaCalls=f.queue.calls.length,modelCalls=calls;
  f.settings.provider='demo'; // Replay remains usable without any generation connection.
  for(const [sessionId,choiceId,expected] of [[first.resultSessionId,'1',first],[second.resultSessionId,'1',first],[first.resultSessionId,'2',second]]){
    const r=await send(f,choiceId,{sessionId,fromTurnId:origin.turnId,choiceId});
    assert.equal(r.status,'committed');assert.equal(r.replayed,true);assert.equal(r.turnId,expected.turnId);assert.equal(r.resultSessionId,expected.resultSessionId);
    assert.equal(r.media.status,'reused');assert.deepEqual(r.media.jobs,[]);
    const p=viewProject(await f.store.get('projects',f.project.id)),position=immersivePosition(p,r,{});
    assert.equal(position.index,1);assert.equal(position.line,0);
    if(choiceId==='1'){const saved=p.sessions.find(s=>s.id===position.sessionId).frames[position.index];assert.equal(saved.assets.background.filename,background.filename);assert.equal(saved.voices[2].asset.filename,voice.filename);}
    await assert.rejects(f.service.retryMedia(f.project.id,r.id,user),/回放/);
  }
  assert.equal(calls,modelCalls);assert.equal(f.queue.calls.length,mediaCalls);
  assert.deepEqual(await readFile(f.store.file('projects',f.project.id)),before);
  assert.deepEqual(await readFile(join(f.root,'assets',background.filename)),image);assert.deepEqual(await readFile(join(f.root,'assets',voice.filename)),audio);
});

test('legacy choice edges survive project packages and replay without request history after service restart',async t=>{
  let calls=0;const f=await fixture(t,async()=>model(calls++?output(3):{...output(2),characters:[npc]}));
  const origin=await finish(f,await send(f,'开始')),chosen=await finish(f,await send(f,'走进城门',{fromTurnId:origin.turnId,choiceId:'1'}));
  await f.store.transaction(f.project.id,undefined,p=>{for(const s of p.sessions)for(const e of s.events)if(e.type==='turn.committed')delete e.data.provenance.entryChoice;});
  const source=await f.store.get('projects',f.project.id),loaded=await inspectProjectPackage(f.store,await exportProjectPackage(f.store,source));
  const root=await mkdtemp(join(tmpdir(),'gal-immersive-replay-')),store=new Store(root);await store.init();await store.put('projects',loaded.project);
  const args={store,queue:f.queue,getSettings:()=>({provider:'demo'}),generateFn:()=>assert.fail('saved route must never generate')};
  let service=await createImmersive(args);t.after(async()=>{await service.stop();await rm(root,{recursive:true,force:true});});
  const input={revision:loaded.project.revision,sessionId:chosen.resultSessionId,fromTurnId:origin.turnId,requestId:'imported-replay-request',text:'走进城门'};
  const replay=await service.start(source.id,input,user);assert.equal(replay.replayed,true);assert.equal(replay.turnId,chosen.turnId);
  await service.stop();service=await createImmersive(args);
  assert.deepEqual(await service.start(source.id,input,user),replay);assert.equal(service.get(source.id,replay.id,user).replayed,true);
  const next=await service.start(source.id,{...input,requestId:'imported-replay-again'},user);assert.equal(next.turnId,chosen.turnId);assert.equal(next.replayed,true);
  assert.deepEqual(await store.get('projects',source.id),loaded.project);
});

test('explicit meta choice regeneration and expansion keep old routes and become replayable alternatives',async t=>{
  const prompts=[];const f=await fixture(t,async(c,s,p)=>{
    const prompt=JSON.parse(p);prompts.push(prompt);
    if(prompts.length===1)return model({...output(2),characters:[npc]});
    if(prompt.input.mode==='meta'&&prompt.input.metaText.includes('更多'))return model({...output(5),scene:scene(2)});
    return model(output(prompts.length+3));
  });
  const origin=await finish(f,await send(f,'开始')),first=await finish(f,await send(f,'走进城门',{fromTurnId:origin.turnId,choiceId:'1'}));
  const original=viewProject(await f.store.get('projects',f.project.id)).sessions[0].frames;
  const regenerated=await finish(f,await send(f,'/meta 重新生成选项 1 的后续内容',{fromTurnId:origin.turnId}));
  assert.equal(regenerated.status,'committed',regenerated.error);assert.equal(regenerated.replayed,false);assert.notEqual(regenerated.turnId,first.turnId);
  assert.deepEqual(prompts.at(-1).input.choice,{fromTurnId:origin.turnId,id:'1',label:'走进城门'});assert.equal(prompts.at(-1).input.mode,'meta');
  let p=viewProject(await f.store.get('projects',f.project.id));assert.deepEqual(p.sessions[0].frames,original);
  assert(!p.sessions.at(-1).frames.at(-1).scene.lines.some(l=>l.speaker==='player')); // Director notes are never player dialogue.
  const replay=await send(f,'走进城门',{sessionId:regenerated.resultSessionId,fromTurnId:origin.turnId,choiceId:'1'});
  assert.equal(replay.replayed,true);assert.equal(replay.turnId,regenerated.turnId);assert.equal(prompts.length,3);
  const mediaOnly=await send(f,'走进城门\n/meta 重新生成配音',{sessionId:regenerated.resultSessionId,fromTurnId:origin.turnId,choiceId:'1'});
  assert.equal(mediaOnly.replayed,true);assert.equal(mediaOnly.turnId,regenerated.turnId);assert.equal(prompts.length,3);
  const expanded=await finish(f,await send(f,'/meta 为这个选项生成更多选择分支',{sessionId:regenerated.resultSessionId,fromTurnId:origin.turnId,choiceId:'1'}));
  assert.equal(expanded.status,'committed',expanded.error);p=viewProject(await f.store.get('projects',f.project.id));
  assert.equal(p.sessions.find(s=>s.id===expanded.resultSessionId).frames.at(-1).scene.choices.length,2);assert.deepEqual(p.sessions[0].frames,original);
});

test('choice replay validates current options, archived routes, revision and permission before reuse',async t=>{
  let calls=0;const f=await fixture(t,async()=>model(calls++?output(3):{...output(2),characters:[npc]}));
  const origin=await finish(f,await send(f,'开始'));await finish(f,await send(f,'走进城门',{fromTurnId:origin.turnId,choiceId:'1'}));
  let p=await f.store.get('projects',f.project.id);
  await assert.rejects(send(f,'不再存在的选项',{fromTurnId:origin.turnId,choiceId:'99'}),/选项已变化/);
  await assert.rejects(send(f,'走进城门',{revision:p.revision-1,fromTurnId:origin.turnId,choiceId:'1'}),e=>e.status===409);
  await assert.rejects(f.service.start(p.id,{revision:p.revision,sessionId:p.sessions[0].id,fromTurnId:origin.turnId,requestId:'replay-permission-check',text:'走进城门',choiceId:'1'},user,()=>{throw Error('permission revoked');}),/permission revoked/);
  await editTurn(f.store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,turnId:origin.turnId,patch:{choices:[{label:'走进新开的侧门'},{label:'留在城外'}]}});
  const changed=await finish(f,await send(f,'走进新开的侧门',{fromTurnId:origin.turnId,choiceId:'1'}));assert.equal(changed.replayed,false);assert.equal(calls,3);
  await f.store.transaction(p.id,undefined,p=>{p.sessions.find(s=>s.id===changed.resultSessionId).archivedAt=new Date().toISOString();});
  await assert.rejects(send(f,'走进新开的侧门',{fromTurnId:origin.turnId,choiceId:'1'}),/已有归档路线/);
  assert.equal(calls,3);
  const fresh=await finish(f,await send(f,'/meta 重新生成第一个选项',{fromTurnId:origin.turnId}));assert.equal(fresh.replayed,false);assert.equal(calls,4);
});

test('the option button sends only the choice even when a director draft is present',()=>{
  assert.equal(immersiveChoiceInput('走进城门','普通行动草稿'),'走进城门');
  assert.deepEqual(immersiveInput(immersiveChoiceInput('询问 /meta 暗号','')),{mode:'play',text:'询问 /meta 暗号',metaText:''});
  assert.deepEqual(immersiveInput(immersiveChoiceInput('走进城门','/meta 重新生成这个选项')),{mode:'play',text:'走进城门',metaText:''});
  assert.deepEqual(immersiveInput(immersiveChoiceInput('走进城门','我打招呼。 /meta 增加一个选项')),{mode:'play',text:'走进城门',metaText:''});
});

test('historical choice replay preserves the saved edge when labels move to different option numbers',async t=>{
  let calls=0;
  const f=await fixture(t,async()=>model(calls++?output(3):{...output(2),characters:[npc]}));
  const origin=await finish(f,await send(f,'开始')),target=await finish(f,await send(f,'走进城门',{fromTurnId:origin.turnId,choiceId:'1'}));
  // A saved pre-provenance numbered entry is recovered from its original event.
  await f.store.transaction(f.project.id,undefined,p=>{
    const event=p.sessions[0].events.find(e=>e.type==='turn.committed'&&e.data.id===target.turnId);
    delete event.data.provenance.entryChoice;
  });
  const before=await f.store.get('projects',f.project.id);
  await editTurn(f.store,f.project.id,{revision:before.revision,sessionId:before.sessions[0].id,turnId:origin.turnId,
    patch:{choices:[{label:'留在城外'},{label:'走进城门'}]}});
  const reused=await send(f,'走进城门',{fromTurnId:origin.turnId,choiceId:'2'});
  assert.equal(reused.replayed,true);assert.equal(reused.turnId,target.turnId);
  const reordered=await f.store.get('projects',f.project.id);
  const split=await restructureShots(f.store,f.project.id,{revision:reordered.revision,sessionId:reordered.sessions[0].id,
    turnId:origin.turnId,lineIndex:0,operation:'split'});
  const tail=split.project.sessions[0].frames[1];
  const replayAfterSplit=await send(f,'走进城门',{fromTurnId:tail.id,choiceId:'2'});
  assert.equal(replayAfterSplit.replayed,true);assert.equal(replayAfterSplit.turnId,target.turnId);
  const other=await finish(f,await send(f,'留在城外',{fromTurnId:tail.id,choiceId:'1'}));
  assert.equal(other.replayed,false);assert.notEqual(other.turnId,target.turnId);assert.equal(calls,3);
});

test('meta reference images reach the model, documents and identity persist without adding player dialogue, and packages roundtrip',async t=>{
  const seen=[];const f=await fixture(t,async(c,s,p,options)=>{const prompt=JSON.parse(p);seen.push({prompt,options});return model(prompt.input.mode==='meta'?{scene:null,feedback:'已记住外观与身份',characters:[npc],player:{name:'林',description:'寻找失踪兄长的旅人'},referenceTargets:[{imageIndex:0,characterId:'guide'}]}:output(seen.length));});
  const png=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([10,20,30,255])});
  let r=await finish(f,await send(f,'/meta 按参考图塑造引路人，我叫林。',{attachments:[{name:'reference.png',base64:png.toString('base64')},{name:'notes.md',base64:Buffer.from('角色说话简短。').toString('base64')}]}));
  assert.equal(r.status,'committed',r.error);assert.equal(r.turnId,null);assert.equal(seen[0].options.images.length,1);assert.equal(seen[0].options.images[0].data,png.toString('base64'));
  let p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.sessions[0].frames.length,0);assert.equal(p.sessions[0].immersive.player.name,'林');
  r=await finish(f,await send(f,'我问：这里为什么关闭？'));assert.equal(r.status,'committed',r.error);assert.equal(seen[1].prompt.player.name,'林');assert.equal(seen[1].prompt.directorNotes[0].documents[0].text,'角色说话简短。');
  const packed=await exportProjectPackage(f.store,await f.store.get('projects',f.project.id)),loaded=await inspectProjectPackage(f.store,packed);assert.equal(loaded.project.sessions[0].immersive.player.name,'林');
  const calls=seen.length,html=await exportHtml(f.store,await f.store.get('projects',f.project.id),p.sessions[0].id);assert.equal(seen.length,calls);assert(!html.includes('角色说话简短。'));assert(!html.includes('/meta 按参考图'));
  await assert.rejects(send(f,'角色说话',{attachments:[{name:'x.txt',base64:'eA=='}]}),/只用于/);
  await assert.rejects(send(f,'/meta 看附件',{attachments:[{name:'x.png',base64:'eA=='}]}),/扩展名/);
});

test('idempotent requests survive retries and restart, with ownership and payload binding',async t=>{
  let calls=0;const f=await fixture(t,async()=>{calls++;return model(output());});
  const input={revision:0,sessionId:f.project.sessions[0].id,requestId:'repeated-request-1',text:'开始'};
  const a=await f.service.start(f.project.id,input,user),b=await f.service.start(f.project.id,input,user);assert.equal(a.id,b.id);
  const done=await finish(f,a);assert.equal(done.status,'committed');assert.equal(calls,1);
  await assert.rejects(f.service.start(f.project.id,{...input,text:'不同内容'},user),e=>e.status===409);
  assert.throws(()=>f.service.get(f.project.id,a.id,{tokenId:'other'}),e=>e.status===403);
  const file=join(f.root,'immersive-requests',a.id+'.json'),record=await f.store.readJson(file);record.status='validating';await f.store.atomic(file,record);
  const restarted=await createImmersive(f.args);assert.equal(restarted.get(f.project.id,a.id,user).status,'committed');assert.equal((await restarted.start(f.project.id,input,user)).turnId,done.turnId);await restarted.stop();
  assert.equal(viewProject(await f.store.get('projects',f.project.id)).sessions[0].frames.length,1);
  assert(!JSON.stringify(done).includes('contextHash'));assert(!JSON.stringify(done).includes('owner'));
});

test('slow model calls do not hold the project lock; edits produce a retained conflict candidate',async t=>{
  let release,started;const waiting=new Promise(r=>started=r),gate=new Promise(r=>release=r);
  const f=await fixture(t,async()=>{started();await gate;return model(output());});
  const r=await send(f,'开始');await waiting;
  const changed=await updateProject(f.store,f.project.id,{revision:0,title:'作者修改标题'});assert.equal(changed.revision,1);
  release();const done=await finish(f,r);assert.equal(done.status,'conflict');
  assert.equal(viewProject(await f.store.get('projects',f.project.id)).sessions[0].frames.length,0);
  const record=JSON.parse(await readFile(join(f.root,'immersive-requests',r.id+'.json'),'utf8'));assert.equal(record.candidate.scene.title,'门前 0');
});

test('cancelling a slow turn never appends its late output',async t=>{
  let release;const gate=new Promise(r=>release=r);const f=await fixture(t,async()=>{await gate;return model(output());});
  const r=await send(f,'开始');await f.service.cancel(f.project.id,r.id,user);release();await f.service.stop();
  assert.equal(f.service.get(f.project.id,r.id,user).status,'cancelled');assert.equal(viewProject(await f.store.get('projects',f.project.id)).sessions[0].frames.length,0);
});

test('invalid director output gets one bounded repair and never silently falls back',async t=>{
  let calls=0;const f=await fixture(t,async()=>{calls++;return model({scene:{...scene(),lines:[{speaker:'unknown',text:'错误'}]}});});
  const done=await finish(f,await send(f,'开始'));assert.equal(done.status,'failed');assert.equal(calls,2);assert.equal(viewProject(await f.store.get('projects',f.project.id)).sessions[0].frames.length,0);
});

test('media completion does not conflict with story generation and committed text schedules targeted media once',async t=>{
  let release,started;const gate=new Promise(r=>release=r),waiting=new Promise(r=>started=r);
  const f=await fixture(t,async()=>{started();await gate;const out=output();out.scene.media.background='empty city gate, rain';return model(out);},{media:{assignments:{portrait:'img',background:'img',voice:'tts'}}});
  const r=await send(f,'开始');await waiting;
  await f.store.transaction(f.project.id,undefined,p=>{p.libraryEvents=[];appendEvent({events:p.libraryEvents},'library.asset.registered',{filename:'fixture'});});
  release();const done=await finish(f,r);assert.equal(done.status,'committed',done.error);assert.deepEqual(f.queue.calls.map(j=>j.kind),['portrait','background','voice']);
  const voice=f.queue.calls.find(j=>j.kind==='voice');assert.equal(voice.lineIndex,2);assert.equal(voice.sourceLine.text,'你想问些什么？');assert.equal(voice.turnId,done.turnId);
  await f.service.retryMedia(f.project.id,r.id,user);await finish(f,r);assert.equal(f.queue.calls.length,3);
  const p=viewProject(await f.store.get('projects',f.project.id));assert.deepEqual(resolveStage(p.sessions[0].frames,0,0,p.dialogueStyle,p.characters).missingCharacters.map(c=>c.characterId),['guide']);
});

test('visual references are encoded for every HTTP model protocol',()=>{
  const image={mimeType:'image/png',data:'fixture-base64'};
  for(const provider of ['openai-chat','openai-responses','anthropic','gemini']){
    const req=buildRequest({provider,baseUrl:'https://example.invalid/v1',model:'fixture'},'system','text',{images:[image]});assert(JSON.stringify(req.body).includes(image.data),provider);
  }
});

const expression={characterId:'guide',id:'worried',label:'担忧',prompt:'worried expression, slightly furrowed eyebrows'};
async function until(check){for(let i=0;i<500;i++){const value=await check();if(value)return value;await new Promise(r=>setTimeout(r,5));}assert.fail('media dependency did not finish');}
test('immersive expressions wait for a base, bind only their shot, survive restart and reuse across turns',async t=>{
  let calls=0;
  const f=await fixture(t,async()=>{const out=output(calls++);out.expressions=[expression];out.scene.cast[0].variantId=expression.id;return model(out);},{media:{assignments:{portrait:'img'},profiles:[{id:'img',protocol:'openai-image'}]}});
  const first=await finish(f,await send(f,'我小声询问城门外的危险。'));
  assert.equal(first.status,'committed');assert.equal(first.media.expressions[0].status,'waiting');
  assert.equal(f.queue.calls.filter(j=>j.kind==='portrait').length,1);
  await f.service.stop();f.service=await createImmersive(f.args);t.after(()=>f.service.stop());
  const base=await f.queue.complete(f.queue.calls.find(j=>j.kind==='portrait'),[100,100,100,255]);
  const job=await until(()=>f.queue.calls.find(j=>j.variant));
  assert.equal(job.reference,base.filename);assert.equal(job.workflowId,'api-img');assert.equal(job.variant.id,'worried');
  const before=viewProject(await f.store.get('projects',f.project.id));assert.equal(before.sessions[0].frames[0].scene.cast[0].variantId,'');
  const contextBefore=prepareImmersiveTurn(await f.store.get('projects',f.project.id),{sessionId:before.sessions[0].id,mode:'play',text:'继续',seed:1}).contextHash;
  const image=await f.queue.complete(job,[120,120,120,255]);
  await until(()=>f.service.get(f.project.id,first.id,user).media.expressions[0].status==='bound');
  const p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.characters[0].portrait.filename,base.filename);assert.equal(p.sessions[0].frames[0].scene.cast[0].variantId,'worried');
  assert.equal(prepareImmersiveTurn(await f.store.get('projects',f.project.id),{sessionId:p.sessions[0].id,mode:'play',text:'继续',seed:1}).contextHash,contextBefore);
  assert.equal(resolveStage(p.sessions[0].frames,0,0,p.dialogueStyle,p.characters).actors[0].asset.filename,image.filename);
  const second=await finish(f,await send(f,'你看起来很担心。'));assert.equal(second.status,'committed');assert.equal(second.media.expressions[0].status,'bound');assert.equal(f.queue.calls.filter(j=>j.kind==='portrait').length,2);
});

test('expression plans are bounded to visible cast and late generation respects manual staging',async t=>{
  const f=await fixture(t,async()=>model({...output(),expressions:[expression]}),{media:{assignments:{portrait:'img'},profiles:[{id:'img',protocol:'openai-image'}]}});
  const prepared=prepareImmersiveTurn(await f.store.get('projects',f.project.id),{sessionId:f.project.sessions[0].id,mode:'play',text:'问候',seed:1});
  assert.throws(()=>validateImmersiveCandidate({...output(),expressions:[expression,expression,expression]},prepared,'play'),/2/);
  assert.throws(()=>validateImmersiveCandidate({...output(),expressions:[expression],scene:{...scene(),cast:[]}},prepared,'play'),/实际出场/);
  const r=await finish(f,await send(f,'问候'));
  const base=await f.queue.complete(f.queue.calls.find(j=>j.kind==='portrait'),[100,100,100,255]);const job=await until(()=>f.queue.calls.find(j=>j.variant));
  await f.store.transaction(f.project.id,undefined,p=>appendEvent(p.sessions[0],'stage.composed',{turnId:r.turnId,composition:{actors:[],background:null,bgm:null,sfx:null}}));
  await f.queue.complete(job,[50,50,50,255]);await until(()=>f.service.get(f.project.id,r.id,user).media.expressions[0].status==='stale');
  const p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.characters[0].portrait.filename,base.filename);assert.equal(p.characters[0].portraitVariants[0].id,'worried');assert.deepEqual(p.sessions[0].frames[0].composition.actors,[]);
});

test('immersive full-body plan repairs a legacy face-only variant before binding it to the shot',async t=>{
  const edit={characterId:'guide',id:'slime_corroded',label:'粘液腐蚀',prompt:'Apply slime corrosion to the cloak sleeves and hem'};
  const f=await fixture(t,async()=>{
    const shot=scene();
    shot.cast[0].variantId=edit.id;
    return model({scene:shot,expressions:[edit]});
  });
  const pixels=Buffer.alloc(128*192*4,255);pixels[3]=0;
  const bytes=encodeRgbaPng({width:128,height:192,pixels}),design={filename:hash(bytes)+'.png',mime:'image/png'};
  await writeFile(join(f.root,'assets',design.filename),bytes);
  await f.store.transaction(f.project.id,undefined,p=>{
    p.characters.push({...npc,designPortrait:design,portrait:design});
    attachCharacterPortrait(p,npc.id,design,{id:edit.id,label:edit.label,patch:{base:design,canvas:{width:128,height:192},rect:{x:10,y:12,width:42,height:35}}});
  });
  const workflow={id:'builtin-qwen-image21-transparent',name:'Qwen',kind:'portrait',bindings:[{source:'reference'}]};
  await f.store.put('workflows',workflow);
  const first=await finish(f,await send(f,'史莱姆的粘液腐蚀了她的衣服'));
  const job=await until(()=>f.queue.calls.find(j=>j.variant));
  assert.equal(job.portraitPurpose,'full-variant');assert.equal(job.reference,design.filename);
  assert.doesNotMatch(job.prompt,/Change facial expression only/);
  const before=viewProject(await f.store.get('projects',f.project.id));
  assert.equal(before.sessions[0].frames[0].scene.cast[0].variantId,'');
  await f.store.transaction(f.project.id,undefined,p=>attachCharacterPortrait(p,npc.id,{...design,portraitPurpose:'full-variant'},{id:edit.id,label:edit.label}));
  job.status='ready';job.asset=design;
  await f.service.stop();
  f.service=await createImmersive(f.args);
  t.after(()=>f.service.stop());
  await until(()=>f.service.get(f.project.id,first.id,user).media.expressions[0].status==='bound');
  const after=viewProject(await f.store.get('projects',f.project.id));
  assert.equal(after.sessions[0].frames[0].scene.cast[0].variantId,edit.id);
  assert(!after.characters[0].portraitVariants[0].patch);
});

test('automatic API media is idempotent under concurrency and cannot overwrite manual images or newer character definitions',async t=>{
  const f=await fixture(t);const r=await finish(f,await send(f,'开始'));
  const config={comfy:{baseUrl:'http://127.0.0.1:1',assignments:{}},media:validateMediaSettings({profiles:[{id:'img',name:'fixture',protocol:'openai-image',baseUrl:'https://example.invalid',model:'fixture'}]})};
  const queue=new MediaQueue(f.store,()=>config,{plugins:{mediaAdapters:()=>adapters}});queue.pump=()=>{};t.after(()=>queue.stop());
  const args=[f.project.id,r.resultSessionId,r.turnId,'background','api-img',{automatic:true,idempotencyKey:hash('same-background'),prompt:'rainy gate'}];
  const jobs=await Promise.all([queue.enqueue(...args),queue.enqueue(...args)]);assert.equal(jobs[0].id,jobs[1].id);assert.equal(queue.jobs.size,1);
  const manual={filename:'a'.repeat(64)+'.png',mime:'image/png'},late={filename:'b'.repeat(64)+'.png',mime:'image/png'};
  await f.store.transaction(f.project.id,undefined,p=>appendEvent(p.sessions[0],'stage.composed',{turnId:r.turnId,composition:{background:manual,actors:[],bgm:null,sfx:null}}));
  jobs[0].asset=late;await queue.attach(jobs[0]);assert.equal(jobs[0].attachment,'stale');
  let p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.sessions[0].frames[0].composition.background.filename,manual.filename);assert(p.libraryAssets.some(a=>a.asset.filename===late.filename));
  const portrait=await queue.enqueue(p.id,null,null,'portrait','api-img',{characterId:'guide',prompt:npc.appearance,automatic:true,idempotencyKey:hash('portrait')});
  await updateProject(f.store,p.id,{revision:p.revision,characters:[{...npc,appearance:'red hair and white coat'}]});portrait.asset={...late,filename:'c'.repeat(64)+'.png'};await queue.attach(portrait);
  assert.equal(portrait.attachment,'stale');p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.characters[0].portrait,undefined);
  await f.store.transaction(p.id,undefined,p=>attachCharacterPortrait(p,'guide',manual));
  const expressionJob=await queue.enqueue(p.id,null,null,'portrait','api-img',{characterId:'guide',variant:{id:'smile',label:'微笑'},prompt:'smile',automatic:true});
  await f.store.transaction(p.id,undefined,p=>attachCharacterPortrait(p,'guide',manual,{id:'smile',label:'手动微笑'}));expressionJob.asset=late;await queue.attach(expressionJob);assert.equal(expressionJob.attachment,'stale');
  p=viewProject(await f.store.get('projects',f.project.id));assert.equal(p.characters[0].portraitVariants.find(v=>v.id==='smile').asset.filename,manual.filename);
});

test('director fixes a character voice across turns and the assistant shares the same owned requests',async t=>{
  const f=await fixture(t,async()=>model(output()),{media:{assignments:{voice:'tts'}}});
  const execute=createStudioTools({store:f.store,queue:f.queue,immersive:f.service,getSettings:()=>f.settings,projectId:f.project.id,scope:'project',role:'editor',owner:user.tokenId});
  const r=await execute('game_immersive',{operation:'start',revision:0,sessionId:f.project.sessions[0].id,requestId:'assistant-request-1',text:'开始'}),done=await finish(f,r);assert.equal(done.status,'committed');
  const p=await f.store.get('projects',f.project.id),profile=p.characters[0].mediaProfile.voice;assert.equal(profile.workflowId,'api-tts');assert(Number.isInteger(profile.seed));
  assert.equal((await execute('game_immersive',{operation:'get',id:r.id})).turnId,done.turnId);
  await assert.rejects(execute('game_immersive',{operation:'list',projectId:'other'}),e=>e.status===403);
  await assert.rejects(execute('game_immersive',{operation:'list',owner:'other'}),/不是支持的参数/);
});

test('one-shot model calls disable assistant SSE and report regional rejection without exposing upstream private data',async t=>{
  let calls=0;
  const server=createServer(async(req,res)=>{let raw='';for await(const chunk of req)raw+=chunk;assert.equal(JSON.parse(raw).stream,false);calls++;res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify([{error:{message:'User location is not supported for the API use.',private:'PRIVATE_SENTINEL'}}]));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  await assert.rejects(generate({provider:'openai-chat',baseUrl:'http://127.0.0.1:'+server.address().port,model:'fixture',llmOptions:{params:{stream:true}}},'system','prompt'),e=>/出口地区/.test(e.message)&&!e.message.includes('PRIVATE_SENTINEL'));assert.equal(calls,1);
});

test('a historical branch does not inherit director notes issued after its fork point',async t=>{
  let n=0;const f=await fixture(t,async()=>model(output(n++)));
  const first=await finish(f,await send(f,'开始'));await finish(f,await send(f,'问候'));
  await f.store.transaction(f.project.id,undefined,p=>appendEvent(p.sessions[0],'immersive.directed',{text:'FUTURE_ONLY_SENTINEL',afterTurnId:viewProject(p).sessions[0].frames.at(-1).id}));
  const p=await f.store.get('projects',f.project.id),prepared=prepareImmersiveTurn(p,{sessionId:p.sessions[0].id,fromTurnId:first.turnId,mode:'play',text:'改换行动',seed:1});
  assert(!JSON.stringify(prepared.prompt).includes('FUTURE_ONLY_SENTINEL'));
  const r=await finish(f,await send(f,'改换行动',{fromTurnId:first.turnId}));assert.equal(r.status,'committed');
  const fork=(await f.store.get('projects',f.project.id)).sessions.at(-1);assert(!fork.events.some(e=>e.type==='immersive.directed'&&e.data.text==='FUTURE_ONLY_SENTINEL'));
});

test('standalone meta replaces existing portraits in the selected history, preserving playback and branch snapshots',async t=>{
  let turns=0,historyPlan;
  const f=await fixture(t,async(_config,_system,prompt)=>{
    const input=JSON.parse(prompt);
    if(input.input.mode==='play')return model(output(turns++));
    historyPlan=input.selectedHistoryFrame;
    return model({scene:null,portraitReplacements:[{characterId:'guide',variantId:'worried'}]});
  });
  const first=await finish(f,await send(f,'开始')),second=await finish(f,await send(f,'继续'));
  const base=await f.queue.complete({characterId:'guide'},[5,12,23,255]);
  const replacement=await f.queue.complete({characterId:'guide',variant:{id:'worried',label:'担忧'}},[25,125,150,255]);
  const p=await f.store.get('projects',f.project.id),sessionId=p.sessions[0].id;
  const frames=viewProject(p).sessions[0].frames;
  const stage={background:null,bgm:null,sfx:null,bgmVolume:.4,sfxVolume:.7,dialogueOpacity:.94,
    actors:[{id:'guide-placed',characterId:'guide',asset:base,label:'引路人',variantId:'',x:62,y:4,scale:1.3,flip:true,rotation:11,opacity:.9,z:2}]};
  await f.store.transaction(p.id,undefined,draft=>{
    frames[0].shotCues={1:{stage,cast:frames[0].scene.cast,media:{},effects:[],location:frames[0].scene.location,action:''}};
    appendEvent(draft.sessions[0],'branch.snapshot',{frames,state:frames[1].stateAfter});
    draft.sessions.push({id:'other-route',name:'另一个世界线',parentId:sessionId,events:[]});
    appendEvent(draft.sessions.at(-1),'branch.snapshot',{frames,state:frames[1].stateAfter});
  });
  const before=viewProject(await f.store.get('projects',p.id)),request=await send(f,'/meta 把这个历史镜头的引路人换成担忧差分',{fromTurnId:first.turnId});
  const finished=await finish(f,request);
  assert.equal(finished.historyEdited,true);assert.equal(finished.turnId,first.turnId);assert.equal(finished.media.status,'reused');
  assert.equal(historyPlan.turnId,first.turnId);
  assert.deepEqual(historyPlan.actors[0].availableVariants.map(v=>v.id),['','worried']);
  assert.equal(finished.media.jobs.length,0);
  const saved=await f.store.get('projects',p.id),view=viewProject(saved),updated=view.sessions[0].frames;
  assert.equal(updated.length,2);assert.equal(updated[1].id,second.turnId);assert.deepEqual(updated[1],before.sessions[0].frames[1]);
  assert.deepEqual(view.sessions[1],before.sessions[1]);
  assert.deepEqual(updated[0].scene.lines,before.sessions[0].frames[0].scene.lines);
  for(const line of [0,1])assert.equal(resolveStage(updated,0,line,null,view.characters).actors[0].asset.filename,replacement.filename);
  assert.deepEqual(updated[0].shotCues[1].stage.actors[0],{...stage.actors[0],asset:replacement,variantId:'worried'});
  assert.equal(immersivePosition(view,finished,{sessionId,index:0,line:1}).line,1);
  assert(!saved.sessions[0].events.some(e=>e.type==='immersive.directed'&&e.data.requestId===finished.id));
  const pack=await exportProjectPackage(f.store,saved),checked=await inspectProjectPackage(f.store,pack);
  assert.equal(viewProject(checked.project).sessions[0].frames[0].shotCues[1].stage.actors[0].asset.filename,replacement.filename);
});

test('history changes reject other actors, invented variants, non-meta writes and stale portrait files',async t=>{
  let plan,release;
  const f=await fixture(t,async(_c,_s,prompt)=>{
    if(JSON.parse(prompt).input.mode==='play')return model(output());
    await new Promise(resolve=>{release=resolve;});
    return model(plan);
  });
  const first=await finish(f,await send(f,'开始'));
  await f.queue.complete({characterId:'guide',variant:{id:'worried',label:'担忧'}},[1,2,3,255]);
  const p=await f.store.get('projects',f.project.id),source={sessionId:p.sessions[0].id,fromTurnId:first.turnId,text:'换立绘',seed:1};
  const prepared=prepareImmersiveTurn(p,{...source,mode:'meta'});
  plan={portraitReplacements:[{characterId:'guide',variantId:'worried'}]};
  assert.throws(()=>validateImmersiveCandidate(plan,prepared,'play'),/单独发送/);
  assert.throws(()=>validateImmersiveCandidate({portraitReplacements:[{characterId:'other',variantId:'worried'}]},prepared,'meta'),/出场角色/);
  assert.throws(()=>validateImmersiveCandidate({portraitReplacements:[{characterId:'guide',variantId:'invented'}]},prepared,'meta'),/已有/);
  await assert.rejects(f.service.start(p.id,{...source,revision:p.revision,requestId:crypto.randomUUID(),text:'/meta 换立绘'},{...user,role:'viewer'}),e=>e.status===403);
  const r=await send(f,'/meta 把引路人换成担忧',{fromTurnId:first.turnId});
  while(!release)await new Promise(resolve=>setTimeout(resolve,5));
  await f.queue.complete({characterId:'guide',variant:{id:'worried',label:'担忧'}},[3,2,1,255]);
  release();
  const got=await finish(f,r);assert.equal(got.status,'conflict');assert.match(got.error,/立绘已变化/);
});
