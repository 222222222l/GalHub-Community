import { spawn } from 'node:child_process';
import { readFile, access, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { assert, AppError, endpoint, fetchJson, jsonHeaders, redact, connectionKey, hash } from './util.mjs';
export { validateMediaSettings, publicMediaSettings, mediaWorkflows, mediaProfile, profileSnapshot, generateMedia, mediaUsage } from './media-providers.mjs';
export {runStudioPi} from './pi-studio.mjs';
import {composeSystemPrompt} from './system-prompts.mjs';
import { validatePrivateHeaders, jsonObject, apiUrl } from './media-providers.mjs';
import {readStudioStream} from './studio-stream.mjs';
import {sdkPath} from './pi-studio.mjs';
import {piEnvironment,piNodeArguments} from './pi-environment.mjs';
import {fileURLToPath} from 'node:url';
export function validateLlmOptions(input, previous = {}) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '语言模型高级配置必须是对象');
  const path = input.path || ''; assert(typeof path === 'string' && path.length <= 1000 && (!path || (path.startsWith('/') && !path.startsWith('//') && !/[?#\\]/.test(path))), '语言模型路径无效');
  return { path, params:jsonObject(input.params || {}, '语言模型额外参数'), headers:input.clearHeaders ? {} : input.headers === undefined ? previous.headers || {} : validatePrivateHeaders(input.headers) };
}
export function publicLlmOptions(input = {}) { return { path:input.path || '', params:input.params || {}, hasHeaders:!!Object.keys(input.headers || {}).length }; }
export const PROVIDERS = ['pi', 'openai-chat', 'openai-responses', 'anthropic', 'gemini', 'demo'];
const piCatalogCache=new Map();
export async function discoverPi(configuredCli='') {
  const roots = [process.env.APPDATA && join(process.env.APPDATA, 'npm/node_modules'), join(dirname(process.execPath), '../lib/node_modules'), '/usr/local/lib/node_modules', '/usr/lib/node_modules'].filter(Boolean);
  let cli = configuredCli;
  for (const root of roots) for (const pkg of ['@earendil-works/pi-coding-agent', '@mariozechner/pi-coding-agent']) {
    try { if(cli)break;const base = join(root, pkg); const p = JSON.parse(await readFile(join(base, 'package.json'), 'utf8')); const candidate = join(base, typeof p.bin === 'string' ? p.bin : p.bin.pi); await access(candidate); cli = candidate; break; } catch {}
  }
  let models = [];
  const agentDir=process.env.PI_CODING_AGENT_DIR||join(homedir(),'.pi/agent');let providers=[],sourceHash='',defaults={};
  try{const local=JSON.parse(await readFile(join(agentDir,'settings.json'),'utf8'));for(const key of ['defaultProvider','defaultModel'])if(typeof local[key]==='string')defaults[key]=local[key];}catch{}
  try { const source=await readFile(join(agentDir,'models.json'),'utf8');sourceHash=hash(source);const data = JSON.parse(source);providers=Object.keys(data.providers||{}); models = Object.entries(data.providers || {}).flatMap(([provider, p]) => (p.models || []).map(m => ({ provider, model: m.id, name: m.name || m.id }))); } catch {}
  let authStamp='';try{authStamp=(await stat(join(agentDir,'auth.json'))).mtimeMs;}catch{}
  const cacheKey=cli+'|'+agentDir+'|'+sourceHash+'|'+authStamp+'|'+JSON.stringify(defaults),cached=piCatalogCache.get(cacheKey);if(cached&&Date.now()-cached.at<15000)return cached.result;
  let warning,localDefault;
  if(cli)try{
    const sdk=await sdkPath(cli),env=await piEnvironment();
    const result=await new Promise(resolve=>{
      const child=spawn(process.execPath,[...piNodeArguments(),fileURLToPath(new URL('./pi-catalog-runner.mjs',import.meta.url))],{env,windowsHide:true,shell:false,stdio:['ignore','ignore','ignore','ipc']});let settled=false;
      const finish=result=>{if(settled)return;settled=true;clearTimeout(timer);child.kill();resolve(result);};
      const timer=setTimeout(()=>finish({models:[],warning:'pi 模型发现超时，当前仅显示本地自定义模型'}),10000);
      child.on('message',finish);child.on('error',()=>finish({models:[]}));child.on('exit',()=>finish({models:[]}));child.send({sdk,agentDir,providers,defaults});
    });
    models=[...new Map([...models,...result.models].map(m=>[m.provider+'/'+m.model,m])).values()];warning=result.warning;localDefault=result.localDefault;
  }catch{warning='pi SDK 不可用，当前仅显示本地自定义模型';}
  const result={cli,models,...(localDefault?{localDefault}:{}),...(warning?{warning}:{})};piCatalogCache.set(cacheKey,{at:Date.now(),result});return result;
}
export async function resolvePiConfig(config,{discover=discoverPi}={}){
  if(config.provider!=='pi'||config.piMode!=='inherit')return {...config};
  const pi=await discover(config.piCli),model=pi.localDefault;
  assert(pi.cli&&model?.provider&&model?.model,'本地 pi 未找到可用默认模型，请在工坊指定一个 pi 模型或在本地 pi 中设置默认模型');
  return {...config,piMode:'model',piCli:pi.cli,piProvider:model.provider,piModel:model.model};
}
export function buildRequest(config, system, prompt, options = {}) {
  const request = buildStandardRequest(config, system, prompt, options), extra = config.llmOptions || {};
  const headers = new Headers(request.headers); for (const [key,value] of Object.entries(extra.headers || {})) headers.set(key,value);
  return {...request, url:extra.path ? apiUrl(config,extra.path) : request.url, headers:Object.fromEntries(headers), body:{...extra.params,...request.body}};
}
function buildStandardRequest(config, system, prompt, options = {}) {
  const base = endpoint(config.baseUrl); const key = connectionKey(config, 'GAL_STUDIO_API_KEY');
  const model = config.model; assert(model, '请先填写模型 ID');
  const common = { model, max_tokens: config.maxTokens || 4096 };
  if(config.provider==='openai-chat'&&options.jsonSchema){
    common.response_format={type:'json_schema',json_schema:{name:'gal_worldbook_v1',strict:true,schema:options.jsonSchema}};
    common.temperature=0.3;
  }
  if (config.provider === 'openai-chat') return { url: base + '/chat/completions', headers: { ...jsonHeaders, ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: { ...common, messages: [{ role: 'system', content: system }, { role: 'user', content: options.images?.length ? [{type:'text',text:prompt},...options.images.map(image=>({type:'image_url',image_url:{url:`data:${image.mimeType};base64,${image.data}`}}))] : prompt }] } };
  if (config.provider === 'openai-responses') return { url: base + '/responses', headers: { ...jsonHeaders, ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: { model, max_output_tokens: common.max_tokens, instructions: system, input: options.images?.length?[{role:'user',content:[{type:'input_text',text:prompt},...options.images.map(image=>({type:'input_image',image_url:`data:${image.mimeType};base64,${image.data}`}))]}]:prompt, store: false } };
  if (config.provider === 'anthropic') return { url: base + '/messages', headers: { ...jsonHeaders, 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: { ...common, system, messages: [{ role: 'user', content: options.images?.length?[{type:'text',text:prompt},...options.images.map(image=>({type:'image',source:{type:'base64',media_type:image.mimeType,data:image.data}}))]:prompt }] } };
  if (config.provider === 'gemini') return { url: base + '/models/' + encodeURIComponent(model) + ':generateContent', headers: { ...jsonHeaders, 'x-goog-api-key': key }, body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt },...(options.images||[]).map(inlineData=>({inlineData}))] }], generationConfig: { maxOutputTokens: common.max_tokens, ...(options.jsonSchema?{responseMimeType:'application/json',responseJsonSchema:options.jsonSchema}:{}) } } };
  throw new AppError('未知的模型协议');
}
export function extractResponse(provider, response) {
  let output = '', usage = {}, reason;
  if (provider === 'openai-chat') { output = response.choices?.[0]?.message?.content; usage = response.usage; reason = response.choices?.[0]?.finish_reason; }
  if (provider === 'openai-responses') { output = response.output_text || response.output?.flatMap(i => i.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('\n'); usage = response.usage; reason = response.status; }
  if (provider === 'anthropic') { output = response.content?.filter(c => c.type === 'text').map(c => c.text).join('\n'); usage = response.usage; reason = response.stop_reason; }
  if (provider === 'gemini') { output = response.candidates?.[0]?.content?.parts?.filter(c => c.text && !c.thought).map(c => c.text).join('\n'); usage = response.usageMetadata; reason = response.candidates?.[0]?.finishReason; }
  if (['length', 'max_tokens', 'MAX_TOKENS'].includes(reason) || (reason === 'incomplete' && response.incomplete_details?.reason === 'max_output_tokens')) {
    const error = new AppError('模型输出被截断，请提高输出 token 上限', 502);
    error.code = 'MODEL_OUTPUT_TRUNCATED';
    error.usage = usage || {};
    error.finishReason = reason;
    throw error;
  }
  assert(reason !== 'incomplete', '模型未完成输出：' + (response.incomplete_details?.reason || '原因未知'), 502);
  assert(typeof output === 'string' && output.trim(), '模型没有返回可用文本（可能被拒绝或过滤）', 502);
  return { text: output.trim(), usage: usage || {} };
}
export async function runPi(config, system, prompt, { cwd, signal, tools = false } = {}) {
  config=await resolvePiConfig(config);
  const cli = config.piCli || (await discoverPi()).cli; assert(cli, '未找到 pi，请在设置中填写 pi 的 CLI .js 路径');
  const args = [cli, '--mode', 'json', '--print', '--no-session', '--no-extensions', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-context-files', '--approve', '--thinking', 'off', '--system-prompt', system];
  if (tools) args.push('--tools', 'read,grep,find,ls,powershell,bash,edit,write'); else args.push('--no-tools');
  if (config.piProvider) args.push('--provider', config.piProvider);
  if (config.piModel) args.push('--model', config.piModel);
  const env=await piEnvironment();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...piNodeArguments(),...args], { cwd, env, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let buffer = '', stderr = '', assistant, size = 0, settled = false;
    const done = (error, value) => { if (settled) return; settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); if (child.exitCode === null) child.kill(); error ? reject(error) : resolve(value); };
    const abort = () => done(new AppError('pi 调用已取消', 499));
    const timer = setTimeout(() => done(new AppError('pi 响应超时，请检查模型服务', 504)), config.timeoutMs || 180000);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) { abort(); return; }
    const parse = line => { try { const event = JSON.parse(line); if (event.type === 'message_end' && event.message?.role === 'assistant') assistant = event.message; if (event.type === 'agent_end') { const last = event.messages?.filter(m => m.role === 'assistant').at(-1); if (last) assistant = last; } } catch {} };
    child.stdout.setEncoding('utf8'); child.stdout.on('data', chunk => { size += chunk.length; if (size > 8_000_000) { done(new AppError('pi 输出超过限制', 502)); return; } buffer += chunk; let index; while ((index = buffer.indexOf('\n')) >= 0) { parse(buffer.slice(0, index).replace(/\r$/, '')); buffer = buffer.slice(index + 1); } });
    child.stderr.setEncoding('utf8'); child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000); });
    child.on('error', error => done(new AppError('无法启动 pi: ' + redact(error.message), 502)));
    child.stdin.on('error', () => {});
    child.on('close', code => {
      if (buffer.trim()) parse(buffer);
      if (assistant?.stopReason === 'length') { const error = new AppError('pi 模型输出被截断', 502); error.code = 'MODEL_OUTPUT_TRUNCATED'; error.usage = assistant.usage || {}; error.finishReason = 'length'; done(error); return; }
      if (code !== 0 || !assistant || ['error', 'aborted'].includes(assistant.stopReason)) { done(new AppError('pi 未完成生成: ' + redact(assistant?.errorMessage || stderr || ('exit ' + code)), 502)); return; }
      const output = assistant.content?.filter(c => c.type === 'text').map(c => c.text).join('\n');
      if (!output?.trim()) { done(new AppError('pi 未返回文本', 502)); return; }
      done(null, { text: output.trim(), usage: assistant.usage || {}, model: assistant.model || config.piModel, provider: assistant.provider || config.piProvider });
    });
    child.stdin.end(prompt);
  });
}
export async function generate(config, system, prompt, options = {}) {
  system = composeSystemPrompt(config, system, options.feature || 'general');
  assert(PROVIDERS.includes(config.provider), '未知模型提供方');
  if (config.provider === 'pi') return runPi(config, system, prompt, options);
  assert(config.provider !== 'demo', '离线演示不提供真实 LLM 润色');
  const request = buildRequest(config, system, prompt, options);
  // Structured one-shot generation must not inherit the studio assistant's SSE
  // preference; its parser consumes one complete JSON response.
  if(config.provider==='openai-chat')request.body.stream=false;
  let data;
  for(let attempt=0;attempt<3;attempt++){
    try { data = await fetchJson(request.url, { method: 'POST', headers: request.headers, body: JSON.stringify(request.body), signal: options.signal, redirect:'error' }, config.timeoutMs || 180000);break; }
    catch (error) {
      const status=error.upstreamStatus||error.status||502;
      if([400,403].includes(status)&&/User location is not supported for the API use\./i.test(error.message))throw new AppError('模型服务不支持当前网络出口地区；请切换受支持的代理出口后重试，已保存剧情不受影响',502);
      if([429,503].includes(status)&&attempt<2&&!options.signal?.aborted){await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));continue;}
      throw new AppError((status===503?'语言模型当前繁忙，请稍后重试':status===429?'语言模型额度或请求频率受限':'语言模型请求失败，请检查服务地址、认证和模型')+'（HTTP '+status+'）',error.status||502);
    }
  }
  return { ...extractResponse(config.provider, data), model: config.model, provider: config.provider };
}

