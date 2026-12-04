import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,appendEvent,viewProject,composeStage,configureGameUI,removeProjectAsset} from '../server/engine.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {hash} from '../server/util.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {buildGallery,galleryAssets} from '../web/gallery.mjs';
import {defaultGameUI,placeUIElement} from '../web/ui-config.mjs';
import {validateGameUI} from '../server/game-ui.mjs';
import {resolveStage} from '../web/staging.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {createGameUIActions} from '../web/game-ui-actions.mjs';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';

const image=n=>{const bytes=encodeRgbaPng({width:32,height:32,pixels:Buffer.alloc(32*32*4,n)}),digest=hash(bytes);return {bytes,asset:{filename:digest+'.png',hash:digest,mime:'image/png',bytes:bytes.length,url:'/assets/'+digest+'.png'}};};
test('gallery auto groups current assets, composes expression dependencies, scopes overrides and excludes removed media',()=>{
  const base=image(40).asset,face=image(50).asset,cg=image(60).asset,bgm={filename:'music.wav',mime:'audio/wav'};
  const p={characters:[{id:'a',name:'角色',portrait:base,portraitVariants:[{id:'smile',label:'微笑',asset:face,patch:{base,canvas:{width:32,height:32},rect:{x:2,y:2,width:16,height:16}}}]}],libraryAssets:[{kind:'cg',asset:cg,name:'相遇'},{kind:'bgm',asset:bgm,name:'主题曲'}],sessions:[{frames:[{composition:{background:cg},assets:{},scene:{title:'场景'}}]}]};
  const g=buildGallery(p);assert.equal(g.find(s=>s.id==='cg').entries.length,1);assert.equal(g.find(s=>s.id==='backgrounds').entries.length,0);assert.equal(g.find(s=>s.id==='portraits').entries.length,2);assert(galleryAssets(g).includes(base));
  const sceneOnly={characters:[],sessions:[{frames:[{assets:{cg},composition:{background:cg}}]}]};
  assert.equal(buildGallery(sceneOnly).find(s=>s.id==='cg').entries.length,1);assert.equal(buildGallery(sceneOnly).find(s=>s.id==='backgrounds').entries.length,0);
  assert.equal(buildGallery({libraryAssets:[{kind:'portrait',asset:base,name:'独立立绘'}]})[0].entries.length,1);
  p.gameUI={gallery:{entries:{'portrait:a:variant:smile':{asset:cg,title:'替换'},['cg:'+cg.filename]:{hidden:true}}}};
  assert.equal(buildGallery(p)[1].entries.length,0);assert.equal(buildGallery(p)[0].entries[1].patch,undefined);
  p.removedAssets=[{filename:base.filename}];assert.equal(buildGallery(p)[0].entries.length,0);
});

test('gallery replacement history retains media category instead of creating UI audio entries',async()=>{
  const asset={filename:'a'.repeat(64)+'.wav',mime:'audio/wav'},config={gallery:{entries:{['bgm:'+asset.filename]:{asset}}}};
  const p={id:'p',title:'test',characters:[],sessions:[],libraryAssets:[{kind:'bgm',name:'音乐',asset}],gameUI:config,uiEvents:[{id:'e',data:{config,previous:config}}]};
  const result=await assetLibrary({list:async kind=>kind==='projects'?[p]:[]});assert.deepEqual(result.items.map(a=>a.kind),['bgm']);
});

test('automatic matting backups are hidden by default and can be explicitly included',()=>{
  const base=image(40).asset,backup=image(50).asset,id='original-0123456789abcdef';
  const p={characters:[{id:'a',name:'角色',portrait:base,portraitVariants:[{id,label:'抠图前原图',asset:backup}]}],libraryAssets:[{kind:'portrait',asset:backup,name:'备份'}]};
  assert.equal(buildGallery(p)[0].entries.length,1);assert.equal(buildGallery(p,{includeHidden:true})[0].entries.length,2);
  p.gameUI={gallery:{entries:{['portrait:a:variant:'+id]:{hidden:false}}}};assert.equal(buildGallery(p)[0].entries.length,2);
});

