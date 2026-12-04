import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {Store} from '../server/store.mjs';
import {createProject,saveTrimmedMedia} from '../server/engine.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {assert as validate,hash} from '../server/util.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {ffmpegCandidates} from '../server/workspace.mjs';
import {activate} from '../resources/plugins/media-trim/process.mjs';
import {exportAudioCapabilities} from '../server/export-audio.mjs';
import {permitted} from '../server/auth.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {mediaTrimRange,mediaTime,mountMediaTrim} from '../resources/plugins/media-trim/web/media-trim-editor.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';

const {capabilities:mediaEditCapabilities,run:trimMediaFile,inspectMediaFile}=activate({assert:validate,ffmpegCandidates});

function wav(){
  const rate=16000,pcm=Buffer.alloc(rate*4*2);for(let i=0;i<rate*4;i++)pcm.writeInt16LE((i%20000)-10000,i*2);
  const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);return Buffer.concat([h,pcm]);
}
function data(bytes){for(let p=12;p<bytes.length-8;){const length=bytes.readUInt32LE(p+4);if(bytes.toString('ascii',p,p+4)==='data')return bytes.subarray(p+8,p+8+length);p+=8+length+(length%2);}throw Error('No WAV data');}
async function fixture(t,{install=true}={}){
  const dir=await mkdtemp(join(tmpdir(),'gal-media-trim-')),store=new Store(dir);await store.init();t.after(()=>rm(dir,{recursive:true,force:true}));
  if(install){store.plugins=await createPlugins(store);await store.plugins.change('media-trim',true);}
  const p=await createProject(store,{title:'裁切验收',premise:'测试',characters:[]}),bytes=wav(),filename=hash(bytes)+'.wav',asset={filename,mime:'audio/wav',url:'/assets/'+filename,bytes:bytes.length};
  await writeFile(join(dir,'assets',filename),bytes);await store.transaction(p.id,0,p=>registerLibraryAsset(p,'voice',asset,{name:'测试配音'}));
  return {dir,store,p,asset,bytes,sessions:(await store.get('projects',p.id)).sessions,input:{revision:1,sourceAssetId:'voice:'+filename,name:'配音片段',start:1.125,end:2.375}};
}

test('clip bounds reject reversed, empty, non-finite and out-of-duration cuts; time labels carry milliseconds',()=>{
  assert.deepEqual(mediaTrimRange(1.125,2.375,4),{start:1.125,end:2.375,duration:1.25});assert.equal(mediaTime(59.9998),'01:00.000');assert.equal(mediaTime(NaN),'—');
  for(const [start,end,duration]of [[-1,2,4],[2,1,4],[1,1,4],[0,5,4],[NaN,2,4],[0,Infinity,4],[0,1,NaN],['0',1,4],[3.981,4.004,4]])assert.throws(()=>mediaTrimRange(start,end,duration));
});

test('audio cuts at exact PCM samples, preserves its source, registers provenance and survives package roundtrip',async t=>{
  if(!(await mediaEditCapabilities()).audio)return t.skip('FFmpeg unavailable');const f=await fixture(t);
  const result=await saveTrimmedMedia(f.store,f.p.id,f.input);assert.equal(result.kind,'voice');assert.equal(result.asset.mime,'audio/wav');assert.equal(result.asset.derivedFrom.filename,f.asset.filename);assert.equal(result.trim.duration,1.25);
  const output=await readFile(join(f.dir,'assets',result.asset.filename));assert.deepEqual(data(output),data(f.bytes).subarray(1.125*16000*2,2.375*16000*2));assert.deepEqual(await readFile(join(f.dir,'assets',f.asset.filename)),f.bytes);
  const saved=await f.store.get('projects',f.p.id);assert.equal(saved.projectEvents.at(-1).type,'asset.media.trimmed');assert.equal(saved.libraryAssets.length,2);assert.deepEqual(saved.sessions,f.sessions);
  const round=await inspectProjectPackage(f.store,await exportProjectPackage(f.store,saved));assert(round.project.libraryAssets.some(a=>a.asset.filename===result.asset.filename));
  await assert.rejects(saveTrimmedMedia(f.store,f.p.id,f.input),e=>e.status===409);
  const other=await createProject(f.store,{title:'另一个作品',premise:'test',characters:[]});await assert.rejects(saveTrimmedMedia(f.store,other.id,{...f.input,revision:0}),/不属于来源项目/);
  const cross=await saveTrimmedMedia(f.store,other.id,{...f.input,revision:0,sourceProjectId:f.p.id});assert.equal(cross.project.libraryAssets[0].kind,'voice');
});

