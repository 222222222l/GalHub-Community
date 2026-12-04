import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import {defaultGameUI,normalizeGameUI,menuUITemplate,MENU_SCREENS} from '../web/ui-config.mjs';
import {mountGameUI} from '../web/game-ui-player.mjs';
import {createGameUIActions} from '../web/game-ui-actions.mjs';
import {buildGallery} from '../web/gallery.mjs';
import {validateGameUI} from '../server/game-ui.mjs';
import {createProject,addManualTurn,configureGameUI,removeProjectAsset} from '../server/engine.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage,projectDependencies} from '../server/project-package.mjs';
import {Store} from '../server/store.mjs';
import {hash} from '../server/util.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {replaceUIAssets,arrangeUIElements,menuComponentElements} from '../web/ui-menu-components.mjs';
import {createApp,fetch as authedFetch} from './helpers/auth.mjs';

test('workbench component modules and styles are reachable through the authenticated static routes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-components-http-'));const app=await createApp({dataDir:dir,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true});});const base='http://127.0.0.1:'+app.server.address().port;
 for(const name of ['ui-menu-components.mjs','ui-skin-editor.mjs','ui-canvas-selection.mjs','panel-state.mjs','ui-components.css']){const r=await authedFetch(base+'/'+name);assert.equal(r.status,200);assert((await r.text()).length>500);}
});

test('submenu layouts normalize legacy screens, validate roles and preserve secret-field rejection',async()=>{
  const legacy={screens:{title:{elements:[]},ingame:{elements:[]}},gallery:{sections:[],entries:{}}},before=structuredClone(legacy),normal=normalizeGameUI(legacy);
  assert.equal(normal.gallery.mode,'automatic');assert.deepEqual(legacy,before);assert.equal(defaultGameUI().gallery.mode,'selected');
  for(const key of MENU_SCREENS)normal.screens[key].elements=menuUITemplate(key);
  assert((await validateGameUI({hasAsset:async()=>true},normal,[])).screens.settings.elements.length>20);
  const bad=structuredClone(normal);bad.screens.settings.elements.push({...bad.screens.settings.elements[3],id:'duplicate'});await assert.rejects(validateGameUI({},bad,[]),/一个/);
  const wrong=structuredClone(normal);wrong.screens.save.elements[0].action='new';await assert.rejects(validateGameUI({},wrong,[]),/关联功能/);
  assert.doesNotThrow(()=>projectDependencies({project:{gameUI:normal,uiEvents:[{data:{config:normal}}]}}));
  for(const value of [{settings:{}},{worldbook:{settings:{elements:[]}}},{gameUI:{screens:{settings:{elements:[],apiKey:'secret'}}}}])assert.throws(()=>projectDependencies(value),/不允许/);
});

