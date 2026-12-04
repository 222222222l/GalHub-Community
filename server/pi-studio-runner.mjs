// Trusted runner only. No discovered extensions, shell, files, skills or context.
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
let session,started=false;const pending=new Map(),outcomes=new Map();
const emit=event=>{if(process.connected)process.send(event);};
function requestFailure(value){
  const message=String(value||'');
  if(/429|quota|resource.exhausted/i.test(message))return 'PI_QUOTA';
  if(/401|403|credential|unauthenticated|permission.denied|invalid.grant/i.test(message))return 'PI_AUTH';
  if(/404|not.found|unsupported.model|unknown.model/i.test(message))return 'PI_MODEL';
  if(/fetch.failed|ENOTFOUND|ECONN|ETIMEDOUT|timeout|network|proxy/i.test(message))return 'PI_NETWORK';
  return 'PI_REQUEST_FAILED';
}
process.on('disconnect',()=>{session?.dispose();process.exit(1);});
process.on('message',async message=>{
  if(message.type==='tool_result'){const waiter=pending.get(message.id);if(waiter){pending.delete(message.id);outcomes.set(waiter.name,{name:waiter.name,error:message.error,status:message.status});message.error?waiter.reject(Error(message.error)):waiter.resolve({content:[{type:'text',text:JSON.stringify(message.result)}],details:{}});}return;}
  if(message.type!=='start'||started)return;started=true;
  try{
    const {createAgentSession,createExtensionRuntime,ModelRuntime,SessionManager,SettingsManager}=await import(pathToFileURL(message.sdk).href);
    if(!ModelRuntime?.create||!SessionManager?.inMemory||!SettingsManager?.inMemory||!createExtensionRuntime)throw Error('PI_SDK_INCOMPATIBLE');
    const runtime=await ModelRuntime.create({authPath:join(message.agentDir,'auth.json'),modelsPath:join(message.agentDir,'models.json'),allowModelNetwork:false});
    const model=runtime.getModel(message.provider,message.model);if(!model)throw Error('MODEL_NOT_CONFIGURED');
    const loader={getExtensions:()=>({extensions:[],errors:[],runtime:createExtensionRuntime()}),getSkills:()=>({skills:[],diagnostics:[]}),getPrompts:()=>({prompts:[],diagnostics:[]}),getThemes:()=>({themes:[],diagnostics:[]}),getAgentsFiles:()=>({agentsFiles:[]}),getSystemPrompt:()=>message.system,getSystemPromptSource:()=>undefined,getAppendSystemPrompt:()=>[],getAppendSystemPromptSources:()=>[],extendResources:()=>{},reload:async()=>{}};
    let toolCalls=0;
    const customTools=message.tools.map(t=>({...t,execute:(id,params)=>new Promise((resolve,reject)=>{toolCalls++;pending.set(id,{resolve,reject,name:t.name});emit({type:'tool',id,name:t.name,args:params});})}));
    const manager=SessionManager.inMemory(process.cwd());
    for(const entry of message.history||[])manager.appendMessage(entry);
    const retries=message.agentSettings?.retryAttempts??3;
    ({session}=await createAgentSession({cwd:process.cwd(),agentDir:message.agentDir,model,modelRuntime:runtime,resourceLoader:loader,sessionManager:manager,settingsManager:SettingsManager.inMemory({compaction:{enabled:false},httpIdleTimeoutMs:message.agentSettings?.unlimited?0:300000,retry:{enabled:retries>0,maxRetries:retries,baseDelayMs:1000,maxAgentDelayMs:60000,provider:{maxRetries:0}}}),thinkingLevel:'off',tools:customTools.map(t=>t.name),customTools}));
    const names=session.getActiveToolNames();if(names.length!==customTools.length||names.some(n=>!customTools.some(t=>t.name===n)))throw Error('TOOL_ISOLATION_FAILED');
    emit({type:'ready',model:model.id,tools:names});
    session.subscribe(e=>{if(e.type==='auto_retry_start')emit({type:'retry',attempt:e.attempt,maxRetries:e.maxAttempts,delayMs:e.delayMs});if(e.type==='message_update'&&e.assistantMessageEvent.type==='text_delta')emit({type:'text',delta:e.assistantMessageEvent.delta});if(e.type==='message_start'&&e.message?.role==='assistant')emit({type:'assistant_start'});});
    const historyLength=session.messages.length;
    await session.prompt(message.prompt,{expandPromptTemplates:false});
    const first=[...session.messages].reverse().find(m=>m.role==='assistant');
    if(first&&['error','aborted','length'].includes(first.stopReason))throw Error(first.stopReason==='length'?'MODEL_OUTPUT_LIMIT':requestFailure(first.errorMessage));
    // Some small models simulate previous tool receipts in prose. Ground one
    // repair attempt in a real read; never treat invented receipts as execution.
    const repairable=[...outcomes.values()].filter(o=>o.error&&[400,404,409].includes(o.status)&&!['game_media','game_job'].includes(o.name));
    if(toolCalls===0||repairable.length)await session.prompt('服务端执行校验（不是用户故事内容）：'+(toolCalls===0?'本轮没有发生任何真实工具调用。':JSON.stringify(repairable))+'。失败工具没有完成对应操作！先调用 game_inspect 读取最新状态，严格串行调用，一次写入成功后用返回的新 revision 再调用下一个。修复上述失败并读回核对。不要重复已成功的写入，不要虚构工具回执；不能修复就明确报告未完成。用户本轮要求：'+message.prompt,{expandPromptTemplates:false});
    const last=[...session.messages].reverse().find(m=>m.role==='assistant');
    if(!last||['error','aborted','length'].includes(last.stopReason))throw Error(last?.stopReason==='length'?'MODEL_OUTPUT_LIMIT':requestFailure(last?.errorMessage));
    const messages=session.messages.slice(historyLength).map(m=>({...m,...(Array.isArray(m.content)?{content:m.content.filter(c=>c.type!=='thinking')}:{})}));
    emit({type:'done',text:session.getLastAssistantText()||'工具执行已结束，请查看操作记录。',usage:last.usage,messages});
  }catch(error){emit({type:'failed',error:['PI_SDK_INCOMPATIBLE','MODEL_NOT_CONFIGURED','TOOL_ISOLATION_FAILED','MODEL_OUTPUT_LIMIT','PI_QUOTA','PI_AUTH','PI_MODEL','PI_NETWORK'].includes(error.message)?error.message:requestFailure(error.message)});}
  finally{session?.dispose();process.disconnect();}
});