test('invalid media intervals and corrupt source bytes cannot commit a project revision',async t=>{
  if(!(await mediaEditCapabilities()).audio)return t.skip('FFmpeg unavailable');const f=await fixture(t);
  for(const patch of [{start:3,end:2},{start:-1},{end:8},{start:'1'},{name:''}])await assert.rejects(saveTrimmedMedia(f.store,f.p.id,{...f.input,...patch}));
  assert.equal((await f.store.get('projects',f.p.id)).revision,1);
  const controller=new AbortController();controller.abort();await assert.rejects(trimMediaFile({filename:join(f.dir,'assets',f.asset.filename),start:0,end:1,signal:controller.signal}));
  await writeFile(join(f.dir,'assets',f.asset.filename),'corrupt');await assert.rejects(saveTrimmedMedia(f.store,f.p.id,f.input),/处理失败/);assert.equal((await f.store.get('projects',f.p.id)).revision,1);
});

test('video trims between keyframes retain audio and support videos without an audio track',async t=>{
  const caps=await mediaEditCapabilities();if(!caps.video)return t.skip('H.264 unavailable');const {command}=await exportAudioCapabilities(),dir=await mkdtemp(join(tmpdir(),'gal-video-cut-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const encoder=execFileSync(command,['-hide_banner','-encoders'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).includes('libx264')?'libx264':'libopenh264',source=join(dir,'source.mp4');
  execFileSync(command,['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=blue:s=160x90:r=25:d=3','-f','lavfi','-i','sine=frequency=440:duration=3','-c:v',encoder,'-b:v','500k','-g','100','-c:a','aac','-shortest',source],{windowsHide:true,stdio:'ignore'});
  const result=await trimMediaFile({filename:source,start:.72,end:1.96,video:true}),output=join(dir,'cut.mp4');await writeFile(output,result.bytes);const info=await inspectMediaFile(output);
  assert(Math.abs(info.duration-1.24)<.08);assert(info.streams.some(s=>s.codec_type==='video'));assert(info.streams.some(s=>s.codec_type==='audio'));
  const silent=join(dir,'silent.mp4');execFileSync(command,['-hide_banner','-loglevel','error','-y','-i',source,'-map','0:v:0','-an','-c:v','copy',silent],{windowsHide:true,stdio:'ignore'});
  const noAudio=await trimMediaFile({filename:silent,start:.48,end:1.56,video:true});await writeFile(output,noAudio.bytes);assert.equal((await inspectMediaFile(output)).streams.some(s=>s.codec_type==='audio'),false);
});

test('authenticated trim endpoint and media byte seeking enforce bounds and editor permissions',async t=>{
  const f=await fixture(t,{install:false}),app=await createApp({dataDir:f.dir,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));});
  const base='http://127.0.0.1:'+app.server.address().port,boot=await(await fetch(base+'/api/bootstrap')).json(),url=base+f.asset.url;
  for(const [range,start,end]of [['bytes=20-39',20,40],['bytes=-20',f.bytes.length-20,f.bytes.length],['bytes=50-',50,f.bytes.length]]){const response=await fetch(url,{headers:{range}});assert.equal(response.status,206);assert.deepEqual(Buffer.from(await response.arrayBuffer()),f.bytes.subarray(start,end));assert.equal(response.headers.get('accept-ranges'),'bytes');}
  assert.equal((await fetch(url,{headers:{range:'bytes=999999-'}})).status,416);assert.equal((await fetch(base+'/assets/'+'a'.repeat(64)+'.wav')).status,404);assert.equal((await fetch(base+'/media-trim-editor.mjs')).status,404);
  assert(permitted('editor','/api/projects/'+f.p.id+'/media-trim','POST'));assert(permitted('editor','/api/media-edit/capabilities','GET'));assert(!permitted('viewer','/api/projects/'+f.p.id+'/media-trim','POST'));
  const plugin=base+'/api/plugins/media-trim',web=plugin+'/web/media-trim-editor.mjs',capabilities=base+'/api/media-edit/capabilities';
  const headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
  const project=base+'/api/projects/'+f.p.id;
  const post=(action,input)=>fetch(project+'/'+action,{method:'POST',headers,body:JSON.stringify(input)});
  const trim=(input=f.input)=>post('media-trim',input);
  assert.equal((await fetch(web)).status,404);
  assert.equal((await fetch(capabilities)).status,409);
  assert.equal((await trim()).status,409);
  assert.equal((await fetch(plugin,{method:'PUT',headers})).status,200);
  assert.match((await fetch(web)).headers.get('content-type'),/^text\/javascript/);
  assert.equal((await fetch(plugin+'/web/process.mjs')).status,404);
  const caps=await fetch(capabilities);assert.equal(caps.status,200);
  if((await caps.json()).audio){
    const nodeResponse=await post('asset-edit-nodes',{action:'add',revision:f.input.revision,sourceAssetId:f.input.sourceAssetId,capabilityId:'asset.media-trim'});
    assert.equal(nodeResponse.status,200);
    const p=await nodeResponse.json(),nodeId=p.assetEditNodes[0].id;
    const response=await trim({...f.input,revision:p.revision,nodeId});assert.equal(response.status,200);
    const result=await response.json();assert.equal(result.trim.duration,1.25);
    assert.equal(result.project.assetEditNodes[0].resultAssetId,'voice:'+result.asset.filename);
    assert.equal((await post('asset-edit-nodes',{action:'remove',revision:result.project.revision,nodeId})).status,200);
  }
  assert.equal((await fetch(plugin+'/enabled',{method:'PUT',headers,body:JSON.stringify({enabled:false})})).status,200);
  assert.equal((await fetch(web)).status,404);
  assert.equal((await fetch(capabilities)).status,409);
  assert.equal((await trim()).status,409);
  assert.equal((await fetch(plugin+'/enabled',{method:'PUT',headers,body:JSON.stringify({enabled:true})})).status,200);
  assert.equal((await fetch(capabilities)).status,200);
  assert.equal((await fetch(plugin,{method:'DELETE',headers})).status,200);
  assert.equal((await fetch(capabilities)).status,409);
  assert.equal((await trim()).status,409);
});