test('all four custom menu shells keep dynamic controls, save/load semantics and a reliable close',()=>{
  const dom=playerDOM(),create=dom.document.createElement;dom.document.createElement=tag=>{const n=create(tag);n.classList.add=(...names)=>names.forEach(name=>n.classList.toggle(name,true));return n;};
  const config=defaultGameUI();for(const id of MENU_SCREENS)config.screens[id].elements=menuUITemplate(id);config.menus.credits='制作团队 <script>原样文字</script>';
  const mount=runInNewContext('('+mountGameUI.toString()+')',dom.globals),makeActions=runInNewContext('('+createGameUIActions.toString()+')',dom.globals),screens=[],positions=[];
  const a=makeActions({host:dom.host,config,key:'menus',frames:[{scene:{lines:[{text:'对白',speaker:'narrator'}]}}],getPosition:()=>({index:0,line:0}),seek:p=>positions.push(p),onScreen:s=>screens.push(s),onHide(){},next(){},renderMenu:(root,menu)=>mount(root,config,{screen:menu.screen,menu,onAction:()=>menu.close()})});
  const buttons=()=>dom.host.querySelectorAll('button'),click=text=>{const b=buttons().find(b=>b.textContent===text);assert(b,'missing '+text);b.click();};
  for(const action of ['load','settings','gallery','credits']){
    a.action(action);assert(dom.host.querySelector('.ui-custom-menu'));assert(dom.host.querySelector('[data-ui-component="'+({load:'slot-1',settings:'setting-textSpeed',gallery:'gallery-items',credits:'credits-body'})[action]+'"]'));
    if(action==='settings'){assert(dom.host.querySelectorAll('input').some(i=>i.dataset.setting==='textSpeed'));click('声音');const volume=dom.host.querySelectorAll('input').find(i=>i.dataset.setting==='bgmVolume');volume.value=.35;volume.oninput();assert.equal(a.preferences().bgmVolume,.35);}
    if(action==='credits')assert(dom.host.textContent.includes('<script>原样文字</script>'));
    click('返回');assert.equal(dom.host.querySelector('.ui-runtime-overlay'),null);assert.equal(screens.length,0);
  }
  a.action('save');buttons().find(b=>b.textContent.startsWith('槽位 1')).click();a.action('load');const slot=buttons().find(b=>b.textContent.startsWith('槽位 1'));assert.equal(slot.disabled,false);slot.click();assert.equal(positions.length,1);assert.deepEqual(screens,['ingame']);
  config.screens.settings.elements=config.screens.settings.elements.filter(e=>e.action!=='menu-close');a.action('settings');click('关闭');assert.equal(dom.host.querySelector('.ui-runtime-overlay'),null);assert.deepEqual(dom.errors,[]);
  const skin={filename:'a'.repeat(64)+'.png',url:'/skin.png',mime:'image/png'};config.screens.title.elements=[{id:'picture-button',kind:'image',label:'开始',action:'new',asset:skin,visible:true,opacity:1,x:10,y:10,width:30,height:12,z:1,componentStyle:{hoverAsset:skin,selectedAsset:skin}}];mount(dom.host,config,{screen:'title'});assert(dom.host.querySelector('.ui-state-skinned'));assert(dom.host.querySelector('.ui-skinned-button'));
});

test('component skin batches and free arrangement preserve bindings, other states and independent undo snapshots',async()=>{
 const config=defaultGameUI();for(const key of MENU_SCREENS)config.screens[key].elements=menuUITemplate(key);const before=structuredClone(config),asset={filename:'a'.repeat(64)+'.png',url:'/assets/'+'a'.repeat(64)+'.png',mime:'image/png'};
 const targets=[{screen:'save',id:'component-slot-1'},{screen:'settings',id:'component-setting-bgmVolume'},{screen:'gallery',id:'component-gallery-tab-cg'}];
 assert.equal(replaceUIAssets(config,targets,asset),3);assert.equal(replaceUIAssets(config,targets,asset,{target:'thumbAsset'}),1);
 for(const {screen,id}of targets){const old=before.screens[screen].elements.find(e=>e.id===id),fresh=config.screens[screen].elements.find(e=>e.id===id);for(const k of ['id','action','x','y','width','height','label'])assert.equal(fresh[k],old[k]);}
 const checked=await validateGameUI({hasAsset:async()=>true},config,[{asset,kind:'ui'}]);assert.equal(checked.screens.settings.elements.find(e=>e.action==='setting-bgmVolume').componentStyle.thumbAsset.filename,asset.filename);
 const slots=config.screens.save.elements.filter(e=>e.action?.startsWith('slot-'));arrangeUIElements(slots,'grid',{columns:3,gap:3});assert.equal(new Set(slots.map(e=>e.x)).size,3);assert.equal(new Set(slots.map(e=>e.y)).size,2);assert(slots.every(e=>e.x+e.width<=100&&e.y+e.height<=100));arrangeUIElements(slots,'left');assert.equal(new Set(slots.map(e=>e.x)).size,1);
 assert.equal(before.screens.settings.elements.find(e=>e.action==='setting-bgmVolume').asset,null);replaceUIAssets(config,targets,null);assert.equal(config.screens.settings.elements.find(e=>e.action==='setting-bgmVolume').componentStyle.thumbAsset.filename,asset.filename);
 const illegal=structuredClone(checked);illegal.screens.save.elements.push({...illegal.screens.save.elements.find(e=>e.action==='slot-1'),id:'dup-slot'});await assert.rejects(validateGameUI({hasAsset:async()=>true},illegal,[{asset,kind:'ui'}]),/只能关联一个/);
});

