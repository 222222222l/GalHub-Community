import {createStoryRouting} from '../web/story-routing.mjs';
import {getSession,projectState} from './engine.mjs';
import {resolveStage} from '../web/staging.mjs';

// Presentation and decision cues survive author-defined shot boundaries. Expand
// only for playback; this is deterministic projection, never a model request.
export function playbackFrames(frames,characters=[]){
  const result=[],targets=new Map(),regions=frames.flatMap(f=>f.audioRegions||[]);
  for(let index=0;index<frames.length;index++){
    const f=frames[index],starts=[...new Set([0,...Object.keys(f.shotCues||{}).map(Number),...Object.keys(f.storyCues||{}).map(n=>Number(n)+1)])].filter(n=>n<f.scene.lines.length).sort((a,b)=>a-b);
    starts.forEach((start,part)=>{
      const end=starts[part+1]??f.scene.lines.length,last=end===f.scene.lines.length?{choices:f.scene.choices,ending:f.scene.ending,stateDelta:f.terminalStateDelta??f.scene.stateDelta}:f.storyCues?.[end-1]||{choices:[],ending:null,stateDelta:{}},stage=resolveStage(frames,index,start,undefined,characters);
      const pick=map=>Object.fromEntries(Object.entries(map||{}).filter(([n])=>Number(n)>=start&&Number(n)<end).map(([n,v])=>[Number(n)-start,structuredClone(v)]));
      const node={...structuredClone(f),id:part?f.id+'-part-'+part:f.id,action:start===0?f.action:f.shotCues?.[start]?.action||'连续段落',origins:(f.origins||f.scene.lines.map((_,lineIndex)=>({turnId:f.id,lineIndex}))).slice(start,end),
        scene:{...structuredClone(f.scene),lines:structuredClone(f.scene.lines.slice(start,end)),choices:structuredClone(last.choices),ending:last.ending,stateDelta:structuredClone(last.stateDelta),location:stage.sceneLocation||f.scene.location},
        voices:pick(f.voices),texts:pick(f.texts),audioCues:pick(f.audioCues),audioRegions:[]};
      if(starts.length>1){node.composition=Object.fromEntries(['background','bgm','sfx','bgmVolume','sfxVolume','dialogueOpacity','actors','typography'].filter(k=>stage[k]!==undefined).map(k=>[k,structuredClone(stage[k])]));node.effects=start===0?f.effects:f.shotCues?.[start]?.effects||[];node.assets={};}
      if(f.origins||starts.length>1)node.authorShot={id:f.id,index,count:frames.length,offset:start,length:f.scene.lines.length};
      delete node.shotCues;delete node.storyCues;
      for(let n=start;n<end;n++)targets.set(f.id+'/'+n,{turnId:node.id,lineIndex:n-start});result.push(node);
    });
  }
  for(const region of regions){const mapped={...structuredClone(region),targets:region.targets.map(t=>({...t,...targets.get(t.turnId+'/'+t.lineIndex)}))};result.find(f=>f.id===mapped.targets[0]?.turnId)?.audioRegions.push(mapped);}
  return result;
}
export function playbackStory(project,sessionId,{preview=false}={}){
  getSession(project,sessionId);
  const parents=new Map(project.sessions.map(s=>[s.id,s.parentId]));
  function root(id){
    const seen=new Set();
    while(parents.get(id)&&!seen.has(id)){seen.add(id);id=parents.get(id);}
    return id;
  }
  const numericRoutes=project.mechanics?.enabled!==false?(project.mechanics?.triggers||[]).filter(r=>r.enabled!==false&&r.target):[];
  const source=project.sessions.filter(s=>!s.archivedAt).map(s=>({...s,frames:projectState(s).frames}));
  const routing=createStoryRouting({...project,sessions:source});
  const originals=new Map(source.map(s=>[s.id,new Map(s.frames.map(f=>[f.id,f]))]));
  const sessions=source.map(s=>({id:s.id,name:s.name,...(s.immersive?.player?{player:structuredClone(s.immersive.player)}:{}),frames:playbackFrames(s.frames,project.characters)}));
  const positions=new Map(sessions.map(s=>[s.id,new Map(s.frames.map((f,index)=>[f.id,{sessionId:s.id,index,line:0}]))]));
  const position=ref=>ref&&positions.get(ref.sessionId)?.get(ref.turnId)||null;
  const current=sessions.find(s=>s.id===sessionId);
  if(preview&&!current.frames.length)current.frames=[{id:'preview-empty',assets:{},placeholder:true,scene:{title:'UI 功能预览',location:'尚未编排镜头',lines:[{speaker:'narrator',text:'当前世界线尚未制作镜头。可测试 UI 按钮，回到编辑器添加剧情后刷新预览。'}],choices:[],media:{},stateDelta:{}}}];
  // Compare paragraph origins, not shot indexes: authors may regroup either branch.
  const paths=new Map(sessions.map(s=>[s.id,s.frames.flatMap((f,index)=>f.scene.lines.map((_,line)=>({origin:JSON.stringify(f.origins?.[line]||{turnId:f.id,lineIndex:line}),index,line,action:line===0?f.action:''})))]));
  const branches={},continuations={};
  for(const session of sessions){let offset=0;
    continuations[session.id]=[];
    branches[session.id]=session.frames.map((frame,index)=>{
      offset+=frame.scene.lines.length;const path=paths.get(session.id),prefix=path.slice(0,offset);
      const id=frame.authorShot?.id||frame.id,original=originals.get(session.id)?.get(id);
      const from=original&&(!frame.authorShot||frame.authorShot.offset+frame.scene.lines.length===original.scene.lines.length)
        ?{sessionId:session.id,turnId:id}:null;
      const continuation=from&&routing.authored(from);
      if(continuation)continuations[session.id][index]={target:position(continuation.target)};
      const candidates=[session,...sessions.filter(s=>s.id!==session.id&&root(s.id)===root(session.id))]
        .filter(s=>{const other=paths.get(s.id);return other[offset]&&prefix.every((p,i)=>other[i]?.origin===p.origin);});
      return (frame.scene.choices||[]).map(choice=>{
        const route=from&&routing.choice(from,choice);
        if(route)return {label:choice.label,target:position(route.target)};
        const target=candidates.find(s=>[choice.label,choice.id].includes(paths.get(s.id)[offset].action?.trim())),next=target&&paths.get(target.id)[offset];
        return {label:choice.label,target:target?{sessionId:target.id,index:next.index,line:next.line}:null};
      });
    });
  }
  const reachable=new Set([sessionId]);
  for(const id of reachable){
    for(const row of branches[id]||[])for(const choice of row)if(choice.target)reachable.add(choice.target.sessionId);
    for(const continuation of continuations[id]||[])if(continuation?.target)reachable.add(continuation.target.sessionId);
    if(project.mechanics?.enabled!==false)for(const m of project.mechanics?.modules||[])if(m.sessionId===id)
      for(const e of m.exits)if(e.target && positions.has(e.target.sessionId))reachable.add(e.target.sessionId);
    for(const rule of numericRoutes)if((!rule.sessionId||rule.sessionId===id)&&positions.has(rule.target.sessionId))reachable.add(rule.target.sessionId);
  }
  const active=rows=>Object.fromEntries(Object.entries(rows).filter(([id])=>reachable.has(id)));
  return {sessions:sessions.filter(s=>reachable.has(s.id)),branches:active(branches),continuations:active(continuations),sessionId,frames:current.frames};
}
