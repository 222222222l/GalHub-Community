import { randomInt } from 'node:crypto';


export const NOVELAI_MODELS = ['nai-diffusion-5-full', 'nai-diffusion-5-full-medium'];
const MEDIUM_UC = 'nsfw, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page';

export function activate({assert, apiUrl, endpoint, request}) {
  function novelaiRequest(profile, input) {
    assert(NOVELAI_MODELS.includes(profile.model), '请选择 NovelAI V5 High 或 Medium 模型');
    assert(!input.reference && !input.references?.length, '当前 NovelAI V5 接口支持文生图，请清除参考图后生成');
    const medium = profile.model.endsWith('-medium');
    const options = profile.params || {};
    const width = input.width ?? options.width ?? 1024;
    const height = input.height ?? options.height ?? 1024;
    assert([width, height].every(value => Number.isInteger(value) && value >= 64 && value <= 4096 && value % 64 === 0), 'NovelAI 图像宽高须为 64 的倍数，范围 64–4096');
    const scale = options.scale ?? 7;
    const steps = medium ? 14 : options.steps ?? 23;
    assert(Number.isFinite(scale) && scale >= 0 && scale <= 10, 'NovelAI Prompt Guidance 应在 0–10 之间');
    assert(Number.isInteger(steps) && steps >= 1 && steps <= 50, 'NovelAI High 步数应为 1–50');
    const seed = input.seed ?? randomInt(0x100000000);
    assert(Number.isSafeInteger(seed) && seed >= 0, 'NovelAI seed 无效');
    const negative = medium ? MEDIUM_UC : input.negative || options.negative_prompt || '';
    const parameters = {
      params_version: 4, width, height, scale, steps,
      sampler: medium ? 'k_euler_ancestral' : options.sampler || 'k_euler_ancestral',
      noise_schedule: options.noise_schedule || 'karras',
      seed: seed % 0x100000000, n_samples: 1, image_format: 'png', stream: 'sse',
      negative_prompt: negative, characterPrompts: [],
      v4_prompt: {caption: {base_caption: input.prompt, char_captions: []}, use_coords: false, use_order: true},
      v4_negative_prompt: {caption: {base_caption: negative, char_captions: []}, legacy_uc: false}
    };
    if (!medium && options.cfg_rescale !== undefined) {
      assert(Number.isFinite(options.cfg_rescale) && options.cfg_rescale >= 0 && options.cfg_rescale <= 1, 'NovelAI Guidance Rescale 应在 0–1 之间');
      parameters.cfg_rescale = options.cfg_rescale;
    }
    return {model: profile.model, action: 'generate', input: input.prompt, parameters};
  }

  function novelaiOutput(data) {
    let encoded;
    if (data.bytes) {
      assert(data.mime === 'text/event-stream', 'NovelAI 返回了非预期格式，请检查流式接口', 502);
      const events = data.bytes.toString('utf8').replace(/\r\n?/g, '\n').split('\n\n');
      for (const event of events) {
        const payload = event.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (!payload || payload === '[DONE]') continue;
        let value;
        try { value = JSON.parse(payload); } catch { assert(false, 'NovelAI 流式数据格式无效', 502); }
        assert(value.event_type !== 'error' && !value.error && !/^event:\s*error$/m.test(event), 'NovelAI 生成失败，请检查账户额度与生成参数', 502);
        if (value.event_type === 'final') encoded = value.image;
      }
    } else {
      assert(!data.error, 'NovelAI 生成失败，请检查账户额度与生成参数', 502);
      encoded = data.images?.[0]?.image;
    }
    assert(typeof encoded === 'string' && encoded.length && /^[A-Za-z0-9+/\s]*={0,2}$/.test(encoded), 'NovelAI 未返回完整图像，远端任务可能已消耗额度，请先检查后重试', 502);
    const bytes = Buffer.from(encoded, 'base64');
    assert(bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')), 'NovelAI 返回图像格式无效', 502);
    return {bytes, mime: 'image/png'};
  }

  function novelaiUsage(data) {
    const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
    const subscription = number(data.trainingStepsLeft?.fixedTrainingStepsLeft);
    const purchased = number(data.trainingStepsLeft?.purchasedTrainingSteps);
    const usage = data.usage;
    return {
      checkedAt: new Date().toISOString(), active: data.active === true,
      anlas: {subscription, purchased, total: subscription === null || purchased === null ? null : subscription + purchased},
      v5: usage && typeof usage === 'object' ? {
        remainingPercent: number(usage.percent), purchasedPercent: number(usage.purchasedPercent),
        overdrawn: usage.isNegative === true, secondsPerPercent: number(usage.timeUntilNextPercent)
      } : null
    };
  }

  return {media: {'novelai-image': {
    rawOutput:true, imageSizeControls:true,
    preset: {usageModule:'/plugin-assets/novelai/quota.mjs',models:{'nai-diffusion-5-full-medium':'Medium · 14 步','nai-diffusion-5-full':'High · 默认 23 步'},modelHint:'Medium 使用固定负面提示词与步数。可通过 params.scale 设置 Prompt Guidance。', name:'NovelAI V5 生图', modality:'image', baseUrl:'https://image.novelai.net', model:'nai-diffusion-5-full-medium'},
    validate(profile, raw) {
      assert(NOVELAI_MODELS.includes(profile.model), '请选择 NovelAI V5 High 或 Medium 模型');
      profile.accountBaseUrl = endpoint(raw.accountBaseUrl || profile.baseUrl);
    },
    build: (profile, input) => ({url:apiUrl(profile, '/ai/generate-image-stream'), body:novelaiRequest(profile,input)}),
    output: (_profile, data) => novelaiOutput(data),
    async usage(profile, signal) {
      const account = {...profile,baseUrl:profile.accountBaseUrl || profile.baseUrl};
      return novelaiUsage(await request(account,apiUrl(account,'/user/subscription'),{signal}));
    }
  }}, novelaiUsage, novelaiOutput};
}
