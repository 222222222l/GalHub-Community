import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {portraitSourceSize,validatePortraitCrop,portraitCropWorkflow,cropHost,PORTRAIT_CROP_PROCESSOR} from '../server/portrait-crop.mjs';
import {encodeRgbaPng,decodeRgbaPng,cropRgba} from '../server/png-alpha.mjs';
import {Store} from '../server/store.mjs';
import {createProject,attachCroppedPortrait,attachCharacterPortrait,projectState} from '../server/engine.mjs';
import {projectDependencies} from '../server/project-package.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {hash} from '../server/util.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createPlugins} from '../server/plugins.mjs';
import {run as crop} from '../resources/plugins/native-portrait-crop/crop.mjs';
const nativePortraitCrop=(bytes,rect,options={})=>crop(bytes,rect,options,cropHost);
async function installedPlugins(store){
  const plugins=await createPlugins(store);
  await plugins.change('native-portrait-crop',true);
  return plugins;
}
const fixture=()=>{const pixels=Buffer.alloc(64*80*4);for(let y=0;y<80;y++)for(let x=0;x<64;x++)pixels.set([x,y,77,x<8?0:x%5===0?128:255],(y*64+x)*4);return {width:64,height:80,pixels};};
const rect={x:4,y:8,width:40,height:48};

test('source crop preserves native dimensions and forbids out-of-bounds/oversized regions',()=>{
  assert.deepEqual(portraitSourceSize(encodeRgbaPng(fixture())),{width:64,height:80});
  const jpeg=Buffer.from('ffd8ffc00011080f00100003012200021101031101ffd9','hex');
  assert.deepEqual(portraitSourceSize(jpeg),{width:4096,height:3840});
  assert.throws(()=>validatePortraitCrop({...rect,x:60},{width:64,height:80}),/超出/);
  assert.throws(()=>validatePortraitCrop({x:0,y:0,width:8192,height:8192},{width:8192,height:8192}),/万像素/);
  const w=portraitCropWorkflow(rect);assert.equal(w.processor,PORTRAIT_CROP_PROCESSOR);assert.deepEqual(w.rect,rect);assert.deepEqual(w.graph,{});
});

test('crop result invalidates face coordinates, preserves voice and guards source/stage races',()=>{
  const asset=filename=>({filename,mime:'image/png',url:'/assets/'+filename}),source=asset('a'.repeat(64)+'.png'),old=asset('b'.repeat(64)+'.png'),out=asset('c'.repeat(64)+'.png');
  const p={characters:[{id:'lead',name:'Lead',designPortrait:source,portrait:old,mediaProfile:{voice:{seed:42},faceRect:rect,faceBase:old.filename}}]};
  const crop={source,sourceSize:{width:64,height:80},rect,previousStage:old.filename,framing:'waist',removeBackground:true};
  assert.equal(attachCroppedPortrait(p,'lead',crop,out),'applied');assert.equal(p.characters[0].mediaProfile.faceRect,undefined);assert.equal(p.characters[0].mediaProfile.voice.seed,42);
  assert.ok(projectDependencies(p).assets.has(source.filename));
  const later=asset('d'.repeat(64)+'.png');attachCharacterPortrait(p,'lead',later);assert.equal(p.characters[0].mediaProfile.stageCrop,undefined);
  assert.equal(attachCroppedPortrait(p,'lead',crop,out),'stale');assert.equal(p.characters[0].portrait.filename,later.filename);
});

test('shared native crop retains exact RGBA and never requests ComfyUI, even with a busy remote slot',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-native-crop-')),store=new Store(dir);await store.init();
 const raw=encodeRgbaPng(fixture()),filename=hash(raw)+'.png',source={filename,mime:'image/png',url:'/assets/'+filename};await writeFile(join(dir,'assets',filename),raw);
 let requests=0;const remote=createServer((req,res)=>{requests++;res.writeHead(500).end();});await new Promise(r=>remote.listen(0,'127.0.0.1',r));
 const queue=new MediaQueue(store,()=>({comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,concurrency:1}}),{plugins:await installedPlugins(store),enhance:()=>{throw Error('must not enhance');}});
 t.after(async()=>{queue.stop();await Promise.allSettled([...queue.runs.values()]);await new Promise(r=>remote.close(r));await rm(dir,{recursive:true,force:true});});
 const p=await createProject(store,{title:'crop',premise:'test',characters:[{id:'lead',name:'Lead'}]});p.characters[0].designPortrait=source;await store.put('projects',p);
 await assert.rejects(queue.enqueuePortraitCrop(p.id,{revision:p.revision,characterId:'lead',sourceFilename:'e'.repeat(64)+'.png',rect}),/当前角色/);
 await assert.rejects(queue.enqueue(p.id,null,null,'portrait','anything',{characterId:'lead',portraitPurpose:'stage',prompt:'bust'}),/原图裁切/);
 queue.active=1;const j=await queue.enqueuePortraitCrop(p.id,{revision:p.revision,characterId:'lead',sourceFilename:filename,rect});
 for(let i=0;i<100&&!['ready','failed'].includes(j.status);i++)await delay(10);await queue.runs.get(j.id);
 assert.equal(j.status,'ready',j.error);assert.equal(j.attachment,'applied');assert.equal(j.backend,'local');assert.equal(j.processor,PORTRAIT_CROP_PROCESSOR);assert.equal(j.promptId,null);assert.equal(requests,0);assert.equal(j.crop.pixelExact,true);assert.equal(j.crop.matting,null);
 const result=decodeRgbaPng(await readFile(join(dir,'assets',j.asset.filename)));assert.deepEqual(result,cropRgba(fixture(),rect));assert(j.asset.alpha.transparentPixels>0);assert(j.asset.alpha.softPixels>0);
 assert.equal((await store.get('projects',p.id)).characters[0].mediaProfile.stageCrop.processor,PORTRAIT_CROP_PROCESSOR);
});

