import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectWebgal,validateWebgalDocument,renameWebgalResource} from '../server/webgal-script.mjs';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,saveWebgalScript} from '../server/engine.mjs';
import {compileWebgal,webgalCapabilities} from '../server/webgal-runtime.mjs';
import {hash} from '../server/util.mjs';
const sample=()=>({version:1,entry:'game/scene/start.txt',speakers:['旁白'],files:[{path:'game/scene/start.txt',text:'  changeBg: 海边.png -next; 海边.png 注释\r\n旁白:海边.png;\r\nunlockCg:海边.png;\nend;\n'},{path:'game/config.txt',text:'Title_img: 海边.png ; keep\r\nGame_Logo:海边.png;\n'}],resources:[{path:'game/background/海边.png',data:Buffer.from('original bytes').toString('base64')}]});

test('resource rename updates scene/config references while preserving source, IDs and bytes',()=>{
 const before=validateWebgalDocument(sample()),result=renameWebgalResource(before,'game/background/海边.png','game/background/章节/黄昏 空格.png');
 assert.equal(result.references,4);assert.equal(inspectWebgal(result.document).valid,true);
 assert.equal(result.document.files[0].text,'  changeBg: 章节/黄昏 空格.png -next; 海边.png 注释\r\n旁白:海边.png;\r\nunlockCg:章节/黄昏 空格.png;\nend;\n');
 assert.equal(result.document.files[1].text,'Title_img: 章节/黄昏 空格.png ; keep\r\nGame_Logo:章节/黄昏 空格.png;\n');
 assert.deepEqual(result.document.files[0].commandIds,before.files[0].commandIds);
 assert.equal(result.document.resources[0].sha256,before.resources[0].sha256);assert.equal(result.document.resources[0].data,before.resources[0].data);assert.equal(before.resources[0].path,'game/background/海边.png');
});
test('voice rename covers explicit and legacy parameters without touching matching dialogue',()=>{
 const doc=sample();doc.resources.push({path:'game/vocal/声音.ogg',data:'YQ=='});doc.files[0].text='旁白:声音.ogg -vocal=声音.ogg -next; keep\n旁白:旧格式 -声音.ogg;\nplayEffect:声音.ogg;\n旁白:保留参数值 -声音.ogg=keep;\nend;\n';
 const result=renameWebgalResource(doc,'game/vocal/声音.ogg','game/vocal/章节/新声音.ogg');assert.equal(result.references,4);
 assert.equal(result.document.files[0].text,'旁白:声音.ogg -vocal=章节/新声音.ogg -next; keep\n旁白:旧格式 -章节/新声音.ogg;\nplayEffect:章节/新声音.ogg;\n旁白:保留参数值 -章节/新声音.ogg=keep;\nend;\n');
});
test('ambiguous, conflicting and unsafe resource renames fail without mutating the draft',()=>{
 const doc=sample(),snapshot=structuredClone(doc);
 for(const to of ['game/background/../x.png','game/background/a -next.png','game/background/a;end.png','game/background/{x}.png','game/figure/x.png','game/background/x.jpg','game/background/海边.png'])assert.throws(()=>renameWebgalResource(doc,'game/background/海边.png',to));
 const conflict=sample();conflict.resources.push({path:'game/background/NEW.png',data:'YQ=='});assert.throws(()=>renameWebgalResource(conflict,'game/background/海边.png','game/background/new.png'),/已存在/);
 const dynamic=sample();dynamic.files[0].text+='changeBg:{background};\n';assert.throws(()=>renameWebgalResource(dynamic,'game/background/海边.png','game/background/new.png'),/动态/);
 const opaque=sample();opaque.files.push({path:'game/template/template.json',text:'{"image":"海边.png"}'});assert.throws(()=>renameWebgalResource(opaque,'game/background/海边.png','game/background/new.png'),/未支持/);
 const multi=sample();multi.files[0].text='changeBg:海边.png \\\n -next;\n';assert.throws(()=>renameWebgalResource(multi,'game/background/海边.png','game/background/new.png'),/多行/);
 assert.deepEqual(doc,snapshot);
});

test('figure, music and video names update only their own resource category',()=>{
 for(const [dir,ext,commands] of [['figure','png',['changeFigure','changeFigureDiff','miniAvatar']],['bgm','ogg',['bgm','unlockBgm']],['video','mp4',['playVideo']]]){
  const doc=sample();doc.resources.push({path:'game/'+dir+'/old.'+ext,data:'YQ=='});doc.files[0].text=commands.map(c=>c+':old.'+ext+' -next;').join('\n')+'\nend;\n';
  const result=renameWebgalResource(doc,'game/'+dir+'/old.'+ext,'game/'+dir+'/new.'+ext);assert.equal(result.references,commands.length);assert.equal(inspectWebgal(result.document).valid,true);
 }
});

test('HTTP resource rename remains a draft until applied, persists bytes, restores and rejects stale writes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'galhub-resources-')),app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+app.server.address().port,p=await createProject(app.store,{title:'resource-test',premise:'test',characters:[]});
 const first=await saveWebgalScript(app.store,p.id,{revision:0,baseHash:null,document:sample()}),{token}=await(await fetch(base+'/api/bootstrap')).json();
 const post=(action,input)=>fetch(base+'/api/projects/'+p.id+'/webgal-'+action,{method:'POST',headers:{'X-Studio-Token':token},body:JSON.stringify(input)});
 const input={revision:1,baseHash:first.hash,document:first.project.webgal,renameResource:{from:'game/background/海边.png',to:'game/background/章节/新名称.png'}};
 const response=await post('inspect',input);assert.equal(response.status,200);const draft=await response.json();assert.equal(draft.renamedReferences,4);assert.equal((await app.store.get('projects',p.id)).webgal.resources[0].path,input.renameResource.from);
 const applied=await post('apply',{draftId:draft.draftId});assert.equal(applied.status,200);const saved=await applied.json(),resource=saved.project.webgal.resources[0];assert.equal(resource.path,input.renameResource.to);
 assert.equal((await readFile(join(root,'assets',resource.asset.filename))).toString(),'original bytes');assert.deepEqual(saved.project.webgal.files[0].commandIds,first.project.webgal.files[0].commandIds);
 if((await webgalCapabilities()).runtime.status==='installed'){const build=await compileWebgal(saved.project);assert.equal(build.files.get(resource.path).toString(),'original bytes');assert.equal(build.files.has(input.renameResource.from),false);assert.equal(build.manifest.sourceHash,hash(saved.project.webgal));}
 assert.equal((await post('inspect',input)).status,409);
 const restored=await post('restore',{revision:2,baseHash:saved.hash,restoreEventId:first.eventId});assert.equal(restored.status,200);assert.deepEqual((await restored.json()).project.webgal,first.project.webgal);
 const retry=await(await post('inspect',{...input,revision:3})).json();await saveWebgalScript(app.store,p.id,{revision:3,baseHash:first.hash,document:first.project.webgal});assert.equal((await post('apply',{draftId:retry.draftId})).status,409);assert.equal((await app.store.get('projects',p.id)).webgal.resources[0].path,input.renameResource.from);
});
