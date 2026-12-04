import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,projectState,editTurn,forkSession,restoreProject,bindDialogueVoice,copyProjectAssets} from '../server/engine.mjs';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows,updateWorkflowControls} from '../server/builtin-workflows.mjs';
import {MediaQueue,materialize} from '../server/comfy.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {createDialogueAudio} from '../web/voice-player.mjs';
import {fixedDialogueCaption,neutralDialogueVoice,needsPortraitVoiceDesign} from '../server/character-media.mjs';
import {hash} from '../server/util.mjs';

test('fixed voice casting recovers the legacy default from the speaker and preserves explicit casting',()=>{
  const project='station',speaker={id:'mio',appearance:'young adult woman, short dark teal hair'};
  const seed=parseInt(hash(project+':'+speaker.id).slice(0,8),16)%2147483647;
  const legacy={workflowId:'local-irodori-anime-voice',seed,caption:neutralDialogueVoice,reference:null};
  const cast=(character,voice)=>fixedDialogueCaption({...character,mediaProfile:{voice}},project);
  assert.match(cast(speaker,legacy),/女性/);
  assert.match(cast(speaker,undefined),/女性/);
  assert.match(cast({...speaker,appearance:'young adult man'},undefined),/男性/);
  assert.equal(cast({...speaker,appearance:'teal hair, navy skirt'},undefined),neutralDialogueVoice);
  assert.equal(cast(speaker,{...legacy,caption:'作者指定的低沉男声'}),'作者指定的低沉男声');
  assert.equal(cast(speaker,{...legacy,reference:{filename:'reference.wav'}}),neutralDialogueVoice);
  const design=(voice,events)=>needsPortraitVoiceDesign({...speaker,mediaProfile:{voice}},project,events);
  assert.equal(design(legacy),true);
  assert.equal(design({...legacy,reference:{filename:'reference.wav'}}),false);
  assert.equal(design({...legacy,caption:'作者指定的低沉男声'}),false);
  assert.equal(design(legacy,[{type:'character.media.configured',data:{characterId:speaker.id,voiceEdited:true}}]),false);
  assert.equal(fixedDialogueCaption({...speaker,mediaProfile:{voice:legacy}},project,[
    {type:'character.media.configured',data:{characterId:speaker.id,voiceEdited:true}}
  ]),neutralDialogueVoice);
});

