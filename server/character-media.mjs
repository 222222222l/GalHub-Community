import {assert,text,hash} from './util.mjs';
import {decodeRgbaPng,cropRgba,encodeRgbaPng,inspectPngAlpha} from './png-alpha.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export const FULL_PORTRAIT_VARIANT='full-variant';
export function portraitFraming(value){
  assert(value===undefined||value==='waist'||value==='full','立绘演出构图应为 waist 或 full');
  return value===undefined?{}:{portraitFraming:value};
}
export const fullPortraitChange=value=>/(?:full[- ]body|head[- ]to[- ]toe|slime|corrod|dissolv|torn|ragged|mud[- ]?stain|soaked|wet clothes|change (?:the |her |his |their )?(?:outfit|costume|clothes|pose|gear)|全身|完整立绘|粘液|黏液|腐蚀|换装|服装差分|衣服破|衣物破|湿透|装备差分|姿态差分|战损)/i.test(value);
export const faceOnlyPortrait=value=>/(?:\bsmil\w*|\bworried\b|\bangry\b|\bblush\w*|\bfrown\w*|facial|expression|表情|微笑|皱眉|担忧|生气|脸红)/i.test(value);

export function fullPortraitSources(character,reference){
  const stage=character.mediaProfile?.stageCrop||['waist','bust'].includes(character.mediaProfile?.framing)?null:character.portrait;
  const defaults=[character.designPortrait,stage].filter(Boolean);
  return reference?[...defaults,...(character.portraitVariants||[]).filter(v=>!v.patch&&v.asset.portraitPurpose===FULL_PORTRAIT_VARIANT).map(v=>v.asset)]
    .filter(a=>a.filename===reference):defaults;
}

export function checkedPortraitAlpha(bytes){
  const alpha=inspectPngAlpha(bytes);
  assert(alpha.transparentPixels>0&&alpha.foregroundPixels+alpha.softPixels>0,'Qwen 未产出有效透明 PNG，差分未应用');
  return alpha;
}

// Refill the same stage window from the newly edited full-body image.
export async function fullVariantStageAsset(store,project,character,asset){
  const image=decodeRgbaPng(await readFile(join(store.root,'assets',asset.filename)));
  const matches=crop=>crop?.outputFilename&&crop.outputFilename===character.portrait?.filename&&crop.source?.filename===character.designPortrait?.filename&&crop.sourceSize?.width&&crop.sourceSize?.height&&crop.rect;
  let crop=character.mediaProfile?.stageCrop;
  if(!matches(crop)){
    const events=(project.characterEvents||[]).filter(e=>e.type==='character.media.configured'&&e.data.characterId===character.id);
    crop=events.reverse().flatMap(e=>[e.data.profile?.stageCrop,e.data.previous?.stageCrop]).find(matches);
  }
  let rect;
  if(matches(crop)){
    const {x,y,width,height}=crop.rect,sx=image.width/crop.sourceSize.width,sy=image.height/crop.sourceSize.height;
    const left=Math.round(x*sx),top=Math.round(y*sy);
    rect={x:left,y:top,width:Math.round((x+width)*sx)-left,height:Math.round((y+height)*sy)-top};
  }else{
    // Default dialogue framing uses a centered 4:5 window in the upper 56% of the full canvas.
    const unit=Math.max(1,Math.floor(Math.min(image.width/4,image.height*0.56/5)));
    rect={x:Math.floor((image.width-unit*4)/2),y:0,width:unit*4,height:unit*5};
  }
  const bytes=encodeRgbaPng(cropRgba(image,rect)),alpha=inspectPngAlpha(bytes);
  assert(alpha.foregroundPixels+alpha.softPixels>0,'半身裁框内没有可显示的角色像素');
  const digest=hash(bytes),filename=digest+'.png';
  await writeFile(join(store.root,'assets',filename),bytes);
  return {filename,hash:digest,bytes:bytes.length,mime:'image/png',url:'/assets/'+filename,alpha,source:'native-variant-crop'};
}

export async function fullPortraitReference(store,project,character,reference){
  for(const asset of fullPortraitSources(character,reference)){
    if(!/^[a-f0-9]{64}\.png$/.test(asset.filename)||project.removedAssets?.some(a=>a.filename===asset.filename)||!await store.hasAsset(asset.filename))continue;
    const bytes=await readFile(join(store.root,'assets',asset.filename));
    const size=imageSize(bytes);
    if(!reference&&asset.filename!==character.designPortrait?.filename&&size.height<size.width*1.25)continue;
    let alpha;
    try{alpha=checkedPortraitAlpha(bytes);}catch{continue;}
    return {filename:asset.filename,width:alpha.width,height:alpha.height};
  }
  assert(false,'完整立绘差分需要该角色的头到脚透明 PNG，请先在角色卡绑定全身设定图');
}

export const fullPortraitPrompt=prompt=>[
  'Edit the complete head-to-toe character in reference image 1 as a single game sprite.',
  'Preserve the character identity, facial features, hair, art style, camera scale and canvas composition. Keep the complete head, both hands and both feet inside the canvas; retain their alignment unless the requested change requires a different pose.',
  'Apply the following change across the affected areas: '+prompt,
  'Return one complete head-to-toe sprite with a genuine transparent RGBA background and no scenery, text or painted checkerboard.',
].join(' ');

