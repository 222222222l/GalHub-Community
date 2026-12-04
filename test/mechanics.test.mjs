import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,forkSession,configureMechanics,viewProject} from '../server/engine.mjs';
import {validateMechanics} from '../server/mechanics.mjs';
import {createMechanicsRuntime} from '../web/mechanics-runtime.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {exportHtml} from '../server/export.mjs';
import {playbackStory} from '../server/playback.mjs';
import {exportScript,validateScript} from '../server/script-format.mjs';
import {chapterSections} from '../web/chapters.mjs';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {runPublishedGame} from '../web/published-game.mjs';
import {createGameUIActions} from '../web/game-ui-actions.mjs';
import {defaultGameUI} from '../web/ui-config.mjs';
import {resolveStage,actorStyle,dialogueStyle,createPortraitStage,dynamicModelForActor,audioAssetVolume,voicePlaybackVolume} from '../web/staging.mjs';
import {typographyStyle} from '../web/typography.mjs';
import {mountGameUI} from '../web/game-ui-player.mjs';
import {createDialogueAudio} from '../web/voice-player.mjs';
import {createAudioLayers} from '../web/audio-layers.mjs';
const base=()=>({enabled:true,stats:[{key:'affinity',name:'好感',min:0,max:100,initial:0,visible:true},{key:'san',name:'SAN',min:0,max:100,initial:100,visible:true}],changes:[{id:'talk',event:'choice',sessionId:'main',turnId:'first',choiceId:'1',updates:[{key:'affinity',operation:'add',value:60},{key:'san',operation:'add',value:-30}]}],triggers:[{id:'together',match:'all',conditions:[{key:'affinity',operator:'gte',value:50},{key:'san',operator:'gte',value:60}],target:{sessionId:'hidden',turnId:'last'}}]});
test('multiple numeric systems clamp, combine conditions, restore once state and reset',()=>{
 const c=validateMechanics(base()),r=createMechanicsRuntime(c),choice={event:'choice',sessionId:'main',turnId:'first',choiceId:'1'};
 const before=r.save();assert.equal(r.step({...choice,event:'enter'}),null);assert.equal(r.step(choice).target.sessionId,'hidden');assert.deepEqual(r.values(),{affinity:60,san:70});assert.equal(r.step(choice),null);assert.equal(r.values().affinity,60);
 const after=r.save();r.restore(before);assert.equal(r.values().affinity,0);assert.equal(r.step(choice).ruleId,'together');r.restore(after);assert.equal(r.step(choice),null);r.reset();assert.deepEqual(r.values(),{affinity:0,san:100});
 c.changes[0].updates=[{key:'affinity',operation:'set',value:1000},{key:'san',operation:'add',value:-1000}];c.triggers[0].match='any';const other=createMechanicsRuntime(c);assert.ok(other.step(choice));assert.deepEqual(other.values(),{affinity:100,san:0});
 c.enabled=false;assert.equal(createMechanicsRuntime(c).step(choice),null);
});
test('invalid numeric keys, values, references and empty conditions are rejected',()=>{
 const c=base();for(const mutate of [c=>c.stats.push(c.stats[0]),c=>c.stats[0].key='constructor',c=>c.stats[0].initial=Infinity,c=>c.stats[0].min=5,c=>c.changes[0].updates[0].key='absent',c=>c.triggers[0].conditions=[],c=>c.triggers[0].ending='also ending']){const bad=structuredClone(c);mutate(bad);assert.throws(()=>validateMechanics(bad));}
});
test('engine, assistant, package and offline export share durable mechanics and chapter metadata',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-mechanics-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();
 let p=await createProject(store,{title:'玩法测试',premise:'站台',style:'',characters:[]}),sid=p.sessions[0].id;
 const scene=(title,extra={})=>({title,location:'站台',lines:[{speaker:'narrator',text:title}],choices:[],continuation:true,stateDelta:{},media:{},...extra});
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:scene('第一章',{chapter:'相遇',chapterEnd:true,choices:['相信','离开']})});const first=p.sessions[0].frames[0].id;
 p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:-1,name:'隐藏路线'});const hidden=p.sessions[1].id;
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:hidden,scene:scene('隐藏终点',{chapter:'回响',ending:'共同结局'})});const last=p.sessions[1].frames[0].id;
 const c=base();c.changes[0].sessionId=sid;c.changes[0].turnId=first;c.triggers[0].target={sessionId:hidden,turnId:last};
 const execute=createStudioTools({store,queue:{},getSettings:()=>({}),projectId:p.id,scope:'project',role:'editor'});
 const result=await execute('game_mechanics',{revision:p.revision,config:c});p=viewProject(await store.get('projects',p.id));assert.equal(result.revision,p.revision);
 assert.equal((await execute('game_inspect',{section:'mechanics'})).config.stats.length,2);
 await assert.rejects(execute('game_mechanics',{revision:p.revision-1,config:c}),/更新/);
 await assert.rejects(execute('game_mechanics',{projectId:'other',revision:p.revision,config:c}),/权限/);
 const invalid=structuredClone(c);invalid.triggers[0].target.turnId='absent';await assert.rejects(configureMechanics(store,p.id,{revision:p.revision,config:invalid}),/镜头不存在/);
 const raw=await store.get('projects',p.id);assert.equal(raw.projectEvents.at(-1).type,'mechanics.configured');
 const story=playbackStory(raw,sid);assert.ok(story.sessions.some(s=>s.id===hidden));const html=await exportHtml(store,raw,sid);assert.ok(html.includes('createMechanicsRuntime'));assert.ok(html.includes('"affinity"'));
 const pkg=await exportProjectPackage(store,raw),inspected=await inspectProjectPackage(store,pkg);assert.deepEqual(inspected.project.mechanics,p.mechanics);
 const script=validateScript(exportScript(raw));assert.equal(script.worldlines[0].shots[0].chapter,'相遇');assert.equal(script.worldlines[0].shots[0].chapterEnd,true);assert.equal((await execute('game_inspect',{section:'chapters',sessionId:sid})).chapters[0].name,'相遇');
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:scene('新章')});assert.equal(p.sessions[0].frames[1].scene.chapter,'新章');assert.equal(chapterSections(p.sessions[0].frames).length,2);
});
function player(c){
 const config=defaultGameUI();const frame=(id,ending)=>({id,assets:{},scene:{title:id,location:'海边',lines:[{speaker:'narrator',text:id}],choices:id==='first'?[{id:'1',label:'相信'},{id:'2',label:'离开'}]:[],ending,media:{}}});
 const data={projectId:'p',sessionId:'main',title:'test',gameUI:config,mechanics:c,characters:[],assets:{},sessions:[{id:'main',frames:[frame('first')]},{id:'hidden',frames:[frame('last','共同结局')]}],branches:{main:[[{label:'相信',target:null},{label:'离开',target:null}]],hidden:[[]]}};
 return mountPlayer(data);
}
function mountPlayer(data){
 const dom=playerDOM();
 dom.append(dom.document.body,'script','story-data').textContent=JSON.stringify(data);
 const functions=[resolveStage,actorStyle,dialogueStyle,typographyStyle,mountGameUI,createGameUIActions,createDialogueAudio,createAudioLayers,createPortraitStage,dynamicModelForActor];
 runInNewContext('('+runPublishedGame.toString()+')('+functions.map(f=>f.toString()).join(',')+',undefined,undefined,'+audioAssetVolume.toString()+','+voicePlaybackVolume.toString()+',undefined,undefined,'+createMechanicsRuntime.toString()+')',dom.globals);
 return {...dom,$:id=>dom.document.getElementById(id),button:t=>dom.host.querySelectorAll('button').find(b=>b.textContent===t)};
}
test('actual published player handles numeric-only choices, HUD, save/load, redraw and new game',()=>{
 const p=player(base());assert.equal(p.$('mechanics-hud').style.display,'none');p.$('ui-fallback').click();assert.equal(p.$('mechanics-hud').style.display,'grid');assert.match(p.$('mechanics-hud').textContent,/好感 · 0/);p.$('save').click();p.button('关闭').click();
 assert.equal(p.button('相信').disabled,false);p.button('相信').click();assert.equal(p.$('text').textContent,'last');assert.match(p.$('mechanics-hud').textContent,/好感 · 60/);
 // Saved position also restores the numeric values and fired trigger set across routes.
 p.$('quickload').click();assert.equal(p.$('text').textContent,'first');assert.match(p.$('mechanics-hud').textContent,/好感 · 0/);p.button('相信').click();assert.match(p.$('mechanics-hud').textContent,/SAN · 70/);
 p.$('sound').click();assert.match(p.$('mechanics-hud').textContent,/好感 · 60/);p.button('返回标题页').click();assert.equal(p.$('mechanics-hud').style.display,'none');p.$('ui-fallback').click();assert.equal(p.$('mechanics-hud').style.display,'grid');assert.match(p.$('mechanics-hud').textContent,/好感 · 0/);assert.deepEqual(p.errors,[]);
});
test('numeric ending stops navigation and uses the shared ending overlay',()=>{
 const c=base();c.triggers[0]={id:'ending',match:'any',conditions:[{key:'affinity',operator:'gte',value:50}],ending:'理智的代价'};const p=player(c);p.$('ui-fallback').click();p.button('相信').click();assert.equal(p.$('next').disabled,true);assert.ok(p.host.querySelector('.ui-runtime-panel').textContent.includes('理智的代价'));assert.equal(p.$('published-choices').hidden,true);assert.deepEqual(p.errors,[]);
});

