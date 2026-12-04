import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,saveDialogueTexts,bindLineAudio,editTurn,forkSession,restoreProject,projectState} from '../server/engine.mjs';
import {dialogueDraft,dialogueRows,audioDownloadName} from '../web/dialogue-data.mjs';
import {translateVoice} from '../server/voice-translation.mjs';
import {resolveStage} from '../web/staging.mjs';
import {hash} from '../server/util.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';

test('translation uses the configured provider, preserves source, separates caption and rejects demo / invalid results',async()=>{
 const calls=[],config={provider:'openai-chat',model:'connected-model'};
 const generateFn=async(c,s,p)=>{calls.push({config:c,payload:JSON.parse(p)});return {text:'{"text":"おかえり。"}',model:c.model,provider:c.provider};};
 const a=await translateVoice(config,{text:'欢迎回来。',sourceLanguage:'zh',kind:'dialogue'},{generateFn});assert.equal(a.text,'おかえり。');assert.equal(a.source,'欢迎回来。');assert.equal(calls[0].config.model,config.model);assert.equal(calls[0].payload.targetLanguage,'ja');
 await translateVoice(config,{text:'Soft and reassuring',sourceLanguage:'en',kind:'caption'},{generateFn});assert.equal(calls[1].payload.kind,'caption');
 await translateVoice({provider:'demo'},{text:'ただいま。',sourceLanguage:'ja',kind:'dialogue'},{generateFn});assert.equal(calls.length,2);
 await assert.rejects(translateVoice({provider:'demo'},{text:'你好',sourceLanguage:'zh',kind:'dialogue'},{generateFn}),/真实文字模型/);
 await assert.rejects(translateVoice(config,{text:'Hello',sourceLanguage:'en',kind:'dialogue'},{generateFn:async()=>({text:'not JSON'})}),/有效翻译/);
 await assert.rejects(translateVoice(config,{text:'Hello',sourceLanguage:'__proto__',kind:'dialogue'},{generateFn}),/语言无效/);
});

test('extracted language variants and paragraph sounds persist, follow story order, survive forks/packages and invalidate on edits',async t=>{
 const root=await mkdtemp(join(tmpdir(),'dialogue-tools-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();
 let p=await createProject(store,{title:'多语言',premise:'再会',characters:[]}),sid=p.sessions[0].id;
 for(const chapter of [2,10])p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'Chapter '+chapter,location:'駅',lines:[{speaker:'narrator',text:'欢迎回来。'},{speaker:'narrator',text:'我一直在等你。'},{speaker:'narrator',text:'明天见。'}],choices:['继续','离开'],stateDelta:{chapter},media:{}}});
 const row=dialogueRows(p)[1],loc={sessionId:sid,turnId:row.turnId,lineIndex:1,sourceLine:row.line},draft=dialogueDraft(row.line);draft.variants.en='I was waiting for you.';draft.variants.ja='ずっと待っていたよ。';draft.selected=true;
 p=await saveDialogueTexts(store,p.id,{revision:p.revision,items:[{...loc,draft}]});assert.equal(p.sessions[0].frames[0].scene.lines[1].text,'我一直在等你。');assert.equal(dialogueRows(p)[1].draft.variants.en,draft.variants.en);assert.deepEqual(dialogueRows(p).map(r=>r.chapter),[2,2,2,10,10,10]);
 await assert.rejects(saveDialogueTexts(store,p.id,{revision:p.revision-1,items:[{...loc,draft}]}),/项目已更新/);
 const bytes=Buffer.from('test-transport-only-audio'),digest=hash(bytes),asset={filename:digest+'.wav',mime:'audio/wav',url:'/assets/'+digest+'.wav',hash:digest,bytes:bytes.length};await writeFile(join(root,'assets',asset.filename),bytes);const catalog=['bgm','sfx'].map(kind=>({id:kind+':'+asset.filename,kind,asset}));
 p=await bindLineAudio(store,p.id,{...loc,revision:p.revision,kind:'bgm',operation:'bind',assetId:catalog[0].id},catalog);
 p=await bindLineAudio(store,p.id,{...loc,revision:p.revision,kind:'sfx',operation:'bind',assetId:catalog[1].id},catalog);
 let frames=p.sessions[0].frames;assert.equal(resolveStage(frames,0,0).bgm,null);assert.equal(resolveStage(frames,0,1).bgm.filename,asset.filename);assert.equal(resolveStage(frames,0,1).sfx.filename,asset.filename);assert.equal(resolveStage(frames,0,2).sfx,null);assert.equal(resolveStage(frames,1,0).bgm.filename,asset.filename);
 const last={sessionId:sid,turnId:frames[1].id,lineIndex:1,sourceLine:frames[1].scene.lines[1]};p=await bindLineAudio(store,p.id,{...last,revision:p.revision,kind:'bgm',operation:'stop'},catalog);assert.equal(resolveStage(p.sessions[0].frames,1,1).bgm,null);assert.equal(resolveStage(p.sessions[0].frames,0,1).bgm.filename,asset.filename,'backward seek restores cue');
 p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:1,name:'分支'});assert.equal(p.sessions[1].frames[0].texts[1].variants.ja,draft.variants.ja);
 const raw=await store.get('projects',p.id),html=await exportHtml(store,raw,sid);assert.ok(html.includes('data:audio/wav;base64,'));assert.ok(html.includes('audioCues'));
 const packed=await exportProjectPackage(store,raw),other=new Store(join(root,'other'));await other.init();const prepared=await inspectProjectPackage(other,packed);await installPackageResources(other,prepared);const imported=await restoreProject(other,prepared.project,{extras:prepared.extras});assert.equal(imported.sessions[1].frames[0].audioCues[1].bgm.filename,asset.filename);assert.equal(imported.sessions[0].frames[0].texts[1].variants.en,draft.variants.en);
 assert.ok((await assetLibrary(store)).items.find(a=>a.kind==='sfx'&&a.references.some(r=>r.lineIndex===1)));
 p=await editTurn(store,p.id,{revision:p.revision,sessionId:sid,turnId:row.turnId,patch:{lines:[{speaker:'narrator',text:'欢迎回来。'},{speaker:'narrator',text:'修改后的原文。'},{speaker:'narrator',text:'明天见。'}]}});assert.equal(p.sessions[0].frames[0].texts[1],undefined);assert.equal(p.sessions[0].frames[0].audioCues[1],undefined);assert.equal(p.sessions[1].frames[0].texts[1].variants.ja,draft.variants.ja);
 await assert.rejects(bindLineAudio(store,p.id,{...loc,revision:p.revision,kind:'bgm',operation:'stop'},catalog),/对白已修改/);
 await assert.rejects(saveDialogueTexts(store,p.id,{revision:p.revision,items:[{...loc,draft}]}),/对白已修改/);
 const events=(await store.get('projects',p.id)).sessions[0].events;assert.ok(events.some(e=>e.type==='audio.cued'));assert.ok(events.some(e=>e.type==='dialogue.text.saved'));
});

