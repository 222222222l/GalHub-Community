import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {assert,clone,fetchJson,jsonHeaders,connectionKey} from './util.mjs';

export const YUE2_PLAN_OUTPUT='gal_yue2_plan';
export const YUE2_SKILL_REVISION='0495110587a44ed00278929a63cb14a618da8992';
export function musicMode(input={}){
  const mode=input.musicMode??'instrumental';
  assert(['instrumental','theme-song'].includes(mode),'音乐用途须为纯音乐 BGM 或主题曲');
  assert(mode==='theme-song'||!String(input.lyrics||'').replace(/\[[^\]\r\n]+\]/g,'').trim(),'背景音乐默认纯音乐；带歌词请显式选择主题曲');
  return mode;
}
export function configureYue2(workflow,params){
  const planners=Object.entries(workflow.graph).filter(([,n])=>n.class_type==='YuE2GenerateABC');
  const renderers=Object.entries(workflow.graph).filter(([,n])=>n.class_type==='YuE2GenerateMusic');
  if(!renderers.length)return;
  assert(renderers.length===1,'YuE2 音乐工作流需要唯一音频生成节点');
  if(params.musicMode==='instrumental')assert(planners.length===1,'YuE2 纯音乐需要 YuE2GenerateABC 模型写谱节点');
  workflow.yue2Music={mode:params.musicMode,plannerId:planners[0]?.[0],rendererId:renderers[0][0],revision:YUE2_SKILL_REVISION,version:4};
}
export function applyYue2Inputs(workflow,graph,params){
  if(!workflow.yue2Music)return;
  const instrumental=workflow.yue2Music.mode==='instrumental';
  for(const n of Object.values(graph))if(['YuE2GenerateABC','YuE2GenerateMusic'].includes(n.class_type)){
    n.inputs.style=instrumental?'Instrumental, '+params.prompt+', no vocals, no singing, no choir, no spoken words':params.prompt;
    // Override node inputs directly: old imported presets may not map lyrics at all.
    n.inputs.lyrics=instrumental?(n.class_type==='YuE2GenerateABC'?'[Instrumental]\n':''):params.lyrics;
    if(instrumental)n.inputs.mode='full';
  }
}
function ancestors(graph,roots){
  const kept={};function visit(id){if(kept[id])return;const n=graph[id];assert(n,'YuE2 图引用缺少节点');kept[id]=clone(n);for(const v of Object.values(n.inputs))if(Array.isArray(v)&&typeof v[0]==='string'&&Number.isInteger(v[1]))visit(v[0]);}
  roots.forEach(visit);return kept;
}
export function yue2PlanningGraph(graph,contract){
  const result=ancestors(graph,[contract.plannerId]);assert(!result[YUE2_PLAN_OUTPUT],'YuE2 规划输出节点ID冲突');
  result[YUE2_PLAN_OUTPUT]={class_type:'PreviewAny',inputs:{source:[contract.plannerId,0]}};return result;
}
export function yue2RenderGraph(graph,contract,prepared){
  const copy=clone(graph),render=copy[contract.rendererId];
  assert(prepared.abc&&prepared.transfer.vocal_notes_after===0&&prepared.transfer.output_ins_notes>0,'YuE2 转谱未通过');
  Object.assign(render.inputs,{abc:prepared.abc,style:prepared.style,lyrics:'',mode:prepared.mode});
  // A side PreviewAny must not cause a second, discarded model plan during rendering.
  const dependsOnPlan=(id,seen=new Set())=>{if(id===contract.plannerId)return true;if(seen.has(id)||!copy[id])return false;seen.add(id);return Object.values(copy[id].inputs).some(v=>Array.isArray(v)&&typeof v[0]==='string'&&dependsOnPlan(v[0],seen));};
  const roots=Object.keys(copy).filter(id=>id!==contract.plannerId&&!dependsOnPlan(id));
  return ancestors(copy,roots);
}
export function convertYue2Score(input,{signal}={}){
  return new Promise((resolve,reject)=>{
    const child=execFile(process.env.GAL_STUDIO_PYTHON||'python',['-X','utf8',fileURLToPath(new URL('../scripts/yue2-instrumental/convert.py',import.meta.url))],{windowsHide:true,timeout:30000,maxBuffer:4*1024*1024,signal},(error,stdout,stderr)=>{
      if(error)return reject(new Error('YuE2 官方转谱失败：'+String(stderr||error.message).slice(-1200)));
      try{resolve(JSON.parse(stdout));}catch{reject(new Error('YuE2 转谱返回无效数据'));}
    });child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(input));
  });
}
export async function prepareYue2Music({job,graph,config,signal,save,root,convert=convertYue2Score}){
  if(job.yue2Prepared)return yue2RenderGraph(graph,job.workflow.yue2Music,job.yue2Prepared);
  job.yue2Planning??={attempts:0};const plan=job.yue2Planning;
  const key=connectionKey(config,'GAL_STUDIO_COMFY_KEY'),headers={...jsonHeaders,...(key?{Authorization:'Bearer '+key}:{})};
  if(plan.failed){assert(plan.attempts<2,'YuE2 写谱/转谱已失败两次，请检查保留的曲谱后重新制作');delete plan.promptId;delete plan.failed;}
  if(!plan.promptId){
    plan.attempts++;job.phase='music-planning';await save(job);
    const r=await fetchJson(job.baseUrl+'/prompt',{method:'POST',headers,body:JSON.stringify({prompt:yue2PlanningGraph(graph,job.workflow.yue2Music),client_id:job.id+'-plan'}),signal});
    assert(r.prompt_id&&!Object.keys(r.node_errors||{}).length,'ComfyUI 拒绝 YuE2 写谱',502);plan.promptId=r.prompt_id;await save(job);
  }
  while(!signal.aborted){
    const history=await fetchJson(job.baseUrl+'/history/'+encodeURIComponent(plan.promptId),{headers,signal}),entry=history[plan.promptId];
    if(entry?.status?.status_str==='error'){plan.failed=true;await save(job);throw Error('YuE2 模型写谱失败；保留远端任务回执');}
    if(entry?.status?.completed){
      const abc=entry.outputs?.[YUE2_PLAN_OUTPUT]?.text?.[0];assert(typeof abc==='string'&&abc.length&&abc.length<500000,'YuE2 写谱未返回有效 ABC');
      const dir=join(root,'music-plans',job.id,'attempt-'+plan.attempts);await mkdir(dir,{recursive:true});await writeFile(join(dir,'original.abc'),abc);plan.originalAbc=abc;job.phase='music-converting';await save(job);
      try{
        const prepared=await convert({abc,style:job.params.prompt,seed:job.params.seed},{signal});
        await writeFile(join(dir,'score.abc'),prepared.abc);await writeFile(join(dir,'transfer.json'),JSON.stringify(prepared.transfer,null,2));await writeFile(join(dir,'request.json'),JSON.stringify(prepared,null,2));
        const maximum=graph[job.workflow.yue2Music.rendererId].inputs.max_duration;
        assert(!Number.isFinite(maximum)||prepared.transfer.nominal_seconds<=maximum,'YuE2 乐谱约 '+Math.round(prepared.transfer.nominal_seconds)+' 秒，超过音频生成上限 '+maximum+' 秒；已保留原谱，请重新规划更短编曲或明确提高上限，未截断生成');
        job.yue2Prepared=prepared;job.musicRecipe={source:'YuE official instrumental skill',revision:YUE2_SKILL_REVISION,composer:'YuE2',vocalNotes:0,lyrics:'',nativeFrozenRuntime:false,artifacts:'music-plans/'+job.id+'/attempt-'+plan.attempts};await save(job);
        return yue2RenderGraph(graph,job.workflow.yue2Music,prepared);
      }catch(error){plan.failed=true;await writeFile(join(dir,'failure.txt'),error.message);await save(job);throw error;}
    }
    await delay(config.pollMs||1000,undefined,{signal});
  }
  signal.throwIfAborted();
}
