import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {Store} from '../server/store.mjs';
import {createProject,appendEvent} from '../server/engine.mjs';
import {hash} from '../server/util.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {exportHtml} from '../server/export.mjs';
import {createGameExports} from '../server/game-exports.mjs';
import {validateExportOptions} from '../server/game-export-options.mjs';
import {exportImageCapabilities} from '../server/export-images.mjs';
import {exportAudioCapabilities} from '../server/export-audio.mjs';
import {prepareGameExport} from '../web/game-export.mjs';
import {defaultGameUI} from '../web/ui-config.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {permitted} from '../server/auth.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
const data=html=>JSON.parse(String(html).match(/id="story-data">([\s\S]*?)<\/script>/)[1]);
function wav(frequency,channels=2,seconds=2){
  const rate=44100,pcm=Buffer.alloc(rate*channels*2*seconds),header=Buffer.alloc(44);
  for(let i=0;i<rate*seconds;i++)for(let c=0;c<channels;c++)pcm.writeInt16LE(Math.round(Math.sin(i/rate*Math.PI*2*(frequency+c*30))*12000),(i*channels+c)*2);
  header.write('RIFF');header.writeUInt32LE(pcm.length+36,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(channels,22);header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*channels*2,28);header.writeUInt16LE(channels*2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);return Buffer.concat([header,pcm]);
}
async function wait(read,predicate=t=>!['queued','running'].includes(t.status)){for(let i=0;i<400;i++){const t=await read();if(predicate(t))return t;await new Promise(r=>setTimeout(r,20));}throw Error('export timeout');}
async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'gal-export-')),store=new Store(root);await store.init();t.after(()=>rm(root,{recursive:true,force:true}));
  const asset=async(bytes,ext,mime)=>{const filename=hash(bytes)+'.'+ext;await writeFile(join(root,'assets',filename),bytes);return {filename,mime,bytes:bytes.length,url:'/assets/'+filename};};
  const image=(w,h,seed=0)=>{const pixels=Buffer.alloc(w*h*4);for(let i=0;i<pixels.length;i+=4){pixels[i]=(i+seed)%251;pixels[i+1]=(i/4+seed)%237;pixels[i+2]=(i/8+seed)%255;pixels[i+3]=(i/4)%w<30?0:255;}return encodeRgbaPng({width:w,height:h,pixels});};
  const portrait=await asset(image(700,800),'png','image/png'),background=await asset(image(800,600,13),'png','image/png'),unused=await asset(image(300,400,41),'png','image/png'),voice=await asset(wav(440),'wav','audio/wav'),bgm=await asset(wav(220),'wav','audio/wav'),sfx=await asset(Buffer.from('attack'),'wav','audio/wav');
  const created=await createProject(store,{title:'导出 <测试>',premise:'test',characters:[{id:'hero',name:'角色',description:'test'}]}),p=await store.get('projects',created.id);p.characters[0].portrait=portrait;p.gameUI=defaultGameUI();p.gameUI.gallery.mode='automatic';
  p.libraryAssets=[{kind:'background',name:'未使用背景',asset:unused}];
  appendEvent(p.sessions[0],'branch.snapshot',{frames:[{id:'turn',assets:{background},composition:{background,bgm,sfx,actors:[{id:'actor',characterId:'hero',asset:portrait,x:50,y:0,scale:1,opacity:1,z:0}]},voices:{0:{asset:voice}},audioCues:{0:{bgm,sfx}},audioRegions:[{id:'fx',kind:'sfx',asset:sfx,targets:[{turnId:'turn',lineIndex:0}],volume:.5}],scene:{title:'测试',location:'海边',lines:[{speaker:'hero',text:'保留剧情'}],choices:[],stateDelta:{},media:{}}}],state:{}});await store.put('projects',p);
  return {root,store,p,portrait,background,unused,voice,bgm,sfx};
}
test('export media switches remove actual data and runtime references without changing project/files',async t=>{
  const f=await fixture(t),before=hash(f.p),original=data(await exportHtml(f.store,f.p,f.p.sessions[0].id));assert(original.assets[f.unused.filename]);
  const small=data(await exportHtml(f.store,f.p,f.p.sessions[0].id,{options:{voices:false,portraits:false,backgrounds:false,bgm:false,sfx:false,gallery:false}}));
  assert.deepEqual(small.assets,{});assert.deepEqual(small.gallery,[]);assert.deepEqual(small.frames[0].voices,{});assert.deepEqual(small.frames[0].composition.actors,[]);assert.equal(small.frames[0].composition.background,null);assert.equal(small.frames[0].audioCues[0].bgm,null);assert.deepEqual(small.frames[0].audioRegions,[]);assert.equal(small.characters[0].portrait,undefined);assert.equal(small.frames[0].scene.lines[0].text,'保留剧情');
  assert.equal(hash(await f.store.get('projects',f.p.id)),before);assert.equal(hash(await readFile(join(f.root,'assets',f.portrait.filename))),f.portrait.filename.slice(0,64));
  const noGallery=data(await exportHtml(f.store,f.p,f.p.sessions[0].id,{options:{gallery:false}}));assert(noGallery.assets[f.portrait.filename]);assert.equal(noGallery.assets[f.unused.filename],undefined);
  for(const bad of [{voices:'false'},{portrait:{quality:0}},{background:{maxEdge:1}},{preset:'other'},{path:'C:/evil'},{voiceAudio:{bitrate:0}},{bgmAudio:{bitrate:112}},{voiceAudio:{mono:'false'}},{voiceAudio:{format:'shell'}}])assert.throws(()=>validateExportOptions(bad));
});
test('local WebP export shrinks real images, preserves transparent alpha and protects expression coordinates',async t=>{
  const cap=await exportImageCapabilities();if(!cap.webp)return t.skip('Optional Python/Pillow WebP encoder unavailable');
  const f=await fixture(t);let report;
  const html=await exportHtml(f.store,f.p,f.p.sessions[0].id,{options:{preset:'light',gallery:false,portrait:{maxEdge:512},voiceAudio:{format:'original'},bgmAudio:{format:'original'}},onReport:r=>{report=r;}}),game=data(html);
  assert(report.imagesCompressed>=2);assert(report.embeddedBytes<report.sourceBytes);assert.match(game.assets[f.portrait.filename],/^data:image\/webp;base64,/);
  async function inspect(uri){return new Promise((resolve,reject)=>{const c=spawn(cap.command,['-c',"import io,sys,json;from PIL import Image;i=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGBA');print(json.dumps({'size':i.size,'minAlpha':i.getextrema()[3][0],'maxAlpha':i.getextrema()[3][1]}))"],{windowsHide:true}),out=[];c.stdout.on('data',b=>out.push(b));c.on('error',reject);c.on('close',n=>n?reject(Error('image inspection failed')):resolve(JSON.parse(Buffer.concat(out))));c.stdin.end(Buffer.from(uri.split(',')[1],'base64'));});}
  const pixels=await inspect(game.assets[f.portrait.filename]);assert.deepEqual(pixels.size,[448,512]);assert.equal(pixels.minAlpha,0);assert.equal(pixels.maxAlpha,255);
  const patchBytes=encodeRgbaPng({width:16,height:16,pixels:Buffer.alloc(16*16*4,255)}),patch={filename:hash(patchBytes)+'.png',mime:'image/png'};await writeFile(join(f.root,'assets',patch.filename),patchBytes);
  f.p.characters[0].portraitVariants=[{id:'smile',label:'笑',asset:patch,patch:{base:f.portrait,canvas:{width:700,height:800},rect:{x:10,y:10,width:16,height:16}}}];
  const protectedGame=data(await exportHtml(f.store,f.p,f.p.sessions[0].id,{options:{preset:'light',portrait:{maxEdge:256},voiceAudio:{format:'original'},bgmAudio:{format:'original'}}}));
  assert.deepEqual((await inspect(protectedGame.assets[f.portrait.filename])).size,[700,800]);assert.deepEqual(protectedGame.characters[0].portraitVariants[0].patch.rect,{x:10,y:10,width:16,height:16});
});
test('voice and BGM encode at independent bitrates, preserve duration/channels and leave SFX/source files intact',async t=>{
  const cap=await exportAudioCapabilities();if(!cap.mp3)return t.skip('Optional FFmpeg/libmp3lame unavailable');
  const f=await fixture(t),before=hash(f.p),originalVoice=await readFile(join(f.root,'assets',f.voice.filename));let report;
  const game=data(await exportHtml(f.store,f.p,f.p.sessions[0].id,{options:{gallery:false,voiceAudio:{format:'mp3',bitrate:48,mono:true},bgmAudio:{format:'mp3',bitrate:192,mono:false}},onReport:r=>{report=r;}}));
  for(const a of [f.voice,f.bgm])assert.match(game.assets[a.filename],/^data:audio\/mpeg;base64,/);assert.match(game.assets[f.sfx.filename],/^data:audio\/wav;base64,/);
  assert.equal(report.audio.voice.compressed,1);assert.equal(report.audio.bgm.compressed,1);assert(report.audio.voice.embeddedBytes<report.audio.bgm.embeddedBytes*.4);assert.equal(report.audio.voice.sourceBytes,originalVoice.length);
  const decode=async(asset)=>{
    const input=join(f.root,asset===f.voice?'voice.mp3':'music.mp3');await writeFile(input,Buffer.from(game.assets[asset.filename].split(',')[1],'base64'));
    const raw=await new Promise((resolve,reject)=>{const c=spawn(cap.command,['-hide_banner','-loglevel','error','-nostdin','-i',input,'-c:a','pcm_s16le','-f','wav','pipe:1'],{windowsHide:true}),out=[];c.stdout.on('data',b=>out.push(b));c.stderr.on('data',()=>{});c.on('error',reject);c.on('close',n=>n?reject(Error('MP3 did not decode')):resolve(Buffer.concat(out)));});
    let channels,rate;for(let pos=12;pos+8<raw.length;){const id=raw.toString('ascii',pos,pos+4),length=raw.readUInt32LE(pos+4);if(id==='fmt '){channels=raw.readUInt16LE(pos+10);rate=raw.readUInt32LE(pos+12);}if(id==='data')return {channels,seconds:(raw.length-pos-8)/(channels*rate*2)};pos+=8+length+(length%2);}throw Error('No decoded PCM');
  };
  const voice=await decode(f.voice),music=await decode(f.bgm);assert.equal(voice.channels,1);assert.equal(music.channels,2);assert(Math.abs(voice.seconds-2)<.12);assert(Math.abs(music.seconds-2)<.12);
  assert.equal(hash(await readFile(join(f.root,'assets',f.voice.filename))),hash(originalVoice));assert.equal(hash(await f.store.get('projects',f.p.id)),before);
  const sfx=Buffer.from(game.assets[f.sfx.filename].split(',')[1],'base64');assert.equal(hash(sfx),f.sfx.filename.slice(0,64));
});
test('durable exports pin revision, isolate owners, share assistant service and detect corrupt output',async t=>{
  const f=await fixture(t),manager=createGameExports(f.store);t.after(()=>manager.stop());
  await assert.rejects(manager.start(f.p,'alice',{revision:-1}),e=>e.status===409);
  const input={revision:f.p.revision,sessionId:f.p.sessions[0].id,options:{gallery:false}},a=await manager.start(f.p,'alice',input),b=await manager.start(f.p,'alice',input);assert.equal(a.task.id,b.task.id);assert.equal(b.reused,true);assert.equal(a.task.downloadUrl,undefined);
  await assert.rejects(manager.get(a.task.id,f.p.id,'bob'),e=>e.status===404);await assert.rejects(manager.get(a.task.id,'other','alice'),e=>e.status===404);
  const ready=await wait(()=>manager.get(a.task.id,f.p.id,'alice'));assert.equal(ready.status,'ready',ready.error);assert.equal(ready.revision,f.p.revision);assert.equal((await readFile(ready.outputPath)).length,ready.bytes);assert.match(ready.filename,/^game-导出 _测试_-r/);
  const execute=createStudioTools({store:f.store,gameExports:manager,projectId:f.p.id,scope:'project',role:'editor',owner:'alice',getSettings:()=>({})});const receipt=await execute('game_export',{format:'html',operation:'get',taskId:ready.id});assert.equal(receipt.sha256,ready.sha256);assert.equal(receipt.outputPath,ready.outputPath);
  const reused=await execute('game_export',{format:'html',operation:'start',...input});assert.equal(reused.task.id,ready.id);assert.equal(reused.reused,true);
  await manager.stop();const reopened=createGameExports(f.store);t.after(()=>reopened.stop());assert.equal((await reopened.get(ready.id,f.p.id,'alice')).status,'ready');
  const downloaded=await reopened.download(ready.id,f.p.id,'alice');assert.equal(hash(downloaded.bytes),ready.sha256);await writeFile(ready.outputPath,Buffer.alloc(ready.bytes));await assert.rejects(reopened.download(ready.id,f.p.id,'alice'),e=>e.status===409);assert.equal((await reopened.get(ready.id,f.p.id,'alice')).status,'failed');
});
test('cancel and restart leave honest terminal receipts and no partial export files',async t=>{
  const f=await fixture(t),workerUrl=new URL('data:text/javascript,'+encodeURIComponent("import {parentPort,workerData} from 'node:worker_threads';import {writeFile} from 'node:fs/promises';await writeFile(workerData.output,'partial');parentPort.postMessage({phase:'assets',total:2,completed:1});setInterval(()=>{},1000);"));
  const manager=createGameExports(f.store,{workerUrl});t.after(()=>manager.stop());
  const start=await manager.start(f.p,'alice',{revision:f.p.revision});await wait(()=>manager.get(start.task.id,f.p.id,'alice'),t=>t.completed===1);assert.equal((await manager.cancel(start.task.id,f.p.id,'alice')).status,'cancelled');assert.deepEqual((await readdir(join(f.root,'exports'))).filter(n=>n.endsWith('.part')),[]);
  const second=await manager.start(f.p,'alice',{revision:f.p.revision});await manager.stop();const next=createGameExports(f.store);t.after(()=>next.stop());assert.equal((await next.get(second.task.id,f.p.id,'alice')).status,'failed');
});
test('export waits for all saves, propagates errors and refuses switched project snapshots',async()=>{
  const project={id:'p',revision:1},calls=[],api=async(path,body)=>{calls.push({path,body});return {task:{id:'ok'}};};
  await assert.rejects(prepareGameExport({project,save:async()=>{throw Error('保存冲突');},api}),/保存冲突/);assert.equal(calls.length,0);
  await assert.rejects(prepareGameExport({project,save:async()=>({id:'other'}),api}),/切换/);assert.equal(calls.length,0);
  await prepareGameExport({project,sessionId:'s',options:{voices:false},save:async()=>({id:'p',revision:4}),api});assert.equal(calls[0].body.revision,4);assert.equal(calls[0].body.options.voices,false);
});
test('export HTTP serves authenticated ready artifacts and readable validation failures',async t=>{
  const f=await fixture(t),session=f.p.sessions[0],frame=session.events.at(-1).data.frames[0];
  frame.scene.media.background='AUTHOR_ONLY_background_brief';
  frame.provenance={model:'AUTHOR_ONLY_model',worldbook:{activatedIds:['AUTHOR_ONLY_lore']}};
  frame.action='AUTHOR_ONLY_director_input';
  session.immersive={player:{name:'旅客',description:'AUTHOR_ONLY_player_notes'}};
  await f.store.put('projects',f.p);
  const app=await createApp({dataDir:f.root,seedExample:false});t.after(async()=>{await app.gameExports.stop();await new Promise(r=>app.server.close(r));});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.server.address().port,path='/api/projects/'+f.p.id+'/game-export',boot=await(await fetch(base+'/api/bootstrap')).json(),headers={'x-studio-token':boot.token};
  assert.equal((await globalThis.fetch(base+path)).status,401);assert.equal((await fetch(base+path,{method:'POST',body:'{}'})).status,403);
  const post=body=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)});assert.equal((await post({revision:-1})).status,409);
  const response=await post({revision:f.p.revision,sessionId:f.p.sessions[0].id,options:{voices:false,gallery:false}});assert.equal(response.status,202);const {task}=await response.json(),ready=await wait(async()=>await(await fetch(base+path+'?id='+task.id)).json());assert.equal(ready.status,'ready',ready.error);
  const download=await fetch(base+ready.downloadUrl);assert.equal(download.status,200);assert.match(download.headers.get('content-disposition'),/filename\*=UTF-8/);assert.match(download.headers.get('content-security-policy'),/connect-src 'none'/);
  const html=await download.text(),story=data(html);
  assert.equal(story.assets[f.voice.filename],undefined);
  assert.equal(story.sessions[0].player.name,'旅客');
  assert.equal(story.frames[0].scene.lines[0].text,'保留剧情');
  assert.ok(!html.includes('AUTHOR_ONLY_'),'Author-only material reached the player');
  assert.equal((await fetch(base+'/game-export.mjs')).status,200);assert.equal((await fetch(base+'/game-export.css')).status,200);assert(permitted('editor',path,'POST'));assert(!permitted('viewer',path,'POST'));
});
