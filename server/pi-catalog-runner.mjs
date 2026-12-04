import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
process.on('message',async ({sdk,agentDir,providers,defaults={}})=>{
  let session;
  try{
    const module=await import(pathToFileURL(sdk).href);
    if(!module.ModelRuntime?.create)throw Error('SDK');
    const signal=AbortSignal.timeout(8000);
    const runtime=await module.ModelRuntime.create({authPath:join(agentDir,'auth.json'),modelsPath:join(agentDir,'models.json'),allowModelNetwork:false,signal});
    const available=await runtime.getAvailable(undefined,{signal}),all=runtime.getModels();
    const rows=[...available,...all.filter(m=>providers.includes(m.provider))];
    const loader={getExtensions:()=>({extensions:[],errors:[],runtime:module.createExtensionRuntime()}),getSkills:()=>({skills:[],diagnostics:[]}),getPrompts:()=>({prompts:[],diagnostics:[]}),getThemes:()=>({themes:[],diagnostics:[]}),getAgentsFiles:()=>({agentsFiles:[]}),getSystemPrompt:()=>'',getSystemPromptSource:()=>undefined,getAppendSystemPrompt:()=>[],getAppendSystemPromptSources:()=>[],extendResources:()=>{},reload:async()=>{}};
    ({session}=await module.createAgentSession({cwd:process.cwd(),agentDir,modelRuntime:runtime,resourceLoader:loader,sessionManager:module.SessionManager.inMemory(),settingsManager:module.SettingsManager.inMemory({...defaults,compaction:{enabled:false}}),tools:[],customTools:[],thinkingLevel:'off'}));
    const model=session.model;
    process.send?.({models:[...new Map(rows.map(m=>[m.provider+'/'+m.id,{provider:m.provider,model:m.id,name:m.name||m.id}])).values()],...(model?{localDefault:{provider:model.provider,model:model.id,name:model.name||model.id,source:defaults.defaultProvider===model.provider&&defaults.defaultModel===model.id?'settings':'automatic'}}:{})});
  }catch{process.send?.({models:[],warning:'pi 模型目录读取失败，当前仅显示本地自定义模型'});}
  finally{session?.dispose();process.disconnect();}
});
