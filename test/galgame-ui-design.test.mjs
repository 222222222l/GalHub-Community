import test from 'node:test';
import assert from 'node:assert/strict';
import {GALGAME_UI_PRESETS,makeGalgameUIDesignPreset,makeGalgameUIDialogueStyle,auditGalgameUIDesign} from '../web/ui-design-presets.mjs';
import {UI_COMPONENTS,UI_COMPONENT_SIZES,UI_STYLE_RECIPES} from '../web/ui-prompts.mjs';
import {defaultGameUI,normalizeGameUI} from '../web/ui-config.mjs';
import {mountGameUI} from '../web/game-ui-player.mjs';
import {typographyStyle} from '../web/typography.mjs';
import {validateTypography} from '../server/fonts.mjs';
import {validateGameUI} from '../server/game-ui.mjs';
import {validateDialogueStyle} from '../server/engine.mjs';
import {isGalgameUIDesignRequest,galgameUIDesignInstructions} from '../server/ui-design-skill.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createApp,fetch} from './helpers/auth.mjs';

test('preset dialogue keeps its font category through validation and standalone style rendering',()=>{
  for(const preset of GALGAME_UI_PRESETS){const style=makeGalgameUIDialogueStyle(preset.id),valid=validateDialogueStyle(style);assert.equal(valid.typography.fontFamily,preset.fontPair.body);assert.match(typographyStyle(valid.typography),new RegExp('font-family:.*'+(preset.fontPair.body==='serif'?'serif':preset.fontPair.body==='monospace'?'monospace':'.*')));}
  assert.match(typographyStyle(validateTypography({fontFamily:'serif'})),/SimSun.*serif/);assert.match(typographyStyle({fontId:'custom',fontFamily:'kai'}),/gal-custom.*KaiTi/);assert.throws(()=>validateTypography({fontFamily:'url(evil)'}));
});

test('genre and texture presets cover cute, luxury, neutral, uncanny and classic with valid 16:9 layouts',()=>{
  assert.equal(GALGAME_UI_PRESETS.length,13);
  for(const cat of ['cute','luxury','neutral','uncanny','classic']){
    assert.ok(GALGAME_UI_PRESETS.some(p=>p.category===cat),'missing category '+cat);
  }
  assert.ok(GALGAME_UI_PRESETS.some(p=>p.polarity==='light'));
  assert.ok(GALGAME_UI_PRESETS.some(p=>p.polarity==='dark'));
  for(const {id} of GALGAME_UI_PRESETS){
    const ui=makeGalgameUIDesignPreset(id,'夏日之后的城市');
    const dStyle=makeGalgameUIDialogueStyle(id);
    assert.ok(validateDialogueStyle(dStyle));
    assert.equal(ui.designPresetId,id);
    assert.equal(normalizeGameUI(ui).designPresetId,id);
    assert.equal(ui.screens.title.elements.filter(e=>e.action==='new').length,1);
    assert.equal(ui.screens.ingame.elements.filter(e=>e.action==='dialogue').length,1);
    assert.equal(ui.screens.ingame.elements.filter(e=>e.kind==='button').length,11);
    for(const screen of ['title','ingame'])for(const e of ui.screens[screen].elements){
      assert.ok(e.x>=0&&e.y>=0&&e.x+e.width<=100.01&&e.y+e.height<=100.01,id+' '+e.id);
      assert.ok(e.id&&typeof e.label==='string'&&typeof e.visible==='boolean');
    }
    assert.deepEqual(auditGalgameUIDesign(ui),{kind:'layout-and-contrast-only',pass:true,issues:[]},id);
    assert.deepEqual(auditGalgameUIDesign(ui,dStyle),{kind:'layout-and-contrast-only',pass:true,issues:[]},id+' dialogue');
  }
});

test('ComfyUI component sizes and style recipes align with 32px constraints and all presets',()=>{
  for(const key of Object.keys(UI_COMPONENTS)){
    const s=UI_COMPONENT_SIZES[key];
    assert.ok(s&&s.width>=256&&s.width<=2048&&s.width%32===0,key+' width');
    assert.ok(s.height>=256&&s.height<=2048&&s.height%32===0,key+' height');
  }
  assert.equal(UI_STYLE_RECIPES.length,GALGAME_UI_PRESETS.length);
  for(const p of GALGAME_UI_PRESETS){
    const r=UI_STYLE_RECIPES.find(x=>x.id===p.id);
    assert.ok(r&&r.uiBrief.length>30&&r.titleBrief.length>20&&r.coverBrief.length>20,p.id+' recipe');
  }
});

