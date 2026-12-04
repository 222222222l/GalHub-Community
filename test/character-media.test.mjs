import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {hash} from '../server/util.mjs';
import {Store} from '../server/store.mjs';
import {createProject,configureCharacterMedia,attachCharacterPortrait,addManualTurn,updateProject,restructureShots,editTurn,appendEvent,restoreFullVariantStageAssets} from '../server/engine.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {BUILTIN_WORKFLOWS} from '../server/builtin-workflows.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {encodeRgbaPng,decodeRgbaPng} from '../server/png-alpha.mjs';
import {checkedPortraitAlpha,expressionPixels,expressionReference} from '../server/character-media.mjs';
import {FIXED} from '../server/fixed-media.mjs';
import {resolveStage} from '../web/staging.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';

const png=(w,h,color=[30,60,90,255])=>encodeRgbaPng({width:w,height:h,pixels:Buffer.from(Array.from({length:w*h},()=>color).flat())});
const pic={filename:hash(png(768,1024))+'.png',mime:'image/png'};
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),'gal-character-media-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();let p=await createProject(store,{title:'契约',premise:'测试',characters:[{id:'lead',name:'主角'}]});await writeFile(join(dir,'assets',pic.filename),png(768,1024));let raw=await store.get('projects',p.id);attachCharacterPortrait(raw,'lead',pic);await store.put('projects',raw);return {store,p,dir};}

test('character contract persists across edits and package roundtrip, denies unrelated references',async t=>{
 const {store,p}=await fixture(t),profile={language:'ja',caption:'明るく可愛い成人女性',seed:77,workflowId:'builtin-irodori-anime-voice',reference:null};
 let r=await configureCharacterMedia(store,p.id,{revision:0,characterId:'lead',framing:'bust',faceRect:{x:240,y:80,width:256,height:256},voiceProfile:profile,designAsset:pic.filename},(await assetLibrary(store)).items);
 r=await updateProject(store,p.id,{revision:r.revision,characters:[{id:'lead',name:'新名'}]});assert.deepEqual(r.characters[0].mediaProfile.voice,profile);assert.equal(r.characters[0].designPortrait.filename,pic.filename);
 const packed=await exportProjectPackage(store,await store.get('projects',p.id)),loaded=await inspectProjectPackage(store,packed);assert.deepEqual(loaded.project.characters[0].mediaProfile.voice,profile);
 await assert.rejects(configureCharacterMedia(store,p.id,{revision:r.revision,characterId:'lead',voiceProfile:{...profile,reference:{filename:'f'.repeat(64)+'.wav',mime:'audio/wav'}}},(await assetLibrary(store)).items),/不属于/);
});

test('face editing retains a shared base and exports only base plus small patch',async t=>{
 const {store,p,dir}=await fixture(t),rect={x:240,y:80,width:256,height:256},base=png(768,1024),edited=png(1024,1024,[180,80,60,255]);
 assert.equal(decodeRgbaPng(expressionReference(base,rect)).width,256);
 const bytes=expressionPixels(edited,base,rect),pixels=decodeRgbaPng(bytes);assert.equal(pixels.width,256);assert.equal(pixels.pixels[3],0);assert.equal(pixels.pixels[(128*256+128)*4],180);
 const patchAsset={filename:hash(bytes)+'.png',mime:'image/png'};await writeFile(join(dir,'assets',patchAsset.filename),bytes);let raw=await store.get('projects',p.id);attachCharacterPortrait(raw,'lead',pic,{id:'base-copy',label:'旧抠图'});attachCharacterPortrait(raw,'lead',patchAsset,{id:'smile',label:'微笑',patch:{base:pic,canvas:{width:768,height:1024},rect}});await store.put('projects',raw);
 const r=await addManualTurn(store,p.id,{revision:0,sessionId:p.sessions[0].id,scene:{title:'对白',location:'房间',lines:[{speaker:'lead',text:'你好'}],cast:[{characterId:'lead',variantId:'smile'}],choices:[],continuation:true,stateDelta:{},media:{}}});
 const s=resolveStage(r.sessions[0].frames,0,0,undefined,r.characters);assert.equal(s.actors[0].asset.filename,pic.filename);assert.equal(s.actors[0].expressionPatch.asset.filename,patchAsset.filename);
 const pinned=resolveStage([{scene:{lines:[]},composition:{actors:[{characterId:'lead',variantId:'smile',asset:pic}]}}],0,0,undefined,r.characters);assert.equal(pinned.actors[0].expressionPatch.asset.filename,patchAsset.filename);
 raw=await store.get('projects',p.id);const html=await exportHtml(store,raw,p.sessions[0].id),data=JSON.parse(html.match(/id="story-data">(.*?)<\/script>/s)[1]);assert.deepEqual(Object.keys(data.assets).sort(),[pic.filename,patchAsset.filename].sort());assert.match(html,/expressionPatch/);
 const loaded=await inspectProjectPackage(store,await exportProjectPackage(store,raw));assert.deepEqual(loaded.project.characters[0].portraitVariants.find(v=>v.id==='smile').patch.rect,rect);
 const empty=await editTurn(store,p.id,{revision:r.revision,sessionId:p.sessions[0].id,turnId:r.sessions[0].frames[0].id,patch:{cast:[]}});
 const second=await addManualTurn(store,p.id,{revision:empty.revision,sessionId:p.sessions[0].id,scene:{title:'换表情',location:'房间',lines:[{speaker:'lead',text:'笑了'}],cast:[{characterId:'lead',variantId:'smile'}],choices:[],continuation:true,stateDelta:{},media:{}}});
 await restructureShots(store,p.id,{revision:second.revision,sessionId:p.sessions[0].id,operation:'merge',turnId:r.sessions[0].frames[0].id,lineIndex:0});
 raw=await store.get('projects',p.id);await inspectProjectPackage(store,await exportProjectPackage(store,raw));const merged=JSON.parse((await exportHtml(store,raw,p.sessions[0].id)).match(/id="story-data">(.*?)<\/script>/s)[1]);assert.ok(merged.assets[patchAsset.filename]);
});

