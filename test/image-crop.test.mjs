import test from 'node:test';
import assert from 'node:assert/strict';
import {cropPoint,dragCrop} from '../web/image-crop.mjs';
import {cropRgba,encodeRgbaPng,decodeRgbaPng} from '../server/png-alpha.mjs';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject} from '../server/engine.mjs';

test('drag crop maps a scaled image to native pixels and accepts reverse selection',()=>{
  const image={width:1600,height:900},display={left:50,top:100,width:800,height:450};
  const start=cropPoint({x:650,y:450},display,image),end=cropPoint({x:250,y:200},display,image);
  assert.deepEqual(start,{x:1200,y:700});assert.deepEqual(end,{x:400,y:200});
  assert.deepEqual(dragCrop(null,'draw',start,end,image),{x:400,y:200,width:800,height:500});
  assert.deepEqual(cropPoint({x:-1,y:900},display,image),{x:0,y:900});
  assert.deepEqual(dragCrop(null,'draw',{x:1600,y:900},{x:1600,y:900},image),{x:1599,y:899,width:1,height:1});
});

test('drag crop moves whole box within image and resizes all edges and corners',()=>{
  const image={width:100,height:80},rect={x:20,y:10,width:50,height:40},start={x:0,y:0};
  assert.deepEqual(dragCrop(rect,'move',start,{x:999,y:-999},image),{x:50,y:0,width:50,height:40});
  for(const mode of ['n','s','e','w','ne','nw','se','sw']){
    const r=dragCrop(rect,mode,start,{x:5,y:6},image);
    assert.equal(r.x,mode.includes('w')?25:20);assert.equal(r.y,mode.includes('n')?16:10);
    assert.equal(r.width,50+(mode.includes('e')?5:mode.includes('w')?-5:0));
    assert.equal(r.height,40+(mode.includes('s')?6:mode.includes('n')?-6:0));
  }
  assert.deepEqual(dragCrop(rect,'nw',start,{x:999,y:999},image),{x:69,y:49,width:1,height:1});
  assert.deepEqual(dragCrop(rect,'se',start,{x:999,y:999},image),{x:20,y:10,width:80,height:70});
  assert.deepEqual(rect,{x:20,y:10,width:50,height:40},'gestures preserve their starting rectangle');
});

test('drag-selected native rectangle saves exact pixels and preserves original alpha',()=>{
  const image={width:4,height:3,pixels:Buffer.from(Array.from({length:48},(_,i)=>i*5))},before=Buffer.from(image.pixels);
  const display={left:10,top:20,width:200,height:150};
  const rect=dragCrop(null,'draw',cropPoint({x:60,y:70},display,image),cropPoint({x:160,y:170},display,image),image);
  const saved=decodeRgbaPng(encodeRgbaPng(cropRgba(image,rect)));
  assert.equal(saved.width,2);assert.equal(saved.height,2);
  assert.deepEqual(saved.pixels,Buffer.concat([before.subarray(20,28),before.subarray(36,44)]));
  assert.deepEqual(image.pixels,before);
});

test('crop API adds a named asset without changing original or UI bindings',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-drag-crop-')),app=await createApp({dataDir:root,seedExample:false});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.server.address().port,boot=await(await fetch(base+'/api/bootstrap')).json();
  const headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
  try{
    const p=await createProject(app.store,{title:'crop',premise:'crop',characters:[]});
    const png=encodeRgbaPng({width:4,height:3,pixels:Buffer.from(Array.from({length:48},(_,i)=>i*5))});
    const post=(route,body)=>fetch(base+'/api/projects/'+p.id+route,{method:'POST',headers,body:JSON.stringify(body)});
    const uploaded=await post('/ui-upload',{revision:p.revision,uiSlot:'atlas',filename:'original.png',title:'原始素材',base64:png.toString('base64')});
    assert.equal(uploaded.status,200);const before=await uploaded.json(),source=before.uiAssets[0].asset;
    const rect={x:1,y:1,width:2,height:2};
    const response=await post('/ui-crop',{revision:before.revision,uiSlot:'atlas',sourceFilename:source.filename,rect,title:'新按钮'});
    assert.equal(response.status,200);const after=await response.json(),item=after.uiAssets.find(a=>a.title==='新按钮');
    assert.equal(after.uiAssets.length,2);assert.deepEqual(after.gameUI,before.gameUI);assert.deepEqual(item.crop,{source:source.filename,rect});
    const saved=decodeRgbaPng(await readFile(join(root,'assets',item.asset.filename)));
    assert.equal(saved.width,2);assert.equal(saved.height,2);
    assert.deepEqual(await readFile(join(root,'assets',source.filename)),png);
    const invalid=await post('/ui-crop',{revision:after.revision,uiSlot:'atlas',sourceFilename:source.filename,rect:{x:3,y:2,width:2,height:2}});
    assert.equal(invalid.status,400);assert.equal((await app.store.get('projects',p.id)).revision,after.revision);
    const module=await fetch(base+'/image-crop.mjs');assert.equal(module.status,200);assert.match(await module.text(),/mountImageCrop/);
  }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});}
});
