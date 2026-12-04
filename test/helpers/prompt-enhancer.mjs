import {activate} from '../../extensions/prompt-enhancer/index.mjs';
export const {enhanceMediaPrompt,officialTemplateInput,normalizeRatioFollow,normalizeWhRatio,quotedRenderText} =
  await activate({promptServices:()=>import('../../server/prompt-services.mjs')});
