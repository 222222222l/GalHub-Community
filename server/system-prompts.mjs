import { assert, text } from './util.mjs';
import { PROMPT_FEATURES } from '../web/system-prompts.mjs';

export function validateSystemPrompts(input, previous = {}) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '系统提示词配置无效');
  assert(Object.keys(input).every(key => ['global', 'features'].includes(key)), '未知的系统提示词配置项');
  const result = {global: previous.global || '', features: {...previous.features}};
  if (input.global !== undefined) result.global = text(input.global, '全局系统提示词', 16000, true);
  if (input.features !== undefined) {
    assert(input.features && typeof input.features === 'object' && !Array.isArray(input.features), '功能系统提示词配置无效');
    for (const [feature, prompt] of Object.entries(input.features)) {
      assert(Object.hasOwn(PROMPT_FEATURES, feature), '未知的系统提示词功能');
      result.features[feature] = text(prompt, '功能系统提示词', 16000, true);
    }
  }
  return result;
}

export function composeSystemPrompt(config, system, feature = 'general') {
  const prompts = config.systemPrompts || {};
  return [system, prompts.global && '用户配置的全局系统提示词\n'+prompts.global,
    prompts.features?.[feature] && '用户配置的当前功能系统提示词\n'+prompts.features[feature]]
    .filter(Boolean).join('\n\n');
}
