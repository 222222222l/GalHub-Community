import {audioAssetVolume,voicePlaybackVolume} from '../web/staging.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {createGameUIActions} from '../web/game-ui-actions.mjs';
import {createAudioLayers} from '../web/audio-layers.mjs';
import {createDialogueAudio} from '../web/voice-player.mjs';
import {runPublishedGame} from '../web/published-game.mjs';
import {defaultGameUI,placeUIElement} from '../web/ui-config.mjs';
import {resolveStage,actorStyle,dialogueStyle,createPortraitStage,dynamicModelForActor} from '../web/staging.mjs';
import {typographyStyle} from '../web/typography.mjs';
import {mountGameUI} from '../web/game-ui-player.mjs';

test('associated actions support slots, latest continue, mode switching, settings and overlays',()=>{
  const dom=playerDOM(),config=defaultGameUI(),frames=[{scene:{lines:[{text:'一'},{text:'二'}]}},{scene:{lines:[{text:'三'}]}}];
  let position={index:0,line:0},screen='title',hidden=false,preferences;
  const create=runInNewContext('('+createGameUIActions.toString()+')',dom.globals);
  const actions=create({host:dom.host,config,key:'test',frames,getPosition:()=>position,seek:p=>position=p,next:()=>position={index:1,line:0},onScreen:s=>screen=s,onHide:()=>hidden=!hidden,onPreferences:p=>preferences=p,gallery:[{url:'asset'}]});
  const button=label=>dom.host.querySelectorAll('button').find(b=>b.textContent.includes(label));
  actions.action('new');assert.equal(screen,'ingame');position={index:0,line:1};actions.action('save');button('槽位 1').click();
  position={index:1,line:0};actions.action('title');actions.action('continue');assert.equal(position.index,0);assert.equal(position.line,1);assert.equal(screen,'ingame');
  actions.action('quicksave');position={index:1,line:0};actions.action('quickload');assert.equal(position.line,1);
  position={index:1,line:0};actions.action('load');button('槽位 1').click();assert.equal(position.index,0);
  actions.action('auto');assert.equal([...dom.timers.values()][0].ms,3000);actions.action('skip');assert.equal(dom.timers.size,1);assert.equal([...dom.timers.values()][0].ms,90);actions.action('skip');assert.equal(dom.timers.size,0);
  actions.action('hide');assert.equal(hidden,true);actions.action('settings');button('声音').click();button('声音：开启').click();assert.equal(preferences.sound,false);
  const input=dom.host.querySelectorAll('input').find(i=>i.dataset.setting==='bgmVolume');input.value='0.35';input.onchange();assert.equal(preferences.bgmVolume,0.35);assert.equal(JSON.parse(dom.storage.get('test:settings')).bgmVolume,0.35);
  position={index:0,line:0};actions.observeLine(true);actions.action('history');assert.ok(dom.host.querySelector('.ui-runtime-panel').textContent.includes('旁白：一'));assert.ok(!dom.host.querySelector('.ui-runtime-panel').textContent.includes('旁白：三'));
  actions.action('credits');assert.ok(dom.host.querySelector('.ui-runtime-overlay'));actions.action('gallery');assert.equal(dom.host.querySelector('.ui-runtime-panel').querySelectorAll('img').length,1);
  actions.action('fullscreen');assert.equal(dom.document.fullscreenElement,dom.host);actions.action('fullscreen');assert.equal(dom.document.fullscreenElement,null);
  actions.action('auto');actions.dispose();assert.equal(dom.timers.size,0);assert.equal(dom.host.querySelector('.ui-runtime-overlay'),null);assert.deepEqual(dom.errors,[]);
});

