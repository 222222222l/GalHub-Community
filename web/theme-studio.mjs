import {uiMarkup, uiText} from './ui-text.mjs';
// Theme studio: browse, install, create and share editor skins (.galtheme.json).
import { BUILTIN_SKINS, COLOR_KEYS, COLOR_LABELS, FONT_STACKS, MAX_BACKDROP_CHARS, normalizeSkin, exportSkin, applySkin, readSkinState, writeSkinState, allSkins, findSkin, activate, toggleScheme, installSkin, removeSkin } from './skins.mjs';

export function createThemeStudio({ openModal, closeModal, toast, esc, storage = localStorage, root = document.documentElement, onChange = () => {} }) {
  let state = readSkinState(storage), previewing = null;
  const current = () => findSkin(state, state.activeId);
  const commit = next => { state = next; if (!writeSkinState(storage, state)) toast(uiText('浏览器无法保存主题偏好，本次会话结束后会恢复默认主题'), true); apply(); };
  const apply = () => { applySkin(root, current(), storage); onChange(current()); };
  apply();

  const preview = s => '<div class="skin-preview" style="background:' + (s.backdrop ? 'linear-gradient(' + s.colors.bg + 'aa,' + s.colors.bg + 'cc),url(&quot;' + s.backdrop.image + '&quot;) center/cover' : 'linear-gradient(150deg,' + s.colors.bg + ',' + s.colors.bg2 + ')') + '"><i class="sp-rail" style="background:' + s.colors.panel + ';border:1px solid ' + s.colors.line + '"></i><span class="sp-bar"><i style="background:' + s.colors.card + '"></i><i style="background:' + s.colors.accent + '"></i></span><i class="sp-stage" style="background:linear-gradient(160deg,' + s.colors.card + ',' + s.colors.panel + ');border:1px solid ' + s.colors.line + '"><b style="background:' + s.colors.panel + ';border:1px solid ' + s.colors.accent + '"></b></i></div>';
  const card = s => '<article class="skin-card' + (s.id === state.activeId ? ' active' : '') + '">' + preview(s) + '<div class="skin-body"><strong>' + esc(s.name) + (s.id === state.activeId ? uiMarkup('<span class="badge">使用中</span>') : '') + '</strong><small>' + (s.scheme === 'dark' ? '暗色' : '亮色') + ' · ' + esc(s.builtin ? '内置' : (s.author || '自定义')) + '</small><div class="skin-swatches">' + ['bg', 'panel', 'accent', 'accent2', 'text'].map(k => '<span style="background:' + s.colors[k] + '" title="' + COLOR_LABELS[k] + '"></span>').join('') + '</div><div class="skin-actions">' + (s.id === state.activeId ? '' : '<button class="primary" data-skin-use="' + s.id + uiMarkup('">使用</button>')) + '<button data-skin-copy="' + s.id + '">' + (s.builtin ? '以此为基础制作' : '编辑') + '</button><button data-skin-export="' + s.id + uiMarkup('" title="导出为 .galtheme.json 分享">导出</button>') + (s.builtin ? '' : '<button data-skin-remove="' + s.id + uiMarkup('" title="卸载此主题">卸载</button>')) + '</div></div></article>';

  function open() {
    previewing = null;
    openModal(uiText('主题工坊'), uiMarkup('<div class="theme-studio-toolbar"><button class="primary" id="skin-new">＋ 新建主题</button><button id="skin-import">⇪ 安装主题文件</button><span class="form-note">主题只改变编辑器外观，不影响游戏画面与导出的 HTML。主题保存在当前浏览器。</span></div><h3 class="form-heading">内置主题</h3><div class="skin-grid">') + BUILTIN_SKINS.map(card).join('') + uiMarkup('</div><h3 class="form-heading">我的主题 <small class="subtle">') + state.custom.length + '</small></h3>' + (state.custom.length ? '<div class="skin-grid">' + state.custom.map(card).join('') + '</div>' : uiMarkup('<p class="form-note">还没有自定义主题。从内置主题出发制作，或安装别人分享的 .galtheme.json 文件。</p>')));
    const content = document.getElementById('modal-content');
    content.onclick = event => {
      const b = event.target.closest('button'); if (!b) return;
      try {
        if (b.id === 'skin-new') edit(structuredClone({ ...current(), builtin: false, id: uniqueId('my-theme'), name: '我的主题', author: '' }), true);
        else if (b.id === 'skin-import') importFile();
        else if (b.dataset.skinUse) { commit(activate(state, b.dataset.skinUse)); open(); toast(uiText('已切换为「') + current().name + '」'); }
        else if (b.dataset.skinCopy) { const s = findSkin(state, b.dataset.skinCopy); edit(s.builtin ? { ...structuredClone(s), builtin: false, id: uniqueId(s.id + '-custom'), name: s.name + ' · 自定义', author: '' } : structuredClone(s), s.builtin); }
        else if (b.dataset.skinExport) download(findSkin(state, b.dataset.skinExport));
        else if (b.dataset.skinRemove) { const s = findSkin(state, b.dataset.skinRemove); if (confirm(uiText('卸载主题「') + s.name + uiText('」？已导出的主题文件不受影响。'))) { commit(removeSkin(state, s.id)); open(); } }
      } catch (error) { toast(error.message, true); }
    };
  }
  const uniqueId = base => { base = base.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'theme'; let id = base, n = 2; while (allSkins(state).some(s => s.id === id)) id = base + '-' + n++; return id; };
  function download(s) {
    const blob = new Blob([JSON.stringify(exportSkin(s), null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = s.id + '.galtheme.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function importFile() {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async () => {
      try {
        const file = input.files[0]; if (!file) return;
        if (file.size > MAX_BACKDROP_CHARS + 20000) throw new Error(uiText('主题文件过大（最大约 2 MB）'));
        let data; try { data = JSON.parse(await file.text()); } catch { throw new Error(uiText('主题文件不是有效的 JSON')); }
        const skin = normalizeSkin(data), replacing = state.custom.some(s => s.id === skin.id);
        if (replacing && !confirm(uiText('已安装同 ID 主题「') + skin.id + uiText('」，是否覆盖？'))) return;
        commit(activate(installSkin(state, skin), skin.id)); open(); toast(uiText('已安装并启用主题「') + skin.name + '」');
      } catch (error) { toast(error.message, true); }
    };
    input.click();
  }

  function edit(draft, isNew) {
    const fontOptions = selected => Object.entries(FONT_STACKS).map(([k, f]) => '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' + esc(f.label) + '</option>').join('');
    const range = (id, label, value, min, max, step, unit) => '<label class="field">' + label + '<span class="range-field"><input id="' + id + '" type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '"><output for="' + id + '">' + value + unit + '</output></span></label>';
    openModal(isNew ? uiText('制作主题') : uiText('编辑主题'), uiMarkup('<div class="skin-editor"><div><label class="field">主题名称<input id="skin-name" maxlength="40" value="') + esc(draft.name) + uiMarkup('"></label><div class="form-grid"><label class="field">主题 ID<input id="skin-id" maxlength="41" value="') + esc(draft.id) + '"' + (isNew ? '' : ' readonly') + uiMarkup(' pattern="[a-z0-9][a-z0-9-]{1,40}"></label><label class="field">作者<input id="skin-author" maxlength="40" value="') + esc(draft.author || '') + uiMarkup('"></label></div><label class="field">明暗类型<select id="skin-scheme"><option value="dark"') + (draft.scheme === 'dark' ? ' selected' : '') + uiMarkup('>暗色（关灯时使用）</option><option value="light"') + (draft.scheme === 'light' ? ' selected' : '') + uiMarkup('>亮色（开灯时使用）</option></select></label><div class="form-grid"><label class="field">界面字体<select id="skin-font-ui">') + fontOptions(draft.fontUi) + uiMarkup('</select></label><label class="field">标题字体<select id="skin-font-display">') + fontOptions(draft.fontDisplay) + '</select></label></div>' + range('skin-radius', '圆角', draft.radius, 0, 20, 1, 'px') + range('skin-glass', '毛玻璃强度', draft.glass, 0, 24, 1, 'px') + uiMarkup('<label class="field">工作区背景图（可选）<div class="skin-backdrop-preview" id="skin-backdrop-preview"') + (draft.backdrop ? ' style="background-image:url(&quot;' + draft.backdrop.image + '&quot;)"' : '') + '>' + (draft.backdrop ? '' : uiText('未设置')) + uiMarkup('</div></label><div class="skin-actions"><button id="skin-backdrop-pick">选择图片</button><button id="skin-backdrop-clear"') + (draft.backdrop ? '' : ' disabled') + uiMarkup('>移除</button></div>') + range('skin-dim', '背景遮罩', draft.backdrop?.dim ?? 0.7, 0, 0.95, 0.05, '') + uiMarkup('<p class="form-note">背景图会压缩到 1920px 以内并嵌入主题文件，便于分享。图片仅在本浏览器保存。</p></div><div><h3 class="form-heading">配色</h3><div class="skin-colors">') + COLOR_KEYS.map(k => '<label><input type="color" data-skin-color="' + k + '" value="' + draft.colors[k] + '">' + COLOR_LABELS[k] + '</label>').join('') + uiMarkup('</div><p class="form-note">编辑时会实时预览到整个编辑器。取消后恢复原主题。</p></div></div><div class="form-actions"><button id="skin-cancel">取消</button><button id="skin-export-draft">导出文件</button><button class="primary" id="skin-save">保存并使用</button></div>'));
    const $ = id => document.getElementById(id);
    const read = () => ({ ...draft, id: $('skin-id').value.trim(), name: $('skin-name').value, author: $('skin-author').value, scheme: $('skin-scheme').value, fontUi: $('skin-font-ui').value, fontDisplay: $('skin-font-display').value, radius: Number($('skin-radius').value), glass: Number($('skin-glass').value), colors: Object.fromEntries([...document.querySelectorAll('[data-skin-color]')].map(i => [i.dataset.skinColor, i.value])), backdrop: draft.backdrop ? { image: draft.backdrop.image, dim: Number($('skin-dim').value) } : null });
    previewing = true;
    const live = () => { draft = read(); for (const o of document.querySelectorAll('.skin-editor output')) o.textContent = document.getElementById(o.htmlFor).value + (o.htmlFor === 'skin-dim' ? '' : 'px'); applySkin(root, draft); };
    const content = $('modal-content'); content.oninput = live; content.onchange = live;
    content.onclick = async event => {
      const b = event.target.closest('button'); if (!b) return;
      try {
        if (b.id === 'skin-cancel') { previewing = null; apply(); open(); }
        else if (b.id === 'skin-backdrop-pick') { const image = await pickBackdrop(); if (!image) return; draft = { ...read(), backdrop: { image, dim: Number($('skin-dim').value) } }; $('skin-backdrop-preview').style.backgroundImage = 'url("' + image + '")'; $('skin-backdrop-preview').textContent = ''; $('skin-backdrop-clear').disabled = false; live(); }
        else if (b.id === 'skin-backdrop-clear') { draft = { ...read(), backdrop: null }; $('skin-backdrop-preview').style.backgroundImage = ''; $('skin-backdrop-preview').textContent = uiText('未设置'); b.disabled = true; live(); }
        else if (b.id === 'skin-export-draft') download(normalizeSkin(read()));
        else if (b.id === 'skin-save') { const skin = normalizeSkin(read()); if (isNew && allSkins(state).some(s => s.id === skin.id)) throw new Error(uiText('主题 ID 已存在，请更换')); previewing = null; commit(activate(installSkin(state, skin), skin.id)); open(); toast(uiText('主题「') + skin.name + uiText('」已保存并启用')); }
      } catch (error) { toast(error.message, true); }
    };
  }

  // Downscale to keep shared theme files small; output stays a data: URL.
  function pickBackdrop() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/png,image/jpeg,image/webp';
      input.onchange = async () => {
        try {
          const file = input.files[0]; if (!file) return resolve(null);
          const bitmap = await createImageBitmap(file), scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
          canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close?.();
          let quality = 0.86, url = canvas.toDataURL('image/jpeg', quality);
          while (url.length > MAX_BACKDROP_CHARS && quality > 0.4) { quality -= 0.12; url = canvas.toDataURL('image/jpeg', quality); }
          if (url.length > MAX_BACKDROP_CHARS) throw new Error(uiText('图片压缩后仍超过 2 MB，请换一张图片'));
          resolve(url);
        } catch (error) { reject(error instanceof Error && error.message ? error : new Error(uiText('无法读取这张图片'))); }
      };
      input.click();
    });
  }

  return {
    open,
    current,
    toggle() { commit(toggleScheme(state)); return current(); },
    // Called when the shared modal closes so an abandoned live preview is reverted.
    revertPreview() { if (previewing) { previewing = null; apply(); } }
  };
}
