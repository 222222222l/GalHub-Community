import {projectAssetKind} from '../web/gallery.mjs';
import { projectState } from './engine.mjs';
import {assetKindNames} from './library.mjs';
import {gameUIAssets,gameUIAssetKind} from '../web/ui-config.mjs';
import {episodeAssets} from './episodes.mjs';

// Physical files are deduplicated; provenance and every usage remain visible.
export async function assetLibrary(store,{includeIntermediate=false}={}) {
  const [projects, jobs] = await Promise.all([store.list('projects'), store.list('jobs')]);
  const catalog = new Map();
  const add = (asset, kind, ref, title, extra = {}) => {
    if (!asset?.filename || !asset.mime || projects.find(p=>p.id===ref.projectId)?.removedAssets?.some(a=>a.filename===asset.filename)) return;
    kind=projectAssetKind(projects.find(p=>p.id===ref.projectId)||{},asset,kind);
    const key = kind + ':' + asset.filename;
    let item = catalog.get(key);
    if (!item) {
      item = { id: key, kind, title, asset: { ...asset, url: '/assets/' + asset.filename }, references: [], ...extra };
      catalog.set(key, item);
    }
    if (!item.references.some(r => JSON.stringify(r) === JSON.stringify(ref))) item.references.push(ref);
    if (extra.prompt && !item.prompt) item.prompt = extra.prompt;
    if (extra.characterId && !item.characterId) Object.assign(item, extra, { title });
    if (!item.asset.alpha && asset.alpha) item.asset.alpha = asset.alpha;
  };
  for (const p of projects) {
    const origin = { projectId: p.id, projectTitle: p.title };
    for(const e of p.episodes||[])for(const v of e.versions){
      const ref={...origin,type:'episode-version',episodeId:e.id,versionId:v.id},title=e.title+' · v'+v.number,seen=new Set(),use=(a,kind)=>{if(a){seen.add(a.filename);add(a,kind,ref,title);}};
      for(const s of v.snapshot.sessions)for(const f of projectState(s).frames){for(const kind of ['background','bgm','sfx'])use(f.composition[kind],kind);for(const a of f.composition.actors){use(a.asset,'portrait');use(a.expressionPatch?.asset,'portrait');use(a.expressionPatch?.base,'portrait');}for(const voice of Object.values(f.voices||{}))use(voice.asset,'voice');for(const cue of Object.values(f.audioCues||{}))for(const kind of ['bgm','sfx'])use(cue[kind],kind);for(const r of f.audioRegions||[])use(r.asset,r.kind);}
      for(const a of gameUIAssets(v.snapshot.gameUI))use(a,gameUIAssetKind(v.snapshot.gameUI,a));
      for(const a of episodeAssets(v.snapshot).values())if(!seen.has(a.filename)&&a.mime!=='image/vnd.adobe.photoshop')use(a,a.mime.startsWith('audio/')?'bgm':'portrait');
    }
    for(const r of p.webgal?.resources||[])if(r.asset){const kind=r.asset.mime.startsWith('video/')?'video':r.asset.mime.startsWith('audio/')?(r.path.startsWith('game/bgm/')?'bgm':'voice'):r.path.startsWith('game/figure/')?'portrait':'background';add(r.asset,kind,{...origin,type:'webgal',path:r.path},r.path);}
    for(const item of p.libraryAssets||[])if(!item.nodeOnly||includeIntermediate)add(item.asset,item.kind,{...origin,type:'library',libraryId:item.id},item.name,{createdAt:item.createdAt});
    for(const s of p.sessions)for(const e of s.events||[])if(e.type==='asset.attached')add(e.data.asset,e.data.kind,{...origin,type:'history',sessionId:s.id,turnId:e.data.turnId},assetKindNames[e.data.kind]+' · '+e.data.asset.filename.slice(0,8));
    for(const s of p.sessions)for(const e of s.events||[])if(e.type==='voice.attached'&&e.data.voice)add(e.data.voice.asset,'voice',{...origin,type:'history',sessionId:s.id,turnId:e.data.turnId,lineIndex:e.data.lineIndex},e.data.voice.text);
    for(const s of p.sessions)for(const e of s.events||[])if(e.type==='audio.region.saved')add(e.data.region.asset,e.data.region.kind,{...origin,type:'history',sessionId:s.id,turnId:e.data.turnId,regionId:e.data.region.id},e.data.region.name);
    for(const s of p.sessions)for(const e of s.events||[])if(e.type==='audio.cued')for(const kind of ['bgm','sfx'])add(e.data.cue[kind],kind,{...origin,type:'history',sessionId:s.id,turnId:e.data.turnId,lineIndex:e.data.lineIndex},e.data.cue.lineText);
    for(const item of p.uiAssets||[])add(item.asset,'ui',{...origin,type:'ui',slot:item.slot},item.title||item.slot,{uiSlot:item.slot,review:item.review,createdAt:item.createdAt});
    for(const a of gameUIAssets(p.gameUI))add(a, gameUIAssetKind(p.gameUI,a),{...origin,type:'ui',slot:'layout'},'游戏 UI 布局');
    for(const e of p.uiEvents||[]){add(e.data.asset,'ui',{...origin,type:'history',eventId:e.id},'历史 UI 素材');for(const config of [e.data.config,e.data.previous])for(const a of gameUIAssets(config))add(a,gameUIAssetKind(config,a),{...origin,type:'history',eventId:e.id},'历史 UI 素材');}
    for (const c of p.characters) {
      const ref = { ...origin, characterId: c.id, characterName: c.name, type: 'character' };
      add(c.mediaProfile?.stageCrop?.source,'portrait',ref,c.name+' · 裁切原图');
      add(c.designPortrait,'portrait',ref,c.name+' · 全身设定图');
      add(c.mediaProfile?.voice?.reference,'voice',ref,c.name+' · 固定参考声音');
      for(const v of c.portraitVariants||[])if(v.patch)add(v.patch.base,'portrait',ref,c.name+' · 表情基底');
      add(c.portrait, 'portrait', { ...ref, variantId: '' }, c.name + ' · 原始立绘', { characterId: c.id, characterName: c.name, variantId: '', variantLabel: '原始立绘' });
      for (const v of c.portraitVariants || []){
        add(v.asset,'portrait',{...ref,variantId:v.id},c.name+' · '+v.label,{characterId:c.id,characterName:c.name,variantId:v.id,variantLabel:v.label});
        add(v.stageAsset,'portrait',{...ref,variantId:v.id},c.name+' · '+v.label+' · 半身演出');
      }
    }
    for (const e of p.characterEvents || []) {
      const c = p.characters.find(c => c.id === e.data.characterId);
      for (const a of [e.data.asset, e.data.previous?.asset || e.data.previous]) add(a, 'portrait', { ...origin, type: 'history', characterId: e.data.characterId }, (c?.name || '角色') + ' · 历史立绘', { characterId: c?.id, characterName: c?.name, variantId: 'history', variantLabel: '历史版本' });
    }
    for (const s of p.sessions) for (const f of projectState(s).frames) {
      const ref = { ...origin, sessionId: s.id, sessionName: s.name, turnId: f.id, turnTitle: f.scene.title, type: 'scene' };
      for(const region of f.audioRegions||[])add(region.asset,region.kind,{...ref,regionId:region.id,lineIndex:region.targets[0].lineIndex},region.name);
      for(const [lineIndex,cue] of Object.entries(f.audioCues||{}))for(const kind of ['bgm','sfx'])add(cue[kind],kind,{...ref,lineIndex:Number(lineIndex)},f.scene.lines[lineIndex]?.text||f.scene.title);
      for(const [lineIndex,v] of Object.entries(f.voices||{})){add(v.asset,'voice',{...ref,lineIndex:Number(lineIndex)},v.text);for(const entry of Object.values(v.variants||{}))if(entry?.asset)add(entry.asset,'voice',{...ref,lineIndex:Number(lineIndex)},entry.text||v.text);}
      for (const [kind, a] of Object.entries(f.assets)) add(a, kind, ref, f.scene.title);
      for(const [lineIndex,cue] of Object.entries(f.shotCues||{})){for(const kind of ['background','bgm','sfx'])add(cue.stage[kind],kind,{...ref,lineIndex:Number(lineIndex)},f.scene.title);for(const actor of cue.stage.actors)add(actor.asset,'portrait',{...ref,lineIndex:Number(lineIndex)},actor.label);}
      if (f.composition) {
        for (const kind of ['background', 'bgm', 'sfx']) add(f.composition[kind], kind, ref, f.scene.title);
        for (const actor of f.composition.actors) add(actor.asset, 'portrait', ref, actor.label);
      }
    }
  }
  for (const j of jobs) if (j.status === 'ready' && j.asset && j.target!=='live2d') {
    const p = projects.find(p => p.id === j.projectId);
    add(j.asset, j.target === 'title-cover' ? 'ui' : j.kind, { projectId: j.projectId, projectTitle: p?.title || '归档作品', jobId: j.id, type: 'generation', ...((j.voiceCharacterId||j.characterId||j.sourceLine?.speaker)?{characterId:j.voiceCharacterId||j.characterId||j.sourceLine.speaker}:{}) }, j.assetName || assetKindNames[j.kind]+' · '+j.id.slice(0,8), { prompt: j.originalParams?.prompt || j.params?.prompt, workflowId: j.workflowId, createdAt: j.createdAt, ...(j.target === 'title-cover' ? {uiSlot:'titleBackground'} : {}) });
  }
  for(const item of catalog.values()){
    item.organizations=[];
    for(const p of projects){const entry=p.libraryAssets?.find(a=>a.kind===item.kind&&a.asset.filename===item.asset.filename);if(entry)item.organizations.push({projectId:p.id,libraryId:entry.id,name:entry.name,scope:entry.scope,chapterId:entry.chapterId});}
    if(item.organizations.length)item.title=item.organizations[0].name;
  }
  return { items: [...catalog.values()], projects: projects.map(p => ({ id: p.id, title: p.title,assetChapters:p.assetChapters||[] })) };
}