test('selected gallery assets and submenu images survive package/export; batch removal cannot resurrect through UI save',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-submenus-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();
  const asset=async(n,kind)=>{const bytes=encodeRgbaPng({width:16,height:16,pixels:Buffer.alloc(16*16*4,n)}),a={filename:hash(bytes)+'.png',mime:'image/png',url:'/assets/'+hash(bytes)+'.png'};await writeFile(join(dir,'assets',a.filename),bytes);return {a,kind};};
  const first=await asset(40,'ui'),unused=await asset(90,'background'),decor=await asset(120,'ui');let p=await createProject(store,{title:'子界面',premise:'test',characters:[]});p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'幕',location:'室内',lines:[{speaker:'narrator',text:'正文'}],choices:[],ending:'测试结束',media:{},stateDelta:{}}});
  await store.transaction(p.id,p.revision,q=>{for(const item of [first,unused,decor])registerLibraryAsset(q,item.kind,item.a,{name:item.kind+item.a.filename.slice(0,4)});});p=await store.get('projects',p.id);
  const c=defaultGameUI();for(const key of MENU_SCREENS)c.screens[key].elements=menuUITemplate(key);
  c.screens.settings.elements.find(e=>e.action==='setting-bgmVolume').componentStyle={thumbAsset:first.a};
  c.screens.settings.elements.push({id:'decoration',kind:'image',action:null,label:'装饰',asset:decor.a,x:0,y:0,width:5,height:5,z:0,opacity:1,visible:true});
  const item=(v)=>({id:'backgrounds:pick:'+v.a.filename.slice(0,64),category:'backgrounds',title:'指定图片',kind:v.kind,asset:v.a});c.gallery.items=[item(first),item(unused)];c.gallery.selection=[c.gallery.items[0].id];
  let catalog=(await assetLibrary(store)).items;p=await configureGameUI(store,p.id,{revision:p.revision,config:c},catalog);const fresh=await store.get('projects',p.id);
  assert.deepEqual(buildGallery(p).flatMap(s=>s.entries.map(e=>e.asset.filename)),[first.a.filename]);
  const html=await exportHtml(store,fresh,p.sessions[0].id),data=JSON.parse(html.match(/id="story-data">([\s\S]*?)<\/script>/)[1]);assert(data.assets[first.a.filename]);assert(data.assets[decor.a.filename]);assert.equal(data.assets[unused.a.filename],undefined);
  const round=await inspectProjectPackage(store,await exportProjectPackage(store,fresh));assert.deepEqual(round.project.gameUI.screens.settings,c.screens.settings);assert.equal(round.project.gameUI.gallery.selection[0],c.gallery.selection[0]);
  const foreign=catalog.map(a=>({...a,references:[{projectId:'foreign'}]}));await assert.rejects(validateGameUI(store,c,foreign,p.id),/当前作品/);
  catalog=(await assetLibrary(store)).items;p=await removeProjectAsset(store,p.id,{revision:p.revision,assetIds:[first,decor].map(v=>catalog.find(a=>a.asset.filename===v.a.filename).id)},catalog);
  assert.equal(p.gameUI.gallery.items.length,1);assert.equal(p.gameUI.gallery.selection.length,0);assert.equal(p.gameUI.screens.settings.elements.find(e=>e.id==='decoration').kind,'text');
  assert.equal(p.gameUI.screens.settings.elements.find(e=>e.action==='setting-bgmVolume').componentStyle.thumbAsset,null);
  p=await configureGameUI(store,p.id,{revision:p.revision,config:p.gameUI},(await assetLibrary(store)).items);assert.equal(buildGallery(p).flatMap(s=>s.entries).length,0);assert.equal(hash(await readFile(join(dir,'assets',first.a.filename))),first.a.filename.slice(0,64));
});