test('design sheets stay hidden without resurfacing through the portrait library',()=>{
  const base=image(40).asset,design=image(50).asset;
  const p={characters:[{id:'a',name:'角色',portrait:base,designPortrait:design}],libraryAssets:[{kind:'portrait',asset:design,name:'设定图'}]};
  assert.equal(buildGallery(p)[0].entries.length,1);
  assert.equal(buildGallery(p,{includeHidden:true})[0].entries.length,2);
});

test('portrait gallery groups characters, cycles patches independently, and keeps return in header',()=>{
  const dom=playerDOM(),base=image(40).asset,face=image(50).asset,other=image(60).asset;
  const gallery=buildGallery({characters:[{id:'a',name:'甲',portrait:base,portraitVariants:[{id:'smile',label:'微笑',asset:face,patch:{base,canvas:{width:32,height:32},rect:{x:8,y:4,width:16,height:16}}}]},{id:'b',name:'乙',portrait:other}]});
  const create=runInNewContext('('+createGameUIActions.toString()+')',dom.globals),actions=create({host:dom.host,config:defaultGameUI(),key:'group-gallery',gallery,characters:[{id:'a',name:'甲'},{id:'b',name:'乙'}],getPosition:()=>({index:0,line:0})});
  actions.action('gallery-portraits');let cards=dom.host.querySelectorAll('.gallery-card');assert.equal(cards.length,2);
  const next=cards[0].querySelectorAll('button').find(b=>b.getAttribute('aria-label')==='甲 下一个差分');next.click();
  assert.equal(cards[0].querySelectorAll('img').length,2);assert.equal(cards[0].querySelectorAll('img')[1].src,face.url);assert.equal(cards[1].querySelector('img').src,other.url);
  assert.equal(dom.host.querySelector('.gallery-tabs').querySelector('button').textContent,'立绘与差分 · 2');
  cards[0].querySelector('.gallery-open').click();const back=dom.host.querySelector('.gallery-back');assert.equal(back.parentElement.className,'ui-panel-controls');assert.equal(back.parentElement.querySelectorAll('button').length,2);
  back.click();cards=dom.host.querySelectorAll('.gallery-card');assert.equal(cards[0].querySelectorAll('img')[1].src,face.url);
  cards[0].querySelectorAll('button').find(b=>b.getAttribute('aria-label')==='甲 下一个差分').click();assert.equal(cards[0].querySelectorAll('img').length,1);
  assert.deepEqual(dom.errors,[]);actions.dispose();
});