test('G0 legacy relay project and pre-plugin quicksave replay identically in preview and offline publication', async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-relay-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const store=new Store(root);
 await store.init();
 const input=await readFile(new URL('../resources/acceptance/g0-relay-project.json',import.meta.url));
 const checkpoint=JSON.parse(await readFile(new URL('./fixtures/g0-relay-quicksave.json',import.meta.url),'utf8'));
 const {project,summary}=await inspectProjectPackage(store,input);
 assert.equal(summary.legacy,true);
 const startId=project.sessions[0].id;
 for(const preview of [true,false]){
   const html=await exportHtml(store,project,startId,{preview});
   const data=JSON.parse(html.match(/<script type="application\/json" id="story-data">([^<]+)<\/script>/)[1]);
   assert.equal(data.preview,preview);
   const slot='gal-'+(preview?'preview':'published')+'-'+project.id+'-'+startId+':quick';
   const first=mountPlayer(data);
   first.$('ui-fallback').click();
   assert.equal(first.$('mechanics-hud').textContent,'电量 · 2信号 · 0');
   first.button('接通备用电源').click();
   first.$('save').click();
   const saved=JSON.parse(first.storage.get(slot));
   for(const field of ['sessionId','index','line','mechanicsState']) assert.deepEqual(saved[field],checkpoint[field]);

   for(const [choice,signal,ending] of [['发送求援',3,'救援已应答'],['关闭电台',2,'静默守候']]){
     const reopened=mountPlayer(data);
     reopened.storage.set(slot,JSON.stringify(checkpoint));
     reopened.$('ui-fallback').click();
     reopened.$('quickload').click();
     assert.equal(reopened.$('mechanics-hud').textContent,'电量 · 5信号 · 2');
     reopened.button(choice).click();
     for(let redraw=0;redraw<2;redraw++) reopened.$('sound').click();
     assert.equal(reopened.$('mechanics-hud').textContent,'电量 · 0信号 · '+signal);
     assert.equal(reopened.$('route').textContent,'结局 · '+ending);
     assert.equal(reopened.$('next').disabled,true);
     assert.deepEqual(reopened.errors,[]);
   }
 }
});
