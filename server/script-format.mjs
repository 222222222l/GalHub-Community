import {assert,text,safeId,clone} from './util.mjs';
import {validateCharacters,validateScene,projectState} from './engine.mjs';
import {playbackFrames} from './playback.mjs';
import {immersivePlayer} from './immersive-contract.mjs';
import {validateWebgalDocument} from './webgal-script.mjs';

export const SCRIPT_FORMAT='galgame-script';
export function validateScript(input){
  assert(input?.format===SCRIPT_FORMAT&&[1,2].includes(input.version),'需要 galgame-script version 1 / 2 格式');
  const webgal=input.version===2&&input.webgal?validateWebgalDocument(input.webgal):null;
  assert(input.version===2||!input.webgal,'WebGAL 扩展需要 version 2，不能降级丢弃');
  const characters=validateCharacters(input.characters),speakers=new Set(characters.map(c=>c.id));
  assert(Array.isArray(input.worldlines)&&input.worldlines.length>0&&input.worldlines.length<=100,'世界线数量须为 1–100');
  let total=0,chars=0;const ids=new Set();
  const worldlines=input.worldlines.map(w=>{
    const id=safeId(w.id);assert(!ids.has(id),'世界线 ID 重复：'+id);ids.add(id);
    assert(Array.isArray(w.shots)&&w.shots.length<=2000,'镜头列表无效');const shotIds=new Set();
    const shots=w.shots.map(s=>{
      total++;assert(total<=10000,'镜头总数超过 10000');const sid=safeId(s.id);assert(!shotIds.has(sid),'世界线内镜头 ID 重复：'+sid);shotIds.add(sid);
      assert(Array.isArray(s.messages)&&s.messages.length>0&&s.messages.length<=500,'镜头需要 1–500 条 messages');
      const lines=s.messages.map(m=>{
        assert(m&&['narrator','character','player'].includes(m.role),'message.role 只能是 narrator、character 或 player');
        assert(m.role!=='character'?!m.characterId:speakers.has(m.characterId),'未知角色或旁白错误设置 characterId');
        chars+=typeof m.content==='string'?m.content.length:0;assert(chars<=2000000,'剧本正文超过 200 万字符');
        return {speaker:m.role==='character'?m.characterId:m.role,text:m.content};
      });
      const scene=validateScene({chapter:s.chapter,chapterEnd:s.chapterEnd,title:s.title,location:s.location||'未注明',lines,choices:s.choices||[],ending:s.ending||null,stateDelta:s.stateDelta||{},media:s.media||{},continuation:!(s.choices?.length)},characters,{author:true});
      const messages=scene.lines.map((l,i)=>({role:['narrator','player'].includes(l.speaker)?l.speaker:'character',...(['narrator','player'].includes(l.speaker)?{}:{characterId:l.speaker}),content:l.text,...(s.messages[i].origin?{origin:{shotId:safeId(s.messages[i].origin.shotId),lineIndex:validIndex(s.messages[i].origin.lineIndex)}}:{})}));
      return {id:sid,...(scene.chapter?{chapter:scene.chapter}:{}),...(scene.chapterEnd!==undefined?{chapterEnd:scene.chapterEnd}:{}),title:scene.title,location:scene.location,messages,choices:scene.choices,ending:scene.ending,stateDelta:scene.stateDelta,media:scene.media,action:text(s.action||'连续剧情','镜头入口',12000)};
    });
    return {id,name:text(w.name,'世界线名称',100),...(w.player?{player:immersivePlayer(w.player)}:{}),parentId:w.parentId?safeId(w.parentId):null,forkShotId:w.forkShotId?safeId(w.forkShotId):null,entryChoice:text(w.entryChoice||'','分支入口选项',240,true),shots};
  });
  const byId=new Map(worldlines.map(w=>[w.id,w]));
  for(const w of worldlines){
    const seen=new Set([w.id]);let cursor=w;
    while(cursor.parentId){assert(byId.has(cursor.parentId),'父世界线不存在：'+cursor.parentId);assert(!seen.has(cursor.parentId),'世界线存在循环引用');seen.add(cursor.parentId);cursor=byId.get(cursor.parentId);}
    if(w.parentId&&w.forkShotId){
      const parent=byId.get(w.parentId),index=parent.shots.findIndex(s=>s.id===w.forkShotId);assert(index>=0,'分叉镜头不存在：'+w.forkShotId);
      assert(w.shots.length>=index+1&&parent.shots.slice(0,index+1).every((s,i)=>s.id===w.shots[i].id),'世界线 shots 必须包含父线截至分叉点的完整共享前缀');
      if(w.entryChoice){const choice=parent.shots[index].choices.find(c=>c.label===w.entryChoice||c.id===w.entryChoice);assert(choice,'分支入口不对应父镜头选项');if(w.shots[index+1])w.shots[index+1].action=choice.label;}
    }else assert(!w.entryChoice,'没有分叉镜头时不能指定入口选项');
  }
  assert(total>0||webgal,'剧本没有镜头');
  return {format:SCRIPT_FORMAT,version:webgal?2:1,title:text(input.title||'导入剧本','剧本标题',120),characters,worldlines,...(webgal?{webgal}:{})};
}
function validIndex(n){assert(Number.isInteger(n)&&n>=0&&n<500,'段落来源索引无效');return n;}
export function scriptSummary(script){return {characters:script.characters.length,worldlines:script.worldlines.length,uniqueShots:new Set(script.worldlines.flatMap(w=>w.shots.map(s=>s.id))).size,shots:script.worldlines.reduce((n,w)=>n+w.shots.length,0),messages:script.worldlines.reduce((n,w)=>n+w.shots.reduce((a,s)=>a+s.messages.length,0),0)};}
export function exportScript(project){
  const sessions=project.sessions.filter(s=>!s.archivedAt),active=new Set(sessions.map(s=>s.id));
  const worldlines=sessions.map(s=>{
    const frames=playbackFrames(projectState(s).frames,project.characters);
    const forkIndex=frames.findIndex(f=>f.id===s.forkTurnId);
    return {id:s.id,name:s.name,...(s.immersive?.player?{player:clone(s.immersive.player)}:{}),parentId:active.has(s.parentId)?s.parentId:null,forkShotId:s.forkTurnId&&forkIndex>=0?s.forkTurnId:null,entryChoice:'',shots:frames.map(f=>({id:f.id,...(f.scene.chapter?{chapter:f.scene.chapter}:{}),...(f.scene.chapterEnd!==undefined?{chapterEnd:f.scene.chapterEnd}:{}),title:f.scene.title,location:f.scene.location,action:f.action||'连续剧情',messages:f.scene.lines.map((l,i)=>({role:['narrator','player'].includes(l.speaker)?l.speaker:'character',...(['narrator','player'].includes(l.speaker)?{}:{characterId:l.speaker}),content:l.text,origin:clone(f.origins?.[i]||{turnId:f.id,lineIndex:i})})),choices:clone(f.scene.choices),ending:f.scene.ending,stateDelta:clone(f.scene.stateDelta),media:clone(f.scene.media)}))};
  });
  for(const w of worldlines){
    for(const s of w.shots)for(const m of s.messages){m.origin.shotId=m.origin.turnId;delete m.origin.turnId;}
    if(w.parentId){const p=worldlines.find(x=>x.id===w.parentId),index=p.shots.findIndex(s=>s.id===w.forkShotId);
      // Edits can change shot boundaries independently. Keep the full path and
      // parent relationship, but don't invent a fork anchor that no longer exists.
      if(index<0||!p.shots.slice(0,index+1).every((s,i)=>s.id===w.shots[i]?.id))w.forkShotId=null;
      else {const action=w.shots[index+1]?.action;w.entryChoice=p.shots[index].choices.find(c=>c.label===action||c.id===action)?.label||'';}
    }
  }
  return {format:SCRIPT_FORMAT,version:project.webgal?2:1,title:project.title,characters:project.characters.map(({id,name,description,appearance,color})=>({id,name,description,appearance,color})),worldlines,...(project.webgal?{webgal:clone(project.webgal)}:{})};
}