test('CG registration, stage binding, gallery UI, unused asset export and package round trip share one contract',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-gallery-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();
  let p=await createProject(store,{title:'CG 验收',premise:'test',characters:[]}),sid=p.sessions[0].id;
  p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'相遇',location:'海边',lines:[{speaker:'narrator',text:'你好'}],choices:[],continuation:true,media:{},stateDelta:{}}});
  const first=image(80),unused=image(90);for(const a of [first,unused])await writeFile(join(root,'assets',a.asset.filename),a.bytes);
  p=viewProject((await store.transaction(p.id,p.revision,q=>{registerLibraryAsset(q,'cg',first.asset,{name:'相遇 CG'});registerLibraryAsset(q,'cg',unused.asset,{name:'未使用 CG'});appendEvent(q.sessions[0],'asset.attached',{turnId:p.sessions[0].frames[0].id,kind:'cg',asset:first.asset});})).project);
  assert.equal(resolveStage(p.sessions[0].frames,0).background.filename,first.asset.filename);
  let catalog=(await assetLibrary(store)).items;assert.equal(catalog.filter(a=>a.asset.filename===first.asset.filename).length,1);
  p=await composeStage(store,p.id,{revision:p.revision,sessionId:sid,turnId:p.sessions[0].frames[0].id,composition:{background:first.asset,bgm:null,sfx:null,bgmVolume:.4,sfxVolume:.7,actors:[]}},catalog);
  catalog=(await assetLibrary(store)).items;assert.deepEqual(catalog.filter(a=>a.asset.filename===first.asset.filename).map(a=>a.kind),['cg']);
  const config=defaultGameUI();config.gallery.mode='automatic';config.screens.title.elements=[{...placeUIElement({label:'CG 鉴赏'},5,80),action:'gallery-cg'}];config.gallery.entries['cg:'+first.asset.filename]={title:'替换相遇',asset:unused.asset};
  p=await configureGameUI(store,p.id,{revision:p.revision,config},catalog);
  await assert.rejects(configureGameUI(store,p.id,{revision:p.revision-1,config},catalog),/已更新/);
  const foreign=catalog.map(a=>({...a,references:[{projectId:'other'}]}));await assert.rejects(validateGameUI(store,config,foreign,p.id),/当前作品/);
  const wrong=structuredClone(config);wrong.gallery.entries['bgm:'+first.asset.filename]={asset:first.asset};await assert.rejects(validateGameUI(store,wrong,catalog,p.id),/类别匹配/);
  const raw=await store.get('projects',p.id),html=await exportHtml(store,raw,sid),data=JSON.parse(html.match(/id="story-data">([\s\S]*?)<\/script>/)[1]);
  assert(data.assets[unused.asset.filename]);assert.equal(data.gallery.find(s=>s.id==='cg').entries[0].title,'替换相遇');
  const prepared=await inspectProjectPackage(store,await exportProjectPackage(store,raw));assert.equal(prepared.project.gameUI.gallery.entries['cg:'+first.asset.filename].asset.filename,unused.asset.filename);
  p=await removeProjectAsset(store,p.id,{revision:p.revision,assetId:'cg:'+unused.asset.filename},catalog);assert.equal(p.gameUI.gallery.entries['cg:'+first.asset.filename],undefined);
  assert.equal(buildGallery(p).find(s=>s.id==='cg').entries.length,1);
});

test('gallery actions select categories, display base plus expression patch and stop preview music',()=>{
  const dom=playerDOM(),base=image(40).asset,face=image(50).asset;
  const gallery=[{id:'portraits',title:'立绘',entries:[{title:'微笑',asset:face,patch:{base,canvas:{width:32,height:32},rect:{x:8,y:4,width:16,height:16}}}]},{id:'cg',title:'CG',entries:[]},{id:'bgm',title:'音乐',entries:[{title:'曲一',asset:{url:'one.wav',mime:'audio/wav'}},{title:'曲二',asset:{url:'two.wav',mime:'audio/wav'}}]}];
  const create=runInNewContext('('+createGameUIActions.toString()+')',dom.globals),actions=create({host:dom.host,config:defaultGameUI(),key:'gallery',gallery,getPosition:()=>({index:0,line:0})});
  actions.action('gallery-portraits');const imgs=dom.host.querySelector('.ui-runtime-panel').querySelectorAll('img');assert.equal(imgs.length,2);assert.equal(imgs[0].src,base.url);assert.match(imgs[1].style.cssText,/left:25%/);
  actions.action('gallery-bgm');const audio=dom.host.querySelector('.ui-runtime-panel').querySelectorAll('audio');assert.equal(audio.length,2);audio[0].play();audio[1].play();audio[1].onplay();assert.equal(audio[0].paused,true);
  actions.action('gallery-cg');assert.equal(audio[1].paused,true);assert.equal(dom.host.querySelector('.gallery-content').textContent,'此栏目暂无素材');
  actions.dispose();assert.equal(dom.host.querySelector('.ui-runtime-overlay'),null);assert.deepEqual(dom.errors,[]);
});

test('built-in image workflows add CG support without replacing custom graphs',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-cg-workflow-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();
  const preset=BUILTIN_WORKFLOWS.find(w=>w.supportedKinds?.includes('cg')),old=structuredClone(preset);old.supportedKinds=old.supportedKinds.filter(k=>k!=='cg');await store.put('workflows',old);await ensureBuiltinWorkflows(store);const upgraded=await store.get('workflows',old.id);assert(upgraded.supportedKinds.includes('cg'));assert.deepEqual(upgraded.graph,old.graph);
});
