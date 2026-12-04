import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Script } from 'node:vm';
import { inflateRawSync } from 'node:zlib';
import { defaultGameUI, normalizeGameUI, placeUIElement, transformUIElement, makeSpeakerElement } from '../web/ui-config.mjs';
import { validateGameUI } from '../server/game-ui.mjs';
import { Store } from '../server/store.mjs';
import { createProject, addManualTurn, configureGameUI, projectState } from '../server/engine.mjs';
import { exportHtml } from '../server/export.mjs';
import { exportOriginalProject, projectUILayer } from '../server/project-export.mjs';
import { hash } from '../server/util.mjs';
import { encodeRgbaPng } from '../server/png-alpha.mjs';

const png = encodeRgbaPng({width:1,height:1,pixels:Buffer.from([40,100,80,255])});
const image = { filename:hash(png)+'.png', url:'/assets/'+hash(png)+'.png', mime:'image/png' };
const element = (extra={}) => ({...placeUIElement({asset:image},32.3456,74.9876),...extra});
const config = () => { const c=defaultGameUI(); c.title.background=image; c.screens.title.elements=[element({action:'new'})]; c.screens.ingame.elements=[element({id:'dialogue',action:'dialogue',x:4,y:65,width:92,height:25})]; return c; };

test('UI starts empty, legacy import is explicit and placement never auto-binds',()=>{
  const c=defaultGameUI();assert.deepEqual(c.screens.title.elements,[]);assert.deepEqual(c.screens.ingame.elements,[]);
  const old={startButtons:[{id:'new',label:'开始',visible:true}],hudButtons:[{id:'save',label:'存档',visible:true}]};
  assert.equal(normalizeGameUI(old,{migrateLegacy:false}).screens.title.elements.length,0);
  assert.equal(normalizeGameUI(old).screens.title.elements.find(e=>e.id==='title-new').action,'new');
  assert.equal(normalizeGameUI({...old,screens:c.screens}).screens.title.elements.length,0);
  const e=element();assert.equal(e.action,null);assert.equal(e.x,32.35);assert.equal(e.y,74.99);
  assert.equal(placeUIElement({asset:image,action:'save'},999,-5).x,80);
});

test('drag and resize stay within canvas and preserve manual action bindings',()=>{
  const e=element({action:'new',x:40,y:40,width:20,height:10}),rect={width:1000,height:500};
  const moved=transformUIElement(e,'move',{x:0,y:0},{x:170,y:45},rect);
  assert.equal(moved.x,57);assert.equal(moved.y,49);assert.equal(moved.action,'new');
  const edge=transformUIElement(e,'move',{x:0,y:0},{x:5000,y:-5000},rect);
  assert.equal(edge.x,80);assert.equal(edge.y,0);
  const resized=transformUIElement(e,'resize',{x:0,y:0},{x:5000,y:5000},rect);
  assert.equal(resized.width,60);assert.equal(resized.height,60);
  assert.equal(e.width,20);
});

test('UI validation canonicalizes assets and rejects invalid bounds and screen actions',async()=>{
  const store={hasAsset:async()=>true},catalog=[{asset:image}];
  const c=config();c.screens.title.elements[0].asset.url='https://untrusted.invalid/image';
  const valid=await validateGameUI(store,c,catalog);assert.equal(valid.screens.title.elements[0].asset.url,image.url);
  assert.deepEqual((await validateGameUI(store,defaultGameUI(),[])).screens,defaultGameUI().screens);
  for(const patch of [{action:'save'},{x:99,width:20},{opacity:NaN},{kind:'unknown'}]){
    const bad=config();Object.assign(bad.screens.title.elements[0],patch);await assert.rejects(validateGameUI(store,bad,catalog));
  }
  const duplicate=config();duplicate.screens.title.elements.push({...duplicate.screens.title.elements[0]});await assert.rejects(validateGameUI(store,duplicate,catalog),/重复/);
  const dialogue=config();dialogue.screens.ingame.elements.push({...dialogue.screens.ingame.elements[0],id:'second'});await assert.rejects(validateGameUI(store,dialogue,catalog),/一个对白/);
  await assert.rejects(validateGameUI({hasAsset:async()=>false},config(),catalog),/丢失/);
});

test('two layouts save transactionally, reject stale writes, export images and remain independent of scenes',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-ui-')),store=new Store(root);await store.init();
  try{
    await writeFile(join(root,'assets',image.filename),png);
    let p=await createProject(store,{title:'UI acceptance',premise:'test',characters:[]});
    p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'first',location:'sea',lines:[{speaker:'narrator',text:'hello'}],choices:[{label:'a'},{label:'b'}],stateDelta:{},media:{}}});
    const before=await store.get('projects',p.id),c=config();
    c.screens.ingame.elements.push({...makeSpeakerElement(c),asset:image});
    c.screens.title.elements[0].typography={fontSize:64,fontWeight:600,fontFamily:'serif',align:'left',color:'#EED9AB'};
    const saved=await configureGameUI(store,p.id,{revision:p.revision,config:c},[{asset:image}]);
    const fresh=await store.get('projects',p.id);assert.deepEqual(fresh.gameUI,c);assert.deepEqual(fresh.sessions,before.sessions);
    assert.equal(fresh.uiEvents.at(-1).type,'ui.configured');assert.deepEqual(fresh.uiEvents.at(-1).data.config,c);
    await assert.rejects(configureGameUI(store,p.id,{revision:p.revision,config:defaultGameUI()},[]),/已更新/);
    const html=await exportHtml(store,fresh,p.sessions[0].id);
    const data=JSON.parse(html.match(/<script[^>]*id="story-data"[^>]*>([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(data.gameUI,c);assert.match(data.assets[image.filename],/^data:image\/png;base64,/);
    for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(!match[0].includes('application/json'))new Script(match[1]);
    const layer=projectUILayer(c,'ingame');assert.equal(layer.elements[0].props.binding,'dialogue');assert.deepEqual(layer.elements[0].rect,{x:77,y:702,w:1766,h:270});
    const zip=await exportOriginalProject(store,fresh,p.sessions[0].id),entries=new Map();let offset=0;
    while(zip.readUInt32LE(offset)===0x04034b50){const size=zip.readUInt32LE(offset+18),length=zip.readUInt16LE(offset+26),extra=zip.readUInt16LE(offset+28),start=offset+30+length+extra;entries.set(zip.subarray(offset+30,offset+30+length).toString(),inflateRawSync(zip.subarray(start,start+size)));offset=start+size;}
    assert.deepEqual(JSON.parse(entries.get('config/game-ui.json')),c);assert.deepEqual(entries.get('assets/'+image.filename),png);
    const cleared=await configureGameUI(store,p.id,{revision:saved.revision,config:defaultGameUI()},[]);assert.equal(cleared.gameUI.screens.title.elements.length,0);
    assert.equal(projectState((await store.get('projects',p.id)).sessions[0]).frames.length,1);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('element typography rejects unsafe styles and invalid sizing',async()=>{
  for(const typography of [{fontSize:97},{fontSize:NaN},{fontWeight:901},{fontFamily:'url(remote)'},{align:'justify'},{color:'red;display:none'},[]]){
    const c=config();c.screens.title.elements[0].typography=typography;
    await assert.rejects(validateGameUI({hasAsset:async()=>true},c,[{asset:image}]));
  }
});
