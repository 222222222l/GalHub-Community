import {uiText} from './ui-text.mjs';
export const workbenchKinds={portrait:uiText('角色立绘'),background:uiText('场景背景'),cg:uiText('特殊 CG'),ui:uiText('UI / 界面'),bgm:uiText('背景音乐'),sfx:uiText('音效'),voice:uiText('对白配音'),video:uiText('视频')};
export function workbenchGroups(items,projects,{projectId,scope='current',query='',kind='all'}={}){
  const result=[],needle=query.trim().toLowerCase();
  for(const project of projects.filter(p=>scope==='all'||p.id===(scope==='current'?projectId:scope))){
    const folders=new Map();
    for(const item of items){
      if(!item.references?.some(r=>r.projectId===project.id)||kind!=='all'&&item.kind!==kind)continue;
      const org=item.organizations?.find(o=>o.projectId===project.id),title=org?.name||item.title;
      if(needle&&![title,workbenchKinds[item.kind],project.title,item.characterName].filter(Boolean).join(' ').toLowerCase().includes(needle))continue;
      const folder=org?.scope==='chapter'?(project.assetChapters||[]).find(c=>c.id===org.chapterId):null;
      const key=folder?.id||'common';if(!folders.has(key))folders.set(key,{id:key,title:folder?.name||uiText('共用素材'),kinds:new Map()});
      const types=folders.get(key).kinds;if(!types.has(item.kind))types.set(item.kind,{kind:item.kind,title:workbenchKinds[item.kind]||item.kind,items:[]});types.get(item.kind).items.push({...item,title});
    }
    if(folders.size)result.push({...project,folders:[...folders.values()].map(f=>({...f,kinds:[...f.kinds.values()]}))});
  }
  return result;
}
