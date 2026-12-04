import {mkdir,readdir} from 'node:fs/promises';
import {join} from 'node:path';

export function activate() { return {createStudioAgent}; }

export async function createStudioAgent({store,queue,builds,gameExports,immersive,getSettings,runner,services}){
  const {assert,id,safeId,text,redact, viewProject, composeSystemPrompt, effectiveTextModel, createStudioTools,availableStudioTools,projectBrief,studioSystemPrompt, runStudioPi,discoverPi,resolvePiConfig, runStudioHttp, galgameUIDesignInstructions} = await services();
  const root=join(store.root,'studio-agent','chats');await mkdir(root,{recursive:true});
  const active=new Map(),cache=new Map();
  const path=key=>join(root,safeId(key)+'.json');
  const save=chat=>store.lock('studio-chat-write:'+chat.id,()=>store.atomic(path(chat.id),chat));
  for(const filename of await readdir(root)){
    if(!/^[a-zA-Z0-9_-]+\.json$/.test(filename))continue;
    const chat=await store.readJson(join(root,filename));
    if(chat.status==='running'){chat.status='interrupted';const turn=chat.turns.at(-1);if(turn){turn.status='interrupted';turn.error='服务已重启，本轮可能已有部分操作提交；请检查工具记录和工程后再继续，不会自动重放。';for(const t of turn.tools)if(t.status==='running')t.status='unknown';}await save(chat);}
  }
  async function read(key,user){const chat=cache.get(key)||await store.readJson(path(key));assert(chat.owner===user.tokenId,'无权访问此对话',403);assert(chat.scope!=='all'||user.role==='admin','所有项目对话需要管理员身份',403);return chat;}
  const visible=chat=>{const {owner,...out}=chat;return structuredClone({...out,turns:out.turns.map(({modelMessages,...turn})=>turn)});};
  const brief=chat=>({id:chat.id,projectId:chat.projectId,scope:chat.scope,status:chat.status,title:chat.title,updatedAt:chat.updatedAt});
  async function info(){
    let settings=effectiveTextModel(getSettings(),'assistant');const pi=await discoverPi(settings.piCli);let warning=pi.warning,resolved=true;
    try{settings=await resolvePiConfig(settings);}catch(error){warning=error.message;resolved=false;}
    const http=settings.provider==='openai-chat',usePi=!settings.provider||['pi','demo'].includes(settings.provider);
    return {available:resolved&&(http?!!(settings.baseUrl&&settings.model):usePi&&!!(settings.piCli||pi.cli)),provider:usePi?settings.piProvider||'':settings.provider,model:usePi?settings.piModel||'':settings.model,transport:http?'openai-chat':usePi?'pi':'unsupported',models:pi.models,...(warning?{modelWarning:warning}:{}),tools:availableStudioTools(queue),maxToolCalls:settings.agent?.unlimited?null:32,timeoutSeconds:settings.agent?.unlimited?null:300,unlimited:settings.agent?.unlimited===true};
  }
  async function list(projectId,user){safeId(projectId);const chats=[];for(const file of await readdir(root)){if(!/^[a-zA-Z0-9_-]+\.json$/.test(file))continue;const key=file.slice(0,-5),c=cache.get(key)||await store.readJson(join(root,file));if(c.owner===user.tokenId&&c.projectId===projectId&&(c.scope!=='all'||user.role==='admin'))chats.push(brief(c));}return {chats:chats.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))};}
  async function create(input,user){
    safeId(input.projectId);const project=await store.get('projects',input.projectId),scope=input.scope||'project';assert(['project','all'].includes(scope),'权限范围无效');assert(scope!=='all'||user.role==='admin','仅管理员可开放所有项目',403);
    const chat={id:id(),owner:user.tokenId,projectId:project.id,scope,title:project.title+' · 制作对话',status:'idle',turns:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};await save(chat);return visible(chat);
  }
  async function start(key,input,user,guard,direct=false){
    return store.lock('studio-chat-start:'+key,async()=>{
      const chat=await read(key,user);assert(typeof input.requestId==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(input.requestId),'需要本次消息 requestId');
      if(chat.turns.some(t=>t.requestId===input.requestId))return visible(chat);
      assert(!active.has(key),'请等待当前任务完成或停止任务',409);assert(chat.turns.length<100,'此对话已有 100 轮，请创建新对话');assert(active.size<4,'当前制作任务较多，请稍后重试',429);
      const prompt=direct?'执行工具 '+text(input.name,'工具名',80):text(input.text,'制作指令',12000);
      const p=viewProject(await store.get('projects',chat.projectId)),selection={};
      if(input.context?.sessionId){const s=p.sessions.find(s=>s.id===input.context.sessionId);assert(s,'当前世界线不存在');selection.sessionId=s.id;if(input.context.turnId){assert(s.frames.some(f=>f.id===input.context.turnId),'当前镜头不存在');selection.turnId=input.context.turnId;}if(Number.isInteger(input.context.lineIndex))selection.lineIndex=input.context.lineIndex;}
      const settings=!input.model&&!direct?await resolvePiConfig(effectiveTextModel(getSettings(),'assistant')):effectiveTextModel(getSettings(),'assistant'),pi=await discoverPi(settings.piCli),http=!input.model&&settings.provider==='openai-chat',config=http?structuredClone(settings):{piCli:settings.piCli||pi.cli,piProvider:settings.piProvider,piModel:settings.piModel,agent:structuredClone(settings.agent||{})};
      if(!direct&&!input.model&&settings.provider)assert(['openai-chat','pi','demo'].includes(settings.provider),'当前 HTTP 协议尚未接入制作助手，请选择 OpenAI Chat 或显式选择 pi 模型');
      if(!direct){if(input.model){assert(pi.models.some(m=>m.provider===input.model.provider&&m.model===input.model.model),'模型不在本机 pi 配置中');config.piProvider=input.model.provider;config.piModel=input.model.model;}if(http)assert(config.baseUrl&&config.model,'请先在连接设置配置 HTTP 地址和模型');else assert(config.piCli&&config.piProvider&&config.piModel,'请配置 OpenAI Chat 模型或本机 pi CLI、服务商和模型');}
      const messageFormat=http?'openai-chat':'pi',selectedRunner=runner||(http?runStudioHttp:runStudioPi);
      const controller=new AbortController(),turn={id:id(),requestId:input.requestId,user:prompt,assistant:'',activity:[],progress:{requests:0,maxRequests:http&&!settings.agent?.unlimited?20:null,maxTools:settings.agent?.unlimited?null:32,phase:'准备'},status:'running',tools:[],createdAt:new Date().toISOString(),messageFormat,model:direct?'CLI':http?config.provider+'/'+config.model:config.piProvider+'/'+config.piModel};
      const groups=[];let historySize=0;
      for(const previous of chat.turns.slice(-4).reverse()){
        if(!previous.modelMessages||(previous.messageFormat||'pi')!==messageFormat)continue;const size=JSON.stringify(previous.modelMessages).length;if(historySize+size>140000)break;groups.unshift(previous.modelMessages);historySize+=size;
      }
      const history=groups.flat();
      chat.turns.push(turn);chat.status='running';chat.updatedAt=turn.createdAt;cache.set(key,chat);await save(chat);
      const runtime={controller,done:null};active.set(key,runtime);
      const execute=createStudioTools({store,queue,builds,gameExports,immersive,owner:user.tokenId,getSettings,projectId:chat.projectId,scope:chat.scope,role:user.role,signal:controller.signal,guard:async()=>{controller.signal.throwIfAborted();await guard();}});
      const invoke=async(name,args,callId=id())=>{
        await guard();controller.signal.throwIfAborted();const entry={id:callId,name,args,status:'running',startedAt:new Date().toISOString()};turn.tools.push(entry);turn.activity.push({type:'tool',toolId:entry.id,at:entry.startedAt});turn.progress.phase='执行工具';await save(chat);
        try{let result=await execute(name,args);if(JSON.stringify(result).length>40000)result={projectId:result.projectId,revision:result.revision,truncated:true,note:'结果过大，请使用 offset/limit 缩小范围，或读取更具体的部分。',preview:JSON.stringify(result).slice(0,18000)};entry.status='done';entry.result=result;entry.finishedAt=new Date().toISOString();turn.progress.phase='等待模型';await save(chat);return result;}
        catch(error){entry.status='failed';entry.error=error.status?error.message:'操作未完成，请核对工程状态';await save(chat);throw error;}
      };
      runtime.done=(async()=>{
        let timer;
        try{
          if(direct){const result=await invoke(input.name,input.args);turn.assistant=JSON.stringify(result);}
          else{
            timer=setInterval(()=>{void save(chat).catch(()=>controller.abort());},1200);timer.unref();
            await selectedRunner({config,cwd:join(store.root,'studio-agent','workspaces',chat.projectId),system:composeSystemPrompt(settings,studioSystemPrompt({scope:chat.scope,project:projectBrief(p),selection})+galgameUIDesignInstructions(prompt),'assistant'),prompt,history,tools:availableStudioTools(queue),execute:invoke,signal:controller.signal,onEvent:event=>{
              if(event.type==='checkpoint'){if(event.messages&&JSON.stringify(event.messages).length<=180000)turn.modelMessages=event.messages;if(event.usage)turn.usage=event.usage;}
              if(event.type==='retry'){turn.activity.push({type:'retry',attempt:event.attempt,maxRetries:event.maxRetries,delayMs:event.delayMs,status:event.status,reason:event.reason,partialText:!!event.partialText,at:new Date().toISOString()});turn.progress.phase='等待重试';}
              if(event.type==='request'){turn.progress={...turn.progress,requests:event.index,maxRequests:event.maxRequests,phase:'等待模型'};turn.activity.push({type:'request',index:event.index,at:new Date().toISOString()});}
              if(event.type==='assistant_start'){if(messageFormat==='pi')turn.progress.requests++;turn.progress.phase='模型输出';turn.activity.push({type:'text',text:'',at:new Date().toISOString()});}
              if(event.type==='text'){const used=turn.activity.filter(a=>a.type==='text').reduce((n,a)=>n+a.text.length,0);const delta=String(event.delta).slice(0,Math.max(0,80000-used));let a=turn.activity.at(-1);if(a?.type!=='text'){a={type:'text',text:'',at:new Date().toISOString()};turn.activity.push(a);}a.text+=delta;turn.assistant=(turn.assistant+delta).slice(-80000);}
              if(event.type==='done'){turn.assistant=String(event.text||'').slice(0,80000);const last=turn.activity.filter(a=>a.type==='text').at(-1);if(last?.text!==turn.assistant)turn.activity.push({type:'text',text:turn.assistant,at:new Date().toISOString()});turn.usage=event.usage;if(event.messages&&JSON.stringify(event.messages).length<=180000)turn.modelMessages=event.messages;}

            }});
          }
          const keyOf=t=>JSON.stringify([t.name,t.args?.projectId||chat.projectId,t.args?.sessionId,t.args?.turnId,t.args?.lineIndex,t.args?.characterId,t.args?.variantId,t.args?.kind,t.args?.jobId,t.args?.operation,t.args?.mode]);
          const latest=new Map(turn.tools.filter(t=>!['game_inspect','game_export'].includes(t.name)).map(t=>[keyOf(t),t]));const failed=[...latest.values()].filter(t=>t.status==='failed');
          turn.status=controller.signal.aborted?'cancelled':failed.length?'partial':'done';
          if(failed.length)turn.error='服务端回执：仍有工具未成功（'+failed.map(t=>t.name).join('、')+'）。请以操作记录与工程实际状态为准。';
        }catch(error){turn.status=controller.signal.aborted?'cancelled':'failed';turn.error=redact(error.message).slice(0,600)+'（已记录 '+turn.progress.requests+' 次模型请求、'+turn.tools.length+' 次工具调用；已完成操作保留，请先查看记录和工程再继续。）';}
        finally{clearInterval(timer);turn.progress.phase=turn.status;chat.status=turn.status;chat.updatedAt=new Date().toISOString();try{await save(chat);}finally{active.delete(key);cache.delete(key);}}
      })();
      runtime.done.catch(()=>{});return visible(chat);
    });
  }
  return {info,list,create,start,async get(key,user){return visible(await read(key,user));},async cancel(key,user){await read(key,user);const run=active.get(key);if(run)run.controller.abort();return {ok:true,status:run?'stopping':'idle'};},stop(){for(const run of active.values())run.controller.abort();},async wait(){await Promise.allSettled([...active.values()].map(r=>r.done));},activeCount:()=>active.size};
}

