import {voiceBindings} from './voice-catalog.mjs';

const unique=values=>[...new Map(values.map(v=>[v.id,v])).values()];
// Facets are derived from current project bindings. Generation provenance helps
// find auditions by character, but never counts as a current dialogue binding.
export function assetFacets(project,items){
  const voices=voiceBindings(project),characters=new Map((project.characters||[]).map(c=>[c.id,c.name]));
  const shots=new Map();
  for(const s of project.sessions||[])for(const f of s.frames||[]){
    const g=s.shotGroups?.find(g=>g.turnIds.includes(f.id));
    shots.set(s.id+'/'+f.id,{id:s.id+'/'+f.id,name:s.name+' / '+f.scene.title,chapter:g?{id:'group:'+s.id+'/'+g.id,name:s.name+' / '+g.name}:null});
  }
  const actorCharacters=new Map();
  for(const s of project.sessions||[])for(const f of s.frames||[])for(const stage of [f.composition,...Object.values(f.shotCues||{}).map(c=>c.stage)])for(const a of stage?.actors||[]){
    if(!a.characterId)continue;
    for(const file of [a.asset?.filename,a.expressionPatch?.asset?.filename])if(file){if(!actorCharacters.has(file))actorCharacters.set(file,[]);actorCharacters.get(file).push(a.characterId);}
  }
  return new Map(items.map(a=>{
    const refs=(a.references||[]).filter(r=>r.projectId===project.id),uses=voices.get(a.asset.filename)||[];
    const ids=[...uses.map(u=>u.speaker),...refs.filter(r=>r.type==='character'||r.type==='generation').map(r=>r.characterId),...(actorCharacters.get(a.asset.filename)||[])].filter(Boolean);
    const cast=unique(ids.map(id=>({id,name:characters.get(id)||(id==='narrator'?'旁白':id)})));
    const locations=unique((a.kind==='voice'?uses.map(u=>u.shotKey):refs.filter(r=>r.type==='scene').map(r=>r.sessionId+'/'+r.turnId)).map(id=>shots.get(id)).filter(Boolean));
    const folder=(project.assetChapters||[]).find(c=>'chapter:'+c.id===a.folder);
    const chapters=folder?[{id:'chapter:'+folder.id,name:folder.name}]:unique(locations.map(s=>s.chapter).filter(Boolean));
    if(!chapters.length)chapters.push({id:'common',name:'共用 / 未分章节'});
    const used=uses.length>0||refs.some(r=>r.type==='character'||r.type==='webgal'||r.type==='ui'&&r.slot==='layout'||a.kind!=='voice'&&r.type==='scene');
    return [a.id,{characters:cast,shots:locations,chapters,used,voiceBound:uses.length>0}];
  }));
}

export function filterCatalog(items,facets,{character='all',chapter='all',shot='all',usage='all'}={}){
  return items.filter(a=>{const f=facets.get(a.id);return f&&
    (character==='all'||(character==='unassigned'?!f.characters.length:f.characters.some(c=>c.id===character)))&&
    (chapter==='all'||f.chapters.some(c=>c.id===chapter))&&
    (shot==='all'||f.shots.some(s=>s.id===shot))&&
    (usage==='all'||usage==='used'&&f.used||usage==='unused'&&!f.used||usage==='voice-unbound'&&a.kind==='voice'&&!f.voiceBound);});
}

export function groupCatalog(items,facets,mode='kind',labels={}){
  const groups=new Map();
  for(const a of items){
    const f=facets.get(a.id),entries=mode==='character'?(f.characters.length?f.characters:[{id:'unassigned',name:'未关联角色'}]):mode==='chapter'?f.chapters:mode==='shot'?(f.shots.length?f.shots:[{id:'unassigned',name:'未绑定镜头'}]):mode==='usage'?[{id:f.used?'used':'unused',name:f.used?'当前作品使用中':'当前作品未使用'}]:[{id:a.kind,name:labels[a.kind]||a.kind}];
    for(const entry of entries){const key=mode+':'+entry.id;if(!groups.has(key))groups.set(key,{key,label:entry.name,items:[]});groups.get(key).items.push(a);}
  }
  return [...groups.values()];
}
