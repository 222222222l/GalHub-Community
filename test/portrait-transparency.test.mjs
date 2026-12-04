import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createPortraitStage} from '../web/staging.mjs';
import {live2DPlayerDocument} from '../server/live2d-player.mjs';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';

for (const offline of [false,true]) test(`dynamic portrait pins transparent iframe color scheme across theme changes (${offline?'offline':'hosted'})`,async()=>{
  const {document,globals}=playerDOM(),host=document.createElement('div');document.body.append(host);
  host.insertBefore=(node,before)=>{node.remove();node.parentElement=host;const i=before?host.children.indexOf(before):host.children.length;host.children.splice(i,0,node);};
  const timers=new Map();let timer=0;
  const create=runInNewContext('('+createPortraitStage.toString()+')',{...globals,AbortController,setTimeout:fn=>{timers.set(++timer,fn);return timer;},clearTimeout:id=>timers.delete(id)});
  const playerDocument=offline?await live2DPlayerDocument():undefined;
  const model={id:'model',name:'角色',sourceAsset:{filename:'actor.psd',width:400,height:800},rig:{}};
  const actor={id:'actor',label:'角色',asset:{filename:'actor.png'}};
  document.body.style.colorScheme='dark';
  const stage=create({host,actorStyle:()=>'',resolveModel:()=>model,assetUrl:a=>'/assets/'+a.filename,playerDocument});
  try {
    stage.render([actor]);const frame=host.querySelector('iframe');assert.ok(frame);
    if(offline){assert.equal(frame.srcdoc,playerDocument);assert.match(playerDocument,/html\[data-player="1"\]\{color-scheme:light!important\}/);}else assert.equal(frame.src,'/vendor/anime25/index.html?studio=1&player=1');
    for(const scheme of ['dark','light','dark']){
      document.body.style.colorScheme=scheme;stage.render([actor]);
      assert.equal(host.querySelector('iframe'),frame,'theme changes preserve the running model');
      assert.equal(frame.style.colorScheme,'light','embedding scheme matches the player instead of inheriting the editor theme');
      assert.equal(frame.style.background,'transparent');
    }
    stage.render([actor],{enabled:false});assert.equal(host.querySelector('iframe'),null);
    stage.render([actor]);assert.equal(host.querySelector('iframe').style.colorScheme,'light');
  } finally {stage.dispose();}
  assert.equal(timers.size,0);assert.equal(host.children.length,0);
});
