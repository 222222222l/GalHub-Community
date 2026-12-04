import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/store.mjs';
import { createProject, addManualTurn, composeStage, forkSession, appendEvent, projectState, EXAMPLE } from '../server/engine.mjs';
import { assetLibrary } from '../server/assets.mjs';
import { validateComposition } from '../server/composition.mjs';
import { resolveStage, actorStyle, transformActor, dialogueStyle } from '../web/staging.mjs';
import { exportHtml } from '../server/export.mjs';
import { defaultGameUI } from '../web/ui-config.mjs';
import {createApp,fetch} from './helpers/auth.mjs';

const asset = (letter, mime = 'image/png') => ({ filename: letter.repeat(64) + (mime.startsWith('image') ? '.png' : '.mp3'), url: '/assets/' + letter.repeat(64) + (mime.startsWith('image') ? '.png' : '.mp3'), mime, bytes: 3, source: 'comfyui' });
const pic = asset('a'), bg = asset('b'), music = asset('c', 'audio/mpeg'), sound = asset('d', 'audio/mpeg');
const actor = () => ({ id: 'one', label: '澪 · 微笑', characterId: 'mio', variantId: 'smile', asset: structuredClone(pic), x: 25, y: 0, scale: 1, rotation: 15, opacity: 0.8, flip: true, z: 1 });
const composition = () => ({ actors: [actor()], background: bg, bgm: music, sfx: sound, bgmVolume: 0.35, sfxVolume: 0.6, dialogueOpacity: 0.35 });
const catalog = [{ asset: pic, kind: 'portrait' }, { asset: bg, kind: 'background' }, { asset: music, kind: 'bgm' }, { asset: sound, kind: 'sfx' }];
const scene = { title: '海风', location: '车站', lines: [{ speaker: 'mio', text: '一起走吧。' }], choices: ['继续', '留下'], ending: null, stateDelta: {}, media: {} };

test('legacy assets, explicit clears, scene-local sound and composed actors resolve consistently', () => {
  const frames = [{ assets: { portrait: pic, background: bg, sfx: sound } }, { assets: {}, composition: composition() }, { assets: {} }];
  assert.equal(resolveStage(frames, 0).actors[0].asset.filename, pic.filename);
  assert.equal(resolveStage(frames, 2).actors[0].rotation, 15);
  assert.equal(resolveStage(frames, 2).sfx, null);
  assert.equal(resolveStage(frames, 2).bgm.filename, music.filename);
  frames.push({ assets: {}, composition: { ...composition(), actors: [], background: null, bgm: null, sfx: null } });
  assert.equal(resolveStage(frames, 3).actors.length, 0); assert.equal(resolveStage(frames, 3).bgm, null);
  const projected = resolveStage(frames, 1); projected.actors[0].x = 99; assert.equal(frames[1].composition.actors[0].x, 25);
});

