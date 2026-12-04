import test from 'node:test';import assert from 'node:assert/strict';
import {createServer} from 'node:http';import {mkdtemp,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';import {MediaQueue} from '../server/comfy.mjs';import {createProject} from '../server/engine.mjs';
import {convertYue2Score,musicMode} from '../server/yue2-music.mjs';
const abc='X:1\nT:\nM:4/4\nL:1/32\nQ:1/4=90\nV: Vocal clef=treble name="Vocal Melody" snm="Vocal"\nV: Ins clef=treble name="Ins Melody" snm="Inst."\nK:C\n% verse\nV: Vocal\n"C"C8D8E8G8|Z|\nV: Ins\nC16E16|G8E8D8C8|\n';
test('official converter transfers notes, preserves non-overlapping instrumental bars and rejects malformed plans',async()=>{
 const p=await convertYue2Score({abc,style:'warm piano',seed:7});assert.equal(p.transfer.vocal_notes_before,4);assert.equal(p.transfer.vocal_notes_after,0);assert.equal(p.transfer.output_ins_notes,8);assert.equal(p.transfer.unaltered_ins_notes,4);assert.equal(p.transfer.vocal_pitch_onset_duration_preserved,true);assert.equal(p.lyrics,'');assert.equal(p.mode,'full');
 await assert.rejects(convertYue2Score({abc:'bad score',style:'piano',seed:7}),/转谱失败/);
 assert.equal(musicMode({}),'instrumental');assert.throws(()=>musicMode({lyrics:'la la'}),/主题曲/);assert.equal(musicMode({musicMode:'theme-song',lyrics:'la la'}),'theme-song');
});
test('shared music queue plans, converts and renders fixed ABC; theme songs preserve explicit lyrics',async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-yue2-')),store=new Store(root);await store.init();
 const submissions=[];let bad=false;
 const remote=createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');
  if(req.url==='/prompt'){let text='';for await(const c of req)text+=c;const g=JSON.parse(text).prompt;submissions.push(g);return res.end(JSON.stringify({prompt_id:String(submissions.length)}));}
  if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1),g=submissions[Number(id)-1];return res.end(JSON.stringify({[id]:{status:{completed:true},outputs:g.gal_yue2_plan?{gal_yue2_plan:{text:[bad?'invalid ABC':abc]}}:{out:{audio:[{filename:'music.wav',type:'output'}]}}}}));}
  if(req.url.startsWith('/view?'))return res.end('fixture audio');res.writeHead(404);res.end('{}');
 });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
 const settings={comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,pollMs:1,concurrency:4},promptEnhancer:{enabled:false}};
 const queue=new MediaQueue(store,()=>settings);t.after(async()=>{queue.stop();remote.closeAllConnections();await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});});
 const p=await createProject(store,{title:'Music test',premise:'test',characters:[]});
 const workflow={id:'yue-fixture',kind:'bgm',name:'YuE2',bindings:[{node:'style',input:'value',source:'prompt'}],graph:{style:{class_type:'PrimitiveString',inputs:{value:'female singing'}},plan:{class_type:'YuE2GenerateABC',inputs:{style:['style',0],lyrics:'OLD DEMO LYRICS',mode:'full'}},preview:{class_type:'PreviewAny',inputs:{source:['plan',0]}},music:{class_type:'YuE2GenerateMusic',inputs:{abc:['preview',0],lyrics:'OLD DEMO LYRICS',style:['style',0],mode:'full'}},out:{class_type:'SaveAudio',inputs:{audio:['music',0]}}}};await store.put('workflows',workflow);
 const enqueue=overrides=>queue.enqueue(p.id,null,null,'bgm',workflow.id,{target:'library',prompt:'gentle piano',enhancePrompt:false,...overrides});
 async function wait(job){for(let i=0;i<500&&!['ready','failed'].includes(job.status);i++)await delay(10);return job;}
 const instrumental=await wait(await enqueue({}));assert.equal(instrumental.status,'ready',instrumental.error);assert.equal(submissions.length,2);assert(!submissions[0].music);assert(!submissions[0].plan.inputs.lyrics.includes('OLD'));
 assert(!submissions[1].plan);assert(!submissions[1].preview);assert.equal(submissions[1].music.inputs.abc,instrumental.yue2Prepared.abc);assert.equal(submissions[1].music.inputs.lyrics,'');assert.match(await readFile(join(root,instrumental.musicRecipe.artifacts,'original.abc'),'utf8'),/C8D8E8G8/);
 const theme=await wait(await enqueue({musicMode:'theme-song',lyrics:'[Verse]\nMy actual song'}));assert.equal(theme.status,'ready',theme.error);assert.equal(submissions.length,3);assert.equal(submissions[2].music.inputs.lyrics,'[Verse]\nMy actual song');assert.equal(submissions[2].plan.inputs.lyrics,'[Verse]\nMy actual song');
 const first=await enqueue({prompt:'first queued'}),second=await enqueue({prompt:'second queued'});assert.equal(queue.active,1,'YuE2 serializes the GPU even with concurrency=4');await wait(first);await wait(second);assert.equal(first.status,'ready');assert.equal(second.status,'ready');
 let before=submissions.length;bad=true;const failed=await wait(await enqueue({prompt:'different background'}));assert.equal(failed.status,'failed');assert.equal(submissions.length,before+1,'bad plan must never reach audio generation');assert.equal(failed.yue2Planning.failed,true);
 bad=false;workflow.graph.music.inputs.max_duration=1;await store.put('workflows',workflow);before=submissions.length;const tooLong=await wait(await enqueue({prompt:'short limit'}));assert.equal(tooLong.status,'failed');assert.match(tooLong.error,/超过音频生成上限/);assert.equal(submissions.length,before+1,'overlong plans must not render a cut-off song');
 const planId=tooLong.yue2Planning.promptId;await queue.retry(tooLong.id,{durationSeconds:120});await wait(tooLong);assert.equal(tooLong.status,'ready',tooLong.error);assert.equal(tooLong.yue2Planning.promptId,planId);assert.equal(submissions.length,before+2,'explicit duration retry reuses the retained plan, only submits audio');
});
