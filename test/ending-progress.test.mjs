import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {runPublishedGame} from '../web/published-game.mjs';
import {createGameUIActions} from '../web/game-ui-actions.mjs';
import {mountGameUI} from '../web/game-ui-player.mjs';
import {defaultGameUI} from '../web/ui-config.mjs';
import {createTextReveal} from '../web/text-reveal.mjs';
import {createDialogueAudio} from '../web/voice-player.mjs';
import {createAudioLayers} from '../web/audio-layers.mjs';
import {resolveStage,actorStyle,dialogueStyle,createPortraitStage,dynamicModelForActor,audioAssetVolume,voicePlaybackVolume} from '../web/staging.mjs';
import {typographyStyle} from '../web/typography.mjs';

const image=filename=>({filename,mime:'image/png',url:filename});
function player({storage=[],initialSession='main',firstCg=false,instant=true}={}){
  const dom=playerDOM(),config=defaultGameUI();
  config.menus.credits='剧本与制作：Carbon\n引擎开发：Codex';
  config.theme.buttonSkin=image('normal.png');config.theme.hoverSkin=image('hover.png');
  const first={id:'start',assets:firstCg?{cg:image('a.png')}:{},shotCues:{1:{stage:{background:image('a.png'),actors:[]}}},scene:{title:'开场',location:'旧书店',lines:['开场','CG 出现','选择路线'].map(text=>({speaker:'narrator',text})),choices:[],media:{}}};
  const end={id:'ending',assets:{cg:image('b.png')},scene:{title:'终章',location:'旧书店',ending:'与你相伴',lines:[{speaker:'narrator',text:'最后一句完整告白'}],choices:[],media:{}}};
  const unreachable={id:'after-end',assets:{},scene:{lines:[{text:'不应越过结局'}]}};
  const gallery=[{id:'cg',title:'CG',entries:[{id:'cg:a.png',sourceFilename:'a.png',title:'相遇',asset:image('replacement.png')},{id:'cg:b.png',title:'相伴',asset:image('b.png')},{id:'cg:c.png',title:'其他路线',asset:image('c.png')}]}];
  const data={projectId:'progress-test',sessionId:initialSession,title:'测试',gameUI:config,characters:[],gallery,assets:Object.fromEntries(['a.png','b.png','c.png','replacement.png','normal.png','hover.png'].map(f=>[f,f])),sessions:[{id:'main',frames:[first]},{id:'fork',frames:[end,unreachable]}],branches:{main:[[{label:'同行',target:{sessionId:'fork',index:0,line:0}}]],fork:[[],[]]}};
  dom.append(dom.document.body,'script','story-data').textContent=JSON.stringify(data);
  for(const [k,v] of storage)dom.storage.set(k,v);
  if(instant)dom.storage.set('gal-published-progress-test-'+initialSession+':settings',JSON.stringify({textEffect:'instant'}));
  const functions=[resolveStage,actorStyle,dialogueStyle,typographyStyle,mountGameUI,createGameUIActions,createDialogueAudio,createAudioLayers,createPortraitStage,dynamicModelForActor];
  runInNewContext('('+runPublishedGame.toString()+')('+functions.map(f=>f.toString()).join(',')+',undefined,undefined,'+audioAssetVolume.toString()+','+voicePlaybackVolume.toString()+',undefined,'+createTextReveal.toString()+')',dom.globals);
  const $=id=>dom.document.getElementById(id),button=text=>dom.host.querySelectorAll('button').find(b=>b.textContent===text);
  return {...dom,$,button};
}

test('ending waits for final text, shows credits and returns to title without advancing past ending',()=>{
  const p=player({initialSession:'fork',instant:false});
  p.$('ui-fallback').click();assert.equal(p.host.querySelector('.game-ending'),null);
  p.$('text').click();assert.equal(p.$('text').textContent,'最后一句完整告白');
  const ending=p.host.querySelector('.game-ending');assert(ending);
  assert.match(ending.textContent,/与你相伴 · END 达成/);assert.match(ending.textContent,/制作信息.*Carbon.*Codex/s);
  assert.equal(p.timers.size,0);p.button('关闭').click();p.$('text').click();assert.equal(p.$('text').textContent,'最后一句完整告白');
  p.$('title-screen').click();p.$('ui-fallback').click();p.$('text').click();assert(p.host.querySelector('.game-ending'),'reading the ending again produces a completion panel');
  p.button('返回标题页').click();assert(p.host.classList.contains('ui-title-screen'));assert.equal(p.host.querySelector('.ui-runtime-overlay'),null);assert.deepEqual(p.errors,[]);
});