test('CG shots suppress automatic portraits while explicit author compositions retain their actors',()=>{
  const characters=[{id:'mio',name:'澪',portrait:pic}],frame={assets:{cg:bg},scene:{...scene,cast:[{characterId:'mio'}]}};
  const automatic=resolveStage([frame],0,0,null,characters);assert.equal(automatic.background.filename,bg.filename);assert.deepEqual(automatic.actors,[]);
  const manual=resolveStage([{...frame,composition:composition()}],0,0,null,characters);assert.equal(manual.actors.length,1);assert.equal(manual.actors[0].asset.filename,pic.filename);
  const next=resolveStage([frame,{assets:{background:pic},scene:{...scene,cast:[{characterId:'mio'}]}}],1,0,null,characters);assert.equal(next.actors.length,1);assert.equal(next.background.filename,pic.filename);
});
test('full-body variants default to their waist crop across cast, composition and older patch aliases',()=>{
  const full={...asset('e'),portraitPurpose:'full-variant'},stageAsset=asset('f'),patchAsset=asset('1');
  const characters=[{id:'mio',name:'澪',portrait:pic,portraitVariants:[
    {id:'damaged',asset:full,stageAsset},
    {id:'damaged_halfbody',asset:patchAsset,patch:{base:pic,canvas:{width:100,height:100},rect:{x:10,y:10,width:32,height:32}}}
  ]}];
  const frame={assets:{},scene:{...scene,cast:[{characterId:'mio',variantId:'damaged'}]}};
  assert.equal(resolveStage([frame],0,0,null,characters).actors[0].asset.filename,stageAsset.filename);
  frame.scene.cast[0].portraitFraming='full';
  assert.equal(resolveStage([frame],0,0,null,characters).actors[0].asset.filename,full.filename);
  frame.scene.cast[0]={characterId:'mio',variantId:'damaged_halfbody'};
  const repaired=resolveStage([frame],0,0,null,characters).actors[0];
  assert.equal(repaired.asset.filename,stageAsset.filename);assert.equal(repaired.expressionPatch,undefined);
  frame.composition={...composition(),actors:[{...actor(),asset:full,variantId:'damaged'}]};
  const placed=resolveStage([frame],0,0,null,characters).actors[0];
  assert.equal(placed.asset.filename,stageAsset.filename);assert.equal(placed.x,25);assert.equal(placed.rotation,15);
  frame.composition.actors[0].portraitFraming='full';
  assert.equal(resolveStage([frame],0,0,null,characters).actors[0].asset.filename,full.filename);
});
test('screen gestures map to percentages, rotation about feet, and bounded scale', () => {
  const rect = { left: 0, top: 0, width: 1000, height: 500 }, start = { ...actor(), rotation: 0, x: 50 };
  const moved = transformActor(start, 'move', { x: 500, y: 200 }, { x: 650, y: 150 }, rect);
  assert.equal(moved.x, 65); assert.equal(moved.y, 10);
  assert.equal(transformActor(start, 'rotate', { x: 500, y: 0 }, { x: 1000, y: 500 }, rect).rotation, 90);
  assert.equal(transformActor(start, 'scale', { x: 500, y: 200 }, { x: 500, y: -1000 }, rect).scale, 2);
  assert.equal(transformActor(start, 'move', { x: 0, y: 0 }, { x: -9999, y: 9999 }, rect).x, 0);
  assert.match(actorStyle(actor()), /rotate\(15deg\)/);
});
test('dialogue opacity supports legacy defaults, inherited scenes and transparent text-safe panels', () => {
  const legacy = composition(); delete legacy.dialogueOpacity;
  assert.equal(validateComposition(legacy, EXAMPLE, catalog).dialogueOpacity, 0.94);
  assert.equal(resolveStage([{ assets: {}, composition: legacy }], 0).dialogueOpacity, 0.94);
  assert.equal(resolveStage([{ composition: composition() }, { assets: {} }], 1).dialogueOpacity, 0.35);
  for (const value of [0, 1]) assert.equal(validateComposition({ ...composition(), dialogueOpacity: value }, EXAMPLE, catalog).dialogueOpacity, value);
  for (const value of [-0.1, 1.1, '0.5', Infinity]) assert.throws(() => validateComposition({ ...composition(), dialogueOpacity: value }, EXAMPLE, catalog), /对白框/);
  assert.match(dialogueStyle(0), /background-color:rgba\(255,255,255,0\)/);
  assert.match(dialogueStyle(0), /backdrop-filter:blur\(0px\)/);
  assert.doesNotMatch(dialogueStyle(0), /(^|;)opacity:/);
});
test('composition rejects invalid transforms and resolves canonical catalog files instead of client URLs', () => {
  const input = composition(); input.actors[0].asset.url = 'https://untrusted.invalid/image';
  const validated = validateComposition(input, EXAMPLE, catalog);
  assert.equal(validated.actors[0].asset.url, pic.url);
  assert.equal(validated.actors[0].flip, true);
  assert.deepEqual(validateComposition(JSON.parse(JSON.stringify(validated)), EXAMPLE, catalog), validated);
  assert.throws(() => validateComposition({ ...composition(), bgm: pic }, EXAMPLE, catalog), /类别/);
  assert.throws(() => validateComposition({ ...composition(), actors: Array(7).fill(actor()) }, EXAMPLE, catalog), /6/);
  assert.throws(() => validateComposition({ ...composition(), actors: [{ ...actor(), rotation: Infinity }] }, EXAMPLE, catalog), /范围/);
  assert.throws(() => validateComposition({ ...composition(), actors: [{ ...actor(), asset: null }] }, EXAMPLE, catalog), /不能为空/);
  assert.throws(() => validateComposition({ ...composition(), actors: [actor(), actor()] }, EXAMPLE, catalog), /重复/);
});
test('saved composition survives reload and fork; later parent edits stay isolated; offline export embeds every media file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gal-stage-')), store = new Store(dir); await store.init();
  try {
    for (const a of [pic, bg, music, sound]) await writeFile(join(dir, 'assets', a.filename), 'abc');
    let p = await createProject(store, EXAMPLE); const sessionId = p.sessions[0].id;
    p = await addManualTurn(store, p.id, { sessionId, revision: p.revision, scene }); const turnId = p.sessions[0].frames[0].id;
    p = await composeStage(store, p.id, { revision: p.revision, sessionId, turnId, composition: composition() }, catalog);
    const persisted = await store.get('projects', p.id); assert.equal(persisted.sessions[0].events.at(-1).type, 'stage.composed');
    assert.equal(projectState(persisted.sessions[0]).frames[0].composition.actors[0].rotation, 15);
    assert.equal(projectState(persisted.sessions[0]).frames[0].composition.actors[0].flip, true);
    assert.equal(projectState(persisted.sessions[0]).frames[0].composition.dialogueOpacity, 0.35);
    p = await forkSession(store, p.id, { revision: p.revision, sessionId, index: 0, name: '第二条路线' });
    p = await composeStage(store, p.id, { revision: p.revision, sessionId, turnId, composition: { ...composition(), actors: [], dialogueOpacity: 0.8 } }, catalog);
    assert.equal(p.sessions[0].frames[0].composition.actors.length, 0); assert.equal(p.sessions[1].frames[0].composition.actors.length, 1);
    await assert.rejects(composeStage(store, p.id, { revision: 0, sessionId, turnId, composition: composition() }, catalog), /刷新/);
    const html = await exportHtml(store, await store.get('projects', p.id), p.sessions[1].id);
    const data = JSON.parse(html.match(/id="story-data">(.*?)<\/script>/s)[1]);
    assert.equal(Object.keys(data.assets).length, 4); assert.ok(Object.values(data.assets).every(a => a.startsWith('data:')));
    assert.ok(html.includes(resolveStage.toString())); assert.ok(html.includes(actorStyle.toString()));
    assert.equal(data.frames[0].composition.actors[0].rotation, 15);
    assert.equal(data.frames[0].composition.actors[0].flip, true);
    assert.equal(data.frames[0].composition.dialogueOpacity, 0.35);
    assert.equal(p.sessions[0].frames[0].composition.dialogueOpacity, 0.8);
    assert.ok(html.includes(dialogueStyle.toString()));
    const s = persisted.sessions[0]; appendEvent(s, 'asset.attached', { turnId, kind: 'background', asset: pic });
    assert.equal(projectState(s).frames[0].composition.background.filename, pic.filename);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('library keeps character variants and historic generations, deduplicates usage, and HTTP composition round-trips', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gal-library-')), app = await createApp({ dataDir: dir, seedExample: false });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + app.server.address().port;
  try {
    let p = await createProject(app.store, EXAMPLE); const sessionId = p.sessions[0].id;
    p = await addManualTurn(app.store, p.id, { revision: p.revision, sessionId, scene });
    const raw = await app.store.get('projects', p.id); raw.characters[0].portraitVariants = [{ id: 'smile', label: '微笑', asset: pic }];
    await app.store.put('projects', raw);
    for (const [i, item] of catalog.entries()) { await writeFile(join(dir, 'assets', item.asset.filename), 'abc'); await app.store.put('jobs', { id: 'job_' + i, projectId: p.id, kind: item.kind, status: 'ready', asset: item.asset, params: { prompt: 'original prompt' } }); }
    const library = await assetLibrary(app.store); assert.equal(library.items.length, 4);
    const portrait = library.items.find(a => a.kind === 'portrait'); assert.equal(portrait.variantLabel, '微笑'); assert.equal(portrait.references.length, 2);
    const boot = await (await fetch(base + '/api/bootstrap')).json(), endpoint = base + '/api/projects/' + p.id + '/compose';
    const payload = { revision: p.revision, sessionId, turnId: p.sessions[0].frames[0].id, composition: composition() };
    assert.equal((await fetch(endpoint, { method: 'POST', body: JSON.stringify(payload) })).status, 403);
    const response = await fetch(endpoint, { method: 'POST', headers: { 'X-Studio-Token': boot.token }, body: JSON.stringify(payload) });
    assert.equal(response.status, 200); const result = await response.json(); assert.equal(result.sessions[0].frames[0].composition.actors[0].x, 25);
    assert.equal(boot.capabilities.dialogueOpacity, true);
    assert.equal(result.sessions[0].frames[0].composition.dialogueOpacity, 0.35);
    assert.equal((await (await fetch(base + '/api/assets')).json()).items.length, 4);
    assert.equal((await fetch(base + '/staging.mjs')).status, 200); assert.equal((await fetch(base + '/assets.css')).status, 200);
  } finally { app.queue.stop(); await new Promise(r => app.server.close(r)); await rm(dir, { recursive: true, force: true }); }
});

