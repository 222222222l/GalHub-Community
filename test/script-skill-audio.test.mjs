import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {filterAssetItems} from '../web/assets.mjs';
import {scriptSkillBundle} from '../server/script-skill.mjs';
import {validateScript} from '../server/script-format.mjs';
import {analyzeScript} from '../server/script-import.mjs';
import {createProjectFromScript} from '../server/engine.mjs';
import {Store} from '../server/store.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
test('all assets includes music, effects and voice; each kind remains filterable',()=>{
 const list=['bgm','sfx','voice','background'].map(kind=>({kind,folder:'common',title:kind,asset:{mime:kind==='background'?'image/png':'audio/wav'},references:[]}));
 assert.equal(filterAssetItems(list).length,4);for(const kind of ['bgm','sfx','voice'])assert.deepEqual(filterAssetItems(list,{kind}),[list.find(a=>a.kind===kind)]);
 assert.equal(filterAssetItems(list,{folder:'chapter:one'}).length,0);assert.equal(filterAssetItems(list,{query:'voice'}).length,1);
});
test('text workspace no longer hides audio type buttons and audio previews remain available',async()=>{
 const css=await readFile(new URL('../web/text-workspace.css',import.meta.url),'utf8');assert.doesNotMatch(css,/\[data-kind=(bgm|sfx|voice)\][^{]*\{display:none/);
 const js=await readFile(new URL('../web/assets.mjs',import.meta.url),'utf8');assert.ok(js.includes('<audio controls'));assert.ok(js.includes('试听 / 详情'));
});
test('built-in skill is readable and its example validates; analyzer receives its instructions',async()=>{
 const b=await scriptSkillBundle();validateScript(b.example);assert.match(b.skill,/完整路径/);let system='';
 await analyzeScript('雨停了。',{provider:'pi'},{generateFn:async(_c,s)=>{system=s;return {text:JSON.stringify({title:'示例',characters:[],worldlines:[{id:'main',name:'主线',shots:[{id:'one',title:'雨后',ranges:[{from:0,to:0,speaker:'narrator'}]}]}]})};}});
 assert.ok(system.includes(b.skill));assert.match(system,/内部索引分析模式/);
});
test('new project from script is a single complete write, invalid script leaves no empty project',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'script-create-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();
 const {example}=await scriptSkillBundle();await assert.rejects(createProjectFromScript(store,{script:{}}));assert.equal((await store.list('projects')).length,0);
 const r=await createProjectFromScript(store,{script:example});assert.equal(r.project.title,example.title);assert.equal(r.project.sessions.length,2);assert.equal((await store.list('projects')).length,1);assert.ok(r.project.sessions.every(s=>s.frames.length));
});
test('skill and new-project import HTTP routes work before choosing a project',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'script-create-http-'));const app=await createApp({dataDir:dir,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+app.server.address().port,boot=await (await fetch(base+'/api/bootstrap')).json();const b=await (await fetch(base+'/api/script-skill')).json();assert.match(b.skill,/galgame-script/);
 const headers={'Content-Type':'application/json','X-Studio-Token':boot.token};const request=(path,script)=>fetch(base+path,{method:'POST',headers,body:JSON.stringify({script})});
 assert.equal((await request('/api/scripts/inspect',b.example)).status,200);assert.equal((await app.store.list('projects')).length,0);
 assert.equal((await request('/api/scripts/import',{})).status,400);assert.equal((await app.store.list('projects')).length,0);
 assert.equal((await request('/api/scripts/import',b.example)).status,201);assert.equal((await app.store.list('projects')).length,1);
 const html=await readFile(new URL('../web/index.html',import.meta.url),'utf8'),js=await readFile(new URL('../web/app.mjs',import.meta.url),'utf8');assert.ok(html.includes('script-io-menu'));assert.ok(js.includes("on('new-from-script',()=>scriptImportModal(true))"));
});