// Structured assistant requests share the configured URL, credentials and options.
// No provider-error body or credential is returned to the assistant transcript.
async function regionDenied(response){
  if(response.status!==400&&response.status!==403){await response.body?.cancel();return false;}
  const reader=response.body?.getReader();if(!reader)return false;let bytes=0,chunks=[];
  try{while(bytes<8192){const {value,done}=await reader.read();if(done)break;chunks.push(value.subarray(0,8192-bytes));bytes+=value.length;}}finally{await reader.cancel().catch(()=>{});}
  return /User location is not supported for the API use\./i.test(Buffer.concat(chunks).toString('utf8'));
}
export async function studioCompletion(config,messages,tools,signal,onText){
  assert(config.provider==='openai-chat','制作助手 HTTP 工具调用目前仅支持 OpenAI Chat 协议');
  const request=buildRequest(config,'','');
  const stream=config.llmOptions?.params?.stream??(new URL(request.url).hostname==='generativelanguage.googleapis.com');
  request.body={...request.body,messages,tools:tools.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}})),tool_choice:'auto',parallel_tool_calls:false,stream:stream===true};
  try{
    const timeout=config.agent?.unlimited?0:config.timeoutMs||180000,options={method:'POST',headers:request.headers,body:JSON.stringify(request.body),signal,redirect:'error'};
    if(!stream)return await fetchJson(request.url,options,timeout);
    const response=await fetch(request.url,{...options,signal:timeout?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):signal});
    if(!response.ok){const error=new AppError('模型请求失败',502);error.regionDenied=await regionDenied(response);error.upstreamStatus=response.status;error.retryAfter=response.headers.get('retry-after');throw error;}
    try{return await readStudioStream(response,onText);}catch(error){if(error.status)error.providerProtocol=true;throw error;}
  }
  catch(error){
    signal?.throwIfAborted();const status=error.upstreamStatus||error.status||502;
    const unavailable=error.regionDenied||[400,403].includes(status)&&/User location is not supported for the API use\./i.test(error.message);
    const safe=new AppError(unavailable?'模型服务不支持当前网络出口地区，请检查 Google API 代理出口（HTTP '+status+'）':error.providerProtocol?error.message:'制作模型请求失败，请检查连接、额度和工具调用支持（HTTP '+status+'）',502);
    safe.upstreamStatus=error.upstreamStatus;safe.retryAfter=error.retryAfter;safe.reason=error.code==='MODEL_STREAM_INTERRUPTED'?'incomplete-stream':error.upstreamStatus?'http':error.providerProtocol?'protocol':'network';
    safe.retryable=error.providerProtocol?error.code==='MODEL_STREAM_INTERRUPTED':[429,500,502,503,504].includes(status);
    if(unavailable){safe.reason='region-unavailable';safe.retryable=false;}
    throw safe;
  }
}