test('uncomposed scenes show only their cast defaults and respect explicit removal and legacy assets',()=>{
 const chars=[{id:'mio',name:'澪',portrait:pic},{id:'other',name:'其他',portrait:bg}];
 const frames=[{assets:{},scene},{assets:{},scene:{lines:[{speaker:'narrator',text:'空镜'}]}},{assets:{},scene,composition:{actors:[]}}, {assets:{},scene}];
 const first=resolveStage(frames,0,0,undefined,chars);assert.equal(first.actors.length,1);assert.equal(first.actors[0].characterId,'mio');assert.equal(first.actors[0].asset.filename,pic.filename);assert.equal(first.actors[0].x,50);
 first.actors[0].asset.filename='mutated';assert.equal(chars[0].portrait.filename,pic.filename);
 assert.equal(resolveStage(frames,1,0,undefined,chars).actors.length,0);
 assert.equal(resolveStage(frames,2,0,undefined,chars).actors.length,0);
 // An explicit empty composition belongs to that shot; later shots infer their own cast.
 assert.equal(resolveStage(frames,3,0,undefined,chars).actors[0].characterId,'mio');
 assert.equal(resolveStage([{assets:{portrait:bg},scene}],0,0,undefined,chars).actors[0].asset.filename,bg.filename);
});
test('export packages uncomposed cast portraits, associated PSD and offstage gallery portraits',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-default-portrait-')),store=new Store(dir);await store.init();
 try{
   let p=await createProject(store,EXAMPLE);p=await addManualTurn(store,p.id,{sessionId:p.sessions[0].id,revision:p.revision,scene});
   const raw=await store.get('projects',p.id),psd={filename:'e'.repeat(64)+'.psd',mime:'image/vnd.adobe.photoshop',width:32,height:32};
   raw.gameUI=defaultGameUI();raw.gameUI.gallery.mode='automatic';
   raw.characters[0].portrait=pic;raw.characters.push({id:'offstage',name:'场外',portrait:bg});
   raw.live2dModels=[{id:'default-rig',name:'澪',runtime:'anime25d',characterId:'mio',staticAsset:pic,sourceAsset:psd,rig:null}];
   for(const a of [pic,bg,psd])await writeFile(join(dir,'assets',a.filename),'bytes');
   const before=JSON.stringify(raw),html=await exportHtml(store,raw,p.sessions[0].id),data=JSON.parse(html.match(/id="story-data">(.*?)<\/script>/s)[1]);
   assert.deepEqual(Object.keys(data.assets).sort(),[pic.filename,bg.filename,psd.filename].sort());assert.equal(data.live2dModels[0].id,'default-rig');assert.ok(data.live2dPlayer);assert.equal(JSON.stringify(raw),before);
   const stage=resolveStage(data.frames,0,0,data.dialogueStyle,data.characters);assert.ok(data.assets[stage.actors[0].asset.filename].startsWith('data:image/png;base64,'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
