export const storyExitBoundary = frame => frame.origins?.at(-1) || {turnId:frame.id,lineIndex:(frame.scene.lines?.length || 1)-1};
export const storyEntryBoundary = frame => frame.origins?.[0] || {turnId:frame.id,lineIndex:0};
const sameBoundary = (a,b) => a.turnId===b.turnId && a.lineIndex===b.lineIndex;
const key = ({sessionId,turnId}) => sessionId+'/'+(turnId || '');
const normalized = label => label.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');

// A quoted quest name can match a quest-board option with descriptive words
// inserted in the name. Require both anchors and explicit quest wording.
function equivalentChoice(a,b){
  if(normalized(a).length>=6&&normalized(a)===normalized(b))return true;
  const quest=/(?:委托单|任务单|\([a-z]级[^)]*\))/i;
  if(!quest.test(a.normalize('NFKC'))||!quest.test(b.normalize('NFKC')))return false;
  if(/(?:拒绝|放弃|取消|不接|返回|交付|提交|完成)/.test(a+b))return false;
  return [[a,b],[b,a]].some(([named,descriptive])=>{
    const name=named.match(/[“「『"]([^”」』"]+)[”」』"]/)?.[1]?.replace(/[^\p{Script=Han}]/gu,'');
    if(!name||name.length<5)return false;
    const left=name.slice(0,Math.floor(name.length/2)),right=name.slice(-Math.ceil(name.length/2));
    const start=descriptive.indexOf(left),end=descriptive.indexOf(right,start+left.length);
    return start>=0&&end>=start+left.length&&end-start-left.length<=24;
  });
}

function sameState(a={},b={}){
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>a[k]===b[k]&&Object.hasOwn(b,k));
}

export function matchesStoryLink(link,from,choice,choices){
  if(link.from.sessionId!==from.sessionId)return false;
  if(link.from.turnId!==from.turnId&&!(link.from.anchor&&from.anchor&&sameBoundary(link.from.anchor,from.anchor)))return false;
  if(!choice)return link.choice===null;
  return link.choice?.label===choice.label&&
    (link.choice.id===choice.id||choices.filter(c=>c.label===choice.label).length===1);
}

export function storyNodeStyle(project,ref){
  return project.storyNodeStyles?.find(item=>key(item)===key(ref));
}

export function createStoryRouting(project,{archived=false}={}){
  const sessions=(project.sessions||[]).filter(s=>Boolean(s.archivedAt)===archived);
  const frames=new Map(),byBoundary=new Map(),byTurn=new Map(),entrances=new Map(),nearby=new Map();
  const roots=new Map(sessions.map(s=>{
    let root=s,remaining=project.sessions.length;
    while(root.parentId&&remaining-->0){
      const parent=project.sessions.find(p=>p.id===root.parentId);
      if(!parent)break;
      root=parent;
    }
    return [s.id,root.id];
  }));
  const boundaryKey=f=>anchorKey(storyExitBoundary(f));
  const anchorKey=a=>a.turnId+'/'+a.lineIndex;
  const nearbyKey=(s,frame,index)=>JSON.stringify([roots.get(s.id),frame.scene.location,index]);
  for(const s of sessions)for(const [index,frame] of s.frames.entries()){
    const ref={sessionId:s.id,turnId:frame.id}, row={s,index,frame,ref,next:s.frames[index+1]};
    frames.set(key(ref),row);
    const id=boundaryKey(frame),items=byBoundary.get(id)||[];
    items.push(row);byBoundary.set(id,items);
    if(!frame.origins){
      const copies=byTurn.get(frame.id)||[];
      copies.push(row);byTurn.set(frame.id,copies);
    }
    entrances.set(s.id+'/'+anchorKey(storyEntryBoundary(frame)),ref);
    if(row.next&&frame.scene.choices?.length){
      const group=nearbyKey(s,frame,index),options=nearby.get(group)||[];
      options.push(row);nearby.set(group,options);
    }
  }
  function authored(from,choice=null){
    if(archived)return undefined;
    const row=frames.get(key(from));
    const link=row&&project.storyLinks?.find(l=>matchesStoryLink(l,{...from,anchor:storyExitBoundary(row.frame)},choice,row.frame.scene.choices||[]));
    if(!link)return undefined;
    const target=link.to&&((link.to.anchor&&entrances.get(link.to.sessionId+'/'+anchorKey(link.to.anchor)))||frames.get(key(link.to))?.ref);
    return {target:target||null,kind:target?'manual':link.to?'unavailable':'unlinked'};
  }
  function entry(row,choice){
    if(!row.next)return false;
    const stored=row.next.provenance?.entryChoice||row.next.entryChoice;
    const label=stored?.label??(/^\d+$/.test(row.next.action||'')
      ?row.frame.scene.choices?.find(c=>c.id===row.next.action)?.label:row.next.action);
    return label===choice.label&&(!stored||[row.frame.id,storyExitBoundary(row.frame).turnId].includes(stored.fromTurnId))&&
      (row.frame.scene.choices.filter(c=>c.label===choice.label).length===1||(stored?.id??row.next.action)===choice.id);
  }
  function implicit(from,choice,{equivalent=true}={}){
    const current=frames.get(key(from));if(!current||!choice)return null;
    const exact=new Set(byBoundary.get(boundaryKey(current.frame))||[]);
    if(!current.frame.origins)for(const row of byTurn.get(current.frame.id)||[])exact.add(row);
    const ordered=[...exact].sort((a,b)=>Number(b.s.id===from.sessionId)-Number(a.s.id===from.sessionId));
    for(const row of ordered){
      if(!archived&&roots.get(row.s.id)!==roots.get(from.sessionId))continue;
      const local=row.frame.scene.choices?.find(c=>c.id===choice.id&&c.label===choice.label)||
        row.frame.scene.choices?.filter(c=>c.label===choice.label).find((_,i,list)=>i===0&&list.length===1);
      if(local&&entry(row,local))return {target:{sessionId:row.s.id,turnId:row.next.id},kind:'recorded'};
    }
    if(!equivalent||project.mechanics?.enabled!==false&&project.mechanics?.triggers?.length)return null;
    const candidates=new Map();
    const passed=new Set(current.s.frames.slice(0,current.index+1).map(boundaryKey));
    const near=[-2,-1,0,1,2].flatMap(offset=>nearby.get(nearbyKey(current.s,current.frame,current.index+offset))||[]);
    for(const row of near){
      if(sameBoundary(storyExitBoundary(row.frame),storyExitBoundary(current.frame))||passed.has(boundaryKey(row.next))||
        !sameState(row.frame.stateAfter,current.frame.stateAfter))continue;
      const shorter=Math.min(row.index,current.index);
      if(!current.s.frames.slice(0,shorter+1).every((f,i)=>row.s.frames[i]&&sameBoundary(storyExitBoundary(f),storyExitBoundary(row.s.frames[i]))))continue;
      const options=row.frame.scene.choices||[];
      const compatible=options.filter(c=>entry(row,c)&&equivalentChoice(c.label,choice.label)&&
        (current.frame.scene.choices||[]).filter(other=>equivalentChoice(c.label,other.label)).length===1);
      if(compatible.length!==1)continue;
      const target={sessionId:row.s.id,turnId:row.next.id};
      if(!candidates.has(target.turnId)||row.s.id===from.sessionId)candidates.set(target.turnId,target);
    }
    return candidates.size===1?{target:candidates.values().next().value,kind:'equivalent'}:null;
  }
  return {authored,choice:(from,choice,options)=>authored(from,choice)||implicit(from,choice,options)};
}