test('voice jobs default to entered source text as their library name, without changing content-addressed storage',async t=>{
 const root=await mkdtemp(join(tmpdir(),'dialogue-name-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
 let p=await createProject(store,{title:'命名',premise:'测试',characters:[]});p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'一',location:'家',lines:[{speaker:'narrator',text:'原始对白'}],choices:['a','b'],stateDelta:{},media:{}}});
 const queue=new MediaQueue(store,()=>({comfy:{baseUrl:'http://127.0.0.1:1'}}));queue.stopped=true;
 const a=await queue.enqueue(p.id,p.sessions[0].id,p.sessions[0].frames[0].id,'voice','builtin-irodori-anime-voice',{lineIndex:0,prompt:'おかえり。',sourceText:'欢迎回来。'});assert.equal(a.assetName,'欢迎回来。');
 const b=await queue.enqueue(p.id,null,null,'voice','builtin-irodori-anime-voice',{target:'library',prompt:'おかえり。',sourceText:'Welcome home.'});assert.equal(b.librarySpec.name,'Welcome home.');
 a.asset={filename:'a'.repeat(64)+'.wav',mime:'audio/wav',url:'/assets/a.wav'};await queue.attach(a);assert.equal((await store.get('projects',p.id)).libraryAssets[0].name,'欢迎回来。');assert.equal(audioDownloadName('欢迎 / 回来？',a.asset.filename),'欢迎 回来？.wav');
});

test('late translations cannot overwrite newer input or manual Japanese, and failed translation blocks submission',async t=>{
 const {bindTranslation}=await import('../web/voice-translation.mjs');
 const previous=globalThis.document,els={};t.after(()=>{globalThis.document=previous;});
 for(const [suffix,value] of Object.entries({'-source':'Original','-language':'en','':'既存稿','-status':'','-translate':''}))els['v'+suffix]={value,isConnected:true,disabled:false,dataset:{},listeners:{},addEventListener(name,fn){this.listeners[name]=fn;}};
 globalThis.document={getElementById:id=>els[id]};const waiting=[];
 const field=bindTranslation({prefix:'v',kind:'dialogue',projectId:'p',api:()=>new Promise((resolve,reject)=>waiting.push({resolve,reject}))});
 const change=value=>{els['v-source'].value=value;els['v-source'].listeners.input();};
 change('First');const old=field.ensure();const rejected=assert.rejects(old,/原文已更新/);change('Second');const current=field.ensure();waiting[1].resolve({text:'二番目'});assert.equal(await current,'二番目');waiting[0].resolve({text:'古い翻訳'});await rejected;assert.equal(els.v.value,'二番目');
 change('Third');const pending=field.ensure(),manualIgnored=assert.rejects(pending,/原文已更新/);els.v.value='手動の台詞';els.v.listeners.input();waiting[2].resolve({text:'上書き禁止'});await manualIgnored;assert.equal(await field.ensure(),'手動の台詞');
 change('Fail');const failure=field.ensure(),failed=assert.rejects(failure,/provider unavailable/);waiting[3].reject(Error('provider unavailable'));await failed;assert.equal(els['v-source'].value,'Fail');assert.equal(els.v.value,'');assert.match(els['v-status'].textContent,/provider unavailable/);
 // Avoid a dangling input timer in this synthetic DOM.
 els.v.value='手入力';els.v.listeners.input();
});
