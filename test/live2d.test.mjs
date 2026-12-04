import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {inflateRawSync} from 'node:zlib';
import {exportOriginalProject} from '../server/project-export.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,saveLive2DModel,restoreProject} from '../server/engine.mjs';
import {validatePsd,persistPsd,validateRig} from '../server/live2d.mjs';
import {seeThroughWorkflow,SEETHROUGH_NODES} from '../server/seethrough-workflow.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {hash} from '../server/util.mjs';
function psd(){const b=Buffer.alloc(56);b.write('8BPS');b.writeUInt16BE(1,4);b.writeUInt16BE(4,12);b.writeUInt32BE(2,14);b.writeUInt32BE(2,18);b.writeUInt16BE(8,22);b.writeUInt16BE(3,24);b.fill(255,40);return b;}
const rig=asset=>({format:'anime25d-settings',version:2,modelId:asset.fingerprint,modelName:'test.psd',params:{angleX:.4,fhAmp:.8},auto:{idle:true,mouse:false},layers:[{id:'face',visible:true,opacity:.8,depth:.5}],anchors:{face:{dx:1,dy:0}},background:'checker',preset:null});
async function workspace(t){const root=await mkdtemp(join(tmpdir(),'gal-live2d-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();return store;}
async function listen(t,server){await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));return 'http://127.0.0.1:'+server.address().port;}
test('PSD upload rejects malformed headers and rig binds to source, validates edits, strips unrelated values',()=>{
 const data=psd(),source=validatePsd(data);assert.equal(source.width,2);assert.notEqual(source.fingerprint,validatePsd(Buffer.concat([data,Buffer.from([1])])).fingerprint);
 for(const mutate of [b=>b.write('html'),b=>b.writeUInt16BE(2,4),b=>b.writeUInt32BE(100000,14),b=>b.writeUInt16BE(16,22),b=>b.writeUInt32BE(99999,26)]){const b=Buffer.from(data);mutate(b);assert.throws(()=>validatePsd(b));}
 const valid=rig(source);assert.deepEqual(validateRig({...valid,apiKey:'never-save',auto:{...valid.auto,cam:true}},source).auto,valid.auto);
 for(const changed of [{modelId:'foreign'},{params:{angleX:1.01}},{layers:[...valid.layers,...valid.layers]},{anchors:{face:{dx:Infinity}}}])assert.throws(()=>validateRig({...valid,...changed},source));
});
test('saved PSD and rig are durable, revision-safe and portable with their previous edit history',async t=>{
 const source=await workspace(t),target=await workspace(t),app=await createApp({dataDir:source.root,seedExample:false});t.after(()=>app.queue.stop());await app.queue.plugins.change('live2d-studio',true);const base=await listen(t,app.server),boot=await(await fetch(base+'/api/bootstrap')).json(),p=await createProject(source,{title:'动态角色',premise:'test',characters:[{id:'hero',name:'角色'}]}),route=base+'/api/projects/'+p.id;
 assert.equal(boot.capabilities.live2d,true);
 const request=(url,body,token=true)=>fetch(url,{method:'POST',headers:token?{'X-Studio-Token':boot.token}:{},body:Buffer.isBuffer(body)?body:JSON.stringify(body)});
 assert.equal((await request(route+'/live2d-upload',psd(),false)).status,403);
 const upload=await request(route+'/live2d-upload',psd());assert.equal(upload.status,201);const asset=await upload.json();assert.deepEqual(Buffer.from(await(await fetch(base+asset.url)).arrayBuffer()),psd());
 const saved=await request(route+'/live2d-save',{revision:p.revision,filename:asset.filename,name:'立绘',characterId:'hero',rig:rig(asset)});assert.equal(saved.status,200);const result=await saved.json();assert.equal(result.project.live2dModels[0].rig.params.angleX,.4);
 assert.equal((await request(route+'/live2d-save',{revision:p.revision,id:result.modelId,name:'stale',rig:rig(asset)})).status,409);
 const second=await request(route+'/live2d-save',{revision:result.project.revision,id:result.modelId,name:'已调整',characterId:'hero',rig:{...rig(asset),params:{angleX:-.6,fhAmp:.8}}});assert.equal(second.status,200);
 const deleted=await fetch(route,{method:'PUT',headers:{'X-Studio-Token':boot.token},body:JSON.stringify({revision:result.project.revision+1,characters:[]})});assert.equal(deleted.status,400);assert.match((await deleted.json()).error,/Live2D/);
 const raw=await source.get('projects',p.id);assert.equal(raw.live2dEvents.length,2);assert.equal(raw.live2dEvents[1].data.previous.rig.params.angleX,.4);
 const packed=await exportProjectPackage(source,raw),prepared=await inspectProjectPackage(target,packed);await installPackageResources(target,prepared);const restored=await restoreProject(target,prepared.project,{extras:prepared.extras});assert.equal(restored.live2dModels[0].rig.params.angleX,-.6);assert.equal(restored.live2dEvents.length,2);assert.deepEqual(await readFile(join(target.root,'assets',asset.filename)),psd());
 const zip=await exportOriginalProject(source,raw,raw.sessions[0].id),entries=new Map();let offset=0;while(zip.readUInt32LE(offset)===0x04034b50){const size=zip.readUInt32LE(offset+18),nameSize=zip.readUInt16LE(offset+26),extra=zip.readUInt16LE(offset+28),name=zip.toString('utf8',offset+30,offset+30+nameSize),start=offset+30+nameSize+extra;entries.set(name,inflateRawSync(zip.subarray(start,start+size)));offset=start+size;}assert.deepEqual(entries.get('assets/'+asset.filename),psd());assert.equal(JSON.parse(entries.get('config/live2d.json')).models[0].rig.params.angleX,-.6);
 const vendor=await fetch(base+'/vendor/anime25/index.html?studio=1');assert.equal(vendor.status,200);assert.match(vendor.headers.get('content-security-policy'),/frame-ancestors 'self'/);
});
test('See-through graph has deterministic seed and task-scoped PSD, rejects invalid controls',()=>{
 const w=seeThroughWorkflow({reference:'source.png',seed:9});assert.equal(w.graph['4'].inputs.seed,9);assert.equal(w.graph['5'].inputs.seed,9);assert.equal(w.graph['7'].class_type,'GalgameSaveLayeredPSD');assert.equal(w.graph['2'].inputs.auto_download,false);
 for(const values of [{seed:-1},{resolution:513},{steps:0},{autoDownload:'true'}])assert.throws(()=>seeThroughWorkflow({reference:'x',...values}));
});
test('See-through queue accepts only this prompt save-node PSD, recovers download failure without regeneration and never registers it as a portrait',async t=>{
 const store=await workspace(t);let p=await createProject(store,{title:'拆层',premise:'test'});const png=Buffer.from('89504e470d0a1a0a','hex'),filename=hash(png)+'.png';await writeFile(join(store.root,'assets',filename),png);
 let submits=0,failDownload=true,missing=false,foreignOnly=false,graph;
 const remote=createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');if(req.url==='/object_info')res.end(JSON.stringify(missing?{}:Object.fromEntries(SEETHROUGH_NODES.map(n=>[n,{}]))));else if(req.url==='/upload/image'){for await(const c of req){}res.end('{"name":"source.png"}');}else if(req.url==='/prompt'){let b='';for await(const c of req)b+=c;graph=JSON.parse(b).prompt;submits++;res.end('{"prompt_id":"the-prompt"}');}else if(req.url==='/history/the-prompt')res.end(JSON.stringify({'the-prompt':{status:{completed:true},outputs:foreignOnly?{'8':{galgame_psd:[{filename:'foreign.psd'}]}}:{'7':{galgame_psd:[{filename:'the_result.psd',type:'output'}]},'8':{images:[{filename:'preview.png'}]}}}}));else if(req.url.startsWith('/view?')){if(failDownload){res.writeHead(503);res.end('{}');}else{assert.equal(new URL(req.url,'http://x').searchParams.get('filename'),'the_result.psd');res.end(psd());}}else{res.writeHead(404);res.end('{}');}});
 const baseUrl=await listen(t,remote),queue=new MediaQueue(store,()=>({comfy:{baseUrl,concurrency:1,pollMs:1}}));t.after(()=>queue.stop());const input={revision:p.revision,filename,name:'自动角色'};
 missing=true;await assert.rejects(queue.enqueueSeeThrough(p.id,input),/请安装/);assert.equal(submits,0);missing=false;
 const wait=async j=>{for(let i=0;i<200;i++){if(['ready','failed'].includes(j.status))return;await delay(10);}throw Error('timeout');};
 // 落库是异步的：内存对象先 ready，磁盘上的 modelId 可能还在写。
 const persistedJob=async id=>{for(let i=0;i<200;i++){const rec=await store.get('jobs',id);if(rec.modelId!==undefined)return rec;await delay(10);}return store.get('jobs',id);};
 const j=await queue.enqueueSeeThrough(p.id,input);await wait(j);assert.equal(j.status,'failed');assert.equal((await store.get('projects',p.id)).live2dModels,undefined);
 failDownload=false;await queue.retry(j.id);await wait(j);assert.equal(j.status,'ready',j.error);assert.equal(submits,1);assert.equal(graph['1'].inputs.image,'source.png');p=await store.get('projects',p.id);assert.equal(p.live2dModels.length,1);assert.equal(p.live2dModels[0].provenance.promptId,'the-prompt');assert.equal(p.live2dModels[0].rig,null);assert.equal((await persistedJob(j.id)).modelId,p.live2dModels[0].id);
 await queue.attach(j);assert.equal((await store.get('projects',p.id)).live2dModels.length,1);assert.equal((await store.get('projects',p.id)).live2dEvents.length,1);assert.equal((await assetLibrary(store)).items.some(a=>a.asset.filename.endsWith('.psd')),false);
 foreignOnly=true;p=await store.get('projects',p.id);const bad=await queue.enqueueSeeThrough(p.id,{...input,revision:p.revision});await wait(bad);assert.equal(bad.status,'failed');assert.match(bad.error,/PSD/);assert.equal((await store.get('projects',p.id)).live2dModels.length,1);
});

test('Live2D source picker stays within the current project portrait assets and deduplicates files',async()=>{
 const {live2DSources}=await import('../extensions/live2d-studio/live2d.mjs'),asset=(name,mime='image/png')=>({filename:name,mime});
 const p={id:'current',characters:[{name:'澪',portrait:asset('same.png'),portraitVariants:[{label:'微笑',asset:asset('smile.png')}]}],libraryAssets:[{kind:'portrait',name:'樱',asset:asset('library.png')},{kind:'portrait',name:'澪的新名字',asset:asset('same.png')},{kind:'background',name:'背景',asset:asset('background.png')},{kind:'portrait',asset:asset('layers.psd','image/vnd.adobe.photoshop')}]};
 const list=live2DSources(p);assert.deepEqual(list.map(i=>i.asset.filename),['same.png','smile.png','library.png']);assert.equal(list[0].label,'澪的新名字');
});

test('dynamic portrait binding matches the exact image, transfers ownership and can be explicitly removed',async()=>{
 const {dynamicModelForActor}=await import('../web/staging.mjs');
 const asset={filename:'a'.repeat(64)+'.png',mime:'image/png',url:'/assets/'+'a'.repeat(64)+'.png'};
 const p={characters:[{id:'hero',portrait:asset}],libraryAssets:[]},source={...validatePsd(psd()),filename:'b'.repeat(64)+'.psd',mime:'image/vnd.adobe.photoshop'};
 const first=saveLive2DModel(p,{name:'First',characterId:'hero'},source);
 assert.equal(first.staticAsset.filename,asset.filename);assert.equal(dynamicModelForActor(p.live2dModels,{asset,characterId:'hero'}).id,first.id);
 assert.equal(dynamicModelForActor(p.live2dModels,{asset:{filename:'different.png'},characterId:'hero'}),null);
 assert.equal(dynamicModelForActor(p.live2dModels,{asset,characterId:'other'}),null);
 const second=saveLive2DModel(p,{name:'Second',staticFilename:asset.filename},source);
 assert.equal(p.live2dModels.find(m=>m.id===first.id).staticAsset,null);assert.equal(dynamicModelForActor(p.live2dModels,{asset}).id,second.id);
 assert.ok(p.live2dEvents.some(e=>e.type==='live2d.model.unlinked'));
 saveLive2DModel(p,{id:second.id,name:'Second',staticFilename:''},source);assert.equal(dynamicModelForActor(p.live2dModels,{asset}),null);
 assert.throws(()=>saveLive2DModel(p,{name:'bad',staticFilename:'foreign.png'},source),/静态立绘/);
 assert.equal(dynamicModelForActor([{...first,staticAsset:undefined}],{asset}),null);
 const legacy={id:'old',runtime:'anime25d',provenance:{sourceImage:asset}};assert.equal(dynamicModelForActor([legacy],{asset}).id,'old');
});

test('standalone dynamic player embeds scripts and styles, disables external parsing and retains licenses',async()=>{
 const {live2DPlayerDocument}=await import('../server/live2d-player.mjs');const doc=await live2DPlayerDocument();
 assert.match(doc,/data-player="1" data-offline="1"/);assert.doesNotMatch(doc,/<script src=/);assert.doesNotMatch(doc,/<link rel="stylesheet"/);assert.match(doc,/Third-party licenses/);assert.match(doc,/Permission is hereby granted/);
});
