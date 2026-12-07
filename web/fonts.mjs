import {uiMarkup, uiText} from './ui-text.mjs';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function registerFonts(fonts = []) {
  let node = $('studio-font-faces');
  if (!node) { node = document.createElement('style'); node.id = 'studio-font-faces'; document.head.append(node); }
  // Keep archived faces available to existing shots and saved drafts.
  const css = fonts.filter(f => f.url && /^[a-z0-9_-]+$/.test(f.id)).map(f => '@font-face{font-family:"gal-' + f.id + '";src:url("/fonts/' + f.id + '");font-weight:100 900;font-display:swap}').join('');
  if (node.textContent !== css) node.textContent = css;
}

export function createFontLibrary({ context, api, toast, openModal, onChange }) {
  let sample = '星光落在你的眼底，那是故事开始的地方。 Aa 123', query = '';
  const fonts = () => context().boot?.fonts || [];
  const busy = fn => async event => {
    const button = event.currentTarget; button.disabled = true;
    try { await fn(); } catch (error) { toast(error.message, true); }
    finally { button.disabled = false; }
  };
  async function refresh() {
    context().boot.fonts = (await api('/fonts')).fonts;
    registerFonts(fonts()); onChange();
  }
  function list() {
    const matches = fonts().filter(f => (f.name + ' ' + f.category).toLowerCase().includes(query.toLowerCase()));
    $('font-library-list').innerHTML = matches.map(f => '<article class="font-library-row' + (f.archived ? ' archived' : '') + '"><div class="font-library-info"><strong>' + esc(f.name) + '</strong><small>' + esc(f.category || '未分类') + ' · ' + (f.system ? '系统回退' : f.builtin ? '内置' : '本地导入') + (f.system ? '' : ' · ' + (f.bytes / 1024 / 1024).toFixed(1) + ' MB · ' + (f.embed ? '可嵌入导出' : '仅本机预览')) + (f.archived ? ' · 已停用' : '') + '</small><p class="font-sample" style="font-family:' + (f.system ? 'system-ui' : '&quot;gal-' + esc(f.id) + '&quot;,sans-serif') + '">' + esc(sample) + '</p></div>' + (f.system ? '' : '<div class="font-row-actions"><button data-font-edit="' + esc(f.id) + uiMarkup('">编辑</button><button data-font-archive="') + esc(f.id) + '">' + (f.archived ? '恢复' : '停用') + '</button></div>') + '</article>').join('') || uiMarkup('<p class="form-note">没有匹配的字体。</p>');
    document.querySelectorAll('[data-font-edit]').forEach(b => b.onclick = () => edit(fonts().find(f => f.id === b.dataset.fontEdit)));
    document.querySelectorAll('[data-font-archive]').forEach(b => b.onclick = busy(async () => {
      const f = fonts().find(f => f.id === b.dataset.fontArchive);
      await api('/fonts/' + f.id, { archived: !f.archived }, 'PUT'); await refresh(); list(); toast(f.archived ? uiText('字体已恢复') : uiText('字体已停用；已有镜头仍可使用'));
    }));
  }
  function fields(f = {}) {
    return uiMarkup('<div class="form-grid"><label class="field">名称<input id="font-name" maxlength="100" value="') + esc(f.name || '') + uiMarkup('" placeholder="例如 我的标题字体"></label><label class="field">分类<input id="font-category" maxlength="40" value="') + esc(f.category || '自定义') + uiMarkup('"></label><label class="field span-2">授权备注<input id="font-license" maxlength="500" value="') + esc(f.license || '') + '"' + (f.builtin ? ' readonly' : '') + uiMarkup(' placeholder="来源、作者、授权范围"></label><label class="field span-2">随导出分发的授权文本<textarea id="font-license-text" maxlength="50000" rows="4"') + (f.builtin ? ' readonly' : '') + '>' + esc(f.licenseText || '') + '</textarea></label></div><label class="checkbox-label"><input id="font-embed" type="checkbox"' + (f.embed ? ' checked' : '') + (f.builtin ? ' disabled' : '') + uiMarkup('> 我已确认授权允许嵌入 HTML 导出</label>');
  }
  function values() {
    const result = { name: $('font-name').value.trim(), category: $('font-category').value.trim() || '自定义', license: $('font-license').value, licenseText: $('font-license-text').value, embed: $('font-embed').checked };
    if (!result.name) throw new Error(uiText('请填写字体名称'));
    if (result.embed && !result.licenseText.trim()) throw new Error(uiText('请填写随字体分发的授权文本'));
    return result;
  }
  function edit(font) {
    openModal(uiText('编辑字体 · ') + font.name, uiMarkup('<p class="form-note">名称与分类修改立即保存到本机字体库。镜头按稳定 ID 引用字体，改名和停用不会丢失已有内容。</p>') + fields(font) + uiMarkup('<div class="font-dialog-actions"><button id="font-back">返回字体库</button><button id="font-update" class="primary">保存字体资料</button></div>'));
    $('font-back').onclick = open;
    $('font-update').onclick = busy(async () => { await api('/fonts/' + font.id, values(), 'PUT'); await refresh(); open(); toast(uiText('字体资料已保存')); });
  }
  function open() {
    if (!context().boot?.capabilities?.typography) { toast(uiText('字体库需要新版后台，请重启服务并刷新页面。'), true); return; }
    registerFonts(fonts());
    openModal(uiText('可维护字体库'), uiMarkup('<p class="form-note">内置两款离线中文字体。可按名称／分类查找，编辑资料或停用；停用仅从选字列表隐藏，已有镜头仍可回放。</p><label class="field">试写文字<input id="font-preview-text" maxlength="200" value="') + esc(sample) + uiMarkup('"></label><input id="font-search" type="search" aria-label="搜索字体" placeholder="搜索字体名称或分类" value="') + esc(query) + uiMarkup('"><div id="font-library-list" class="font-library-list"></div><details class="font-import-section"><summary>＋ 导入本地字体</summary><p class="form-note">支持 TTF、OTF、WOFF、WOFF2，单文件最多 24MB。未允许嵌入的字体可在本机使用；导出前需补充授权或替换为内置字体。</p><input id="font-file" type="file" accept=".ttf,.otf,.woff,.woff2" aria-label="选择字体文件">') + fields() + uiMarkup('<button id="font-import" class="primary full">校验并导入字体</button></details><p class="form-note">字体文件与管理资料自动保存到工作区；镜头文字样式仍需点击「保存到当前镜头」。内置字体的授权原文可在「编辑」中查看。</p>'));
    list();
    $('font-search').oninput = e => { query = e.target.value; list(); };
    $('font-preview-text').oninput = e => { sample = e.target.value; document.querySelectorAll('.font-sample').forEach(p => p.textContent = sample); };
    $('font-file').onchange = () => { if (!$('font-name').value) $('font-name').value = $('font-file').files[0]?.name.replace(/\.[^.]+$/, '') || ''; };
    $('font-import').onclick = busy(async () => {
      const file = $('font-file').files[0]; if (!file) throw new Error(uiText('请选择字体文件'));
      if (file.size > 24 * 1024 * 1024) throw new Error(uiText('字体文件不能超过 24MB'));
      const metadata = values(), buffer = await file.arrayBuffer();
      try { await new FontFace('studio-import-validation', buffer).load(); } catch { throw new Error(uiText('浏览器无法解析此字体，请选择有效的 TTF、OTF、WOFF 或 WOFF2 文件')); }
      const bytes = new Uint8Array(buffer); let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      await api('/fonts', { ...metadata, filename: file.name, base64: btoa(binary) }); await refresh(); query = ''; open(); toast(uiText('字体已加入本机字体库'));
    });
  }
  return { open };
}
