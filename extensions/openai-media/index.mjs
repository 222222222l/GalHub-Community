const presets = {
  'openai-image': { name: 'OpenAI / 兼容生图', modality: 'image', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-2' },
  'openai-speech': { name: 'OpenAI / 兼容语音', modality: 'voice', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini-tts', voice: 'alloy' },
};

export function activate({assert,apiUrl,MIME}) {
  function build(p,v,{prompt}) {
    let path,body;
    if (p.protocol === 'openai-image') {
      path = v.reference ? '/images/edits' : '/images/generations'; body = { model: p.model, prompt, n: 1, ...(v.width && v.height ? { size: v.width + 'x' + v.height } : {}), ...p.params };
      if (v.reference) {
        assert(v.reference.startsWith('data:image/'), 'OpenAI 编辑需要上传本地参考图');
        const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/s.exec(v.reference); assert(match, '参考图编码无效');
        const form = new FormData(); for (const [k, value] of Object.entries(body)) form.append(k, String(value)); form.append('image', new Blob([Buffer.from(match[2], 'base64')], { type: match[1] }), 'reference.' + (match[1].split('/')[1])); body = form;
      }
    } else if (p.protocol === 'openai-speech') {
      assert(!v.reference, '此语音接口不支持参考音频'); path = '/audio/speech'; body = { model: p.model, voice: p.voice || 'alloy', input: v.prompt, ...(v.caption ? { instructions: v.caption } : {}), response_format: 'mp3', ...p.params };
    }
    return {url:apiUrl(p,p.requestPath||path),body};
  }
  function output(p,data) {
    return { value: data.data?.[0]?.b64_json || data.data?.[0]?.url, encoding: data.data?.[0]?.b64_json ? 'base64' : 'url', mime: p.params.output_format ? MIME['.' + p.params.output_format] : p.mime };
  }
  return {media:{'openai-image':{preset:presets['openai-image'],references:true,build,output},'openai-speech':{preset:presets['openai-speech'],build}}};
}