test('voice generation inherits character identity and stale voice jobs cannot overwrite a changed profile',async t=>{
 const {store,p}=await fixture(t),workflow=BUILTIN_WORKFLOWS.find(w=>w.kind==='voice');await store.put('workflows',workflow);
 let r=await addManualTurn(store,p.id,{revision:0,sessionId:p.sessions[0].id,scene:{title:'对白',location:'房间',lines:[{speaker:'lead',text:'你好'}],choices:[],continuation:true,stateDelta:{},media:{}}});
 const profile={language:'ja',caption:'可愛い明るい成人女性',seed:79,workflowId:workflow.id,reference:null};r=await configureCharacterMedia(store,p.id,{revision:r.revision,characterId:'lead',voiceProfile:profile},[]);
 const queue=new MediaQueue(store,()=>({comfy:{baseUrl:'http://127.0.0.1:1',references:{voice:'legacy-global.wav'}},promptEnhancer:{enabled:false}}));queue.stopped=true;t.after(()=>queue.stop());
 const job=await queue.enqueue(p.id,p.sessions[0].id,r.sessions[0].frames[0].id,'voice',workflow.id,{lineIndex:0,prompt:'こんにちは',caption:'wrong mature voice',emotion:'happy'});
 assert.match(job.params.caption,/可愛い/);assert.doesNotMatch(job.params.caption,/wrong/);assert.equal(job.params.seed,79);assert.equal(job.params.reference,'');
 await configureCharacterMedia(store,p.id,{revision:r.revision,characterId:'lead',voiceProfile:{...profile,caption:'new voice'}},[]);job.asset={filename:'c'.repeat(64)+'.wav',mime:'audio/wav'};await queue.attach(job);assert.equal(job.attachment,'stale');
 const fresh=await queue.enqueue(p.id,p.sessions[0].id,r.sessions[0].frames[0].id,'voice',workflow.id,{lineIndex:0,prompt:'こんにちは'});fresh.asset=job.asset;await queue.attach(fresh);assert.equal(fresh.attachment,'line');
 const current=await store.get('projects',p.id);const changed=await configureCharacterMedia(store,p.id,{revision:current.revision,characterId:'lead',voiceProfile:{...profile,caption:'third voice'}},[]);assert.equal(changed.sessions[0].frames[0].voices[0],undefined);
});

test('portrait edits inherit native reference dimensions; expression jobs upload only the selected face',async t=>{
 const {store,p}=await fixture(t),workflow=BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-qwen-image21-edit');await store.put('workflows',workflow);
 const server=createServer(async(req,res)=>{for await(const chunk of req){}res.setHeader('Content-Type','application/json');res.end(JSON.stringify({name:'face.png',subfolder:'',type:'input'}));});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const queue=new MediaQueue(store,()=>({comfy:{baseUrl:'http://127.0.0.1:'+server.address().port},promptEnhancer:{enabled:false}}));queue.stopped=true;t.after(()=>queue.stop());
 await store.transaction(p.id,undefined,p=>{p.characters[0].mediaProfile={voice:{language:'ja'}};});
 const old=await queue.enqueue(p.id,null,null,'portrait',workflow.id,{characterId:'lead',variant:{id:'legacy',label:'旧差分'},reference:pic.filename,prompt:'smile',removeBackground:false});
 assert.equal(old.canvas.width,768);assert.equal(old.canvas.height,1024);assert.equal(Object.values(old.workflow.graph).find(n=>n.class_type==='TextEncodeQwenImage21').inputs.resolution,0);
 assert.equal(old.expressionPatch,undefined);assert.equal(old.referenceSize.width,768);
 const current=await store.get('projects',p.id),rect={x:240,y:80,width:256,height:256};await configureCharacterMedia(store,p.id,{revision:current.revision,characterId:'lead',framing:'bust',faceRect:rect},[]);
 const face=await queue.enqueue(p.id,null,null,'portrait',workflow.id,{characterId:'lead',variant:{id:'smile',label:'微笑'},prompt:'smile',references:[pic.filename]});
 assert.deepEqual(face.expressionPatch.rect,rect);assert.equal(face.canvas.width,1024);assert.equal(face.canvas.height,1024);assert.equal(face.canvasSource,'face-region');assert.equal(face.enhancePrompt,false);assert.equal(face.workflow.portraitMatting,undefined);assert.match(face.params.prompt,/facial expression ONLY/);
});

