import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp,fetch} from './helpers/auth.mjs';
import {addManualTurn,adoptImageCandidate,appendEvent,attachCharacterPortrait,createProject,projectState,saveEditedImage,viewProject} from '../server/engine.mjs';
import {exportHtml} from '../server/export.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {playbackStory} from '../server/playback.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {hash} from '../server/util.mjs';
import {resolveStage} from '../web/staging.mjs';

const png=value=>encodeRgbaPng({width:2,height:2,pixels:Buffer.from(Array.from({length:4},()=>[value,40,80,255]).flat())});
const scene=(title,cues={})=>({title,location:'窗前',lines:[{speaker:'hero',text:'你好'},{speaker:'hero',text:'再见'}],choices:[],continuation:true,stateDelta:{},media:{},...cues});
const stage=background=>({background,bgm:null,sfx:null,bgmVolume:0.4,sfxVolume:0.7,dialogueOpacity:0.94,actors:[]});
const conflict=error=>error.status===409;

async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'gal-image-adopt-'));
  const app=await createApp({dataDir:root,seedExample:false});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));await rm(root,{recursive:true,force:true});});
  const {store}=app,base='http://127.0.0.1:'+app.server.address().port;
  await store.plugins.change('image-refinery',true);
  const {token}=await (await fetch(base+'/api/bootstrap')).json();
  const project=title=>createProject(store,{title,premise:'test',characters:[{id:'hero',name:'角色'}]});
  const bind=(p,input)=>adoptImageCandidate(store,p.id,{revision:p.revision,...input});
  const stored=p=>store.get('projects',p.id);
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':token},body:JSON.stringify(body)});
  async function login(role){
    const {token}=await (await post('/api/auth/tokens',{name:role,role})).json();
    const response=await globalThis.fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
    const Cookie=response.headers.get('set-cookie').split(';')[0];
    const me=await (await globalThis.fetch(base+'/api/auth/me',{headers:{Cookie}})).json();
    return (path,body)=>globalThis.fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Cookie,'X-Studio-Token':me.token},body:JSON.stringify(body)});
  }
  async function asset(value){
    const bytes=png(value),digest=hash(bytes),filename=digest+'.png';
    await writeFile(join(root,'assets',filename),bytes);
    return {filename,hash:digest,mime:'image/png',bytes:bytes.length,url:'/assets/'+filename};
  }
  async function edit(p,kind,source,value){
    const result=await saveEditedImage(store,p.id,{revision:p.revision,sourceAssetId:kind+':'+source.filename,base64:png(value).toString('base64')});
    return {...result,id:kind+':'+result.asset.filename};
  }
  return {root,store,project,bind,stored,login,asset,edit};
}