export function imageSize(bytes){
  assert(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),'角色编辑基底需要 PNG');
  return {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
}
export function validateFaceRect(rect,canvas){
  assert(rect&&['x','y','width','height'].every(k=>Number.isInteger(rect[k])),'面部区域需要整数像素 x/y/width/height');
  const {x,y,width,height}=rect;
  assert(x>=0&&y>=0&&width>=16&&height>=16&&x+width<=canvas.width&&y+height<=canvas.height,'面部区域超出基底');
  assert(width*height<=canvas.width*canvas.height*.6,'表情区域过大，请只选择头脸局部');
  return {x,y,width,height};
}
const asset=v=>{assert(v&&/^[a-f0-9]{64}\.[a-z0-9]+$/.test(v.filename)&&typeof v.mime==='string','角色媒体引用无效');return structuredClone(v);};
export function validateVoiceProfile(v){
  assert(v&&['ja','zh','en'].includes(v.language),'角色配音语言无效');
  assert(Number.isInteger(v.seed)&&v.seed>=0&&v.seed<=2147483647,'角色声线 seed 无效');
  const reference=v.reference?asset(v.reference):null;
  assert(!reference||reference.mime.startsWith('audio/'),'声线参考必须是音频');
  return {language:v.language,caption:text(v.caption,'角色固定音色',3000),seed:v.seed,workflowId:text(v.workflowId,'配音工作流',120),reference};
}
export const voiceFingerprint=v=>hash(v||null);

export const neutralDialogueVoice='自然で落ち着いた成人の声。会話に適した一定の声質と話速。';

function authorCastVoice(character,projectId,events){
  const profile=character.mediaProfile?.voice;
  const autoSeed=parseInt(hash(projectId+':'+character.id).slice(0,8),16)%2147483647;
  return profile?.reference||profile?.seed!==autoSeed||events.some(e=>e.type==='character.media.configured'&&e.data?.characterId===character.id&&
    (e.data.voiceEdited||voiceFingerprint(e.data.previous?.voice)!==voiceFingerprint(e.data.profile?.voice)));
}

export function needsPortraitVoiceDesign(character,projectId,events=[]){
  if(character.voiceDescription?.trim())return false;
  const profile=character.mediaProfile?.voice;
  if(!profile)return true;
  if(authorCastVoice(character,projectId,events))return false;
  return profile.caption===neutralDialogueVoice||profile.caption===fixedDialogueCaption({...character,mediaProfile:null},projectId);
}

export function fixedDialogueCaption(character, projectId, events=[]){
  const profile=character?.mediaProfile?.voice;
  const description=character?.voiceDescription?.trim()||'';
  if(profile){
    // Old generated profiles copied the model description or used the neutral template.
    if((profile.caption!==neutralDialogueVoice&&profile.caption!==description)||authorCastVoice(character,projectId,events))return profile.caption;
  }
  if(/女性|男性|女声|男声|女聲|男聲|\b(?:female|male|woman|man|girl|boy)\b/i.test(description))return description;
  // Use the subject of the character's own description. Clothes and names do not specify a voice.
  const female=/\b(?:woman|female|girl)\b|女性|女生|女孩|少女|女主角|女子|女の子/i;
  const male=/\b(?:man|male|boy)\b|男性|男生|男孩|少年|男主角|男子|男の子/i;
  for(const field of [character?.gender,character?.appearance,character?.description]){
    const subject=String(field||'').split(/[,，。.;；\n]|\b(?:with|beside|next to|friend of|sister of|brother of)\b/i,1)[0];
    const f=female.test(subject)||subject==='女',m=male.test(subject)||subject==='男';
    if(f!==m)return (f?'自然な女性の話し声。':'自然な男性の話し声。')+(description||'会話に適した一定の声質と話速。');
  }
  return description||neutralDialogueVoice;
}
export function validateExpressionPatch(p){
  const base=asset(p.base);assert(base.mime==='image/png','表情基底必须为 PNG');
  assert(p.canvas&&['width','height'].every(k=>Number.isInteger(p.canvas[k])&&p.canvas[k]>=32&&p.canvas[k]<=8192),'表情基底尺寸无效');
  return {base,canvas:{...p.canvas},rect:validateFaceRect(p.rect,p.canvas)};
}
export function expressionReference(bytes,rect){const image=decodeRgbaPng(bytes);return encodeRgbaPng(cropRgba(image,validateFaceRect(rect,image)));}
// Persist only a small patch. Body pixels are never regenerated or copied into it.
export function expressionPixels(editedBytes,baseBytes,rect){
  const edited=decodeRgbaPng(editedBytes,{allowRgb:true}),original=cropRgba(decodeRgbaPng(baseBytes),rect),{width,height}=original,pixels=Buffer.alloc(width*height*4),feather=Math.max(2,Math.min(10,Math.floor(Math.min(width,height)*.04)));
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const sx=Math.max(0,Math.min(edited.width-1,(x+.5)*edited.width/width-.5)),sy=Math.max(0,Math.min(edited.height-1,(y+.5)*edited.height/height-.5));
    const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(x0+1,edited.width-1),y1=Math.min(y0+1,edited.height-1),dx=sx-x0,dy=sy-y0,i=(y*width+x)*4;
    for(let k=0;k<3;k++)pixels[i+k]=Math.round(edited.pixels[(y0*edited.width+x0)*4+k]*(1-dx)*(1-dy)+edited.pixels[(y0*edited.width+x1)*4+k]*dx*(1-dy)+edited.pixels[(y1*edited.width+x0)*4+k]*(1-dx)*dy+edited.pixels[(y1*edited.width+x1)*4+k]*dx*dy);
    pixels[i+3]=Math.round(original.pixels[i+3]*Math.min(1,x/feather,y/feather,(width-1-x)/feather,(height-1-y)/feather));
  }
  return encodeRgbaPng({width,height,pixels});
}
