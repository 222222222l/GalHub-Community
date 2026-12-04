import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {assert,id,hash,safeId,text,redact,MIME} from './util.mjs';
import {generate,resolvePiConfig,discoverPi} from './providers.mjs';
import {getSession,projectState,prepareImmersiveTurn,validateImmersiveCandidate,commitImmersiveTurn,bindImmersiveExpression,immersiveReceipt,parseModelJson} from './engine.mjs';
import {FULL_PORTRAIT_VARIANT,fullPortraitReference} from './character-media.mjs';
import {IMMERSIVE_SYSTEM,validateImmersiveInput,immersiveCGRequested} from './immersive-contract.mjs';
import {effectiveTextModel} from './model-routing.mjs';
import {simpleTextModel} from '../web/model-routing.mjs';
import {mediaWorkflows} from './media-providers.mjs';
import {FIXED, fixedRuntime, installHint} from './fixed-media.mjs';
import {translateVoice} from './voice-translation.mjs';
import {cgReferencePlan,cgEditPrompt,defaultCGSize} from './cg-scene.mjs';

const pending=new Set(['queued','generating','validating']);
const now=()=>new Date().toISOString();
export async function createImmersive({store,queue,getSettings,generateFn=generate,mediaRuntime=fixedRuntime,warmModels=()=>{},discoverModels=discoverPi}) {
  const hasSimpleMedia=()=>Object.keys(FIXED).some(kind=>mediaRuntime(kind).installed);
  async function branchModels(settings,executionMode){
    assert(['simple','advanced'].includes(executionMode),'沉浸执行模式无效');
    const api=simpleTextModel(settings),simple=executionMode==='simple';
    const apiModels=settings.baseUrl?[...new Set([api.model,settings.model,...Object.values(settings.modelRouting||{}).filter(r=>r?.transport==='api').map(r=>r.model)].filter(Boolean))]:[];
    const make=(route,label,piCli)=>({id:hash(route),label,route,piCli});
    const models=apiModels.map(model=>make({transport:'api',model},'API · '+model));
    const pi=simple?null:await discoverModels(settings.piCli);
    if(pi?.cli)for(const item of pi.models)models.push(make({transport:'pi',provider:item.provider,model:item.model},'pi · '+item.provider+' / '+(item.name||item.model),pi.cli));
    const config=simple?api:effectiveTextModel(settings,'immersive');
    const defaultLabel=config.provider==='pi'?(config.piMode==='inherit'?pi?.localDefault?.model:config.piModel):config.model;
    return {defaultLabel,models};
  }
  const root=join(store.root,'immersive-requests');await mkdir(root,{recursive:true});
  const requests=new Map(),active=new Map(),mediaRuns=new Set();let stopped=false;
  const path=key=>join(root,safeId(key)+'.json');
  const save=r=>store.lock('immersive-write:'+r.id,()=>store.atomic(path(r.id),r));
  for(const file of await readdir(root)) {
    if(!/^[a-f0-9]{64}\.json$/.test(file))continue;
    const r=await store.readJson(join(root,file));
    if(pending.has(r.status)) {
      const p=await store.get('projects',r.projectId).catch(()=>null),receipt=p&&immersiveReceipt(p,r.id);
      if(receipt){r.status='committed';r.turnId=receipt.turnId;r.resultSessionId=receipt.sessionId;r.feedback=receipt.feedback;r.historyEdited=receipt.historyEdited;r.media.status=r.historyEdited?'reused':r.executionMode==='simple'&&r.voiceDefaults?.workflowId!==FIXED.voice?'text-only':'planning';}
      else {r.status='failed';r.error='服务重启中断了本轮，已提交剧情保留；可重新发送。';}
      r.finishedAt=now();await save(r);
    }
    if(r.status==='committed'&&r.media?.status==='planning'){r.media.status='interrupted';r.media.warnings.push('媒体调度被重启中断，可重试补全。');await save(r);}
    requests.set(r.id,r);
  }
  const visible=r=>({id:r.id,requestId:r.requestId,executionMode:r.executionMode||'advanced',projectId:r.projectId,sessionId:r.sessionId,resultSessionId:r.resultSessionId,status:r.status,mode:r.mode,inputText:r.rawInput??(r.mode==='meta'?'/meta ':'')+r.text,
    turnId:r.status==='committed'?r.turnId:null,choiceId:r.choiceId,graphBranch:!!r.prepared.graphBranch,baseRevision:r.prepared.baseRevision,feedback:r.feedback||'',error:r.error||'',createdAt:r.createdAt,finishedAt:r.finishedAt,model:r.model,replayed:!!r.replayed,historyEdited:!!r.historyEdited,
    media:{...r.media,jobs:(r.media?.jobs||[]).map(jobId=>{const j=queue.jobs.get(jobId);return j?{id:j.id,kind:j.kind,status:j.status,phase:j.phase,downloadFile:j.downloadFile,lineIndex:j.lineIndex,characterId:j.characterId,variant:j.variant,attachment:j.attachment,error:j.error?redact(j.error):''}:{id:jobId,status:'missing'};})},
    attachments:[...(r.images||[]).map(a=>({name:a.name,mime:a.mime})),...(r.documents||[]).map(a=>({name:a.name,mime:'text/plain'}))]});
  function owned(key,projectId,user) {const r=requests.get(safeId(key));assert(r&&r.projectId===projectId,'互动请求不存在',404);assert(r.owner===user.tokenId,'无权访问此互动请求',403);return r;}
  async function attachments(input) {
    assert(input===undefined||Array.isArray(input)&&input.length<=4,'最多提供 4 个参考文件');
    const images=[],documents=[];let total=0;
    for(const file of input||[]) {
      const name=text(file.name,'参考文件名',180),ext=extname(name).toLowerCase();
      assert(['.png','.jpg','.jpeg','.webp','.txt','.md','.json','.csv'].includes(ext),'参考支持 PNG/JPEG/WebP 及 TXT/Markdown/JSON/CSV 文本');
      assert(typeof file.base64==='string'&&file.base64.length<=12*1024*1024&&/^[A-Za-z0-9+/]*={0,2}$/.test(file.base64),'参考文件编码或大小无效');
      const bytes=Buffer.from(file.base64,'base64');total+=bytes.length;assert(bytes.length&&total<=24*1024*1024,'附件总大小不能超过 24 MB');
      if(['.png','.jpg','.jpeg','.webp'].includes(ext)) {
        const valid=ext==='.png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):ext==='.webp'?bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP':bytes[0]===255&&bytes[1]===216;
        assert(valid,'参考图内容与扩展名不符');
        const digest=hash(bytes),filename=digest+ext;await writeFile(join(store.root,'assets',filename),bytes);
        images.push({name,filename,hash:digest,mime:MIME[ext],bytes:bytes.length,url:'/assets/'+filename});
      } else {
        assert(bytes.length<=48000,'单个文本参考不能超过 48 KB');
        let content;try{content=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{assert(false,'文本参考须使用 UTF-8 编码');}
        documents.push({name,text:text(content,'参考文本',12000)});
      }
    }
    return {images,documents};
  }
  async function scheduleExpressions(r,config,retry=false){
    return store.lock('immersive-expressions:'+r.id,async()=>{
      if(stopped||r.status!=='committed')return;
      const p=await store.get('projects',r.projectId),s=p.sessions.find(s=>s.id===r.resultSessionId&&!s.archivedAt),frame=s&&projectState(s).frames.find(f=>f.id===r.turnId);
      if(p.archivedAt||!s){for(const plan of r.media.expressions||[])plan.status='stale';await save(r);return;}
      for(const plan of r.media.expressions||[]){
        if(['bound','stale'].includes(plan.status)||plan.status==='failed'&&!retry)continue;
        try{
          const c=p.characters.find(c=>c.id===plan.characterId);
          const full=plan.portraitPurpose===FULL_PORTRAIT_VARIANT;
          if(!c||r.turnId&&(!frame||frame.composition||!frame.scene.cast?.some(cue=>cue.characterId===c.id))){plan.status='stale';continue;}
          const cue=frame?.scene.cast?.find(cue=>cue.characterId===c.id);
          if(cue&&cue.variantId!==plan.id&&hash(cue)!==hash(plan.expectedCast)){plan.status='stale';continue;}
          if(plan.characterFingerprint&&plan.characterFingerprint!==hash({appearance:c.appearance,description:c.description})){plan.status='stale';continue;}
          const baseJob=r.media.jobs.map(id=>queue.jobs.get(id)).findLast(j=>j?.kind==='portrait'&&j.characterId===c.id&&!j.variant);
          let variant=c.portraitVariants?.find(v=>v.id===plan.id),job=plan.jobId&&queue.jobs.get(plan.jobId);
          if(!full){
            if(baseJob&&['queued','running'].includes(baseJob.status)){plan.status='waiting';continue;}
            if(baseJob?.attachment==='stale'){plan.status='stale';continue;}
            if(baseJob&&['failed','interrupted','cancelled'].includes(baseJob.status))throw Error('基础立绘未就绪，请重试补全：'+(baseJob.error||baseJob.status));
            if(!c.portrait||!await store.hasAsset(c.portrait.filename)){plan.status='waiting';continue;}
          }
          const baseFilename=full?(await fullPortraitReference(store,p,c)).filename:c.portrait.filename;
          if(plan.baseFilename&&plan.baseFilename!==baseFilename){plan.status='stale';continue;}
          plan.baseFilename=baseFilename;
          if(job?.attachment==='stale'){plan.status='stale';continue;}
          if(!variant||!full&&variant.patch&&variant.patch.base?.filename!==baseFilename||full&&variant.asset.portraitPurpose!==FULL_PORTRAIT_VARIANT||!await store.hasAsset(variant.asset.filename)){
            if(!job){
              const assigned=config.media?.assignments?.portrait?'api-'+config.media.assignments.portrait:config.comfy?.assignments?.portrait;
              const wf=r.executionMode==='simple'?FIXED.portrait:r.candidate?.mediaWorkflows?.portrait||
                (full&&!/qwen-image21/.test(assigned)?'builtin-qwen-image21-transparent':assigned);
              assert(wf,'未配置角色工作流');
              if(wf!==FIXED.portrait&&!wf.startsWith('api-')){
                const selected=await store.get('workflows',wf);
                assert(selected.bindings?.some(b=>b.source==='reference'),'所选角色工作流没有参考图映射；立绘差分需要支持图片编辑的工作流');
              }else if(wf!==FIXED.portrait){
                const profile=config.media?.profiles?.find(p=>wf==='api-'+p.id);
                const adapter=queue.plugins?.mediaAdapters?.()[profile?.protocol];
                assert(adapter?.references && (!adapter.templateInputs || JSON.stringify(profile.requestTemplate||{}).includes('{{reference}}')),'表情工作流需要支持参考图编辑');
              }
              job=[...queue.jobs.values()].find(j=>j.projectId===p.id&&j.characterId===c.id&&j.variant?.id===plan.id&&
                (full?j.fullPortraitReference===plan.baseFilename:j.portraitPurpose!==FULL_PORTRAIT_VARIANT&&j.automaticGuard?.filename===plan.baseFilename)&&['queued','running'].includes(j.status));
              const prompt=full?plan.prompt:'Edit the reference character: '+plan.prompt+'. Preserve the exact character identity, hairstyle, clothing, pose, framing and proportions. Change facial expression only.';
              if(!job)job=await queue.enqueue(p.id,r.resultSessionId,null,'portrait',wf,{characterId:c.id,variant:{id:plan.id,label:plan.label},reference:plan.baseFilename,
                prompt,portraitPurpose:full?FULL_PORTRAIT_VARIANT:'expression',automatic:true,enhancePrompt:false,
                idempotencyKey:hash({projectId:p.id,characterId:c.id,variantId:plan.id,base:plan.baseFilename,workflow:wf,...(full?{purpose:FULL_PORTRAIT_VARIANT,prompt}: {})})});
              plan.jobId=job.id;if(!r.media.jobs.includes(job.id))r.media.jobs.push(job.id);
            }
            if(['failed','interrupted'].includes(job.status)&&retry&&queue.retry)job=await queue.retry(job.id);
            if(['failed','cancelled','interrupted'].includes(job.status))throw Error(job.error||'差分任务未完成，请重试补全');
            if(job.status!=='ready'){plan.status='queued';continue;}
            const latest=await store.get('projects',p.id);variant=latest.characters.find(c=>c.id===plan.characterId)?.portraitVariants?.find(v=>v.id===plan.id);
            assert(variant&&(!full||variant.asset.portraitPurpose===FULL_PORTRAIT_VARIANT),'差分任务完成但未绑定角色');
          }
          plan.status=!r.turnId||await bindImmersiveExpression(store,p.id,{...plan,sessionId:r.resultSessionId,turnId:r.turnId,requestId:r.id})?'bound':'stale';
        }catch(error){plan.status='failed';plan.error=redact(error.message);const warning='立绘差分 '+plan.label+'：'+plan.error;if(!r.media.warnings.includes(warning))r.media.warnings.push(warning);r.media.status='partial';}
      }
      await save(r);
    });
  }
  function reconcile(r){
    if(stopped)return;
    const run=(async()=>{const config=structuredClone(getSettings());await scheduleExpressions(r,config);if(r.media.cg?.status==='waiting')await scheduleCG(r,config);})().catch(async error=>{r.media.status='partial';r.media.warnings.push(redact(error.message));await save(r);}).finally(()=>mediaRuns.delete(run));mediaRuns.add(run);
  }
  const unsubscribe=queue.onSettled?.(job=>{if(job.kind==='portrait')for(const r of requests.values())if(r.projectId===job.projectId&&r.status==='committed'&&(r.media.cg?.status==='waiting'||r.media.expressions?.some(p=>['waiting','queued'].includes(p.status))))reconcile(r);});
  // Resume only persisted expression dependencies; never create fresh story turns
  // or re-submit interrupted remote jobs while reading a request after restart.
  for(const r of requests.values())if(r.status==='committed'&&(r.media.cg?.status==='waiting'||r.media.expressions?.some(p=>['waiting','queued'].includes(p.status))))reconcile(r);
  async function scheduleCG(r,config,retry=false){
    return store.lock('immersive-cg:'+r.id,async()=>{
      if(stopped||r.replayed||r.status!=='committed'||!r.candidate?.scene?.media?.cg)return;
      // Subscribe to portrait completions before the first async project read.
      if(!r.media.cg?.jobId)r.media.cg={...r.media.cg,status:'waiting',missing:[]};
      const p=await store.get('projects',r.projectId),session=p.sessions.find(s=>s.id===r.resultSessionId&&!s.archivedAt);
      if(!session||p.archivedAt){r.media.cg.status='stale';await save(r);return;}
      const frames=projectState(session).frames,index=frames.findIndex(f=>f.id===r.turnId),frame=frames[index];
      if(!frame?.scene.media.cg){r.media.cg.status='stale';await save(r);return;}
      if(frame.assets.cg){r.media.cg={...r.media.cg,status:'ready'};await save(r);return;}
      if(frame.composition){r.media.cg={...r.media.cg,status:'stale'};await save(r);return;}
      let job=r.media.cg?.jobId&&queue.jobs.get(r.media.cg.jobId);
      if(job){if(retry&&['failed','interrupted'].includes(job.status)&&queue.retry)job=await queue.retry(job.id);r.media.cg.status=job.status;await save(r);return;}
      const plan=cgReferencePlan(p,frames,index);
      const missing=[...plan.missing];
      for(const ref of plan.references)if(!await store.hasAsset(ref.filename))missing.push({name:ref.label});
      if(missing.length){r.media.cg={status:'waiting',missing:missing.map(c=>c.name)};await save(r);return;}
      const extra=r.candidate.referenceTargets.filter(t=>t.kind==='cg').map(t=>r.images[t.imageIndex]).filter(Boolean).map(a=>({filename:a.filename,role:'author',label:a.name}));
      const seen=new Set(),references=[...extra,...plan.references].filter(a=>{if(seen.has(a.filename))return false;seen.add(a.filename);return true;});
      const workflowId=r.executionMode==='simple'?FIXED.cg:r.candidate.mediaWorkflows?.cg||(config.media?.assignments?.cg?'api-'+config.media.assignments.cg:config.comfy?.assignments?.cg);
      try{
        assert(workflowId,'未配置 CG 工作流');
        const workflow=workflowId===FIXED.cg||workflowId.startsWith('api-')?null:await store.get('workflows',workflowId),canvas=workflow?defaultCGSize(workflow):{width:1536,height:864};
        const prompt=cgEditPrompt(frame.scene.media.cg,references,p.style);
        const overrides={prompt,...canvas,automatic:true,enhancePrompt:false,...(references.length?{references:references.map(a=>a.filename)}:{}),idempotencyKey:hash({projectId:p.id,sessionId:session.id,turnId:frame.id,kind:'cg',workflowId,prompt,references})};
        job=await queue.enqueue(p.id,session.id,frame.id,'cg',workflowId,overrides);
        if(!r.media.jobs.includes(job.id))r.media.jobs.push(job.id);
        r.media.cg={status:job.status,jobId:job.id,references,canvas};
      }catch(error){r.media.cg={status:'failed'};const warning='CG：'+redact(error.message);if(!r.media.warnings.includes(warning))r.media.warnings.push(warning);r.media.status='partial';}
      await save(r);
    });
  }
  async function scheduleMedia(r,config,retry=false) {
    r.media.status='planning';await save(r);
    const p=await store.get('projects',r.projectId),s=getSession(p,r.resultSessionId),frames=projectState(s).frames;
    const frame=frames.find(f=>f.id===r.turnId),candidate=r.candidate;
    const workflow=kind=>r.executionMode==='simple'?FIXED[kind]:candidate.mediaWorkflows?.[kind]||(config.media?.assignments?.[kind]?'api-'+config.media.assignments[kind]:config.comfy?.assignments?.[kind]);
    const add=async(kind,turnId,overrides={},wf=workflow(kind))=>{
      const target=overrides.characterId||turnId,slot=overrides.lineIndex??'';
      const key=hash({projectId:r.projectId,...(!overrides.characterId?{sessionId:r.resultSessionId}:{}),kind,target,slot,variantId:overrides.variant?.id,prompt:overrides.prompt,reference:overrides.reference,workflow:wf});
      try {
        if(r.executionMode==='simple')assert(mediaRuntime(kind).installed,installHint);
        assert(wf,'未配置'+({voice:'配音',portrait:'角色',background:'背景',bgm:'音乐',sfx:'音效'}[kind]||kind)+'工作流');
        const job=await queue.enqueue(r.projectId,r.resultSessionId,turnId,kind,wf,{...overrides,automatic:true,idempotencyKey:key,enhancePrompt:false});
        if(['failed','interrupted'].includes(job.status)&&queue.retry&&(retry||job.attempts<2))await queue.retry(job.id);
        if(!r.media.jobs.includes(job.id))r.media.jobs.push(job.id);await save(r);
      }catch(error){r.media.warnings.push(kind+'：'+redact(error.message));await save(r);}
    };
    if(r.executionMode==='simple'){
      const eligible=frame?.scene.lines.map((line,lineIndex)=>({line,lineIndex})).filter(({line,lineIndex})=>
        !['narrator','player'].includes(line.speaker)&&!frame.voices?.[lineIndex])||[];
      if(!hasSimpleMedia()){
        r.media.status='text-only';r.media.warnings.push(mediaRuntime('background').error||installHint);await save(r);return;
      }
      const voiceInstalled=mediaRuntime('voice').installed;
      if(eligible.length&&!voiceInstalled)r.media.warnings.push('配音：'+installHint);
      for(const {line,lineIndex} of voiceInstalled?eligible:[]){
        const original=candidate.scene?.lines[lineIndex];
        if(!original||original.text!==line.text||original.speaker!==line.speaker)continue;
        const character=p.characters.find(c=>c.id===line.speaker);
        const direction=candidate.voiceDirections.find(d=>d.lineIndex===lineIndex);
        try{
          let script=direction?.text;
          if(!script){
            const translationConfig=r.prepared.graphBranch&&!retry?config:{...config,...simpleTextModel(config)};
            script=(await translateVoice(translationConfig,{kind:'dialogue',text:line.text,sourceLanguage:'zh',targetLanguage:'ja',speaker:character?.name},{generateFn,tools:false})).text;
            candidate.voiceDirections.push({lineIndex,text:script,emotion:''});
            await save(r);
          }
          await add('voice',frame.id,{prompt:script,lineIndex,sourceLine:line,workflowExplicit:true,emotion:direction?.emotion||'',caption:direction?.emotion||''},FIXED.voice);
        }catch(error){r.media.warnings.push('第 '+(lineIndex+1)+' 句配音：'+redact(error.message));}
      }
    }
    const referenceFor=(kind,characterId)=>{
      const target=candidate.referenceTargets.find(t=>characterId?t.characterId===characterId:t.kind===kind);
      return target?r.images[target.imageIndex]?.filename:undefined;
    };
    const cast=new Set(frame?.scene.cast?.map(c=>c.characterId)||[]);
    for(const c of candidate.characters)cast.add(c.id);
    for(const characterId of cast) {
      const c=p.characters.find(c=>c.id===characterId),previous=r.prepared.characters.find(c=>c.id===characterId),reference=referenceFor('portrait',characterId);
      if(!c||c.portrait&&await store.hasAsset(c.portrait.filename)&&c.appearance===previous?.appearance&&!reference)continue;
      const wf=workflow('portrait');
      let availableSource='';
      for(const filename of [reference,c.portrait?.filename,c.designPortrait?.filename])if(filename&&await store.hasAsset(filename)){availableSource=filename;break;}
      await add('portrait',null,{characterId,prompt:c.appearance||c.description,reference:availableSource,redrawStage:true},wf);
    }
    if(frame) {
      for(const kind of ['background','bgm','sfx']) {
        if(kind==='background'&&!candidate.editBackground&&(frame.scene.media?.cg||frame.assets?.cg))continue;
        let reference=referenceFor(kind);
        if(kind==='background'&&candidate.editBackground&&!reference){
          reference=frames.slice(0,frames.indexOf(frame)+1).findLast(f=>f.assets?.background)?.assets.background.filename;
          if(!reference){r.media.warnings.push('没有可编辑的场景，请添加背景参考图');continue;}
        }
        if((frame.assets?.[kind]&&!(r.executionMode==='simple'&&reference))||!frame.scene.media?.[kind])continue;
        const visual=['background','cg'].includes(kind),wf=workflow(kind),selected=visual&&wf&&!wf.startsWith('api-')&&wf!==FIXED[kind]?await store.get('workflows',wf):null;
        const canvas=visual&&(!selected||['width','height'].every(input=>selected.controls?.some(c=>c.input===input)))?{width:1280,height:720}:{};
        await add(kind,frame.id,{prompt:frame.scene.media[kind],reference,...canvas});
      }
      await scheduleCG(r,config,retry);
      for(const [lineIndex,line] of frame.scene.lines.entries()) {
        if(r.executionMode==='simple')break;
        if(['narrator','player'].includes(line.speaker)||frame.voices?.[lineIndex])continue;
        const restoredOffset=candidate.scene?.lines.some(l=>l.speaker==='player')?0:frame.scene.lines.filter(l=>l.speaker==='player').length;
        const direction=candidate.voiceDirections.find(d=>d.lineIndex===lineIndex-restoredOffset),c=p.characters.find(c=>c.id===line.speaker),wf=candidate.mediaWorkflows?.voice||c?.mediaProfile?.voice?.workflowId||workflow('voice');
        if(/irodori/i.test(wf||'')&&!direction?.text){r.media.warnings.push('voice：第 '+(lineIndex+1)+' 句缺少日语配音稿，请用 /meta 补充后重试');continue;}
        await add('voice',frame.id,{lineIndex,sourceLine:line,prompt:direction?.text||line.text,emotion:direction?.emotion||'',workflowExplicit:!!candidate.mediaWorkflows?.voice},wf);
      }
    }
    r.media.expressions??=(candidate.expressions||[]).map(e=>{const c=p.characters.find(c=>c.id===e.characterId);return {...e,status:'waiting',characterFingerprint:hash({appearance:c.appearance,description:c.description}),expectedCast:frame?.scene.cast?.find(c=>c.characterId===e.characterId)};});
    await scheduleExpressions(r,config,retry);
    r.media.status=r.media.warnings.length?'partial':r.executionMode==='simple'&&!r.media.jobs.length?'text-only':'queued';await save(r);
  }
  async function run(r,config,controller,guard) {
    try {
      r.status='generating';await save(r);
      const images=await Promise.all(r.images.map(async a=>({mimeType:a.mime,data:(await readFile(join(store.root,'assets',a.filename))).toString('base64')})));
      if(images.length)assert(config.provider!=='pi','当前 pi 文字调用不支持图片参考，请使用支持视觉的 API 连接');
      const prompt={...r.prepared.prompt,...(r.executionMode==='simple'?{availablePluginCapabilities:queue?.plugins?.readyCapabilities()||[]}:{}),referenceDocuments:r.documents,referenceImages:r.images.map((a,index)=>({index,name:a.name})),voiceLanguage:r.voiceDefaults?.language||'zh'};
      let result=await generateFn(config,IMMERSIVE_SYSTEM,JSON.stringify(prompt),{feature:'immersive',signal:controller.signal,images,tools:false,cwd:join(store.root,'pi-run')}),candidate;
      controller.signal.throwIfAborted();r.status='validating';await save(r);
      let repaired=false;
      try{candidate=validateImmersiveCandidate(parseModelJson(result.text),r.prepared,r.mode);}
      catch(error) {
        const initial=result.usage;
        result=await generateFn(config,IMMERSIVE_SYSTEM,JSON.stringify({originalRequest:prompt,invalidOutput:result.text.slice(0,24000),repairRequired:error.message}),{feature:'immersive',signal:controller.signal,images,tools:false,cwd:join(store.root,'pi-run')});
        candidate=validateImmersiveCandidate(parseModelJson(result.text),r.prepared,r.mode);result.usage={initial,repair:result.usage};repaired=true;
      }
      for(const target of candidate.referenceTargets)assert(r.images[target.imageIndex],'导演引用了不存在的参考图');
      r.candidate=candidate;r.provenance={provider:result.provider,model:result.model,usage:result.usage,repaired,demo:false};r.model=result.model||r.model;r.provider=result.provider||config.provider;await save(r);
      const resultCommit=await commitImmersiveTurn(store,r.projectId,r,candidate,async()=>{controller.signal.throwIfAborted();await guard();controller.signal.throwIfAborted();});
      r.status='committed';r.turnId=resultCommit.receipt.turnId;r.resultSessionId=resultCommit.receipt.sessionId;r.feedback=resultCommit.receipt.feedback;r.finishedAt=now();
      r.historyEdited=resultCommit.receipt.historyEdited;
      r.media.status=r.historyEdited?'reused':'planning';
      await save(r);
      if(!r.historyEdited)await scheduleMedia(r,config);
    }catch(error) {
      if(r.status==='committed'){r.media.status='partial';r.media.warnings.push(redact(error.message));}
      else {r.status=controller.signal.aborted?'cancelled':error.status===409?'conflict':'failed';r.error=redact(error.message);r.finishedAt=now();}
      await save(r);
    }finally{active.delete(r.id);}
  }
  return {
    pendingDependencies(projectId){
      return [...requests.values()].filter(r=>{
        if(r.projectId!==projectId)return false;if(pending.has(r.status))return true;if(r.status!=='committed')return false;
        const cg=r.media.cg,job=cg?.jobId&&queue.jobs.get(cg.jobId),cgPending=cg&&['waiting','queued','running','failed'].includes(cg.status)&&job?.status!=='ready';
        return r.media.status==='planning'||r.media.status==='interrupted'||r.media.status==='partial'&&r.media.warnings?.length||cgPending||r.media.expressions?.some(p=>['waiting','queued','failed'].includes(p.status));
      }).map(r=>({id:r.id,projectId,sessionId:r.resultSessionId||r.sessionId,turnId:r.turnId,status:'waiting'}));
    },
    list(projectId,user){return [...requests.values()].filter(r=>r.projectId===projectId&&r.owner===user.tokenId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,50).map(visible);},
    get(projectId,key,user){return visible(owned(key,projectId,user));},
    async models(executionMode){
      const {defaultLabel,models}=await branchModels(getSettings(),executionMode);
      return {defaultLabel,models:models.map(({id,label})=>({id,label}))};
    },
    async start(projectId,input,user,guard=()=>{}) {
      assert(['admin','editor'].includes(user.role),'需要编辑权限才能提交沉浸请求',403);
      safeId(projectId);const parsed=validateImmersiveInput(input),key=hash(projectId+':'+input.requestId),fingerprint=hash(input);
      return store.lock('immersive-start:'+projectId,async()=>{
        const existing=requests.get(key);
        if(existing){assert(existing.owner===user.tokenId,'请求 ID 已使用',403);assert(existing.fingerprint===fingerprint,'同一 requestId 不能提交不同内容',409);return visible(existing);}
        await guard();
        const p=await store.get('projects',projectId);assert(p.revision===input.revision,'工程已更新，请刷新后重试',409);
        const seed=Math.floor(Math.random()*2147483646)+1,prepared=prepareImmersiveTurn(p,{...input,...parsed,seed},queue.jobs);
        if(prepared.replay){
          const r={id:key,requestId:input.requestId,fingerprint,owner:user.tokenId,projectId,sessionId:input.sessionId,executionMode:input.executionMode||'advanced',mode:parsed.mode,text:parsed.text,rawInput:input.text||'',choiceId:prepared.choice.id,
            prepared:{baseRevision:p.revision,graphBranch:parsed.graphBranch},status:'committed',replayed:true,resultSessionId:prepared.replay.sessionId,turnId:prepared.replay.turnId,feedback:'回放已保存的选项内容',createdAt:now(),finishedAt:now(),media:{status:'reused',jobs:[],warnings:[]}};
          await save(r);requests.set(key,r);return visible(r);
        }
        assert(![...requests.values()].some(r=>r.projectId===projectId&&r.sessionId===input.sessionId&&pending.has(r.status)),'当前世界线正在生成，请等待或取消',409);
        assert(active.size<4,'互动生成任务较多，请稍后再试',429);
        const settings=getSettings(),simple=input.executionMode==='simple';
        if(simple)warmModels();
        let override;
        if(input.graphBranch?.modelId){
          override=(await branchModels(settings,input.executionMode||'advanced')).models.find(m=>m.id===input.graphBranch.modelId);
          assert(override,'所选文字模型已不可用，请重新选择');
        }
        const model=override?.route;
        const config=structuredClone(model?.transport==='api'?{...settings,...simpleTextModel(settings),model:model.model}:
          model?.transport==='pi'?{...settings,provider:'pi',piMode:'model',piCli:override.piCli,piProvider:model.provider,piModel:model.model}:
          simple?{...settings,...simpleTextModel(settings)}:await resolvePiConfig(effectiveTextModel(settings,'immersive')));
        if(simple)assert(config.baseUrl&&config.model,'请先配置简易沉浸的文字 API 地址和模型 ID');
        assert(config.provider!=='demo','沉浸模式需要真实文字模型，请先完成连接设置');
        prepared.workflowCatalog=[];
        if(!simple){
          const apiWorkflows=mediaWorkflows({profiles:(config.media?.profiles||[]).filter(p=>['image','video','voice','sfx','bgm'].includes(p.modality))},queue?.plugins?.mediaAdapters());
          prepared.workflowCatalog=[...await store.list('workflows'),...apiWorkflows].map(w=>({id:w.id,name:w.name,kind:w.kind,backend:w.backend||'comfy',hasReference:w.bindings?.some(b=>b.source==='reference')||false}));
        }
        prepared.prompt.workflowCatalog=prepared.workflowCatalog;
        prepared.prompt.mediaAssignments=simple?{}:Object.fromEntries(['background','cg','portrait','voice','bgm','sfx'].map(kind=>[kind,config.media?.assignments?.[kind]?'api-'+config.media.assignments[kind]:config.comfy?.assignments?.[kind]||null]));
        if(simple){
          prepared.prompt.mediaGeneration=hasSimpleMedia()?'fixed-scripts':'text-only';
          for(const character of prepared.prompt.world.characters)character.voiceLanguage='ja';
        }
        else if(immersiveCGRequested(prepared.prompt))prepared.prompt.cgEditingGuidance=await readFile(new URL('../skills/qwen-image21-edit/SKILL.md',import.meta.url),'utf8');
        const files=await attachments(input.attachments);
        const voiceWorkflow=simple?FIXED.voice:config.media?.assignments?.voice?'api-'+config.media.assignments.voice:config.comfy?.assignments?.voice;
        const r={id:key,requestId:input.requestId,fingerprint,owner:user.tokenId,projectId,sessionId:input.sessionId,executionMode:input.executionMode||'advanced',mode:parsed.mode,text:parsed.text,metaText:parsed.metaText,rawInput:parsed.graphBranch?parsed.metaText:input.text||'',choiceId:prepared.choice?.id,choice:prepared.choice,choiceLabel:prepared.choice?.label||prepared.prompt.input.text,seed,voiceDefaults:{workflowId:voiceWorkflow,language:/irodori/i.test(voiceWorkflow||'')?'ja':'zh'},
          turnId:id(),prepared,...files,status:'queued',model:config.provider==='pi'?config.piModel:config.model,createdAt:now(),media:{status:'waiting',jobs:[],warnings:[]}};
        await save(r);requests.set(key,r);
        const controller=new AbortController();active.set(key,{controller,done:null});
        const response=visible(r);
        active.get(key).done=run(r,config,controller,guard);
        return response;
      });
    },
    async cancel(projectId,key,user){
      const r=owned(key,projectId,user);
      if(pending.has(r.status)){
        active.get(key)?.controller.abort();
        await store.lock('project:'+projectId,async()=>{
          const receipt=immersiveReceipt(await store.get('projects',projectId),r.id);
          if(receipt){r.status='committed';r.turnId=receipt.turnId;r.resultSessionId=receipt.sessionId;r.feedback=receipt.feedback;}
          else {r.status='cancelled';r.error='已取消，本轮未追加剧情';}
          r.finishedAt=now();await save(r);
        });
      }
      return visible(r);
    },
    async retryMedia(projectId,key,user){
      const r=owned(key,projectId,user);
      assert(r.status==='committed','文本尚未提交');assert(!r.historyEdited,'本次已替换历史立绘，未使用生成任务');
      assert(!r.replayed,'当前为已有内容回放；请用 /meta 明确提出新的制作要求');
      assert(r.executionMode!=='simple'||r.voiceDefaults?.workflowId===FIXED.voice,'此简易回合仅保存了文字');
      assert(r.media.status!=='planning','正在调度媒体，请稍候',409);r.media.warnings=[];r.media.status='planning';await save(r);
      const run=scheduleMedia(r,structuredClone(getSettings()),true).catch(async e=>{r.media.status='partial';r.media.warnings.push(redact(e.message));await save(r);}).finally(()=>mediaRuns.delete(run));
      mediaRuns.add(run);return visible(r);
    },
    async stop(){stopped=true;unsubscribe?.();for(const v of active.values())v.controller.abort();await Promise.allSettled([...active.values()].map(v=>v.done));await Promise.allSettled([...mediaRuns]);}
  };
}
