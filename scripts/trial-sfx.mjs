import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';

// Real-model acceptance, deliberately separate from npm test. Always target a
// copied preview created by preview-copy.mjs, never the user's active workspace.
const [studio,comfy,variant='small-sfx']=process.argv.slice(2);
if(!studio||!comfy||!['small-sfx','medium'].includes(variant))throw Error('Usage: node scripts/trial-sfx.mjs <preview-url> <comfy-url> [small-sfx|medium]');
const base=studio.replace(/\/$/,''),headers={'Content-Type':'application/json'};
async function api(path,body,method=body?'POST':'GET'){
  const response=await fetch(base+'/api'+path,{method,headers,body:body?JSON.stringify(body):undefined});
  const result=await response.json();if(!response.ok)throw Error(path+': '+(result.error||response.status));return result;
}
const boot=await api('/bootstrap');
if(!/[\\/]\.tmp[\\/]preview-/.test(boot.storage.path))throw Error('Refusing to test outside a preview-copy data directory');
headers['X-Studio-Token']=boot.token;
await api('/settings',{comfy:{baseUrl:comfy,autoGenerate:false,concurrency:1}},'PUT');
const workflowId='builtin-stable-audio3-'+variant;
const config=await api('/workflows/'+workflowId+'/config');
if(!config.ready)throw Error('Backend not ready: '+[...config.missingNodes,...config.issues].join('; '));
const out=resolve('.tmp','sfx-evidence',variant+'-'+Date.now());await mkdir(out,{recursive:true});
const cases=[
  {name:'木门敲击',slug:'door-knocks',duration:3,prompt:'Three firm knocks on a solid wooden door, close dry recording, brief silence between knocks, quiet room, isolated sound effect, no speech, no music.'},
  {name:'雨夜环境',slug:'rain-ambience',duration:8,prompt:'Steady gentle rain pattering on leaves and wet pavement in a quiet garden at night, soft continuous natural ambience, no thunder, no voices, no music.'},
  {name:'走廊脚步',slug:'footsteps',duration:5,prompt:'A person walks slowly across a wooden floor in a quiet empty hallway, distinct shoe footsteps with a short natural room echo, no talking, no music.'},
];
let project=await api('/projects',{title:'音效实测 · Stable Audio 3 '+variant,premise:'独立 ComfyUI 真实音效验收：敲门、雨声与脚步。',characters:[]});
const projectId=project.id,sessionId=project.sessions[0].id,report={createdAt:new Date().toISOString(),studio:base,comfy,copy:boot.storage.path,projectId,sessionId,workflowId,samples:[],qualityReview:'Decoded signal checks only; human listening and a local Woosh A/B comparison are still required.'};
for(const item of cases){
  project=await api('/projects/'+projectId);
  project=await api('/projects/'+projectId+'/manual',{revision:project.revision,sessionId,scene:{title:item.name,location:'音效测试场景',lines:[{speaker:'narrator',text:item.name+' · '+variant+' · '+item.duration+' 秒'}],choices:[{label:'继续'},{label:'稍候'}],stateDelta:{},media:{sfx:item.prompt}}});
  const turnId=project.sessions.find(s=>s.id===sessionId).frames.at(-1).id,start=Date.now();
  const queued=await api('/projects/'+projectId+'/media',{sessionId,turnId,kind:'sfx',workflowId,prompt:item.prompt,durationSeconds:item.duration,enhancePrompt:false});
  console.log('Submitted '+item.slug+': '+queued.id);
  let job;
  const deadline=Date.now()+660000;
  while(Date.now()<deadline){
    job=(await api('/jobs?projectId='+projectId)).find(j=>j.id===queued.id);
    if(job?.status==='ready')break;
    if(['failed','cancelled','interrupted'].includes(job?.status))throw Error(item.slug+': '+job.error);
    await delay(1000);
  }
  if(job?.status!=='ready')throw Error('Timed out waiting for '+queued.id+'; inspect this job before resubmitting');
  const response=await fetch(base+job.asset.url);if(!response.ok)throw Error('Asset fetch failed');
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.subarray(0,4).toString()!=='fLaC')throw Error('Expected genuine FLAC output');
  if(createHash('sha256').update(bytes).digest('hex')!==job.asset.hash)throw Error('Asset digest mismatch');
  const file=item.slug+'.flac';await writeFile(join(out,file),bytes);
  report.samples.push({...item,file,jobId:job.id,promptId:job.promptId,seed:job.params.seed,asset:job.asset,wallSeconds:(Date.now()-start)/1000,workflowHash:job.workflowHash});
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
  console.log('Ready '+item.slug+': '+bytes.length+' bytes, '+report.samples.at(-1).wallSeconds+'s');
}
const replay=await fetch(base+'/api/projects/'+projectId+'/export?sessionId='+sessionId);
if(!replay.ok)throw Error('Replay export failed');
const html=await replay.text();if(!html.includes('data:audio/flac;base64,'))throw Error('Export did not embed generated audio');
await writeFile(join(out,'replay.html'),html);
report.exportBytes=Buffer.byteLength(html);
await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
console.log('Evidence: '+out+'\nPreview project: '+projectId);