test('native crop runs without any ComfyUI configuration and refuses implicit background synthesis',async()=>{
 const bytes=encodeRgbaPng(fixture()),result=await nativePortraitCrop(bytes,rect,{removeBackground:true});assert.deepEqual(decodeRgbaPng(result.bytes),cropRgba(fixture(),rect));
 const opaque=fixture();for(let i=3;i<opaque.pixels.length;i+=4)opaque.pixels[i]=255;
 await assert.rejects(nativePortraitCrop(encodeRgbaPng(opaque),rect,{removeBackground:true}),/二次抠图/);
 const preserved=decodeRgbaPng((await nativePortraitCrop(encodeRgbaPng(opaque),rect)).bytes);assert.deepEqual(preserved,cropRgba(opaque,rect));
});

test('old RGB-only crop retries run locally and retain the original remote receipt as history',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-old-native-crop-')),store=new Store(dir);await store.init();const raw=encodeRgbaPng(fixture()),filename=hash(raw)+'.png',source={filename,mime:'image/png'};await writeFile(join(dir,'assets',filename),raw);
 const p=await createProject(store,{title:'legacy crop',premise:'test',characters:[{id:'lead',name:'Lead'}]});p.characters[0].designPortrait=source;await store.put('projects',p);
 const q=new MediaQueue(store,()=>{throw Error('Local crop must not inspect a remote connection');},{plugins:await installedPlugins(store)});q.pump=()=>{};t.after(async()=>{q.stop();await rm(dir,{recursive:true,force:true});});
 const old={id:'old-crop',projectId:p.id,characterId:'lead',target:'portrait-crop',kind:'portrait',sourceAsset:source,crop:{source,sourceSize:{width:64,height:80},rect,previousStage:null,framing:'waist',removeBackground:false},workflow:{id:'portrait-source-crop',graph:{crop:{class_type:'ImageCrop',inputs:{}}}},workflowId:'portrait-source-crop',workflowHash:'old-graph',promptId:'old-remote-receipt',baseUrl:'http://127.0.0.1:1',status:'interrupted',attempts:1};q.jobs.set(old.id,old);
 await q.retry(old.id);await q.run(old);assert.equal(old.status,'ready');assert.equal(old.backend,'local');assert.equal(old.promptId,null);assert.equal(old.previousCropProcessor.promptId,'old-remote-receipt');assert.deepEqual(decodeRgbaPng(await readFile(join(dir,'assets',old.asset.filename))),cropRgba(fixture(),rect));
});

test('Windows JPEG decoding stays local and exports an opaque RGBA PNG crop',{skip:process.platform!=='win32'},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-local-jpeg-'));t.after(()=>rm(dir,{recursive:true,force:true}));const input=join(dir,'input.png'),jpeg=join(dir,'source.jpg'),script=join(dir,'fixture.ps1');
 await writeFile(input,encodeRgbaPng(fixture()));await writeFile(script,'param($Source,$Destination)\nAdd-Type -AssemblyName System.Drawing\n$image=[System.Drawing.Image]::FromFile($Source)\ntry {$image.Save($Destination,[System.Drawing.Imaging.ImageFormat]::Jpeg)} finally {$image.Dispose()}\n');
 await promisify(execFile)('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-File',script,input,jpeg],{windowsHide:true});
 const result=await nativePortraitCrop(await readFile(jpeg),rect);assert.equal(result.alpha.width,rect.width);assert.equal(result.alpha.height,rect.height);assert.equal(result.alpha.foregroundPixels,rect.width*rect.height);assert.equal(result.alpha.transparentPixels,0);
});

test('opt-in crop replacement updates exact live stage uses and preserves unrelated assets, layout and archives',()=>{
 const asset=f=>({filename:f.repeat(64)+'.png',mime:'image/png'}),old=asset('a'),out=asset('b'),source=asset('c'),other=asset('d');
 const frame={id:'shot',scene:{},assets:{},composition:{background:other,bgmVolume:.3,actors:[{id:'a',characterId:'lead',asset:old,x:24,scale:.9,variantId:'old',expressionPatch:{base:old}},{id:'b',characterId:'lead',asset:other,x:75}]}},session={id:'live',events:[{type:'branch.snapshot',data:{frames:[frame],state:{}}}]};
 const p={characters:[{id:'lead',name:'Lead',portrait:old,designPortrait:source}],sessions:[session,{...structuredClone(session),id:'archive',archivedAt:'now'}]};
 attachCroppedPortrait(p,'lead',{source,sourceSize:{width:64,height:80},rect,previousStage:old.filename,framing:'waist',removeBackground:true,replaceStageUses:true},out);
 const comp=projectState(session).frames[0].composition;assert.equal(comp.actors[0].asset.filename,out.filename);assert.equal(comp.actors[0].x,24);assert.equal(comp.actors[0].scale,.9);assert.equal(comp.actors[0].expressionPatch,undefined);assert.deepEqual(comp.background,other);assert.equal(comp.bgmVolume,.3);assert.deepEqual(comp.actors[1].asset,other);assert.equal(projectState(p.sessions[1]).frames[0].composition.actors[0].asset.filename,old.filename);
});
