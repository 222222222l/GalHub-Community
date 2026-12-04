import { readFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError, assert } from './util.mjs';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Qwen Image 2.1 ships two official prompt-polishing system prompts. They stay
// byte-for-byte editable in prompt/ so the model-facing wording can be tuned
// without touching code; project-specific rules live in the addendum files.
export const QWEN_T2I = 'qwen-image21-t2i';
export const QWEN_EDIT = 'qwen-image21-edit';
const FILES = {
  [QWEN_T2I]: 'system_prompt_t2i.txt',
  [QWEN_EDIT]: 'system_prompt_edit.txt',
  runtime: 'galgame-runtime.md',
  runtimeNoNegative: 'galgame-runtime-no-negative.md',
};
export const TEMPLATE_NAMES = Object.keys(FILES);
export const isQwenImageTemplate = name => name === QWEN_T2I || name === QWEN_EDIT;
export const promptTemplateDir = () => process.env.GAL_STUDIO_PROMPT_DIR ? resolve(process.env.GAL_STUDIO_PROMPT_DIR) : join(appRoot, 'prompt');

// Small mtime cache: editing a template file takes effect on the next job
// without restarting the studio, while a normal job still reads it once.
const cache = new Map();
export async function loadPromptTemplate(name) {
  const file = FILES[name]; assert(file, '未知的提示词模板：' + name, 500);
  const path = join(promptTemplateDir(), file);
  let mtime = 0;
  try { mtime = (await stat(path)).mtimeMs; } catch { throw new AppError('缺少提示词润色模板 prompt/' + file + '，请检查工作区是否完整', 500); }
  const cached = cache.get(path);
  if (cached && cached.mtime === mtime) return cached.text;
  const loaded = (await readFile(path, 'utf8')).trim();
  assert(loaded.length >= 200, '提示词润色模板内容异常简短：prompt/' + file, 500);
  cache.set(path, { mtime, text: loaded });
  return loaded;
}

// The official file stays the system prompt word for word, including its final
// "the user's instruction is:" lead-in. Everything this runtime adds therefore
// travels in the user turn, ahead of the data payload.
export async function qwenRuntimeRules({ acceptsNegative = true } = {}) {
  const parts = [await loadPromptTemplate('runtime')];
  if (!acceptsNegative) parts.push(await loadPromptTemplate('runtimeNoNegative'));
  return parts.join('\n\n');
}
