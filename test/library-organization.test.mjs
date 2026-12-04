import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,addManualTurn,appendEvent,projectState} from '../server/engine.mjs';
import {Store} from '../server/store.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {hash} from '../server/util.mjs';

const scene={title:'原镜头',location:'房间',lines:[{speaker:'narrator',text:'对白'}],choices:[{label:'继续'},{label:'离开'}],stateDelta:{},media:{}};
test('library names, common/chapter folders and rename persist without replacing shot audio',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-organize-')),app=await createApp({dataDir:dir,seedExample:false});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
  try{
    let p=await createProject(app.store,{title:'素材目录',premise:'test',characters:[]}),sessionId=p.sessions[0].id;
    p=await addManualTurn(app.store,p.id,{sessionId,revision:p.revision,scene});const before=JSON.parse(JSON.stringify(p.sessions));
    const {token}=await (await fetch(base+'/api/bootstrap')).json();
    const request=async(action,input={},status=200)=>{const response=await fetch(base+'/api/projects/'+p.id+'/'+action,{method:'POST',headers:{'X-Studio-Token':token,'Content-Type':'application/json'},body:JSON.stringify({revision:p.revision,...input})});const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));if(status===200)p=data;return data;};
    await request('asset-chapters',{name:'第一章'});const chapterId=p.assetChapters[0].id;
    for(const suffix of ['one','two'])await request('library-upload',{kind:'bgm',filename:'同名音乐.mp3',assetName:'夏日',scope:'chapter',chapterId,base64:Buffer.from('audio-'+suffix).toString('base64')});
    assert.deepEqual(p.libraryAssets.map(a=>a.name),['夏日','夏日 (2)']);assert.deepEqual(p.sessions,before);
    assert.equal(new Set(p.libraryAssets.map(a=>a.asset.filename)).size,2);
    const catalog=await assetLibrary(app.store),item=catalog.items.find(a=>a.title==='夏日');
    await request('asset-metadata',{assetId:item.id,name:'主菜单夜曲',scope:'common'});
    assert.equal(p.libraryAssets[0].scope,'common');assert.equal(p.libraryAssets[0].chapterId,null);
    await request('asset-chapters',{id:chapterId,name:'第一章 · 来信'});
    await request('asset-metadata',{assetId:item.id,name:'x',scope:'chapter',chapterId:'missing'},400);
    await request('asset-chapters',{name:'过期修改',revision:p.revision-1},409);
    const reloaded=await new Store(dir).get('projects',p.id);assert.equal(reloaded.libraryAssets[0].name,'主菜单夜曲');assert.equal(reloaded.assetChapters[0].name,'第一章 · 来信');
    assert.ok(reloaded.libraryEvents.some(e=>e.type==='library.asset.updated'));
    const fresh=await assetLibrary(app.store);assert.equal(fresh.items.length,2);assert.equal(fresh.items.find(a=>a.id===item.id).organizations[0].scope,'common');
  }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true});}
});

test('historic replaced uploads and new generated names remain independent and auditable',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-library-history-')),app=await createApp({dataDir:dir,seedExample:false});
  try{
    let p=await createProject(app.store,{title:'history',premise:'test',characters:[]});const sessionId=p.sessions[0].id;
    p=await addManualTurn(app.store,p.id,{sessionId,revision:p.revision,scene});const raw=await app.store.get('projects',p.id),turnId=p.sessions[0].frames[0].id;
    const assets=[];for(const value of ['old','new','generated1','generated2']){const filename=hash(value)+'.mp3';await writeFile(join(dir,'assets',filename),value);assets.push({filename,mime:'audio/mpeg',url:'/assets/'+filename});}
    for(const asset of assets.slice(0,2))appendEvent(raw.sessions[0],'asset.attached',{turnId,kind:'bgm',asset});await app.store.put('projects',raw);
    const catalog=await assetLibrary(app.store);assert.equal(catalog.items.length,2);assert.ok(catalog.items.some(a=>a.asset.filename===assets[0].filename));
    for(const [i,asset] of assets.slice(2).entries()){const job={id:'music-'+i,projectId:p.id,target:'library',kind:'bgm',asset,librarySpec:{name:'新音乐',scope:'common',chapterId:null}};await app.queue.attach(job);assert.equal(job.assetName,i?'新音乐 (2)':'新音乐');}
    const after=await app.store.get('projects',p.id);assert.equal(projectState(after.sessions[0]).frames[0].assets.bgm.filename,assets[1].filename);assert.equal(after.libraryAssets.length,2);
    assert.equal((await assetLibrary(app.store)).items.length,4);
    const count=after.libraryAssets.length;registerLibraryAsset(after,'bgm',assets[2],{name:'重复导入'});assert.equal(after.libraryAssets.length,count);
  }finally{app.queue.stop();await rm(dir,{recursive:true,force:true});}
});
