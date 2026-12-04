import {validateImageLayout,geminiBoxesToRegions,layoutSpatialPrompt,LAYOUT_PROMPT_LIMIT} from '../web/image-layout.mjs';
import {generate} from './providers.mjs';
import {resolveEnhancer} from './prompt-enhancer.mjs';
import {QWEN_EDIT,QWEN_T2I} from './prompt-templates.mjs';
import {assert} from './util.mjs';
export async function compileImageLayout(settings,input,{generateFn=generate,enhanceMediaPrompt}={}){
 const layout=validateImageLayout(input.layout),count=input.referenceCount??0;
 assert(Number.isInteger(count)&&count>=0&&count<=100,'参考图数量无效');
 for(const r of layout.regions)assert(!r.referenceIndex||r.referenceIndex<=count,'区域参考图编号超出范围');
 assert(layout.regions.length,'请先创建布局区域');
 const constraints=layoutSpatialPrompt(layout,count);
 assert(enhanceMediaPrompt,'请先安装素材提示词润色插件',409);
 const result=await enhanceMediaPrompt(resolveEnhancer(settings),{kind:'background',prompt:layout.prompt+'\n'+constraints,negative:'',lyrics:'',referenceCount:count,template:count?QWEN_EDIT:QWEN_T2I,layout,style:input.style||'',constraints:['The user explicitly requests the subjects inside the layout regions.',constraints],acceptsNegative:false},{generateFn});
 const gcd=(a,b)=>b?gcd(b,a%b):a,divisor=gcd(layout.width,layout.height);
 assert(result.prompt.length<=LAYOUT_PROMPT_LIMIT,'布局提示词过长，请精简区域描述');
 return {...result,rewritten_prompt:result.prompt,wh_ratio:(layout.width/divisor)+':'+(layout.height/divisor),layout};
}
export async function detectImageLayout(settings,input,{generateFn=generate}={}){
 assert(['gemini','openai-chat'].includes(settings.provider),'识别图片区域需要支持图像输入的 Gemini 或 OpenAI 兼容模型');
 assert(input.mime==='image/png'||input.mime==='image/jpeg'||input.mime==='image/webp','识别仅支持 PNG/JPEG/WebP');
 assert(typeof input.base64==='string'&&input.base64.length<12*1024*1024&&/^[A-Za-z0-9+/]+={0,2}$/.test(input.base64),'图片编码无效或超过限制');
 const result=await generateFn({...settings,maxTokens:4096},'Detect the visible people and major composition regions in the supplied image. Return JSON only: {"regions":[{"label":"short Chinese name","description":"visible appearance and pose in Chinese","box_2d":[ymin,xmin,ymax,xmax]}]}. All coordinates are integers normalized to 0..1000. Include at most 20 regions, exclude interface controls and do not infer identities.', 'Identify regions in this image.',{feature:'imageLayout',images:[{mimeType:input.mime,data:input.base64}]});
 let data;try{data=JSON.parse(result.text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,''));}catch{throw Error('模型未返回合法区域 JSON');}
 const regions=geminiBoxesToRegions(data.regions);
 validateImageLayout({...validateImageLayout(input.layout),regions});
 return {regions,model:result.model,provider:result.provider};
}
