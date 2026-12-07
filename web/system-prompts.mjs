import {uiMarkup, uiText} from './ui-text.mjs';
export const PROMPT_FEATURES = {
  general: '常规文字与连接测试',
  story: '剧情续写',
  immersive: '沉浸剧情导演',
  assistant: '制作助手',
  worldbook: '世界书生成',
  mediaPrompt: '素材提示词润色与构图编译',
  translation: '对白与音色描述翻译',
  scriptImport: '剧本导入分析',
  imageLayout: '图像构图识别',
  textEditing: '剧情文本润色'
};

export function openSystemPrompts({settings, api, openModal, onSaved}) {
  const escape = value => String(value || '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const prompts = settings.systemPrompts || {};
  const field = (key, title, value) => '<label class="field">'+title+'<textarea data-system-prompt="'+key+'" maxlength="16000" rows="5">'+escape(value)+'</textarea></label>';
  openModal(uiText('LLM 系统提示词'), uiMarkup('<section id="system-prompts-panel"><p class="form-note">每次请求依次加入全局提示词和当前功能提示词。功能项留空时使用全局提示词。引擎同时提供该功能所需的输出格式与工具协议。保存后从下一次请求生效。</p>')+
    field('global', '全局系统提示词', prompts.global)+Object.entries(PROMPT_FEATURES).map(([key, title]) =>
      '<details><summary>'+title+'</summary>'+field(key, title+'系统提示词', prompts.features?.[key])+'</details>').join('')+
    uiMarkup('<div class="form-actions"><button id="system-prompts-save" class="primary">保存系统提示词</button></div><p role="status" aria-live="polite"></p></section>'));
  const root = document.getElementById('system-prompts-panel'), button = root.querySelector('button');
  button.onclick = async () => {
    button.disabled = true;
    const status = root.querySelector('[role=status]');
    try {
      const value = key => root.querySelector('[data-system-prompt="'+key+'"]').value;
      const saved = await api('/settings', {systemPrompts: {global: value('global'), features:
        Object.fromEntries(Object.keys(PROMPT_FEATURES).map(key => [key, value(key)]))}}, 'PUT');
      await onSaved(saved);
      status.textContent = uiText('已保存，下一次请求生效');
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
}
