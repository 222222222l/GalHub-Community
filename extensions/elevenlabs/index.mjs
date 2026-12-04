const presets = {
  'elevenlabs-speech': { authHeader:'xi-api-key',authScheme:'', name: 'ElevenLabs 配音', modality: 'voice', baseUrl: 'https://api.elevenlabs.io/v1', model: 'eleven_multilingual_v2' },
  'elevenlabs-sfx': { authHeader:'xi-api-key',authScheme:'', name: 'ElevenLabs 音效', modality: 'sfx', baseUrl: 'https://api.elevenlabs.io/v1', model: '' },
  'elevenlabs-music': { authHeader:'xi-api-key',authScheme:'', name: 'ElevenLabs 音乐', modality: 'bgm', baseUrl: 'https://api.elevenlabs.io/v1', model: '' },
};

export function activate({assert, apiUrl}) {
  function build(p, v, {prompt}) {
    let path, body;
    if (p.protocol === 'elevenlabs-speech') {
      assert(p.voice, '请在 API 配置中填写 ElevenLabs Voice ID'); assert(!v.reference, '此配音接口不支持参考音频'); path = '/text-to-speech/' + encodeURIComponent(p.voice); body = { text: v.prompt, model_id: p.model, ...p.params };
    } else if (p.protocol === 'elevenlabs-sfx') {
      path = '/sound-generation'; body = { text: prompt, ...(v.durationSeconds ? { duration_seconds: v.durationSeconds } : {}), ...p.params };
    } else if (p.protocol === 'elevenlabs-music') {
      path = '/music'; body = { prompt: prompt + (v.lyrics ? '\nLyrics:\n' + v.lyrics : ''), force_instrumental: !v.lyrics, ...(v.durationSeconds ? { music_length_ms: Math.round(v.durationSeconds * 1000) } : {}), ...p.params };
    }
    return {url:apiUrl(p,p.requestPath || path),body};
  }
  return {media:Object.fromEntries(Object.entries(presets).map(([id,preset]) => [id,{preset,lyrics:id==='elevenlabs-music',build}]))};
}
