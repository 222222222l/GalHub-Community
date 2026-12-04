import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {assert,hash,id,text,safeId} from './util.mjs';
import {getSession,projectState} from './engine.mjs';
import {playbackFrames} from './playback.mjs';
import {resolveStage,dynamicModelForActor} from '../web/staging.mjs';
import {normalizeGameUI} from '../web/ui-config.mjs';
import {fontLibrary,fontBytes} from './fonts.mjs';
import {createMechanicsRuntime} from '../web/mechanics-runtime.mjs';

const copy=v=>structuredClone(v);
const pick=(v,keys)=>Object.fromEntries(keys.filter(k=>v[k]!==undefined).map(k=>[k,copy(v[k])]));
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const episodeHash=v=>hash(canonical(pick(v,['snapshot','fonts','startState','endState','playback','exit'])));
export function episodeVersion(p,episodeId,versionId){
  const episode=p.episodes?.find(e=>e.id===episodeId),version=episode?.versions.find(v=>v.id===versionId);
  assert(version,'章节版本不存在',404);assert(version.contentHash===episodeHash(version),'章节版本校验失败');return {episode,version};
}
export function episodeDefinition(p,input,previous){
  const session=getSession(p,input.sessionId),frames=projectState(session).frames;
  const start=frames.findIndex(f=>f.id===input.startTurnId),end=frames.findIndex(f=>f.id===input.endTurnId);
  assert(start>=0&&end>=start,'章节边界无效：请选择同一世界线中顺序正确的完整镜头');
  assert(input.startLine===undefined&&input.endLine===undefined,'首版章节仅支持完整镜头边界');
  const order=input.order??previous?.order??(p.episodes?.length||0)+1;assert(Number.isInteger(order)&&order>=1&&order<=1000,'章节排序应为 1–1000');
  return {id:previous?.id||id(),title:text(input.title,'章节名称',120),sessionId:session.id,startTurnId:frames[start].id,endTurnId:frames[end].id,order,versions:previous?.versions||[]};
}
export function episodeAssets(snapshot){
  const assets=new Map();function visit(v){if(!v||typeof v!=='object')return;if(v.filename&&v.mime)assets.set(v.filename,v);for(const c of Object.values(v))visit(c);}visit(snapshot);return assets;
}
function projectEpisode(p,e){
  const session=getSession(p,e.sessionId),all=projectState(session).frames,start=all.findIndex(f=>f.id===e.startTurnId),end=all.findIndex(f=>f.id===e.endTurnId);
  assert(start>=0&&end>=start,'章节引用的镜头已移除或重排，请重新选择边界');
  const selected=all.slice(start,end+1),ids=new Set(selected.map(f=>f.id)),issues=[],warnings=[];
  const issue=(code,message,extra={})=>issues.push({code,message,...extra});
  if(p.mechanics?.enabled!==false)for(const m of p.mechanics?.modules||[])if(m.sessionId===session.id && ids.has(m.turnId))
    issue('gameplay-module','镜头含可交互玩法 '+m.pluginId+'，请使用原生可玩 HTML 发布',{turnId:m.turnId});
  const expectedVoices=new Map();
  for(const event of session.events){
    if(event.type==='branch.snapshot'){expectedVoices.clear();for(const f of event.data.frames)for(const [n,v] of Object.entries(f.voices||{}))expectedVoices.set(f.id+'/'+n,v);}
    if(event.type==='voice.attached'){const key=event.data.turnId+'/'+event.data.lineIndex;if(event.data.voice)expectedVoices.set(key,event.data.voice);else if(event.data.reason==='character-voice-profile-changed')expectedVoices.set(key,{stale:true});else expectedVoices.delete(key);}
  }
  for(const f of selected)for(const [n,l] of f.scene.lines.entries()){const expected=expectedVoices.get(f.id+'/'+n);if(expected&&!f.voices?.[n]&&(expected.stale||expected.lineText!==l.text||expected.speaker!==l.speaker))issue('voice-stale','镜头「'+f.scene.title+'」第 '+(n+1)+' 句配音已失效，请重新配音或明确解除绑定',{turnId:f.id,lineIndex:n});}
  for(const f of all)for(const r of f.audioRegions||[]){const inside=r.targets.filter(t=>ids.has(t.turnId));if(inside.length&&inside.length!==r.targets.length)issue('audio-boundary','声音范围「'+r.id+'」跨越章节边界，请拆分范围或调整章节边界',{regionId:r.id,turnId:f.id});}
  const expanded=playbackFrames(all,p.characters),nodes=expanded.filter(f=>ids.has(f.authorShot?.id||f.id)),actors=[];
  const frames=nodes.map(f=>{
    const i=expanded.indexOf(f),stage=resolveStage(expanded,i,0,p.dialogueStyle,p.characters),sourceIndex=all.findIndex(x=>x.id===(f.authorShot?.id||f.id)),sourceStage=resolveStage(all,sourceIndex,f.authorShot?.offset||0,p.dialogueStyle,p.characters);
    if(!stage.background)issue('background-missing','镜头「'+f.scene.title+'」尚无背景',{turnId:f.authorShot?.id||f.id});
    for(const c of sourceStage.missingCharacters||[])issue('portrait-missing','角色「'+c.name+'」尚无立绘',{turnId:f.authorShot?.id||f.id});
    if(all[sourceIndex].assets?.video)issue('video-unsupported','章节播放器尚不支持镜头视频，请先替换为静态演出',{turnId:f.id});
    actors.push(...stage.actors);
    const voices={};for(const [n,v] of Object.entries(f.voices||{})){const l=f.scene.lines[n];if(v.lineText!==l?.text||v.speaker!==l?.speaker)issue('voice-stale','配音与当前对白不一致',{turnId:f.id,lineIndex:Number(n)});else voices[n]=pick(v,['asset','text','caption','lineText','speaker','volume','language']);}
    return {id:f.id,action:'',scene:{title:f.scene.title,location:f.scene.location,lines:copy(f.scene.lines),cast:[],choices:[],ending:null,continuation:true,stateDelta:{},media:{}},assets:{},stateAfter:{},composition:pick(stage,['background','bgm','sfx','bgmVolume','sfxVolume','dialogueOpacity','actors','typography']),...pick(f,['origins','authorShot','texts','audioCues','audioRegions','effects']),voices};
  });
  const usedCharacters=new Set([...actors.map(a=>a.characterId),...frames.flatMap(f=>f.scene.lines.map(l=>l.speaker))]);
  const characters=p.characters.filter(c=>usedCharacters.has(c.id)).map(c=>({id:c.id,name:c.name,color:c.color,description:'',appearance:'',portraitVariants:[]}));
  const models=[...new Map(actors.map(a=>dynamicModelForActor(p.live2dModels,a)).filter(Boolean).map(m=>[m.id,{...pick(m,['id','name','runtime','sourceAsset','rig','characterId','enabled']),staticAsset:copy(m.staticAsset??m.provenance?.sourceImage??null)}])).values()];
  // Gallery is derived solely from the chapter's materialized stage, never the author's library.
  const gameUI=normalizeGameUI(p.gameUI);gameUI.gallery={...gameUI.gallery,mode:'automatic',items:[],entries:{},selection:[]};
  const now=new Date().toISOString(),snapshot={id:'episode-'+e.id,schemaVersion:1,revision:0,title:e.title,premise:'章节播放快照',style:'',createdAt:now,updatedAt:now,characters,sessions:[{id:session.id,name:e.title,parentId:null,events:[{id:id(),seq:1,at:now,type:'branch.snapshot',data:{frames,state:{}}}]}],gameUI,live2dModels:models,...pick(p,['dialogueStyle','audioVolumes'])};
  // Remove generation metadata from asset references before publishing.
  function cleanAssets(v){if(!v||typeof v!=='object')return v;if(v.filename&&v.mime)return pick(v,['filename','mime','bytes','hash','width','height','fingerprint','alpha','url']);for(const [k,c] of Object.entries(v))v[k]=cleanAssets(c);return v;}cleanAssets(snapshot);
  for(const a of episodeAssets(snapshot).values())a.url='/assets/'+a.filename;
  if(session.immersive?.player)snapshot.sessions[0].immersive={player:{name:session.immersive.player.name,description:''}};
  // Apply the already chosen route once. Exported rules cannot jump outside this chapter.
  const runtime=createMechanicsRuntime(p.mechanics),states={};
  for(let i=0;i<=end;i++){
    const f=all[i],result=runtime.step({sessionId:session.id,turnId:f.id,event:'enter'});
    if(result?.target||result?.ending)issue('mechanics-route','数值触发跳转/结局尚不能冻结为单路线章节，请先将该演出落实为普通镜头',{turnId:f.id});
    if(i>=start)states[f.id]={values:runtime.values(),applied:[],fired:[],ending:null};
    const next=all[i+1];if(next&&i<end){const choice=f.scene.choices?.find(c=>[c.id,c.label].includes(next.action?.trim()));
      if((p.mechanics?.changes||[]).some(r=>r.enabled!==false&&r.event==='choice'&&r.sessionId===session.id&&r.turnId===f.id)&&!choice)issue('choice-ambiguous','无法确认数值选项对应的已选路线',{turnId:f.id});
      if(choice){const result=runtime.step({sessionId:session.id,turnId:f.id,event:'choice',choiceId:choice.id});if(result?.target||result?.ending)issue('mechanics-route','选项触发的数值跳转尚不能冻结',{turnId:f.id});}
    }
  }
  if(p.mechanics)snapshot.mechanics={enabled:p.mechanics.enabled,stats:copy(p.mechanics.stats||[]),changes:[],triggers:[]};
  const playback={states:Object.fromEntries(nodes.map(f=>[f.id,states[f.authorShot?.id||f.id]]))};
  if(start>0&&frames[0].composition.bgm)warnings.push({code:'bgm-start',message:'继承的背景音乐从音轨起点播放；不恢复历史秒数'});
  return {snapshot,playback,startState:copy(all[start-1]?.stateAfter||{}),endState:copy(all[end].stateAfter||{}),exit:{kind:all[end].scene.ending?'ending':'continued',label:all[end].scene.ending||'本集待续'},issues,warnings,turnIds:[...ids]};
}
export async function checkEpisode(store,p,e,{pending=[]}={}){
  const built=projectEpisode(p,e),assets=episodeAssets(built.snapshot);
  for(const [filename] of assets)try{const bytes=await readFile(join(store.root,'assets',filename));if(hash(bytes)!==filename.slice(0,64))throw Error();}catch{built.issues.push({code:'asset-missing',filename,message:'章节素材缺失或校验失败：'+filename});}
  const turnIds=new Set(built.turnIds);
  for(const task of [...await store.list('jobs'),...pending])if(task.projectId===p.id&&['queued','running','generating','validating','waiting','planning'].includes(task.status)&&(!task.sessionId||task.sessionId===e.sessionId)&&(!task.turnId||turnIds.has(task.turnId)))built.issues.push({code:'media-pending',turnId:task.turnId,taskId:task.id,message:'章节相关生成任务尚未完成：'+task.id});
  const fontIds=new Set();function visit(v){if(!v||typeof v!=='object')return;if(v.fontId&&v.fontId!=='system')fontIds.add(v.fontId);for(const c of Object.values(v))visit(c);}visit(built.snapshot);
  const available=await fontLibrary(store),fonts=[];
  for(const fontId of fontIds){const font=available.find(f=>f.id===fontId);try{assert(font&&font.embed&&font.licenseText,'字体缺失或未获准嵌入：'+fontId);await fontBytes(store,font);fonts.push(font);}catch(error){built.issues.push({code:'font-invalid',fontId,message:error.message});}}
  return {...built,fonts,report:{ok:!built.issues.length,issues:built.issues,warnings:built.warnings,turns:built.turnIds.length,nodes:built.snapshot.sessions[0].events[0].data.frames.length,assets:assets.size,checkedRevision:p.revision}};
}
export async function buildEpisodeVersion(store,p,e,input={},dependencies={}){
  assert(['draft','release'].includes(input.status),'请选择测试冻结或正式冻结');const b=await checkEpisode(store,p,e,dependencies);
  const blocking=b.issues.filter(i=>!['background-missing','portrait-missing','voice-stale','media-pending'].includes(i.code));
  assert(!(input.status==='release'?b.issues:blocking).length,(input.status==='release'?'正式冻结检查未通过：':'无法冻结：')+(input.status==='release'?b.issues:blocking).map(i=>i.message).join('；'));
  assert(input.status!=='draft'||input.acceptCurrentAssets===true,'测试冻结需要明确选择使用当前素材');
  const fonts=[],mapping=new Map();await mkdir(join(store.root,'fonts'),{recursive:true});
  for(const f of b.fonts){const bytes=await fontBytes(store,f),file=f.sha256+extname(f.filename),fontId='epfont-'+hash([f.sha256,file,f.name,f.category,f.weight||'100 900',f.mime,f.license||'',f.licenseText]).slice(0,40);await writeFile(join(store.root,'fonts',file),bytes);mapping.set(f.id,fontId);fonts.push({fontId,file,sha256:f.sha256,name:f.name,category:f.category,weight:f.weight||'100 900',mime:f.mime,embed:true,license:f.license||'',licenseText:f.licenseText});}
  function remap(v){if(!v||typeof v!=='object')return;if(mapping.has(v.fontId))v.fontId=mapping.get(v.fontId);for(const c of Object.values(v))remap(c);}remap(b.snapshot);
  const version={id:id(),number:e.versions.length+1,sourceRevision:p.revision,createdAt:new Date().toISOString(),status:input.status,snapshot:b.snapshot,fonts,startState:b.startState,endState:b.endState,playback:b.playback,exit:b.exit,report:b.report};version.contentHash=episodeHash(version);return version;
}
export function frozenEpisode(p,episodeId,versionId){const {episode,version}=episodeVersion(p,episodeId,versionId);return {project:copy(version.snapshot),episode:{id:episode.id,versionId:version.id,contentHash:version.contentHash,status:version.status,exit:copy(version.exit),playback:copy(version.playback),warnings:copy([...version.report.issues,...version.report.warnings])},fonts:copy(version.fonts)};}