test('saved PNG adoption authorizes the project, changes the selected character binding once and restores it',async t=>{
  const f=await fixture(t),original=await f.asset(16),variant=await f.asset(32);
  let p=await f.project('角色项目');
  p=viewProject((await f.store.transaction(p.id,p.revision,q=>{
    registerLibraryAsset(q,'portrait',original,{name:'主立绘'});
    attachCharacterPortrait(q,'hero',original);
    attachCharacterPortrait(q,'hero',variant,{id:'smile',label:'微笑'});
  })).project);
  const candidate=await f.edit(p,'portrait',original,48);
  p=candidate.project;
  // The pre-workshop save event used the same asset and library receipt without a plugin descriptor.
  p=viewProject((await f.store.transaction(p.id,p.revision,q=>{delete q.projectEvents.at(-1).data.plugin;})).project);
  const target={kind:'character',characterId:'hero',variantId:'smile'};
  const adoption={revision:p.revision,candidateAssetId:candidate.id,expectedFilename:variant.filename,target};
  const endpoint='/api/projects/'+p.id+'/adopt-image-candidate';
  const editor=await f.login('editor');
  const responses=await Promise.all([editor(endpoint,adoption),editor(endpoint,adoption)]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  p=await responses.find(r=>r.ok).json();
  assert.equal(p.characters[0].portrait.filename,original.filename);
  assert.equal(p.characters[0].portraitVariants[0].asset.filename,candidate.asset.filename);
  const applied=p.projectEvents.at(-1);
  assert.equal(applied.type,'asset.image.adopted');
  assert.deepEqual(applied.data.target,target);
  assert.equal(applied.data.previous.filename,variant.filename);
  assert.equal(p.projectEvents.filter(e=>e.type==='asset.image.adopted').length,1);
  await assert.rejects(f.bind(p,{...adoption,revision:p.revision}),conflict);

  let another=await f.project('另一个项目');
  another=viewProject((await f.store.transaction(another.id,another.revision,q=>registerLibraryAsset(q,'portrait',candidate.asset,{name:'复制同一文件'}))).project);
  await assert.rejects(f.bind(another,{target:{kind:'character',characterId:'hero'},candidateAssetId:candidate.id,expectedFilename:null}),conflict);
  await assert.rejects(f.bind(p,{target:{kind:'character',characterId:'hero'},candidateAssetId:'portrait:'+original.filename,expectedFilename:original.filename}),conflict);

  const viewer=await f.login('viewer');
  const forbidden=await viewer(endpoint,adoption);
  assert.equal(forbidden.status,403);

  const restore={action:'restore',target,candidateAssetId:candidate.id,expectedFilename:candidate.asset.filename};
  await f.store.plugins.change('image-refinery',false);
  p=await f.bind(p,restore);
  assert.equal(p.characters[0].portraitVariants[0].asset.filename,variant.filename);
  assert.equal(p.projectEvents.at(-1).data.adoptionEventId,applied.id);
  await assert.rejects(f.bind(p,restore),conflict);
  assert.deepEqual(await readFile(join(f.root,'assets',original.filename)),png(16));
  assert.deepEqual(await readFile(join(f.root,'assets',variant.filename)),png(32));
  assert.deepEqual(await readFile(join(f.root,'assets',candidate.asset.filename)),png(48));
});

test('main portrait undo restores an empty slot and detects intervening crop or expression changes',async t=>{
  const f=await fixture(t),source=await f.asset(17);
  let p=await f.project('空角色立绘');
  p=viewProject((await f.store.transaction(p.id,p.revision,q=>registerLibraryAsset(q,'portrait',source,{name:'来源'}))).project);
  const candidate=await f.edit(p,'portrait',source,49);
  const target={kind:'character',characterId:'hero'};
  const input={target,candidateAssetId:candidate.id,expectedFilename:null};
  p=await f.bind(candidate.project,input);
  const undo={...input,action:'restore',expectedFilename:candidate.asset.filename};
  p=await f.bind(p,undo);
  assert.equal(p.characters[0].portrait,undefined);
  p=await f.bind(p,input);
  const faceRect={x:0,y:0,width:16,height:16};
  p=viewProject((await f.store.transaction(p.id,p.revision,q=>{q.characters[0].mediaProfile={framing:'bust',faceRect};})).project);
  await assert.rejects(f.bind(p,undo),conflict);
  assert.deepEqual((await f.stored(p)).characters[0].mediaProfile.faceRect,faceRect);
});

test('shot candidates update canonical replay and HTML, preserve other shots and roundtrip exact prior bindings',async t=>{
  const f=await fixture(t),original=await f.asset(18),cgSource=await f.asset(22),other=await f.asset(34);
  let p=await f.project('镜头项目');
  const sessionId=p.sessions[0].id;
  p=await addManualTurn(f.store,p.id,{revision:p.revision,sessionId,scene:scene('直接图片')});
  p=await addManualTurn(f.store,p.id,{revision:p.revision,sessionId,scene:scene('已有编排',{cast:[]})});
  const [first,second]=p.sessions[0].frames.map(frame=>frame.id);
  p=viewProject((await f.store.transaction(p.id,p.revision,q=>{
    const session=q.sessions[0];
    registerLibraryAsset(q,'background',original,{name:'背景原图'});
    registerLibraryAsset(q,'cg',cgSource,{name:'CG 原图'});
    registerLibraryAsset(q,'portrait',other,{name:'立绘原图'});
    appendEvent(session,'asset.attached',{turnId:first,kind:'background',asset:original});
    appendEvent(session,'stage.composed',{turnId:second,composition:stage(null)});
    const {frames,state}=projectState(session);
    frames[1].shotCues={1:{stage:stage(other),effects:[],action:'切到下一段',location:'门边',cast:[],media:{}}};
    appendEvent(session,'branch.snapshot',{frames,state});
  })).project);
  const cg=await f.edit(p,'cg',cgSource,50),background=await f.edit(cg.project,'background',original,66),portrait=await f.edit(background.project,'portrait',other,82);
  p=portrait.project;
  const request=(turnId,slot,candidate,expectedFilename)=>({target:{kind:'shot',sessionId,turnId,slot},candidateAssetId:candidate.id,expectedFilename});
  await assert.rejects(f.bind(p,request(first,'cg',cg,null)),conflict);
  await assert.rejects(f.bind(p,request(second,'portrait',portrait,null)),conflict);
  p=await f.bind(p,request(first,'portrait',portrait,null));
  assert.equal(resolveStage(p.sessions[0].frames,0,0,null,p.characters).actors[0].asset.filename,portrait.asset.filename);
  p=await f.bind(p,{...request(first,'portrait',portrait,portrait.asset.filename),action:'restore'});
  assert.equal(p.sessions[0].frames[0].assets.portrait,undefined);
  p=await f.bind(p,request(first,'cg',cg,original.filename));
  assert.equal(p.sessions[0].frames[0].assets.cg.filename,cg.asset.filename);
  assert.equal(p.sessions[0].frames[0].assets.background,undefined);
  assert.equal(p.projectEvents.at(-1).data.target.slot,'background');
  assert.equal(p.sessions[0].frames[1].composition.background,null);
  p=await f.bind(p,request(second,'background',background,null));

  const stored=await f.stored(p),frames=playbackStory(stored,sessionId).frames;
  assert.equal(frames[0].assets.cg.filename,cg.asset.filename);
  assert.equal(frames[1].composition.background.filename,background.asset.filename);
  assert.equal(frames[2].composition.background.filename,other.filename);
  const html=await exportHtml(f.store,stored,sessionId,{options:{gallery:false},verifyAssets:true});
  assert(html.includes(png(50).toString('base64')));
  assert(html.includes(png(66).toString('base64')));
  assert(!html.includes(png(18).toString('base64')));
  const packet=await exportProjectPackage(f.store,stored);
  const inspected=await inspectProjectPackage(f.store,packet);
  assert.deepEqual(playbackStory(inspected.project,sessionId).frames,frames);

  p=await f.bind(p,{...request(first,'cg',cg,cg.asset.filename),action:'restore'});
  assert.equal(p.sessions[0].frames[0].assets.background.filename,original.filename);
  assert.equal(p.sessions[0].frames[0].assets.cg,undefined);
  p=await f.bind(p,{...request(second,'background',background,background.asset.filename),action:'restore'});
  assert.equal(p.sessions[0].frames[1].composition.background,null);
  assert.equal(p.sessions[0].frames[1].shotCues[1].stage.background.filename,other.filename);
  const restored=await f.stored(p);
  await inspectProjectPackage(f.store,await exportProjectPackage(f.store,restored));
});
