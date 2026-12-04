const presets = {
  'runway-video': { name: 'Runway 视频', modality: 'video', baseUrl: 'https://api.dev.runwayml.com/v1', model: 'gen4.5' },
};

export function activate({assert, apiUrl}) {
  function build(p, v, {prompt}) {
    let path, body;
    path = v.reference ? '/image_to_video' : '/text_to_video'; body = { model: p.model, promptText: prompt, ratio: '1280:720', duration: v.durationSeconds || 5, ...(v.reference ? { promptImage: v.reference } : {}), ...p.params };
    return {url:apiUrl(p,p.requestPath || path),body};
  }
  function output(p, data) {
    return { value: data.output?.[0], encoding: 'url' };
  }
  return {media:{'runway-video':{
    preset:presets['runway-video'],
    headers:{'X-Runway-Version':'2024-11-06'},poll:(p,r)=>apiUrl(p,'/tasks/'+encodeURIComponent(r.id)),references:true,
    build, output
  }}};
}
