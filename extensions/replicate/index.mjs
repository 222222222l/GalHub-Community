const presets = {
  replicate: { name: 'Replicate（图像 / 视频 / 音频）', baseUrl: 'https://api.replicate.com/v1', model: 'black-forest-labs/flux-schnell' },
};

export function activate({assert, apiUrl, renderTemplate}) {
  function build(p, v, {prompt, vars}) {
    let path, body;
    const input = p.requestTemplate ? renderTemplate(p.requestTemplate, vars) : { prompt, ...p.params };
    if (v.reference) assert(p.requestTemplate, '此模型需用请求模板映射 reference（如 image_url / image）');
    if (v.lyrics) assert(p.requestTemplate && JSON.stringify(p.requestTemplate).includes('{{lyrics}}'), '请在请求模板中映射歌词');
    if (p.model.includes(':')) { const [model, version] = p.model.split(':'); assert(model && version, 'Replicate 版本格式应为 owner/model:version'); path = '/predictions'; body = { version, input }; }
    else { assert(/^[\w.-]+\/[\w.-]+$/.test(p.model), 'Replicate 模型格式应为 owner/model'); path = '/models/' + p.model + '/predictions'; body = { input }; }
    return {url:apiUrl(p,p.requestPath || path),body};
  }
  function output(p, data) {
    return { value: Array.isArray(data.output) ? data.output[0] : data.output, encoding: 'url' };
  }
  return {media:{'replicate':{
    preset:presets['replicate'],
    poll:(p,r)=>apiUrl(p,'/predictions/'+encodeURIComponent(r.id)),templateInputs:true,references:true,lyrics:true,
    build, output
  }}};
}
