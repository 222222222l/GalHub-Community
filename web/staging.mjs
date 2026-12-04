// Shared by the editor, event projection and standalone HTML replay.
export function resolveStage(frames, index, lineIndex, dialogueStyle, characters = []) {
  let stage = { background: null, bgm: null, sfx: null, bgmVolume: 0.4, sfxVolume: 0.7, dialogueOpacity: 0.94, actors: [] };
  for (let i = 0; i <= index && i < frames.length; i++) {
    const f = frames[i], a = f.assets || {};
    stage.sfx = a.sfx || null;
    if(a.cg)stage.background=a.cg;
    for (const kind of ['background', 'bgm']) if (a[kind]) stage[kind] = a[kind];
    if (a.portrait) { stage.actors = [{ id: 'legacy', label: '镜头立绘', asset: a.portrait, x: 50, y: 0, scale: 1, opacity: 1, flip: false, z: 0 }]; }
    if (f.composition) { stage = { ...stage, ...f.composition, actors: f.composition.actors.map(a => ({ ...a, flip: a.flip ?? false, rotation: a.rotation ?? 0 })) }; }
    // Cast belongs to this shot. Only this shot's explicit composition overrides it.
    // Keep this resolver self-contained: standalone exports serialize the function.
    stage.missingCharacters = [];
    if (f.scene && !f.composition && (!a.portrait || f.scene.cast != null)) {
      const cast = f.scene.cast ?? [...new Set((f.scene.lines || []).map(l => l.speaker))]
        .filter(id => !['narrator','player'].includes(id)).map(characterId => ({ characterId }));
      const available = cast.map(cue => {
        const c = characters.find(c => c.id === cue.characterId);
        const variant = c?.portraitVariants?.find(v => v.id === cue.variantId);
        const asset = variant?.asset || c?.portrait;
        if (!asset) stage.missingCharacters.push({ characterId: cue.characterId, name: c?.name || cue.characterId });
        return { cue, c, asset, variant };
      }).filter(item => item.asset).slice(0, 6);
      const previous = stage.actors;
      const sameCast = available.length === previous.length && available.every(({c}) => previous.some(a => a.characterId === c.id));
      stage.actors = available.map(({cue,c,asset,variant}, n) => {
        const old = previous.find(a => a.characterId === c.id);
        return { id: old?.id || 'default-' + c.id, characterId: c.id, label: c.name,
          asset: { ...asset }, variantId: variant?.id || '', ...(cue.portraitFraming?{portraitFraming:cue.portraitFraming}:{}),
          x: cue.position === 'left' ? 25 : cue.position === 'right' ? 75 : cue.position === 'center' ? 50 : sameCast ? old.x : (n + 1) * 100 / (available.length + 1),
          y: old?.y ?? 0, scale: old?.scale ?? 1, opacity: 1, flip: old?.flip ?? false, rotation: old?.rotation ?? 0, z: n };
      });
    }
    if(a.cg&&!f.composition){stage.actors=[];stage.missingCharacters=[];}
    stage.shotEffects=f.effects||[];stage.shotKey='0';stage.sceneLocation=f.scene?.location;
    const last=i===index?(Number.isInteger(lineIndex)?lineIndex:0):(f.scene?.lines.length||1)-1;
    for(let n=0;n<=last;n++){
      const shot=f.shotCues?.[n];
      if(shot){stage={...stage,...shot.stage,actors:(shot.stage.actors||[]).map(a=>({...a})),shotEffects:shot.effects||[],shotKey:String(n),sceneLocation:shot.location};}
      if(Number.isInteger(lineIndex)){const cue=f.audioCues?.[n];if(cue&&Object.hasOwn(cue,'bgm'))stage.bgm=cue.bgm;}
    }
    if(Number.isInteger(lineIndex)&&i===index){
      const start=Number(stage.shotKey),hasCue=Object.entries(f.audioCues||{}).some(([n,c])=>Number(n)>=start&&Number(n)<=lineIndex&&Object.hasOwn(c,'sfx'));
      if(hasCue){const cue=f.audioCues?.[lineIndex];stage.sfx=cue&&Object.hasOwn(cue,'sfx')?cue.sfx:lineIndex===start?stage.sfx:null;}
      stage.sfxCueKey=stage.shotKey+'/'+(hasCue?lineIndex:'');
    }
  }
  if(Number.isInteger(lineIndex)&&frames[index]){
    const key=frames[index].id+'/'+lineIndex,regions=frames.flatMap(f=>f.audioRegions||[]).filter(r=>r.targets.some(t=>t.turnId+'/'+t.lineIndex===key));
    const music=regions.filter(r=>r.kind==='bgm').sort((a,b)=>a.targets.length-b.targets.length||b.order-a.order)[0];
    if(music){stage.bgm=music.asset;stage.bgmVolume=music.volume;stage.bgmRegionId=music.id;}
    stage.audioEffects=regions.filter(r=>r.kind==='sfx').map(r=>({id:r.id,asset:r.asset,volume:r.volume,loop:r.loop}));
  }
  stage.actors=stage.actors.flatMap(a=>{
    const c=characters.find(c=>c.id===a.characterId),variants=c?.portraitVariants||[];
    const filename=a.asset?.filename;
    const exact=filename&&variants.find(v=>v.asset.filename===filename||v.stageAsset?.filename===filename);
    const v=variants.find(v=>v.id===a.variantId)||exact;
    const baseId=v?.patch&&v.id.replace(/[-_](?:half[-_]?body|waist)$/i,'');
    // Older director requests saved a separate half-body ID as a patch. Only
    // redirect that binding when its same-state full canvas is available.
    const replacement=baseId&&baseId!==v.id&&variants.find(item=>item.id===baseId&&item.asset.portraitPurpose==='full-variant');
    const full=replacement||[v,exact].find(item=>item?.asset.portraitPurpose==='full-variant'&&
      (item.asset.filename===filename||item.stageAsset?.filename===filename||item===v&&a.expressionPatch&&a.variantId===item.id));
    if(full||a.asset?.portraitPurpose==='full-variant'){
      const asset=a.portraitFraming==='full'?(full?.asset||a.asset):full?.stageAsset||c?.portrait;
      if(!asset||a.portraitFraming!=='full'&&asset.portraitPurpose==='full-variant')return [];
      const {expressionPatch,...actor}=a;
      return [{...actor,asset,variantId:full?.id||a.variantId}];
    }
    const patch=a.expressionPatch||(v?.patch?{...v.patch,asset:v.asset}:null);
    return [patch?{...a,asset:patch.base,expressionPatch:patch}:a];
  });
  if(dialogueStyle){stage.dialogueOpacity=dialogueStyle.dialogueOpacity;stage.typography={...dialogueStyle.typography};stage.backgroundColor=dialogueStyle.backgroundColor;stage.uiScale=dialogueStyle.uiScale??1;stage.controls=dialogueStyle.controls?{...dialogueStyle.controls}:undefined;stage.panel=dialogueStyle.panel?{...dialogueStyle.panel}:undefined;}
  return stage;
}