test('CG unlocks at the displayed line cue and survives reload, route changes and a new game',()=>{
  const p=player();
  // Gallery is accessible through the shared actions; expose it using an authored title action.
  const open=()=>{
    const create=runInNewContext('('+createGameUIActions.toString()+')',p.globals);
    const actions=create({host:p.host,config:defaultGameUI(),key:'gallery-slots',progressKey:'gal-published-progress-test',gallery:JSON.parse(p.$('story-data').textContent).gallery,getPosition:()=>({index:0,line:0})});
    actions.action('gallery-cg');return actions;
  };
  let a=open();assert.equal(p.host.querySelectorAll('.gallery-locked').length,3);assert.equal(p.host.querySelector('.gallery-content').querySelectorAll('img').length,0);a.dispose();
  p.$('ui-fallback').click();assert(!p.storage.has('gal-published-progress-test:cg'));
  p.$('next').click();assert.deepEqual(JSON.parse(p.storage.get('gal-published-progress-test:cg')),['cg:a.png']);
  a=open();assert.equal(p.host.querySelectorAll('.gallery-locked').length,2);assert.equal(p.host.querySelector('.gallery-picture img').src,'replacement.png');a.dispose();
  p.$('next').click();assert(p.$('published-choices').children[0].classList.contains('ui-skinned-button'));p.button('同行').click();
  assert(p.host.querySelector('.game-ending'));assert.deepEqual(JSON.parse(p.storage.get('gal-published-progress-test:cg')),['cg:a.png','cg:b.png']);p.button('返回标题页').click();
  p.$('ui-fallback').click();assert.equal(JSON.parse(p.storage.get('gal-published-progress-test:cg')).length,2);
  const restored=player({storage:[...p.storage],initialSession:'fork'});
  const create=runInNewContext('('+createGameUIActions.toString()+')',restored.globals),actions=create({host:restored.host,config:defaultGameUI(),key:'different-route',progressKey:'gal-published-progress-test',gallery:JSON.parse(restored.$('story-data').textContent).gallery,getPosition:()=>({index:0,line:0})});
  actions.action('gallery-cg');assert.equal(restored.host.querySelectorAll('.gallery-locked').length,1);assert.equal(restored.host.querySelectorAll('.gallery-picture').length,2);assert.deepEqual(p.errors,[]);assert.deepEqual(restored.errors,[]);
});

test('title rendering never unlocks the initial CG; unavailable storage keeps session unlocks usable',()=>{
  const p=player({firstCg:true});assert(!p.storage.has('gal-published-progress-test:cg'));
  p.$('ui-fallback').click();assert.deepEqual(JSON.parse(p.storage.get('gal-published-progress-test:cg')),['cg:a.png']);
  const dom=playerDOM();dom.globals.localStorage.setItem=()=>{throw Error('storage blocked');};
  const create=runInNewContext('('+createGameUIActions.toString()+')',dom.globals),actions=create({host:dom.host,config:defaultGameUI(),key:'blocked',frames:[{scene:{ending:'好结局',lines:[{text:'结束'}]}}],gallery:[{id:'cg',entries:[{id:'cg:x.png',asset:image('x.png')}]}],getPosition:()=>({index:0,line:0})});
  actions.observeStage(image('x.png'));actions.action('gallery-cg');assert.equal(dom.host.querySelectorAll('.gallery-locked').length,0);assert.equal(dom.host.querySelectorAll('.gallery-picture').length,1);
  actions.observeLine(true);actions.completeEnding();assert(dom.host.querySelector('.game-ending'));assert.deepEqual(dom.errors,[]);
});
