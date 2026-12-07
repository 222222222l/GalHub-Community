import {id,text,assert,clone,MEDIA_KINDS} from './util.mjs';
import {appendEvent} from './engine.mjs';

export const assetKindNames={video:'视频',portrait:'角色立绘',background:'背景',cg:'特殊 CG',bgm:'背景音乐',sfx:'音效',voice:'对白配音',ui:'UI 素材'};
export function libraryLocation(project,input={}){
  const scope=input.scope||'common';assert(['common','chapter'].includes(scope),'素材目录无效');
  const chapterId=scope==='chapter'?text(input.chapterId,'章节目录',100):null;
  if(chapterId)assert((project.assetChapters||[]).some(c=>c.id===chapterId),'章节目录不存在');
  return {scope,chapterId};
}
function uniqueName(project,name,kind,location,except){
  const base=text(name,'素材名称',120),occupied=new Set((project.libraryAssets||[]).filter(a=>a.id!==except&&a.kind===kind&&a.scope===location.scope&&a.chapterId===location.chapterId).map(a=>a.name));
  let result=base,n=2;while(occupied.has(result))result=base.slice(0,105)+' ('+(n++)+')';return result;
}
export function registerLibraryAsset(project,kind,asset,input={}){
  assert(MEDIA_KINDS.includes(kind),'素材类型无效');project.libraryAssets||=[];project.libraryEvents||=[];
  const existing=project.libraryAssets.find(a=>a.kind===kind&&a.asset.filename===asset.filename);
  if(existing){
    if(!input.nodeOnly)delete existing.nodeOnly;
    return existing;
  }
  const location=libraryLocation(project,input),name=uniqueName(project,input.name||assetKindNames[kind]+' '+new Date().toISOString().slice(0,19).replace('T',' '),kind,location);
  const item={id:id(),name,kind,...(input.nodeOnly?{nodeOnly:true}:{}),...location,asset:clone(asset),createdAt:new Date().toISOString()};
  project.libraryAssets.push(item);appendEvent({events:project.libraryEvents},'library.asset.added',item);return item;
}
export function organizeLibraryAsset(project,kind,asset,input){
  const item=registerLibraryAsset(project,kind,asset,input),previous=clone(item),location=libraryLocation(project,input);
  Object.assign(item,location,{name:uniqueName(project,input.name,kind,location,item.id)});
  appendEvent({events:project.libraryEvents},'library.asset.updated',{id:item.id,previous,item:clone(item)});return item;
}
export function saveAssetChapter(project,input){
  project.assetChapters||=[];project.libraryEvents||=[];
  const name=text(input.name,'章节目录名称',100);
  assert(!project.assetChapters.some(c=>c.name===name&&c.id!==input.id),'章节目录名称重复');
  let chapter=input.id?project.assetChapters.find(c=>c.id===input.id):null;
  if(input.id)assert(chapter,'章节目录不存在');
  if(chapter)chapter.name=name;else{chapter={id:id(),name};project.assetChapters.push(chapter);}
  appendEvent({events:project.libraryEvents},'library.chapter.saved',chapter);return chapter;
}