test('export player starts at title, advances one line per click and follows real choice routes',()=>{
  const dom=playerDOM(),config=defaultGameUI();config.screens.title.elements=[{...placeUIElement({label:'开始'},30,30),action:'new'}];
  const first={id:'first',assets:{},scene:{title:'开场',location:'海边',lines:[{text:'第一句',speaker:'narrator'},{text:'第二句',speaker:'narrator'}],choices:[{label:'向右'}],media:{}}};
  const final={id:'right',action:'向右',assets:{},scene:{title:'右路',location:'街道',lines:[{text:'右路终点',speaker:'narrator'}],choices:[],ending:'右路',media:{}}};
  const data={projectId:'p',preview:true,title:'test',characters:[],sessionId:'main',gameUI:config,assets:{},sessions:[{id:'main',frames:[first]},{id:'fork',frames:[first,final]}],branches:{main:[[{label:'向右',target:{sessionId:'fork',index:1,line:0}},{label:'向左',target:null}]],fork:[[],[]]}};
  const json=dom.append(dom.document.body,'script','story-data');json.textContent=JSON.stringify(data);
  const script='('+runPublishedGame.toString()+')('+[resolveStage,actorStyle,dialogueStyle,typographyStyle,mountGameUI,createGameUIActions,createDialogueAudio,createAudioLayers,createPortraitStage,dynamicModelForActor].map(fn=>fn.toString()).join(',')+',undefined,undefined,'+audioAssetVolume.toString()+','+voicePlaybackVolume.toString()+')';runInNewContext(script,dom.globals);
  assert.ok(dom.host.classList.contains('ui-title-screen'));dom.host.querySelector('[data-action="new"]').click();assert.ok(!dom.host.classList.contains('ui-title-screen'));
  assert.equal(dom.document.getElementById('text').textContent,'第一句');dom.document.getElementById('text').click();assert.equal(dom.document.getElementById('text').textContent,'第二句');
  const choices=dom.document.getElementById('published-choices');assert.equal(choices.children.length,2);assert.equal(choices.children[1].disabled,true);choices.children[0].click();assert.equal(dom.document.getElementById('text').textContent,'右路终点');
  dom.document.getElementById('save').click();const save=JSON.parse([...dom.storage].find(([key])=>key.endsWith(':quick'))[1]);assert.equal(save.sessionId,'fork');assert.ok([...dom.storage.keys()].every(k=>k.startsWith('gal-preview-')));assert.deepEqual(dom.errors,[]);
});


test('a partial custom HUD keeps navigation, audio and saves, with synchronized auto states',()=>{
  const dom=playerDOM(),config=defaultGameUI();
  config.screens.ingame.elements=[{...placeUIElement({label:'自动'},10,90),action:'auto'}];
  const f={id:'one',assets:{},scene:{title:'开场',location:'海边',lines:[{text:'一',speaker:'narrator'},{text:'二',speaker:'narrator'}],choices:[],media:{}}};
  const data={projectId:'p',title:'test',characters:[],sessionId:'main',gameUI:config,assets:{},sessions:[{id:'main',frames:[f]}],branches:{main:[[]]}};
  dom.append(dom.document.body,'script','story-data').textContent=JSON.stringify(data);
  runInNewContext('('+runPublishedGame.toString()+')('+[resolveStage,actorStyle,dialogueStyle,typographyStyle,mountGameUI,createGameUIActions,createDialogueAudio,createAudioLayers,createPortraitStage,dynamicModelForActor].map(fn=>fn.toString()).join(',')+',undefined,undefined,'+audioAssetVolume.toString()+','+voicePlaybackVolume.toString()+')',dom.globals);
  const $=id=>dom.document.getElementById(id);
  assert.equal($('nav').hidden,true,'title screen has no game toolbar');$('ui-fallback').click();
  assert.equal($('nav').hidden,false);assert.equal($('auto').hidden,true,'only the authored action replaces its fallback');
  for(const id of ['prev','next','sound','save','load','fullscreen'])assert.equal($(id).hidden,false,id+' remains available');
  assert.equal($('prev').disabled,true);assert.equal($('next').disabled,false);
  dom.host.querySelector('[data-action="auto"]').click();assert.equal(dom.host.querySelector('[data-action="auto"]').getAttribute('aria-pressed'),'true');
  assert.equal(dom.timers.size,1);[...dom.timers.values()][0].fn();
  assert.equal($('text').textContent,'二');assert.equal($('next').disabled,true);assert.equal($('auto').disabled,true);assert.equal(dom.timers.size,0);
  assert.equal(dom.host.querySelector('[data-action="auto"]').getAttribute('aria-pressed'),'false');
  $('prev').click();assert.equal($('text').textContent,'一');assert.equal($('auto').disabled,false);
  $('sound').click();assert.equal($('sound').getAttribute('aria-pressed'),'false');assert.equal($('text').textContent,'一','a control click never advances dialogue');
  $('load').click();const emptySlots=dom.host.querySelectorAll('button').filter(b=>b.textContent.includes('槽位'));
  assert.equal(emptySlots.length,6);assert.ok(emptySlots.every(b=>b.disabled));assert.deepEqual(dom.errors,[]);
});
