import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {createTextReveal} from '../web/text-reveal.mjs';
import {createGameUIActions} from '../web/game-ui-actions.mjs';
import {runPublishedGame} from '../web/published-game.mjs';
import {defaultGameUI,traditionalUITemplate} from '../web/ui-config.mjs';
import {validateGameUI} from '../server/game-ui.mjs';
import {resolveStage,actorStyle,dialogueStyle,createPortraitStage,dynamicModelForActor,audioAssetVolume,voicePlaybackVolume} from '../web/staging.mjs';
import {typographyStyle} from '../web/typography.mjs';
import {mountGameUI} from '../web/game-ui-player.mjs';
import {createDialogueAudio} from '../web/voice-player.mjs';
import {createAudioLayers} from '../web/audio-layers.mjs';

test('text reveal handles graphemes, remounts, completion, fades and cancellation',()=>{
  const dom=playerDOM(),a=dom.document.createElement('p'),b=dom.document.createElement('p');let now=0,tick,completed=0,cancelled=0;
  const r=createTextReveal({clock:()=>now,schedule:fn=>(tick=fn,1),cancel:()=>cancelled++,onComplete:()=>completed++});
  const show=(id,effect='typewriter',targets=[a])=>r.show({id,value:'你👩‍💻好',targets,effect,charactersPerSecond:10});
  show('1');assert.equal(a.textContent,'');now=200;tick();assert.equal(a.textContent,'你👩‍💻');
  show('1','typewriter',[b]);assert.equal(b.textContent,'你👩‍💻');assert.equal(r.finish(),true);assert.equal(b.textContent,'你👩‍💻好');assert.equal(completed,1);assert.equal(r.finish(),false);
  show('2','crossfade');now+=60;tick();assert.ok(Number(a.style.opacity)<1);now+=500;tick();assert.equal(r.busy(),false);assert.equal(a.style.opacity,'1');
  show('3','fade');r.dispose();assert.equal(r.busy(),false);assert.ok(cancelled>=3);
});

function player(overrides={}){
  const dom=playerDOM();let now=0;const config=defaultGameUI();
  const first={id:'first',assets:{},scene:{title:'开场',location:'海边',lines:[{speaker:'a',text:'第一句长文字'},{speaker:'a',text:'第二句分支'}],choices:[],media:{}}};
  const last={id:'last',assets:{},scene:{title:'结局',location:'海边',lines:[{speaker:'a',text:'路线终点'}],choices:[],ending:'完成',media:{}}};
  const data={projectId:'p',sessionId:'main',title:'test',gameUI:config,characters:[{id:'a',name:'角色'}],assets:{},sessions:[{id:'main',frames:[first]},{id:'fork',frames:[last]}],branches:{main:[[{label:'前进',target:{sessionId:'fork',index:0,line:0}}]],fork:[[]]}};
  Object.assign(data,overrides);dom.append(dom.document.body,'script','story-data').textContent=JSON.stringify(data);
  const functions=[resolveStage,actorStyle,dialogueStyle,typographyStyle,mountGameUI,createGameUIActions,createDialogueAudio,createAudioLayers,createPortraitStage,dynamicModelForActor];
  runInNewContext('('+runPublishedGame.toString()+')('+functions.map(f=>f.toString()).join(',')+',undefined,undefined,'+audioAssetVolume.toString()+','+voicePlaybackVolume.toString()+',undefined,'+createTextReveal.toString()+')',{...dom.globals,Date:class extends Date{static now(){return now;}}});
  const $=id=>dom.document.getElementById(id),button=t=>dom.host.querySelectorAll('button').find(b=>b.textContent===t);
  return {...dom,$,button,tick(ms){now+=ms;for(const {fn} of [...dom.timers.values()])fn();}};
}

