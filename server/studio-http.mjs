import {studioCompletion} from './providers.mjs';
import {assert} from './util.mjs';
import {setTimeout as delay} from 'node:timers/promises';

// Gemini's opaque signatures are protocol state, not displayable reasoning.
const signature = value => typeof value?.extra_content?.google?.thought_signature === 'string'
  ? {extra_content:{google:{thought_signature:value.extra_content.google.thought_signature}}} : {};

export async function runStudioHttp({config,system,prompt,history=[],tools,execute,signal,onEvent,timeoutMs=300000}){
  const unlimited=config.agent?.unlimited===true,maxRequests=unlimited?Infinity:20,maxTools=unlimited?Infinity:32;
  if(!unlimited)signal=AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)]);
  const turn=[{role:'user',content:prompt}],seen=new Set();let count=0,requests=0,usage={prompt_tokens:0,completion_tokens:0,total_tokens:0};
  for(let step=0;step<maxRequests;step++){
    let streamed=false,response;const maxRetries=config.agent?.retryAttempts??3;
    for(let attempt=0;;attempt++){
      signal.throwIfAborted();assert(requests<maxRequests,'本轮模型请求次数已达上限，请检查已完成操作后继续');
      onEvent({type:'request',index:++requests,maxRequests:unlimited?null:maxRequests,maxTools:unlimited?null:maxTools});streamed=false;
      try{response=await studioCompletion(config,[{role:'system',content:system},...history,...turn],tools,signal,delta=>{if(!streamed){onEvent({type:'assistant_start'});streamed=true;}onEvent({type:'text',delta});});break;}
      catch(error){
        signal.throwIfAborted();if(!error.retryable||attempt>=maxRetries||requests>=maxRequests)throw error;
        const retryAfter=error.retryAfter?(Number.isFinite(Number(error.retryAfter))?Number(error.retryAfter)*1000:Date.parse(error.retryAfter)-Date.now()):0;
        const delayMs=Math.min(60000,Math.max(1000*2**attempt,Number.isFinite(retryAfter)?retryAfter:0));
        onEvent({type:'retry',attempt:attempt+1,maxRetries,delayMs,status:error.upstreamStatus||null,reason:error.reason,partialText:streamed});
        await delay(delayMs,undefined,{signal});
      }
    }
    signal.throwIfAborted();
    const choice=response.choices?.[0],message=choice?.message;
    assert(message&&choice.finish_reason!=='length','制作模型返回不完整，请缩小任务后重试',502);
    const calls=message.tool_calls||[];assert(Array.isArray(calls),'模型工具调用格式无效',502);
    const content=typeof message.content==='string'?message.content:'';
    if(content&&!streamed){onEvent({type:'assistant_start'});onEvent({type:'text',delta:content});}
    for(const k of Object.keys(usage))usage[k]+=Number(response.usage?.[k])||0;
    if(!calls.length){assert(content.trim(),'制作模型未返回文字或工具调用',502);turn.push({role:'assistant',content,...signature(message)});onEvent({type:'done',text:content,usage,messages:turn});return;}
    assert(count+calls.length<=maxTools,'本轮已达到 32 次工具调用上限');
    // Validate the batch before executing any part of an incomplete response.
    const batch=new Set();for(const c of calls){assert(c.type==='function'&&typeof c.id==='string'&&c.id.length>0&&c.id.length<=200&&!seen.has(c.id)&&!batch.has(c.id)&&typeof c.function?.name==='string'&&typeof c.function?.arguments==='string','模型工具调用 ID 或格式无效',502);batch.add(c.id);}
    turn.push({role:'assistant',content:content||null,...signature(message),tool_calls:calls.map(c=>({id:c.id,type:'function',function:{name:c.function.name,arguments:c.function.arguments},...signature(c)}))});
    for(const call of calls){
      signal.throwIfAborted();count++;seen.add(call.id);let result;
      try{const args=JSON.parse(call.function.arguments);result=await execute(call.function.name,args,call.id);}
      catch(error){signal.throwIfAborted();result={error:error.status?error.message:'工具参数或执行失败，请重新读取状态后修正'};}
      turn.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(result)});
    }
    // Persist only complete call/result groups so a failed next request can resume.
    onEvent({type:'checkpoint',messages:structuredClone(turn),usage:{...usage}});
  }
  throw Error('本轮模型请求次数已达上限，请检查已完成操作后继续');
}