export function actorStyle(actor) {
  return 'left:' + actor.x + '%;bottom:' + actor.y + '%;height:' + (actor.scale * 92) + '%;opacity:' + actor.opacity + ';z-index:' + actor.z + ';transform:translateX(-50%) rotate(' + (actor.rotation || 0) + 'deg)';
}

// Only the panel fades; dialogue and controls stay legible at full transparency.
export function dialogueStyle(opacity = 0.94, color = '#ffffff', panel = null, scale = 1) {
  const value = Math.max(0, Math.min(1, opacity));
  const rgb=/^#[0-9a-f]{6}$/i.test(color)?[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).join(','):'255,255,255';
  return '--dialogue-ui-scale:'+scale+';background-color:rgba('+rgb+','+value+');border-color:rgba(211,226,211,'+value+');backdrop-filter:blur('+(14*value)+'px);box-shadow:0 7px 24px rgba(64,91,68,'+(.125*value)+')'+
    (panel?';position:absolute;left:'+panel.x+'%;top:'+panel.y+'%;right:auto;bottom:auto;width:'+panel.width+'%;height:'+panel.height+'%;min-height:0;max-height:none;overflow:auto;pointer-events:auto':'');
}
export function transformDialoguePanel(start,mode,from,to,rect){
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v)),dx=(to.x-from.x)/rect.width*100,dy=(to.y-from.y)/rect.height*100,p={...start};
  if(mode==='move'){p.x=clamp(start.x+dx,0,100-p.width);p.y=clamp(start.y+dy,0,100-p.height);}
  else{p.width=clamp(start.width+dx,20,100-p.x);p.height=clamp(start.height+dy,10,100-p.y);}
  return Object.fromEntries(Object.entries(p).map(([k,v])=>[k,Math.round(v*100)/100]));
}

