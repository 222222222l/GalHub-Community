import {uiText} from './ui-text.mjs';
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);

export function pluginDetails(plugin) {
  const capabilities = plugin.capabilities ?? [];
  const description = plugin.presentation?.description || plugin.description ||
    capabilities.map(capability => capability.name || capability.id).filter(Boolean).join('、') || '此插件尚未提供功能说明。';
  return '<p class="form-note">' + escape(plugin.thirdParty ? description : uiText(description)) + '</p>';
}