test('clothing variants use the entire transparent design instead of an existing face crop',async t=>{
 const {store,p,dir}=await fixture(t);
 const pixels=Buffer.alloc(128*192*4,255);for(let y=0;y<192;y++)for(let x=0;x<24;x++)pixels[(y*128+x)*4+3]=0;
 const bytes=encodeRgbaPng({width:128,height:192,pixels}),design={filename:hash(bytes)+'.png',mime:'image/png'};
 await writeFile(join(dir,'assets',design.filename),bytes);
 await store.transaction(p.id,undefined,raw=>{
   const c=raw.characters[0];c.designPortrait=design;
   c.mediaProfile={framing:'waist',faceBase:pic.filename,faceRect:{x:240,y:80,width:256,height:256}};
 });
 const queue=new MediaQueue(store,()=>({comfy:{baseUrl:'http://127.0.0.1:1'}}));queue.stopped=true;t.after(()=>queue.stop());
 const input={characterId:'lead',variant:{id:'slime_corroded',label:'粘液腐蚀'},prompt:'coat and hems stained by slime',portraitPurpose:'expression'};
 const job=await queue.enqueue(p.id,null,null,'portrait',FIXED.portrait,input);
 assert.equal(job.portraitPurpose,'full-variant');assert.equal(job.expressionPatch,undefined);
 assert.deepEqual(job.params.references,[design.filename]);assert.deepEqual(job.canvas,{width:128,height:192});
 assert.match(job.params.prompt,/complete head-to-toe/);
 assert.doesNotMatch(job.params.prompt,/facial expression ONLY/);
 await assert.rejects(queue.enqueue(p.id,null,null,'portrait',FIXED.portrait,{...input,reference:pic.filename}),/全身/);
 assert.throws(()=>checkedPortraitAlpha(png(128,192)),/透明 PNG/);
 job.asset={...design,alpha:checkedPortraitAlpha(bytes)};
 await queue.attach(job);
 const c=(await store.get('projects',p.id)).characters[0];
 assert.equal(c.portrait.filename,pic.filename);assert.equal(c.designPortrait.filename,design.filename);
 assert.equal(c.portraitVariants[0].asset.portraitPurpose,'full-variant');assert(!c.portraitVariants[0].patch);
 const stage=c.portraitVariants[0].stageAsset;
 assert.equal(stage.alpha.width,84);assert.equal(stage.alpha.height,105);assert(stage.alpha.transparentPixels>0);
 const raw=await store.get('projects',p.id);
 const exported=await inspectProjectPackage(store,await exportProjectPackage(store,raw));
 assert.equal(exported.project.characters[0].portraitVariants[0].stageAsset.filename,stage.filename);

 // Simulate the older workspace with a valid historic crop and a body-only variant.
 await store.transaction(p.id,undefined,project=>{
  delete project.characters[0].portraitVariants[0].stageAsset;
  appendEvent({events:project.characterEvents},'character.media.configured',{characterId:'lead',previous:{stageCrop:{source:design,
    outputFilename:pic.filename,sourceSize:{width:128,height:192},rect:{x:16,y:0,width:96,height:112}}}});
 });
 await restoreFullVariantStageAssets(store,await store.get('projects',p.id));
 const restored=await store.get('projects',p.id);
 const migrated=restored.characters[0].portraitVariants[0].stageAsset;
 assert.equal(migrated.alpha.width,96);assert.equal(migrated.alpha.height,112);
 const sessionId=restored.sessions[0].id;
 await addManualTurn(store,p.id,{revision:restored.revision,sessionId,scene:{title:'半身演出',location:'站台',lines:[{speaker:'lead',text:'你好'}],
   cast:[{characterId:'lead',variantId:'slime_corroded'}],choices:[],continuation:true,stateDelta:{}}});
 const html=await exportHtml(store,await store.get('projects',p.id),sessionId,{options:{gallery:false}});
 const payload=JSON.parse(html.match(/id="story-data">(.*?)<\/script>/s)[1]);
 assert(payload.assets[migrated.filename]);
 assert.equal(payload.characters[0].portraitVariants[0].stageAsset.filename,migrated.filename);
});