export function transformActor(start, mode, from, to, rect) {
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const next = { ...start };
  if (mode === 'move') {
    next.x = clamp(start.x + (to.x - from.x) / rect.width * 100, 0, 100);
    next.y = clamp(start.y - (to.y - from.y) / rect.height * 100, -30, 80);
  } else {
    const pivot = { x: rect.left + rect.width * start.x / 100, y: rect.top + rect.height * (1 - start.y / 100) };
    if (mode === 'scale') next.scale = clamp(start.scale * Math.hypot(to.x - pivot.x, to.y - pivot.y) / Math.max(1, Math.hypot(from.x - pivot.x, from.y - pivot.y)), 0.25, 2);
    if (mode === 'rotate') {
      const delta = (Math.atan2(to.y - pivot.y, to.x - pivot.x) - Math.atan2(from.y - pivot.y, from.x - pivot.x)) * 180 / Math.PI;
      next.rotation = ((start.rotation || 0) + delta + 540) % 360 - 180;
    }
  }
  for (const key of ['x', 'y', 'scale', 'rotation']) if (next[key] !== undefined) next[key] = Math.round(next[key] * 100) / 100;
  return next;
}

export function stageAssets(stage) {
  return [stage.background, stage.bgm, stage.sfx, ...(stage.actors || []).flatMap(a => [a.asset,a.expressionPatch?.asset,a.expressionPatch?.base])].filter(Boolean);
}

// Exact asset matching avoids replacing an unrelated expression or costume.
// Old generated models already carry their source image in provenance.
export function dynamicModelForActor(models, actor) {
  if(actor.expressionPatch)return null;
  return [...(models || [])].reverse().find(m => !m.archivedAt && m.runtime === 'anime25d' &&
    (Object.hasOwn(m, 'staticAsset') ? m.staticAsset : m.provenance?.sourceImage)?.filename === actor.asset?.filename &&
    (!m.characterId || !actor.characterId || m.characterId === actor.characterId)) || null;
}

