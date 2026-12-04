import {assert,AppError} from './util.mjs';

// Assemble complete tool calls before executing any mutation. Only public text
// is emitted early; signatures remain opaque server-side protocol state.
export async function readStudioStream(response,onText=()=>{}){
  const decoder=new TextDecoder(),calls=new Map();let buffer='',content='',finish,usage={},extra_content,size=0;
  function packet(block){
    const data=block.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');
    if(!data||data==='[DONE]')return;
    let item;try{item=JSON.parse(data);}catch{throw new AppError('制作模型流式响应格式无效',502);}
    assert(!item.error,'制作模型流式响应中断',502);
    if(item.usage)usage=item.usage;
    const choice=item.choices?.[0],delta=choice?.delta||{};
    if(choice?.finish_reason)finish=choice.finish_reason;
    if(typeof delta.content==='string'){content+=delta.content;onText(delta.content);}
    if(typeof delta.extra_content?.google?.thought_signature==='string')extra_content={google:{thought_signature:delta.extra_content.google.thought_signature}};
    for(const part of delta.tool_calls||[]){
      // Google's compatibility endpoint emits complete ID-addressed calls
      // without OpenAI's delta index. Never guess an anonymous multi-call slot.
      const index=part.index??(part.id?([...calls].find(([,c])=>c.id===part.id)?.[0]??calls.size):undefined);
      assert(Number.isInteger(index)&&index>=0&&index<1000,'模型流式工具索引无效',502);
      const call=calls.get(index)||{id:'',type:'function',function:{name:'',arguments:''}};
      if(part.id)call.id=part.id;if(part.type)call.type=part.type;
      if(part.function?.name)call.function.name+=part.function.name;
      if(typeof part.function?.arguments==='string')call.function.arguments+=part.function.arguments;
      if(typeof part.extra_content?.google?.thought_signature==='string')call.extra_content={google:{thought_signature:part.extra_content.google.thought_signature}};
      calls.set(index,call);
    }
  }
  for await(const chunk of response.body){
    size+=chunk.length;assert(size<=32_000_000,'模型流式响应过大',502);buffer+=decoder.decode(chunk,{stream:true});
    let match;while((match=/\r?\n\r?\n/.exec(buffer))){packet(buffer.slice(0,match.index));buffer=buffer.slice(match.index+match[0].length);}
  }
  buffer+=decoder.decode();if(buffer.trim())packet(buffer);
  if(!finish){const error=new AppError('制作模型流式响应未完整结束，未执行未完成的工具调用',502);error.code='MODEL_STREAM_INTERRUPTED';throw error;}
  return {choices:[{finish_reason:finish,message:{role:'assistant',content:content||null,...(extra_content?{extra_content}:{}),...(calls.size?{tool_calls:[...calls.entries()].sort((a,b)=>a[0]-b[0]).map(([,v])=>v)}:{})}}],usage};
}
