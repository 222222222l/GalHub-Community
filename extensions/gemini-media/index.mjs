const presets = {
  'gemini-image': { authHeader:'x-goog-api-key',authScheme:'', name: 'Google Gemini 生图', modality: 'image', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-3.1-flash-image' },
};

export function activate({assert, apiUrl}) {
  function build(p, v, {prompt}) {
    let path, body;
    const parts = [{ text: prompt }];
    if (v.reference) { const m = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/s.exec(v.reference); assert(m, 'Gemini 编辑需要上传本地参考图'); parts.push({ inlineData: { mimeType: m[1], data: m[2] } }); }
    path = '/models/' + encodeURIComponent(p.model) + ':generateContent'; body = { contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], ...p.params } };
    return {url:apiUrl(p,p.requestPath || path),body};
  }
  function output(p, data) {
    const part = data.candidates?.[0]?.content?.parts?.find(v => v.inlineData || v.inline_data), inline = part?.inlineData || part?.inline_data; return { value: inline?.data, encoding: 'base64', mime: inline?.mimeType || inline?.mime_type };
  }
  return {media:{'gemini-image':{
    preset:presets['gemini-image'],
    references:true,
    build, output
  }}};
}