test('frozen chapter stops sound and autoplay, shows continued exit, returns title and isolates version saves',()=>{
  const frame={id:'chapter-turn',assets:{},scene:{title:'章节',location:'海边',lines:[{speaker:'a',text:'本章最后一句'}],choices:[],ending:null,media:{}}};
  const p=player({episode:{id:'chapter',versionId:'v2',status:'release',exit:{kind:'continued',label:'本集待续'},playback:{states:{}}},sessions:[{id:'main',frames:[frame]}],branches:{main:[[]]}});
  p.$('ui-fallback').click();p.$('auto').click();p.$('text').click();assert.ok(p.$('episode-exit'));assert.match(p.$('episode-exit').textContent,/本集待续/);assert.equal(p.$('music').paused,true);assert.equal(p.$('effect').paused,true);assert.ok(![...p.timers.values()].some(t=>t.ms===3000));
  p.button('返回标题').click();assert.equal(p.$('episode-exit'),null);assert.ok(p.storage.size);assert([...p.storage.keys()].some(k=>k.includes('-v2')));assert.deepEqual(p.errors,[]);
});

test('published reader completes before advancing, gates choices and shares one quick slot across routes',()=>{
  const p=player();p.$('ui-fallback').click();assert.equal(p.$('text').textContent,'');
  p.$('text').click();assert.equal(p.$('text').textContent,'第一句长文字');p.$('text').click();assert.equal(p.$('text').textContent,'');assert.equal(p.$('published-choices').hidden,true);
  p.$('text').click();assert.equal(p.$('text').textContent,'第二句分支');assert.equal(p.$('published-choices').hidden,false);
  p.$('save').click();p.button('关闭').click();p.button('前进').click();p.$('text').click();assert.equal(p.$('text').textContent,'路线终点');
  p.$('quickload').click();p.$('text').click();assert.equal(p.$('text').textContent,'第二句分支');
  p.button('前进').click();p.$('save').click();assert.equal([...p.storage.keys()].filter(k=>k.endsWith(':quick')).length,1);assert.equal(JSON.parse([...p.storage].find(([k])=>k.endsWith(':quick'))[1]).sessionId,'fork');
  p.$('history').click();assert.ok(p.host.querySelector('.ui-runtime-panel').textContent.includes('路线终点'));assert.deepEqual(p.errors,[]);
});

test('auto waits for text and preserves choice continuation; settings persist and bound sound gains',()=>{
  const p=player();p.$('ui-fallback').click();p.$('auto').click();
  const auto=[...p.timers.values()].find(t=>t.ms===3000);auto.fn();assert.equal(p.$('text').textContent,'');
  p.$('settings').click();const setting=name=>p.host.querySelectorAll('input,select').find(i=>i.dataset.setting===name);
  setting('continueAutoAfterChoice').checked=true;setting('continueAutoAfterChoice').onchange();
  p.button('声音').click();setting('masterVolume').value='.5';setting('masterVolume').onchange();setting('bgmVolume').value='.4';setting('bgmVolume').onchange();
  assert.equal(p.$('music').volume,.4*.5*.4);p.button('关闭').click();p.$('auto').click();p.tick(4000);p.tick(4000);
  assert.equal(p.$('published-choices').hidden,false);assert.ok(![...p.timers.values()].some(t=>t.ms===3000),'pauses at choice');
  p.button('前进').click();assert.ok([...p.timers.values()].some(t=>t.ms===3000),'resumes after explicit choice');
  const saved=JSON.parse([...p.storage].find(([k])=>k.endsWith(':settings'))[1]);assert.equal(saved.masterVolume,.5);assert.equal(saved.continueAutoAfterChoice,true);assert.deepEqual(p.errors,[]);
});

test('read-only skip stops on unseen lines; seen text can be skipped',()=>{
  const p=player();p.$('ui-fallback').click();p.$('skip').click();[...p.timers.values()].find(t=>t.ms===90).fn();assert.ok(![...p.timers.values()].some(t=>t.ms===90));
  p.$('text').click();p.$('text').click();p.$('text').click();p.$('prev').click();p.$('skip').click();[...p.timers.values()].find(t=>t.ms===90).fn();assert.equal(p.$('text').textContent,'第二句分支');assert.deepEqual(p.errors,[]);
});

test('built-in traditional templates validate without assets and contain full reading controls',async()=>{
  const c=defaultGameUI();for(const screen of ['title','ingame'])c.screens[screen].elements=traditionalUITemplate(screen);
  const result=await validateGameUI({hasAsset:async()=>true},c,[],'p');
  for(const action of ['dialogue','quicksave','quickload','history','settings','fullscreen'])assert.ok(result.screens.ingame.elements.some(e=>e.action===action));
});
