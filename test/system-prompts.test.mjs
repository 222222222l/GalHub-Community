import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {validateSystemPrompts,composeSystemPrompt} from '../server/system-prompts.mjs';
import {generate} from '../server/providers.mjs';
import {PROMPT_FEATURES} from '../web/system-prompts.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject} from '../server/engine.mjs';
import {createStudioAgent} from './helpers/studio-assistant.mjs';

test('system prompts preserve previous scopes, allow clearing, and reject unknown fields', () => {
  const old=validateSystemPrompts({global:'global',features:{story:'story',assistant:'assistant'}});
  assert.equal(composeSystemPrompt({systemPrompts:old},'contract','story'),'contract\n\n用户配置的全局系统提示词\nglobal\n\n用户配置的当前功能系统提示词\nstory');
  assert(!composeSystemPrompt({systemPrompts:old},'contract','immersive').includes('assistant'));
  const next=validateSystemPrompts({features:{story:''}},old);
  assert.equal(next.global,'global');assert.equal(next.features.story,'');assert.equal(next.features.assistant,'assistant');
  assert.equal(composeSystemPrompt({},'contract'),'contract');
  assert.throws(()=>validateSystemPrompts({features:{unknown:'bad'}}),/未知/);
  assert.throws(()=>validateSystemPrompts({global:'x'.repeat(16001)}),/字符/);
});

test('global and feature system prompts reach every direct LLM protocol once', async () => {
  const received=[];
  const server=createServer(async (req,res) => {
    let body='';for await(const chunk of req)body+=chunk;
    const data=JSON.parse(body);received.push(data);
    res.setHeader('Content-Type','application/json');
    if(req.url.includes('generateContent'))res.end(JSON.stringify({candidates:[{content:{parts:[{text:'ok'}]},finishReason:'STOP'}]}));
    else if(req.url.endsWith('/messages'))res.end(JSON.stringify({content:[{type:'text',text:'ok'}],stop_reason:'end_turn'}));
    else if(req.url.endsWith('/responses'))res.end(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'ok'}]}]}));
    else res.end(JSON.stringify({choices:[{message:{content:'ok'},finish_reason:'stop'}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const config={baseUrl:'http://127.0.0.1:'+server.address().port,model:'fixture',maxTokens:256,
      systemPrompts:{global:'GLOBAL_MARKER',features:Object.fromEntries(Object.keys(PROMPT_FEATURES).map(key=>[key,'FEATURE_'+key]))}};
    for(const provider of ['openai-chat','openai-responses','anthropic','gemini']){
      const result=await generate({...config,provider},'ENGINE_CONTRACT','user',{feature:'translation'});
      assert.equal(result.text,'ok');
      const request=JSON.stringify(received.at(-1));
      assert.equal(request.split('GLOBAL_MARKER').length,2);
      assert.equal(request.split('FEATURE_translation').length,2);
      assert(request.includes('ENGINE_CONTRACT'));
      assert(!request.includes('FEATURE_story'));
    }
  } finally { await new Promise(resolve=>server.close(resolve)); }
});

test('assistant runner receives current global and assistant prompts on every new turn', async () => {
  const root=await mkdtemp(join(tmpdir(),'gal-system-prompts-'));
  const store=new Store(root);await store.init();
  const project=await createProject(store,{title:'提示词测试',premise:'测试',characters:[]});
  const config={provider:'openai-chat',baseUrl:'http://127.0.0.1:1',model:'fixture',systemPrompts:{global:'GLOBAL_FIRST',features:{assistant:'ASSISTANT_ONLY',story:'STORY_EXCLUDED'}}};
  const systems=[];
  const agent=await createStudioAgent({store,queue:{},getSettings:()=>config,runner:async({system,onEvent})=>{
    systems.push(system);onEvent({type:'done',text:'已完成',usage:{},messages:[]});
  }});
  const user={role:'admin',tokenId:'fixture-user'};
  try {
    const chat=await agent.create({projectId:project.id},user);
    await agent.start(chat.id,{requestId:'request-one',text:'检查'},user,async()=>{});await agent.wait();
    assert.equal(systems[0].split('GLOBAL_FIRST').length,2);
    assert(systems[0].includes('ASSISTANT_ONLY'));assert(!systems[0].includes('STORY_EXCLUDED'));
    config.systemPrompts.global='GLOBAL_SECOND';
    await agent.start(chat.id,{requestId:'request-two',text:'继续'},user,async()=>{});await agent.wait();
    assert(systems[1].includes('GLOBAL_SECOND'));assert(!systems[1].includes('GLOBAL_FIRST'));
  } finally {agent.stop();await agent.wait();await rm(root,{recursive:true,force:true});}
});
