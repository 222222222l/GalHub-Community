// Explicit live model experiment; isolated outputs, reads credentials only in memory.
import {readFile,writeFile} from 'node:fs/promises';
import {Store} from '../server/store.mjs';
import {comfyHealth,MediaQueue} from '../server/comfy.mjs';
import {ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';
import {createProject,EXAMPLE} from '../server/engine.mjs';
import {uiAtlasGuide} from '../server/ui-atlas.mjs';
const source=process.argv[2]||'.data-e2e',target=process.argv[3]||'.tmp/ui-model-trial';
const settings=JSON.parse(await readFile(source+'/settings.json','utf8'));
console.log(JSON.stringify(await comfyHealth(settings.comfy)));
const store=new Store(target);await store.init();await ensureBuiltinWorkflows(store);
const src=new Store(source),existing=await src.get('workflows','builtin-qwen-image21-transparent');
const w=await store.get('workflows','builtin-qwen-image21-ui');
for(const c of w.controls.filter(c=>c.type==='model'))w.graph[c.node].inputs[c.input]=existing.graph[c.node].inputs[c.input];
await store.put('workflows',w);
const p=await createProject(store,{...EXAMPLE,title:'UI model evaluation - isolated'}),queue=new MediaQueue(store,()=>settings);
await queue.init();await writeFile(target+'/layout-guide.png',uiAtlasGuide());
const j=await queue.enqueue(p.id,null,null,'ui',w.id,{uiSlot:'atlas',prompt:'A cohesive premium Japanese visual novel interface kit for an astronomy observatory coming-of-age mystery. Clean midnight blue frosted glass, muted teal accents, thin silver and warm ivory borders, subtle tiny star corner motifs. Flat orthographic front view UI sprites, restrained elegant minimal decoration, high visual readability, generous blank centers, small distinct recognizable toolbar symbols. All components use one matching design language. Preserve the exact bounding boxes of the reference layout. Native transparent background RGBA. No lettering.'});
console.log(JSON.stringify({jobId:j.id,projectId:p.id,workflow:w.id,status:j.status}));
try{const started=Date.now();while(Date.now()-started<900000){await new Promise(r=>setTimeout(r,4000));const current=queue.jobs.get(j.id);if(!['queued','running'].includes(current.status)){const receipt={at:new Date().toISOString(),jobId:j.id,projectId:p.id,status:current.status,error:current.error,asset:current.asset,parts:current.uiParts?.map(x=>({slot:x.slot,asset:x.asset.filename,alpha:x.asset.alpha,warnings:x.asset.warnings}))};await writeFile(target+'/receipt.json',JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));if(current.status!=='ready')process.exitCode=1;break;}}}finally{queue.stop();}