test('renderer carries selected original material skin and inherits preset panel/text when dialogueStyle is unset',async()=>{
  const makeDom=()=>{
    const mk=tag=>({tag,dataset:{},style:{setProperty(k,v){this[k]=v;}},children:[],classList:{toggle(){},add(){}},setAttribute(){},append(...n){this.children.push(...n);},replaceChildren(){this.children=[];},className:''});
    globalThis.document={createElement:mk};
    return mk('div');
  };
  const prevDoc=globalThis.document;
  try{
    const root=makeDom();
    for(const id of ['sugar-ribbon','velvet-gilt','swiss-mist','uncanny-abyss','clinical-glitch','retro-terminal']){
      const design=normalizeGameUI(makeGalgameUIDesignPreset(id,'测试'));
      assert.ok(await validateGameUI({hasAsset:async()=>true},design,[]));
      mountGameUI(root,design,{screen:'ingame',dialogue:{speaker:'夏织',text:'测试台词'},dialogueStyle:{dialogueOpacity:0.92},typographyStyle});
      assert.equal(root.dataset.designPreset,id);
      const dlg=root.children.find(c=>c.dataset.action==='dialogue');
      assert.ok(dlg,'dialogue rendered');
      assert.notEqual(dlg.style.background,'rgba(255,255,255,0.92)',id+' should not fall back to white box');
      assert.ok(dlg.children[1].style.cssText.includes(design.theme.text),id+' dialogue line uses preset ink');
    }
    const custom=normalizeGameUI(makeGalgameUIDesignPreset('analog-mystery','雨夜电台'));
    for(const e of custom.screens.ingame.elements)e.id='model-'+e.id;
    custom.theme.dialogueSkin={url:'/skin.png'};
    mountGameUI(root,custom,{screen:'ingame',dialogueStyle:{backgroundColor:'#123456',dialogueOpacity:.9}});
    assert(root.children.some(c=>c.className==='preset-hud-bar'),'model-generated IDs keep responsive grouping');
    const skinned=root.children.find(c=>c.dataset.action==='dialogue');assert.equal(skinned.children[0].src,'/skin.png');assert.equal(skinned.style.background,'transparent');
    custom.screens.title.elements=[{id:'art',kind:'image',visible:true,label:'雨夜电台',asset:{url:'/art.png'}}];
    mountGameUI(root,custom,{screen:'title'});const art=root.children.find(c=>c.dataset.uiElement==='art');assert.equal(art.children.length,1);assert.equal(art.children[0].alt,'雨夜电台');
    mountGameUI(root,{...defaultGameUI(),screens:{title:{elements:[]}}},{screen:'title'});
    assert.equal(Object.hasOwn(root.dataset,'designPreset'),false);
  }finally{
    globalThis.document=prevDoc;
  }
});

test('design audit finds collisions and low contrast without changing saved UI',()=>{
  const ui=makeGalgameUIDesignPreset('summer-air','测试作品');
  const bad=structuredClone(ui);
  bad.theme.text='#777777';bad.theme.button='#777777';
  bad.screens.ingame.elements[1].x=bad.screens.ingame.elements[2].x;
  const a=auditGalgameUIDesign(bad);
  assert.equal(a.pass,false);
  assert.ok(a.issues.some(i=>i.code==='button-collision'));
  assert.ok(a.issues.some(i=>i.code==='button-contrast'));
  assert.equal(ui.theme.text,'#fffaf0');
});

test('studio skill activates on UI, palette and complete-game requests only',()=>{
  assert.equal(isGalgameUIDesignRequest('修改开始菜单和对白框布局'),true);
  assert.equal(isGalgameUIDesignRequest('把游戏主题配色改成甜系可爱风'),true);
  assert.equal(isGalgameUIDesignRequest('制作一款完整可玩的 Galgame'),true);
  assert.equal(isGalgameUIDesignRequest('为我做一部完整可玩作品'),true);
  assert.equal(isGalgameUIDesignRequest('修改角色的声音配置'),false);
  assert.equal(galgameUIDesignInstructions('普通剧情修改'),'');
  const instructions=galgameUIDesignInstructions('生成游戏 UI');
  assert.match(instructions,/presetId/);
  assert.match(instructions,/1280×720/);
  assert.match(instructions,/sugar-ribbon/);
  assert.match(instructions,/velvet-gilt/);
  assert.match(instructions,/clinical-glitch/);
  assert.ok(instructions.length>1800);
});

test('audit uses effective dialogue geometry and per-button text colours',()=>{
  const ui=makeGalgameUIDesignPreset('summer-air','布局检查');
  const before=structuredClone(ui);
  const moved=auditGalgameUIDesign(ui,{panel:{x:4,y:80,width:92,height:20}});
  assert.equal(moved.pass,false);
  assert.ok(moved.issues.some(i=>i.code==='dialogue-collision'));
  assert.deepEqual(ui,before);
  ui.theme.button='#ffffff';ui.theme.text='#000000';
  ui.theme.panel='#ffffff';
  assert.equal(auditGalgameUIDesign(ui).pass,true);
  ui.screens.title.elements[1].typography.color='#ffffff';
  assert.ok(auditGalgameUIDesign(ui).issues.some(i=>i.code==='button-contrast'));
  const darkPanelBadText=makeGalgameUIDesignPreset('velvet-gilt','暗底黑字检查');
  assert.ok(auditGalgameUIDesign(darkPanelBadText,{typography:{color:'#151515'}}).issues.some(i=>i.code==='dialogue-contrast'));
});

test('studio HTTP server serves ui-design-presets, ui-prompts and ui-editor modules cleanly',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-ui-static-'));
  const app=await createApp({dataDir:root,seedExample:false});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.server.address().port;
  for(const path of ['/ui-design-presets.mjs','/ui-prompts.mjs','/ui-editor.mjs','/ui.css','/asset-catalog.mjs','/dedicated-workspace.css']){
    const res=await fetch(base+path);
    assert.equal(res.status,200,path);
  }
});
