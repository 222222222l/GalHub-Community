import {readFileSync} from 'node:fs';
const source={package:'comfyui-workflow-templates-json',version:'0.1.132',templateSha256:'8abdc39eff08babc9c731ecd05511355030d58a9ec1e90c5f266f8ee858e2eba',file:'video_minimax_h3_i2v.json',url:'https://pypi.org/project/comfyui-workflow-templates-json/0.1.132/',templateUrl:'https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_minimax_h3_i2v.json'};

// Flattened from the installed ComfyUI video_minimax_h3_i2v template.
// Keep the ordinary sampler and the optional four-step LoRA as separate presets.
function workflow(turbo=false){
  const graph=JSON.parse(readFileSync(new URL('../resources/minimax-h3-i2v'+(turbo?'-turbo4':'')+'.api.json',import.meta.url),'utf8'));
  const model=(node,input,label)=>({node,input,label,type:'model'});
  const controls=[model('1','unet_name','MiniMax H3 视频模型'),model('2','clip_name','MiniMax H3 文本编码器'),model('3','vae_name','视频 VAE'),model('12','vae_name','音频 VAE'),...['width','height'].map(input=>({node:'5',input,label:'视频'+(input==='width'?'宽度':'高度'),type:'number',min:256,max:1280,step:32}))];
  controls.push({node:'9',input:'steps',label:'视频采样步数',type:'number',min:1,max:40,step:1});
  if(turbo)controls.push(model('16','lora_name','四步加速 LoRA'));
  return {id:'builtin-minimax-h3-i2v'+(turbo?'-turbo4':''),name:'MiniMax H3 · 本地图生视频'+(turbo?'（四步试验）':'（20步）'),kind:'video',supportedKinds:['video'],builtin:true,templateVersion:2,graph,bindings:[{node:'5',input:'prompt',source:'prompt'},{node:'4',input:'image',source:'reference'},{node:'6',input:'noise_seed',source:'seed'}],controls,videoDuration:{node:'5',input:'length',fps:24,frameStep:17,frameOffset:5,min:1,max:10},source,note:'使用本地 MiniMax H3 节点和模型，不调用云端 Hailuo API。必须指定参考图；默认512×288、24fps、124帧。durationSeconds按17k+5帧网格取整，实际时长以视频为准。输出MP4到素材库，原生舞台暂不播放视频。'+(turbo?'使用另装的LightX2V四步LoRA；效果须实际验收。':'使用原模板res_multistep/simple/20步，不套用图片模型采样参数。')};
}
export const MINIMAX_VIDEO_WORKFLOWS=[workflow(),workflow(true)];
