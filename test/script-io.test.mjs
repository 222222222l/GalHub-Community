import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,importScript,projectState,restructureShots} from '../server/engine.mjs';
import {validateScript,exportScript} from '../server/script-format.mjs';
import {analyzeScript,compileScriptPlan,sourceParagraphs} from '../server/script-import.mjs';
import {playbackStory} from '../server/playback.mjs';
import {permitted} from '../server/auth.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
const shot=(id,content,choices=[])=>({id,title:id,location:'车站',messages:[{role:'narrator',content},{role:'character',characterId:'mio',content:'澪：我们走吧。'}],choices});
const source=()=>({format:'galgame-script',version:1,title:'分支剧本',characters:[{id:'mio',name:'澪'}],worldlines:[
 {id:'main',name:'主线',shots:[shot('opening','雨停了。'),shot('fork','来到岔口。',[{label:'去港口'},{label:'去车站'}])]},
 {id:'harbor',name:'港口',parentId:'main',forkShotId:'fork',entryChoice:'去港口',shots:[shot('opening','雨停了。'),shot('fork','来到岔口。',[{label:'去港口'},{label:'去车站'}]),shot('sea','海边。')]},
 {id:'station',name:'车站',parentId:'main',forkShotId:'fork',entryChoice:'去车站',shots:[shot('opening','雨停了。'),shot('fork','来到岔口。',[{label:'去港口'},{label:'去车站'}]),shot('rail','火车来了。')]}
]});
async function setup(t){const root=await mkdtemp(join(tmpdir(),'script-io-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();const p=await createProject(store,{title:'验收',premise:'测试',characters:[]});return {store,p};}
const content=s=>s.worldlines.filter(w=>w.shots.length).map(w=>({name:w.name,shots:w.shots.map(s=>({title:s.title,messages:s.messages.map(({origin,...m})=>m),choices:s.choices,ending:s.ending}))}));
test('atomic append preserves existing worldlines and round-trips every speaker and nested playback link',async t=>{
 const {store,p}=await setup(t);const before=await store.get('projects',p.id);const r=await importScript(store,p.id,{revision:0,script:source()});
 const raw=await store.get('projects',p.id);assert.deepEqual(raw.sessions[0],before.sessions[0]);
 const playback=playbackStory(raw,r.sessionId);assert.equal(playback.sessions.length,3);assert.ok(playback.branches[r.sessionId][1].every(c=>c.target));
 const exported=validateScript(exportScript(raw)),p2=await createProject(store,{title:'第二份',premise:'复验',characters:[]});
 const second=await importScript(store,p2.id,{revision:0,script:exported});const after=await store.get('projects',p2.id);
 assert.deepEqual(content(exportScript(after)),content(exported));assert.equal(playbackStory(after,second.sessionId).sessions.length,3);
 await assert.rejects(importScript(store,p.id,{revision:0,script:source()}),/已更新/);
 assert.deepEqual(await store.get('projects',p.id),raw);
});
test('schema rejects cycles, missing fork, unknown speakers and malformed messages',()=>{
 for(const modify of [s=>s.worldlines[0].parentId='harbor',s=>s.worldlines[1].forkShotId='missing',s=>s.worldlines[1].parentId='missing',s=>s.worldlines[0].shots[0].messages[1].characterId='unknown',s=>s.worldlines[0].shots[0].messages[0].role='system',s=>s.worldlines[1].shots.shift(),s=>s.worldlines[1].entryChoice='不存在']){const s=source();modify(s);assert.throws(()=>validateScript(s));}
});
test('role ID conflicts leave the project unchanged',async t=>{
 const {store,p}=await setup(t);await importScript(store,p.id,{revision:0,script:source()});const before=await store.get('projects',p.id),s=source();s.characters[0].name='同 ID 的另一人';await assert.rejects(importScript(store,p.id,{revision:1,script:s}),/冲突/);assert.deepEqual(await store.get('projects',p.id),before);
});
test('merged author shots retain internal decisions and origin-based branch links on JSON round trip',async t=>{
 const {store,p}=await setup(t);const r=await importScript(store,p.id,{revision:0,script:source()});let raw=await store.get('projects',p.id);const frames=projectState(raw.sessions.find(s=>s.id===r.sessionId)).frames;
 await restructureShots(store,p.id,{revision:raw.revision,sessionId:r.sessionId,turnId:frames[0].id,operation:'merge',lineIndex:frames[0].scene.lines.length-1});
 raw=await store.get('projects',p.id);const exported=validateScript(exportScript(raw)),p2=await createProject(store,{title:'合并往返',premise:'回放验证',characters:[]});
 const result=await importScript(store,p2.id,{revision:0,script:exported});const story=playbackStory(await store.get('projects',p2.id),result.sessionId);assert.equal(story.sessions.length,3);assert.ok(story.branches[result.sessionId].flat().every(c=>c.target));
});
const plan=()=>({title:'导入',characters:[{id:'mio',name:'澪'}],worldlines:[{id:'main',name:'主线',shots:[{id:'one',title:'开场',location:'车站',ranges:[{from:0,to:0,speaker:'narrator'},{from:1,to:1,speaker:'mio'}]}]}]});
test('model only supplies structure; text is preserved and omission/reordering is rejected',()=>{
 const rows=sourceParagraphs('雨停了。\n澪：走吧！');const out=compileScriptPlan(plan(),rows);assert.deepEqual(out.worldlines[0].shots[0].messages.map(m=>m.content),rows);
 const p=plan();p.worldlines[0].shots[0].ranges.pop();assert.throws(()=>compileScriptPlan(p,rows),/漏掉/);
 const q=plan();q.worldlines[0].shots[0].ranges.reverse();assert.throws(()=>compileScriptPlan(q,rows),/顺序/);
 assert.throws(()=>sourceParagraphs('x'.repeat(60001)),/60000/);
});
test('one bounded repair after incomplete model result, with no project mutation',async()=>{
 let calls=0;const result=await analyzeScript('雨停了。\n澪：走吧！',{provider:'pi'},{generateFn:async()=>({text:++calls===1?'{}':JSON.stringify(plan()),provider:'pi',model:'fixture'})});assert.equal(calls,2);assert.ok(result.provenance.repaired);
 await assert.rejects(analyzeScript('原文',{provider:'pi'},{generateFn:async()=>({text:'{}'})}),/未写入项目/);
});
test('HTTP inspection/import/export uses auth and persists JSON',async t=>{
 const {store}=await setup(t);const app=await createApp({dataDir:store.root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));});const base='http://127.0.0.1:'+app.server.address().port;
 const boot=await (await fetch(base+'/api/bootstrap')).json(),p=(await app.store.list('projects'))[0];
 const req=async(path,body)=>fetch(base+'/api/projects/'+p.id+'/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':boot.token},body:JSON.stringify(body)});
 assert.equal((await req('script-inspect',{script:source()})).status,200);
 assert.equal((await req('script-import',{revision:0,script:source()})).status,200);
 const response=await fetch(base+'/api/projects/'+p.id+'/script-export');assert.equal(response.status,200);assert.equal((await response.json()).worldlines.length,4);
 assert.equal(permitted('editor','/api/projects/x/script-import','POST'),true);assert.equal(permitted('viewer','/api/projects/x/script-import','POST'),false);
});