export function validateEpisodes(p,validateSnapshot){
  if(p.episodes===undefined)return;assert(Array.isArray(p.episodes)&&p.episodes.length<=1000,'章节列表无效');const ids=new Set();
  for(const e of p.episodes){assert(Object.keys(e).every(k=>['id','title','sessionId','startTurnId','endTurnId','order','versions'].includes(k)),'章节字段无效');safeId(e.id);assert(!ids.has(e.id),'章节 ID 重复');ids.add(e.id);text(e.title,'章节名称',120);safeId(e.sessionId);safeId(e.startTurnId);safeId(e.endTurnId);assert(Number.isInteger(e.order)&&e.order>0&&e.order<=1000,'章节排序无效');assert(Array.isArray(e.versions)&&e.versions.length<=1000,'章节版本过多');const versions=new Set();
    for(const [index,v] of e.versions.entries()){
      assert(Object.keys(v).every(k=>['id','number','sourceRevision','createdAt','status','snapshot','fonts','startState','endState','playback','exit','report','contentHash'].includes(k)),'章节版本字段无效');safeId(v.id);assert(!versions.has(v.id)&&v.number===index+1,'章节版本重复或编号无效');versions.add(v.id);assert(Number.isInteger(v.sourceRevision)&&v.sourceRevision>=0&&Number.isFinite(Date.parse(v.createdAt)),'章节版本来源无效');assert(['draft','release'].includes(v.status)&&['continued','ending'].includes(v.exit?.kind),'章节版本状态/出口无效');text(v.exit.label,'章节出口',1000);assert(v.contentHash===episodeHash(v),'章节版本内容校验失败');
      assert(Array.isArray(v.fonts)&&v.fonts.length<=100,'章节字体无效');for(const f of v.fonts){assert(/^epfont-[a-f0-9]{40}$/.test(f.fontId)&&/^[a-f0-9]{64}\.(ttf|otf|woff2?)$/.test(f.file)&&f.file.startsWith(f.sha256+'.')&&f.embed===true,'章节字体引用无效');text(f.name,'字体名称',100);text(f.licenseText,'字体授权',50000);}
      const s=v.snapshot;assert(s&&!s.episodes&&Object.keys(s).every(k=>['id','schemaVersion','revision','title','premise','style','createdAt','updatedAt','characters','sessions','gameUI','dialogueStyle','audioVolumes','live2dModels','mechanics'].includes(k)),'冻结工程包含不允许的资料');assert(s.sessions?.length===1&&s.sessions[0].events?.length===1&&s.sessions[0].events[0].type==='branch.snapshot','冻结章节必须为单条固定路线');validateSnapshot(s);
      assert(s.characters.every(c=>!c.description&&!c.appearance&&!c.portraitVariants.length),'冻结角色不得包含作者私密设定');
      assert(!s.mechanics||!s.mechanics.changes?.length&&!s.mechanics.triggers?.length,'冻结章节不允许可变的数值路线');
      for(const state of [v.startState,v.endState])assert(state&&typeof state==='object'&&!Array.isArray(state)&&Object.values(state).every(x=>['string','number','boolean'].includes(typeof x)&&String(x).length<=1000&&(typeof x!=='number'||Number.isFinite(x))),'章节边界状态无效');
      assert(v.report&&typeof v.report.ok==='boolean'&&Array.isArray(v.report.issues)&&Array.isArray(v.report.warnings),'章节检查报告无效');
      assert(v.report.ok===(v.report.issues.length===0)&&(v.status!=='release'||v.report.ok),'正式章节的检查报告必须通过');
      for(const issue of [...v.report.issues,...v.report.warnings]){assert(Object.keys(issue).every(k=>['code','message','turnId','regionId','lineIndex','filename','taskId','fontId'].includes(k)),'章节检查项字段无效');text(issue.code,'检查项类型',100);text(issue.message,'检查信息',3000);}
      const frames=projectState(s.sessions[0]).frames;assert(frames.length>0,'冻结章节不能为空');assert(v.playback&&Object.keys(v.playback).every(k=>k==='states')&&v.playback.states&&Object.keys(v.playback.states).length===frames.length,'章节数值快照无效');
      for(const f of frames){assert(Object.keys(f).every(k=>['id','action','scene','assets','stateAfter','composition','origins','authorShot','texts','audioCues','audioRegions','effects','voices'].includes(k)),'冻结镜头字段无效');assert(f.composition&&f.scene.choices.length===0&&!f.scene.ending&&Object.keys(f.scene.stateDelta).length===0,'冻结演出不允许分支或状态修改');assert(Object.keys(f.scene).every(k=>['title','location','lines','cast','choices','ending','continuation','stateDelta','media'].includes(k)),'冻结镜头包含非播放资料');
        const state=v.playback.states[f.id];assert(state&&Object.keys(state).every(k=>['values','applied','fired','ending'].includes(k))&&state.applied?.length===0&&state.fired?.length===0&&state.ending===null&&state.values&&Object.values(state.values).every(Number.isFinite),'章节节点数值状态无效');
      }
      for(const filename of episodeAssets(s).keys())assert(!p.removedAssets?.some(a=>a.filename===filename),'已冻结章节引用的素材不能标记为移除');
    }
  }
}
