import {hash} from './util.mjs';
export const ENHANCER_VERSION = 'media-qwen-3';
// Resolve private credentials at execution time; never copy them into jobs.
export function resolveEnhancer(settings){
  return !settings.provider || settings.promptEnhancer?.connection==='legacy-pi' ? {...settings.promptEnhancer,piCli:settings.piCli,systemPrompts:settings.systemPrompts} : settings;
}
export function enhancerIdentity(settings){
 const c=resolveEnhancer(settings);return {provider:c.provider,model:c.model||'',piProvider:c.piProvider||'',piModel:c.piModel||'',systemPromptHash:hash({global:c.systemPrompts?.global||'',feature:c.systemPrompts?.features?.mediaPrompt||''})};
}
