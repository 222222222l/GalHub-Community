const presets = {
  fal: { authScheme:'Key', name: 'fal.ai 队列（图像 / 视频 / 音频）', baseUrl: 'https://queue.fal.run', model: 'fal-ai/flux/dev' },
};

export function activate({assert, apiUrl, renderTemplate}) {
  function build(p, v, {prompt, vars}) {
    let path, body;
    const input = p.requestTemplate ? renderTemplate(p.requestTemplate, vars) : { prompt, ...p.params };
    if (v.reference) assert(p.requestTemplate, '此模型需用请求模板映射 reference（如 image_url / image）');
    if (v.lyrics) assert(p.requestTemplate && JSON.stringify(p.requestTemplate).includes('{{lyrics}}'), '请在请求模板中映射歌词');
    path = '/' + p.model.split('/').map(encodeURIComponent).join('/'); body = input;
    return {url:apiUrl(p,p.requestPath || path),body};
  }
  function output(p, data) {
    return { value: data.images?.[0]?.url || data.video?.url || data.audio?.url, encoding: 'url' };
  }
  return {media:{'fal':{
    preset:presets['fal'],
    taskIdPath:'request_id',receipt:data=>({statusUrl:data.status_url,resultUrl:data.response_url}),poll:(_p,r)=>r.statusUrl,result:r=>r.resultUrl,templateInputs:true,references:true,lyrics:true,
    build, output
  }}};
}
