export function nativePortraitAlpha(workflow={}){
  if(typeof workflow.generationAlpha==='boolean')return workflow.generationAlpha;
  const nodes=Object.values(workflow.graph||{});
  return !!(workflow.requiresAlpha&&!workflow.portraitMatting)||nodes.some(n=>n.class_type==='TextEncodeQwenImage21')&&nodes.some(n=>n.class_type==='VAELoader'&&/qwen.*2[._]1/i.test(n.inputs?.vae_name||''));
}
export function portraitBackgroundPolicy(workflow,prompt=''){
  return nativePortraitAlpha(workflow)?'native-alpha':/\b(?:solid|pure|plain|flat)\s+black\s+(?:background|backdrop)\b|纯黑(?:色)?背景|黑色纯色背景|#000000/i.test(prompt)?'solid-black':'solid-white';
}
const rules={
  'solid-white':'Background for cutout: a uniform solid pure white (#FFFFFF) backdrop fills the entire canvas behind the single character, with flat even lighting, an untextured seamless surface and a clean silhouette for later segmentation.',
  'solid-black':'Background for cutout: a uniform solid pure black (#000000) backdrop fills the entire canvas behind the single character, with flat even lighting, an untextured seamless surface and a clean silhouette for later segmentation.',
  'native-alpha':'Native alpha output: a genuinely transparent background surrounding the single character.'
};
export function portraitBackgroundPrompt(value,policy){
  let prompt=String(value||'');for(const rule of Object.values(rules))prompt=prompt.replaceAll(rule,'');
  if(policy!=='native-alpha'){
    prompt=prompt.replace(/\b(?:(?:on|against|with)\s+(?:a\s+)?)?(?:(?:fully|completely|pure|solid)\s+)?transparent\s+(?:background|backdrop)\b/gi,'')
      .replace(/\b(?:background|backdrop)\s*(?:(?:is|:)\s*)?(?:(?:fully|completely)\s+)?transparent\b/gi,'')
      .replace(/\b(?:transparent\s+PNG|alpha\s+(?:background|channel)|(?:checkerboard|checkered|chequered)\s+(?:background|backdrop)|no\s+background)\b/gi,'')
      .replace(/(?:原生|完全|全)?透明(?:色)?背景|背景(?:全)?透明|透明(?:底图|底色|PNG)|(?:棋盘格|棋盘|格子)(?:背景|底色)|(?:角色之外|人物以外)[^。\n]{0,24}透明像素/gi,'');
  }
  return prompt.trim().replace(/[\s,.;]+$/,'')+'. '+rules[policy];
}
