import {assert} from './util.mjs';

// The stage is 16:9. Pick an exact ratio on the selected workflow's pixel grid.
export function defaultCGSize(workflow) {
  const width=workflow.controls?.find(c=>c.input==='width'),height=workflow.controls?.find(c=>c.input==='height');
  if(!width||!height)return {};
  const candidates=[];
  for(let k=1;k<=512;k++){
    const w=16*k,h=9*k;
    if(w>=(width.min??256)&&w<=(width.max??2048)&&h>=(height.min??256)&&h<=(height.max??2048)&&w%(width.step??1)===0&&h%(height.step??1)===0)candidates.push({width:w,height:h});
  }
  assert(candidates.length,'所选 CG 工作流的尺寸范围无法提供 16:9 画布，请调整尺寸控制');
  return candidates.sort((a,b)=>Math.abs(a.width*a.height-1536*864)-Math.abs(b.width*b.height-1536*864))[0];
}

export function cgReferencePlan(project,frames,index) {
  const frame=frames[index],references=[],seen=new Set(),missing=[];
  const add=(asset,role,label,characterId)=>{if(asset?.filename&&!seen.has(asset.filename)){seen.add(asset.filename);references.push({filename:asset.filename,role,label,...(characterId?{characterId}:{})});}};
  const prior=frames.slice(0,index+1);
  const background=prior.findLast(f=>f.scene?.location===frame.scene.location&&f.assets?.background)||prior.findLast(f=>f.assets?.background);
  add(background?.assets.background,'background','当前场景及整体画风');
  const speakers=frame.scene.lines.map(l=>l.speaker).filter(id=>project.characters.some(c=>c.id===id));
  const cast=frame.scene.cast?.length?frame.scene.cast: speakers.length?prior.slice(0,-1).findLast(f=>f.scene?.cast?.length)?.scene.cast||[]:[];
  for(const id of new Set([...cast.map(c=>c.characterId),...speakers])){
    const c=project.characters.find(c=>c.id===id);if(!c)continue;
    const cue=frame.scene.cast?.find(c=>c.characterId===id),variant=c.portraitVariants?.find(v=>v.id===cue?.variantId);
    const asset=variant?.asset||c.portrait;
    if(asset)add(asset,'character',c.name,id);else missing.push({id,name:c.name});
  }
  return {references,missing};
}

export function cgEditPrompt(prompt,references,style='') {
  if(!references.length)return prompt;
  const roles=references.map((r,i)=>r.role==='background'?`<image${i+1}>：场景、配色、线条和上色风格参考。`:
    r.role==='character'?`<image${i+1}>：${r.label}的唯一形象参考，保留这位角色的脸、发型发色、耳形、服装和配饰。`:`<image${i+1}>：作者提供的参考素材。`).join('\n');
  return `${roles}\n使用这些参考素材创作新的剧情战斗插画。人物与各自参考图一一对应，禁止互换、混合或重新设计角色特征。保持参考素材的绘画媒介、线条、上色、色调和人物比例；只改变剧情要求的动作、表情、镜头和构图。背景沿用场景参考，不把旧 CG 当作新参考，不画参考图边框或编号。\n剧情与动作：${prompt}${style?'\n项目画风（以参考图实际视觉为准）：'+style:''}`;
}