const workflow=BUILTIN_WORKFLOWS.find(w=>w.kind==='voice');
const scene={title:'再会',location:'駅',lines:[{speaker:'narrator',text:'おかえり。'},{speaker:'narrator',text:'おかえり。'}],choices:[{label:'待つ'},{label:'帰る'}],stateDelta:{},media:{}};
test('Irodori materialization separates literal text, caption and optional reference; controls keep STRING types',()=>{
 const params={prompt:'べ、別に🤭。',caption:'照れた若い女性',seed:17,reference:''};
 const plain=materialize(workflow,params);assert.equal(plain['2'].inputs.text,params.prompt);assert.equal(plain['2'].inputs.caption,params.caption);assert.equal(plain['2'].inputs.reference,undefined);assert.equal(plain['4'],undefined);assert.equal(plain['5'],undefined);
 const clone=materialize(workflow,{...params,reference:'voice one.wav'});assert.equal(clone['4'].inputs.audio,'voice one.wav');assert.deepEqual(clone['2'].inputs.reference,['5',0]);
 const changed=updateWorkflowControls(workflow,[{node:'2',input:'num_steps',value:24}]);assert.equal(changed.graph['2'].inputs.num_steps,'24');assert.equal(workflow.graph['2'].inputs.num_steps,'40');
 for(const n of Object.values(plain))for(const v of Object.values(n.inputs))if(Array.isArray(v))assert.ok(plain[v[0]]);
});
test('voice generation stays literal, uses dedicated endpoint, persists distinct line bindings, retries and exports without inference',async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-voice-')),store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);t.after(()=>rm(root,{recursive:true,force:true}));
 const prompts=[];let fail=true;const bytes=Buffer.from('RIFF-transport-fixture-only');
 const remote=createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json');
  if(req.url==='/prompt'){let data='';for await(const c of req)data+=c;prompts.push(JSON.parse(data).prompt);return res.end(JSON.stringify({prompt_id:'voice-'+prompts.length}));}
  if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1);return res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'preview':{audio:[{filename:'preview.wav',type:'temp'}]},'save':{audio:[{filename:'speech.wav',type:'output'}]}}}}));}
  if(req.url.startsWith('/view?')){assert.ok(req.url.includes('speech.wav'));if(fail){fail=false;res.writeHead(503);return res.end('fail once');}return res.end(bytes);}
  res.writeHead(404);res.end('{}');
 });await new Promise(r=>remote.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>remote.close(r)));
 const settings={promptEnhancer:{enabled:true},comfy:{baseUrl:'http://127.0.0.1:1',voiceBaseUrl:'http://127.0.0.1:'+remote.address().port,pollMs:1}};
 const queue=new MediaQueue(store,()=>settings,{enhance:()=>{throw Error('Voice must not call enhancer');}});queue.stopped=true;t.after(()=>queue.stop());
 let p=await createProject(store,{title:'日语配音',premise:'车站',characters:[]});p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene});
 const session=p.sessions[0].id,turn=p.sessions[0].frames[0].id;
 const enqueue=(lineIndex,more={})=>queue.enqueue(p.id,session,turn,'voice',workflow.id,{lineIndex,caption:'静かで優しい声',...more});
 await assert.rejects(enqueue(-1),/对白/);await assert.rejects(enqueue(0,{sourceLine:{text:'outdated',speaker:'narrator'}}),/修改/);
 const a=await enqueue(0),b=await enqueue(1);assert.notEqual(a.id,b.id,'identical lines retain independent targets');assert.equal(a.enhancePrompt,false);
 queue.stopped=false;queue.pump();const wait=async j=>{for(let i=0;i<250&&!['ready','failed'].includes(j.status);i++)await delay(10);};
 await wait(a);assert.equal(a.status,'failed');await wait(b);assert.equal(b.status,'ready');await queue.retry(a.id);await wait(a);assert.equal(a.status,'ready');assert.equal(prompts.length,2,'retry reuses original prompt');
 assert.equal(prompts[0]['2'].inputs.text,'おかえり。');assert.equal(prompts[0]['2'].inputs.caption,'静かで優しい声');assert.equal(a.attachment,'line');
 let raw=await store.get('projects',p.id),f=projectState(raw.sessions[0]).frames[0];assert.equal(Object.keys(f.voices).length,2);assert.equal(raw.libraryAssets[0].kind,'voice');assert.deepEqual(await readFile(join(root,'assets',a.asset.filename)),bytes);
 const cached=await enqueue(1);assert.equal(cached.cached,true);assert.equal(prompts.length,2);
 p=await editTurn(store,p.id,{revision:(await store.get('projects',p.id)).revision,sessionId:session,turnId:turn,patch:{lines:[{speaker:'narrator',text:'またね。'},scene.lines[1]]}});
 assert.equal(p.sessions[0].frames[0].voices[0],undefined);assert.ok(p.sessions[0].frames[0].voices[1]);
 p=await forkSession(store,p.id,{revision:p.revision,sessionId:session,index:0,name:'別の道'});raw=await store.get('projects',p.id);
 const html=await exportHtml(store,raw,session);assert.ok(html.includes('data:audio/wav;base64,'));assert.ok(html.includes('voicePlayer.sync'));assert.equal(prompts.length,2);
 const otherRoot=await mkdtemp(join(tmpdir(),'gal-voice-import-'));t.after(()=>rm(otherRoot,{recursive:true,force:true}));const other=new Store(otherRoot);await other.init();const packed=await exportProjectPackage(store,raw),prepared=await inspectProjectPackage(other,packed);await installPackageResources(other,prepared);const imported=await restoreProject(other,prepared.project,{extras:prepared.extras});assert.equal(imported.sessions[1].frames[0].voices[1].asset.filename,a.asset.filename);
 const catalog=(await assetLibrary(store)).items;assert.ok(catalog.find(x=>x.kind==='voice'&&x.references.some(r=>r.lineIndex===1)));
 const recipient=await createProject(store,{title:'配音复用',premise:'接收音频',characters:[]});const copied=await copyProjectAssets(store,recipient.id,{revision:recipient.revision,sourceProjectId:p.id,assetIds:[catalog.find(x=>x.kind==='voice').id],scope:'common'});assert.equal(copied.copied.length,1);assert.equal(copied.project.libraryAssets[0].kind,'voice');
 p=await bindDialogueVoice(store,p.id,{revision:raw.revision,sessionId:session,turnId:turn,lineIndex:1,assetId:null},catalog);assert.equal(p.sessions[0].frames[0].voices[1],undefined);
 // A changed line while queued must keep its audio in the library, never attach it.
 queue.stopped=true;const stale=await enqueue(0,{prompt:'明日も会おう。'});p=await editTurn(store,p.id,{revision:p.revision,sessionId:session,turnId:turn,patch:{lines:[{speaker:'narrator',text:'changed'},scene.lines[1]]}});queue.stopped=false;queue.pump();await wait(stale);assert.equal(stale.status,'ready');assert.equal(stale.attachment,'stale');assert.equal(projectState((await store.get('projects',p.id)).sessions[0]).frames[0].voices[0],undefined);
});
test('dialogue player restarts repeated audio on another line, stops on mute and does not replay on redraw',async()=>{
 let count=0;const audio={paused:true,ended:false,removeAttribute(){delete this.src;},pause(){this.paused=true;},play(){this.paused=false;count++;return Promise.resolve();}};
 const player=createDialogueAudio(audio);player.sync({id:'line0',src:'a.wav'});await delay(0);assert.equal(player.busy(),true);player.sync({id:'line0',src:'a.wav'});assert.equal(count,1);audio.ended=true;assert.equal(player.busy(),false);player.sync({id:'line1',src:'a.wav'});assert.equal(count,2);player.sync({id:'line1',src:'a.wav',enabled:false});assert.equal(audio.paused,true);assert.equal(audio.src,undefined);assert.equal(player.busy(),false);
});
