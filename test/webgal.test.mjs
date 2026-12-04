import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,saveWebgalScript,importScript} from '../server/engine.mjs';
import {validateScript,exportScript} from '../server/script-format.mjs';
import {inspectWebgal,validateWebgalDocument,parseWebgalFile,renameWebgalScene} from '../server/webgal-script.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {compileWebgal,webgalCapabilities} from '../server/webgal-runtime.mjs';
import {webgalZip} from '../server/webgal-export.mjs';
import {hash} from '../server/util.mjs';
import {WEBGAL_COMMANDS,WEBGAL_SAMPLE_FILES} from '../web/webgal-schema.mjs';
import {permitted} from '../server/auth.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {readAnimation,writeAnimation,patchAnimationCommand} from '../web/webgal-animation.mjs';
const source=()=>({version:1,entry:'game/scene/start.txt',speakers:['旁白','Alice'],files:structuredClone(WEBGAL_SAMPLE_FILES),resources:[]});
test('scene rename updates static references without rewriting comments, dialogue or stable IDs',()=>{
  const doc=source();doc.files[0].text+='  callScene: wait.txt -next -future=on; keep wait.txt\r\n旁白:wait.txt;\n';
  const before=validateWebgalDocument(doc),result=renameWebgalScene(before,'game/scene/wait.txt','game/scene/章节/等待.txt');
  assert.equal(result.references,2);assert.equal(inspectWebgal(result.document).valid,true);
  assert.match(result.document.files[0].text,/callScene: 章节\/等待.txt -next -future=on; keep wait.txt\r\n旁白:wait.txt;/);
  assert.deepEqual(result.document.files[0].commandIds,before.files[0].commandIds);assert.equal(before.files[1].path,'game/scene/wait.txt');
  assert.throws(()=>renameWebgalScene(before,'game/scene/wait.txt','game/scene/leave.txt'),/已存在/);
  assert.throws(()=>renameWebgalScene(before,'game/scene/wait.txt','game/scene/..\/escape.txt'),/路径/);
  const dynamic=source();dynamic.files[0].text+='callScene:{target};\n';assert.throws(()=>renameWebgalScene(dynamic,'game/scene/wait.txt','game/scene/new.txt'),/动态/);
});
test('every command syntax fixture retains exact source and identifies its registered name',async()=>{
  const samples=JSON.parse(await readFile(new URL('../resources/scripts/webgal-command-samples.json',import.meta.url),'utf8'));
  assert.deepEqual(samples.map(s=>s.name),WEBGAL_COMMANDS.map(c=>c.name));
  for(const sample of samples){const file={path:'game/scene/start.txt',text:sample.source},rows=parseWebgalFile(file,['旁白']);assert.equal(rows.length,1,sample.name);assert.equal(rows[0].command,sample.name);assert.equal(rows[0].raw,file.text);}
  const example=JSON.parse(await readFile(new URL('../resources/scripts/webgal-example.json',import.meta.url),'utf8'));assert.equal(inspectWebgal(example.document).valid,true);
});
async function fixture(t){const root=await mkdtemp(join(tmpdir(),'webgal-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();const project=await createProject(store,{title:'WebGAL 测试',premise:'测试',characters:[]});return {root,store,project};}
test('keyframe edits persist through engine and publish with the same command identity and source bytes',async t=>{
  const {store,project}=await fixture(t),document=source();
  document.files[0].text='setTempAnimation:[{"duration":0,"alpha":0},{"duration":1000,"alpha":1}] -target=bg-main -next; 保留注释\n旁白:动画测试;\nend;\n';
  const first=await saveWebgalScript(store,project.id,{revision:0,baseHash:null,document});
  const next=structuredClone(first.project.webgal),file=next.files[0],command=parseWebgalFile(file,next.speakers)[0],model=readAnimation(JSON.parse(command.content));model.frames[1].time=2400;
  file.text=patchAnimationCommand(command,writeAnimation(model))+file.text.slice(command.end);
  const saved=await saveWebgalScript(store,project.id,{revision:1,baseHash:first.hash,document:next});
  assert.equal(saved.project.webgal.files[0].commandIds[0],command.id);assert.equal(saved.project.webgal.files[0].text,file.text);
  const parsed=parseWebgalFile(saved.project.webgal.files[0],next.speakers)[0];assert.equal(JSON.parse(parsed.content)[1].duration,2400);assert.equal(parsed.comment,' 保留注释');
  if((await webgalCapabilities()).runtime.status==='installed'){const build=await compileWebgal(saved.project);assert.equal(build.files.get(file.path).toString(),file.text);assert.equal(build.manifest.sourceHash,saved.hash);}
});
test('36 registered names are explicit; inactive runtime commands are errors, unknown params and source survive',()=>{
  assert.equal(WEBGAL_COMMANDS.length,36);assert.equal(new Set(WEBGAL_COMMANDS.map(c=>c.name)).size,36);
  const s=source();s.files[0].text='; 注释\r\nAlice:你好\\;再见 -future=保持; 尾注\r\nchangeBG:missing.png;\r\nif:x;\r\nchooseLabel:a;\r\n';
  const r=inspectWebgal(s);assert.equal(r.document.files[0].text,s.files[0].text);assert.equal(r.commands[0].command,'say');assert.equal(r.commands[0].content,'你好;再见');assert.ok(r.diagnostics.some(d=>d.code==='unknown-command'&&d.line===3));assert.equal(r.diagnostics.filter(d=>d.code==='unregistered-command').length,2);assert.ok(r.diagnostics.some(d=>d.code==='unknown-parameter'));assert.equal(r.valid,false);
});
test('source positions cover multiline choices and comments without losing bytes; IDs survive reorder and edit',()=>{
  const s=source();s.files[0].text='choose:等待:wait.txt\n  |离开:leave.txt\n  -when=ready; 选择\n';const r=inspectWebgal(s);assert.equal(r.commands[0].endLine,3);assert.equal(r.commands[0].args[0].key,'when');assert.equal(r.commands[0].content,'等待:wait.txt|离开:leave.txt');assert.equal(r.dependencies.length,2);
  const a=inspectWebgal(source()).document,b=structuredClone(a);b.files[0].text='; 新注释\n'+b.files[0].text;delete b.files[0].commandIds;const c=inspectWebgal(b,a).document;assert.deepEqual(c.files[0].commandIds,a.files[0].commandIds);
});
test('unsafe paths, duplicate case paths, corrupted resources and invalid JSON reject or diagnose before write',()=>{
  for(const path of ['../start.txt','game/scene/../a.txt','game/scene/C:foo.txt','game/scene/%2e.txt','game/scene/NUL.txt','game/scene/a.txt.']){const s=source();s.files[0].path=path;assert.throws(()=>validateWebgalDocument(s));}
  const s=source();s.files.push({path:'game/scene/START.txt',text:'end;'});assert.throws(()=>validateWebgalDocument(s),/重复/);
  const r=source();r.resources=[{path:'game/background/a.png',data:'AA==',sha256:'bad'}];assert.throws(()=>validateWebgalDocument(r),/校验/);
  const j=source();j.files.push({path:'game/animation/a.json',text:'{bad'});assert.ok(inspectWebgal(j).diagnostics.some(d=>d.code==='invalid-json'));
});
test('labels, references, reachability, host and extension checks fail closed',()=>{
  const s=source();s.files[0].text='jumpLabel:missing;\nchangeBg:不存在.png;\ncallScene:../../secret.txt;\ncallSteam:achievement;\npixiPerform:evil.js;\n';const codes=inspectWebgal(s).diagnostics.map(d=>d.code);for(const code of ['missing-label','missing-resource','unsafe-reference','host-required','extension-disabled','unreachable-scene'])assert.ok(codes.includes(code),code);
});
test('runtime no-op filter and malformed animation bodies cannot masquerade as valid effects',()=>{
  const s=source();s.files[0].text='setFilter:blur;\nsetTransform:{bad};\nsetComplexAnimation:not-defined;\n';const codes=inspectWebgal(s).diagnostics.map(d=>d.code);for(const c of ['runtime-no-op','invalid-animation-json','missing-complex-animation'])assert.ok(codes.includes(c));
});
test('AI proposals are durable drafts, require exact revision, obey project scope and cancellation',async t=>{
  const {store,project:p}=await fixture(t);let cancelled=false;const execute=createStudioTools({store,projectId:p.id,scope:'project',role:'editor',guard:()=>{if(cancelled)throw Error('cancelled');}});
  const proposal=await execute('game_webgal_script',{operation:'propose',revision:0,files:[{path:'game/scene/start.txt',text:'旁白:AI 提案;\nend;\n'}]});assert.ok(proposal.proposalId);assert.equal((await store.get('projects',p.id)).revision,0);
  await assert.rejects(execute('game_webgal_script',{projectId:'another-project',operation:'inspect'}),/访问权限/);
  cancelled=true;await assert.rejects(execute('game_webgal_script',{operation:'apply',revision:0,proposalId:proposal.proposalId}),/cancelled/);assert.equal((await store.get('projects',p.id)).revision,0);cancelled=false;
  const result=await execute('game_webgal_script',{operation:'apply',revision:0,proposalId:proposal.proposalId});assert.equal(result.revision,1);assert.equal((await store.get('projects',p.id)).webgal.files[0].text,'旁白:AI 提案;\nend;\n');await assert.rejects(execute('game_webgal_script',{operation:'apply',revision:1,proposalId:proposal.proposalId}),/过期/);
});
test('imported video and images enter the existing deduplicated asset library with WebGAL usage references',async t=>{
  const {store,project:p}=await fixture(t),s=source();s.resources=[{path:'game/video/过场.mp4',data:Buffer.from('fixture video bytes').toString('base64')}];const r=await saveWebgalScript(store,p.id,{revision:0,baseHash:null,document:s}),resource=r.project.webgal.resources[0];assert.equal((await readFile(join(store.root,'assets',resource.asset.filename))).toString(),'fixture video bytes');
  const library=await assetLibrary(store);assert.ok(library.items.some(a=>a.kind==='video'&&a.references.some(ref=>ref.type==='webgal'&&ref.path===resource.path)));
});
test('engine persists WebGAL before receipt, conflicts preserve data, version restore appends an event',async t=>{
  const {store,project:p}=await fixture(t),first=await saveWebgalScript(store,p.id,{revision:0,baseHash:null,document:source()});assert.equal(first.project.revision,1);assert.equal((await store.get('projects',p.id)).webgal.files[0].text,source().files[0].text);
  await assert.rejects(saveWebgalScript(store,p.id,{revision:0,baseHash:first.hash,document:source()}),/已更新/);
  await assert.rejects(saveWebgalScript(store,p.id,{revision:1,baseHash:null,document:source()}),/已更新/);
  const edited=structuredClone(first.project.webgal);edited.files[0].text+='旁白:追加;\n';delete edited.files[0].commandIds;const second=await saveWebgalScript(store,p.id,{revision:1,baseHash:first.hash,document:edited});const restored=await saveWebgalScript(store,p.id,{revision:2,baseHash:second.hash,restoreEventId:first.eventId});assert.deepEqual(restored.project.webgal,first.project.webgal);assert.equal(restored.project.projectEvents.length,3);
});
test('JSON v2 and native project package retain source, stable IDs and embedded resource bytes',async t=>{
  const {store,project:p}=await fixture(t),s=source();s.resources=[{path:'game/background/中文 空格.png',data:Buffer.from('test-image').toString('base64')}];await saveWebgalScript(store,p.id,{revision:0,baseHash:null,document:s});const raw=await store.get('projects',p.id),script=validateScript(exportScript(raw));assert.equal(script.version,2);assert.deepEqual(script.webgal,raw.webgal);
  const p2=await createProject(store,{title:'副本',premise:'测试',characters:[]});await importScript(store,p2.id,{revision:0,script});assert.deepEqual((await store.get('projects',p2.id)).webgal,raw.webgal);
  const pkg=await exportProjectPackage(store,raw);const bytes=Buffer.isBuffer(pkg)?pkg:pkg.bytes;const inspected=await inspectProjectPackage(store,bytes);assert.deepEqual(inspected.project.webgal,raw.webgal);
});
test('HTTP draft/apply ownership, CSRF, stale revision and editor capability boundaries',async t=>{
  const {root}=await fixture(t),app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.server.close(r)));const base='http://127.0.0.1:'+app.server.address().port,p=await createProject(app.store,{title:'HTTP',premise:'测试',characters:[]}),{token}=await (await fetch(base+'/api/bootstrap')).json();
  const post=(action,data,auth=true)=>fetch(base+'/api/projects/'+p.id+'/webgal-'+action,{method:'POST',headers:auth?{'X-Studio-Token':token}:{},body:JSON.stringify(data)});
  assert.equal((await post('inspect',{revision:0,baseHash:null,document:source()},false)).status,403);
  let r=await post('inspect',{revision:0,baseHash:null,document:source()});assert.equal(r.status,200);const draft=await r.json();assert.equal((await app.store.get('projects',p.id)).revision,0);assert.equal((await post('apply',{draftId:draft.draftId})).status,200);assert.equal((await post('apply',{draftId:draft.draftId})).status,404);assert.equal((await post('inspect',{revision:0,baseHash:null,document:source()})).status,409);
  const saved=await app.store.get('projects',p.id),renamed=await post('inspect',{revision:1,baseHash:hash(saved.webgal),document:saved.webgal,renameScene:{from:'game/scene/wait.txt',to:'game/scene/renamed.txt'}});
  assert.equal(renamed.status,200);const proposed=await renamed.json();assert.equal(proposed.renamedReferences,1);assert.equal((await app.store.get('projects',p.id)).webgal.files[1].path,'game/scene/wait.txt');assert.equal((await post('apply',{draftId:proposed.draftId})).status,200);
  for(const action of ['inspect','apply','preview','close','restore']){assert.equal(permitted('editor','/api/projects/'+p.id+'/webgal-'+action,'POST'),true);assert.equal(permitted('viewer','/api/projects/'+p.id+'/webgal-'+action,'POST'),false);}
  assert.equal(permitted('editor','/api/webgal/capabilities','GET'),true);
  for(const name of ['webgal-editor.mjs','webgal-animation.mjs','webgal-animation-editor.mjs']){const module=await fetch(base+'/'+name);assert.equal(module.status,200,name);assert.match(module.headers.get('content-type'),/javascript/);assert.ok((await module.text()).length>100);}

});
test('installed official runtime builds deterministic standalone ZIP; previews use separate host and namespaces',async t=>{
  const caps=await webgalCapabilities();if(caps.runtime.status!=='installed'){t.skip('Run npm run webgal:install for official runtime integration');return;}
  const {root}=await fixture(t),app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.server.close(r)));let p=await createProject(app.store,{title:'独立运行',premise:'测试',characters:[]});p=(await saveWebgalScript(app.store,p.id,{revision:0,baseHash:null,document:source()})).project;
  const a=await compileWebgal(p),b=await compileWebgal(p);assert.equal(a.manifest.manifestHash,b.manifest.manifestHash);assert.equal(hash(webgalZip(a.files)),hash(webgalZip(b.files)));assert.equal(webgalZip(a.files).readUInt32LE(0),0x04034b50);assert.ok(a.files.has('serve.mjs'));assert.ok(a.files.has('LICENSE-WebGAL.txt'));assert.ok(!a.files.has('game/background/WebGAL_New_Enter_Image.webp'));assert.match(a.files.get('game/config.txt').toString(),/Game_key:studio-/);
  const base='http://127.0.0.1:'+app.server.address().port,{token}=await (await fetch(base+'/api/bootstrap')).json(),post=(action,data)=>fetch(base+'/api/projects/'+p.id+'/webgal-'+action,{method:'POST',headers:{'X-Studio-Token':token},body:JSON.stringify(data)});
  const release=await fetch(base+'/api/projects/'+p.id+'/webgal-export?revision='+p.revision+'&metadata=1');assert.equal(release.status,200);assert.equal((await release.json()).manifestHash,a.manifest.manifestHash);
  assert.equal((await fetch(base+'/api/projects/'+p.id+'/webgal-export?revision=0&metadata=1')).status,409);
  const response=await post('preview',{revision:p.revision}),preview=await response.json();assert.equal(response.status,200,JSON.stringify(preview));assert.equal(new URL(preview.url).hostname,'localhost');const page=await globalThis.fetch(preview.url);assert.equal(page.status,200);assert.match(page.headers.get('Content-Security-Policy'),/connect-src 'self'/);assert.match(page.headers.get('Content-Security-Policy'),/script-src 'self' 'unsafe-inline' 'unsafe-eval'/);assert.match(page.headers.get('Content-Security-Policy'),/worker-src 'none'/);const manifest=await (await globalThis.fetch(preview.url+'studio-build.json')).json();assert.notEqual(manifest.playerNamespace,a.manifest.playerNamespace);assert.equal(manifest.sourceHash,a.manifest.sourceHash);assert.equal((await globalThis.fetch(preview.url+'api/bootstrap')).status,404);
  await post('close',{id:preview.id});assert.equal((await globalThis.fetch(preview.url)).status,410);
});
