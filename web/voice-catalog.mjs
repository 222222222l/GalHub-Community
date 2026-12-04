// Derived from current bindings, not generation history: edits/forks cannot leave
// a second, stale catalogue of speakers or shots behind.
export function voiceBindings(project){
  const map=new Map();
  for(const s of project?.sessions||[])for(const f of s.frames||[])for(const [index,v] of Object.entries(f.voices||{})){
    const line=f.scene.lines[Number(index)];if(!v?.asset?.filename||!line||(v.lineText??v.text)!==line.text||v.speaker&&v.speaker!==line.speaker)continue;
    const usage={speaker:line.speaker,characterName:line.speaker==='player'?(s.immersive?.player?.name||'你'):project.characters?.find(c=>c.id===line.speaker)?.name||(line.speaker==='narrator'?'旁白':line.speaker),sessionId:s.id,turnId:f.id,shotKey:s.id+'/'+f.id,shotName:s.name+' / '+f.scene.title,lineIndex:Number(index)};
    if(!map.has(v.asset.filename))map.set(v.asset.filename,[]);map.get(v.asset.filename).push(usage);
  }
  return map;
}
export function filterVoiceAssets(items,bindings,{speaker='all',shot='all'}={}){
  return items.filter(a=>{const uses=bindings.get(a.asset.filename)||[];return a.kind==='voice'&&(speaker==='unbound'?uses.length===0:uses.some(u=>(speaker==='all'||u.speaker===speaker)&&(shot==='all'||u.shotKey===shot))||(!uses.length&&speaker==='all'&&shot==='all'));});
}