// Shared, dependency-injected player for the workbench and standalone export.
// Keep actor nodes mounted across dialogue changes so animation does not restart.
export function createPortraitStage({host, actorStyle, resolveModel, assetUrl, playerDocument, onError = () => {}}) {
  const entries = new Map();
  function stop(e) {
    e.controller?.abort();clearTimeout(e.timer);e.frame?.remove();e.frame=null;e.key='';e.ready=false;
    e.img.style.visibility='';e.notice?.remove();e.notice=null;delete e.node.dataset.dynamicModel;delete e.node.dataset.dynamicState;
  }
  function start(e, model) {
    stop(e);e.key=JSON.stringify([model.id,model.sourceAsset.filename,model.rig]);
    const frame=document.createElement('iframe'),controller=new AbortController();e.frame=frame;e.controller=controller;
    frame.title=model.name+' · 动态立绘';frame.tabIndex=-1;frame.setAttribute('aria-hidden','true');frame.className='dynamic-portrait';
    // Match the player's fixed light color-scheme: a dark embedding iframe makes
    // the browser paint an opaque Canvas background despite the child's alpha.
    Object.assign(frame.style,{colorScheme:'light',background:'transparent',position:'absolute',top:'0',left:'50%',height:'100%',width:'auto',aspectRatio:model.sourceAsset.width+'/'+model.sourceAsset.height,border:'0',pointerEvents:'none',visibility:'hidden'});
    const fail=error=>{
      if(e.frame!==frame)return;controller.abort();clearTimeout(e.timer);frame.remove();e.frame=null;e.ready=false;e.img.style.visibility='';e.node.dataset.dynamicState='failed';
      const note=document.createElement('span');note.className='dynamic-portrait-error';note.textContent='动态加载失败 · 显示静态立绘';note.title=error.message;
      Object.assign(note.style,{position:'absolute',bottom:'0',left:'0',fontSize:'11px',background:'#fff8e6',color:'#79502f',padding:'4px',pointerEvents:'none'});e.node.append(note);e.notice=note;onError(error);
    };
    e.timer=setTimeout(()=>fail(Error('动态立绘加载超时')),60000);
    frame.onload=async()=>{
      try{
        const bridge=frame.contentWindow.Anime25DStudio;if(!bridge)throw Error('动态播放器不可用，请检查 WebGL');
        let bytes;const url=assetUrl(model.sourceAsset);
        if(url?.startsWith('data:')){const raw=atob(url.slice(url.indexOf(',')+1));bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));}
        else{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('PSD 读取失败');bytes=new Uint8Array(await r.arrayBuffer());}
        if(e.frame!==frame)return;
        await bridge.loadBytes(bytes,model.name+'.psd',model.rig);
        if(e.frame!==frame)return;
        clearTimeout(e.timer);bridge.active(true);bridge.speaking(e.speaking);e.ready=true;e.node.dataset.dynamicState='ready';
        e.img.style.visibility='hidden';frame.style.visibility='visible';
        frame.contentDocument.getElementById('cv').addEventListener('webglcontextlost',()=>fail(Error('WebGL 上下文丢失')),{once:true});
      }catch(error){fail(error);}
    };
    if(playerDocument)frame.srcdoc=playerDocument;else frame.src='/vendor/anime25/index.html?studio=1&player=1';
    e.node.dataset.dynamicModel=model.id;e.node.dataset.dynamicState='loading';e.node.append(frame);
  }
  function render(actors,{models=[],enabled=true,speaker='',selected='',editable=false,className='actor'}={}) {
    const keep=new Set(actors.map(a=>a.id));for(const [id,e] of entries)if(!keep.has(id)){stop(e);e.node.remove();entries.delete(id);}
    actors.forEach((a,index)=>{
      let e=entries.get(a.id);
      if(!e){const node=document.createElement('div'),img=document.createElement('img');img.draggable=false;node.append(img);e={node,img,frame:null,key:''};entries.set(a.id,e);}
      const {node,img}=e;node.dataset.stageActor=a.id;node.className=className+(editable&&a.id===selected?' selected':'')+(a.characterId===speaker?' speaking':'');node.style.cssText=actorStyle(a);
      if(editable){node.tabIndex=0;node.setAttribute('role','button');node.setAttribute('aria-label','编排 '+a.label);}else{node.removeAttribute('tabindex');node.removeAttribute('role');node.removeAttribute('aria-label');}
      const url=assetUrl(a.asset);if(img.getAttribute('src')!==url)img.src=url;img.alt=a.label;img.style.transform='scaleX('+(a.flip?-1:1)+')';
      if(a.expressionPatch){
        const p=a.expressionPatch,r=p.rect,w=p.canvas.width,h=p.canvas.height;
        if(!e.patch){e.patch=document.createElement('img');e.patch.draggable=false;e.patch.alt='';e.patch.setAttribute('aria-hidden','true');node.append(e.patch);}
        const patchUrl=assetUrl(p.asset);if(e.patch.getAttribute('src')!==patchUrl)e.patch.src=patchUrl;
        e.patch.style.cssText='position:absolute;pointer-events:none;left:'+((a.flip?w-r.x-r.width:r.x)/w*100)+'%;top:'+(r.y/h*100)+'%;width:'+(r.width/w*100)+'%;height:'+(r.height/h*100)+'%;max-width:none;transform:scaleX('+(a.flip?-1:1)+');filter:none';
      }else if(e.patch){e.patch.remove();e.patch=null;}
      // Avoid moving an existing iframe: DOM reparenting would reload its runtime.
      if(host.children[index]!==node)host.insertBefore(node,host.children[index]||null);
      e.speaking=a.characterId===speaker;const model=enabled?resolveModel(models,a):null;
      if(!model){if(e.key)stop(e);}else{
        const key=JSON.stringify([model.id,model.sourceAsset.filename,model.rig]);if(e.key!==key)start(e,model);
        if(e.frame)e.frame.style.transform='translateX(-50%) scaleX('+(a.flip?-1:1)+')';
        if(e.ready)e.frame.contentWindow.Anime25DStudio.speaking(e.speaking);
      }
    });
  }
  function dispose(){for(const e of entries.values()){stop(e);e.node.remove();}entries.clear();}
  window.addEventListener('pagehide',dispose,{once:true});
  return {render,dispose};
}

export function previousActorMatch(actor, previousActors) {
  const same=actor.characterId?previousActors.filter(a=>a.characterId===actor.characterId):[];
  if(same.length===1)return same[0];
  const exact=(same.length?same:previousActors).filter(a=>a.asset?.filename===actor.asset?.filename);
  return exact.length===1?exact[0]:null;
}
export function snapActorPosition(actor, reference, rect, threshold=12) {
  const next={...actor},axes=[];if(!reference)return {actor:next,axes};
  if(Math.abs(actor.x-reference.x)*rect.width/100<=threshold){next.x=reference.x;axes.push('x');}
  if(Math.abs(actor.y-reference.y)*rect.height/100<=threshold){next.y=reference.y;axes.push('y');}
  return {actor:next,axes};
}

// Per-project asset gain, multiplied by the occurrence/channel volume.
export function audioAssetVolume(volumes,asset){const value=volumes?.[asset?.filename];return Number.isFinite(value)?Math.max(0,Math.min(1,value)):1;}

export function voicePlaybackVolume(voice,volumes){const v=voice?.volume;if(Number.isFinite(v))return Math.max(0,Math.min(1,v));const legacy=volumes?.[voice?.asset?.filename];return Number.isFinite(legacy)?Math.max(0,Math.min(1,legacy)):1;}