test('range preview stops at the selected end; invalid cuts disable playback and drafts retain saved selection',async()=>{
  const nodes=new Map(),events=new Map(),media={duration:10,readyState:1,currentTime:0,paused:true,addEventListener:(n,f)=>events.set(n,f),removeEventListener:n=>events.delete(n),pause(){this.paused=true;},play(){this.paused=false;return Promise.resolve();}},host={ownerDocument:{activeElement:null},querySelector(selector){if(!nodes.has(selector))nodes.set(selector,{value:'',disabled:false});return nodes.get(selector);}};
  const state={},editor=mountMediaTrim(host,media,{state});const q=id=>host.querySelector('#refinery-trim-'+id);assert.equal(editor.isDirty(),false);
  q('start').oninput({target:{value:'2'}});q('end').oninput({target:{value:'4'}});assert.equal(editor.isDirty(),true);await q('play').onclick();assert.equal(media.currentTime,2);assert.equal(media.paused,false);
  media.currentTime=4.1;events.get('timeupdate')();assert.equal(media.paused,true);assert.equal(media.currentTime,4);
  editor.markSaved();assert.equal(editor.isDirty(),false);q('end').oninput({target:{value:'1'}});assert.equal(q('play').disabled,true);assert.equal(editor.valid(),false);editor.dispose();assert.equal(events.size,0);
});
