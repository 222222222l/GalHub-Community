import {uiMarkup, uiText} from './ui-text.mjs';
import {sendFile} from './community-upload.mjs';

const maxBytes = 32 * 1024 * 1024;
const ghPattern = /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})\/?$/;
const fmtSize = bytes => bytes < 1048576 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1048576).toFixed(2) + ' MB';

function guessCategory(caps) {
  for (const [name, rx] of [
    ['gameplay', /^gameplay\./],
    ['asset', /^(asset|portrait)\./],
    ['media', /^media\./],
    ['authoring', /^(studio|prompt|live2d|authoring)\./]
  ]) if (caps.some(id => rx.test(id))) return name;
  return 'other';
}

export function mountPluginUpload(panel, status, {request, work, signal, showSubmissions}) {
  const form = document.createElement('form');
  form.className = 'community-upload plugin-upload-form';
  form.innerHTML =
    uiMarkup('<div class="mode-toggle" role="group" aria-label="插件发布方式">') +
      uiMarkup('<button type="button" data-mode="package" aria-pressed="true">上传 .galhub-plugin 包</button>') +
      uiMarkup('<button type="button" data-mode="github" aria-pressed="false">提交 GitHub 仓库</button>') +
    '</div>' +
    uiMarkup('<select name="sourceKind" class="sr" aria-label="投稿方式" tabindex="-1">') +
      uiMarkup('<option value="package">上传 .galhub-plugin 插件包</option>') +
      uiMarkup('<option value="github">提交 GitHub 仓库链接</option>') +
    '</select>' +
    '<fieldset class="upload-fieldset" data-package>' +
      uiMarkup('<label class="dropzone-label">选择或拖入 .galhub-plugin 插件包（上限 32 MiB）') +
        '<input type="file" accept=".galhub-plugin,.json" name="file" required>' +
      '</label>' +
      '<output class="manifest-preview" hidden></output>' +
    '</fieldset>' +
    '<fieldset class="upload-fieldset" data-github hidden disabled>' +
      uiMarkup('<label>GitHub 仓库地址<input type="url" name="repoUrl" placeholder="https://github.com/owner/repo" required autocomplete="off"></label>') +
      uiMarkup('<small class="gh-hint" data-gh-hint>仅登记公开仓库链接，平台不会自动拉取或执行远程代码。</small>') +
      uiMarkup('<label>发行标签（选填）<input name="releaseTag" placeholder="例如 v1.0.0" maxlength="64" autocomplete="off"></label>') +
    '</fieldset>' +
    '<div class="upload-grid">' +
      uiMarkup('<label>插件 ID<input name="pluginId" placeholder="my-custom-plugin" pattern="[a-z0-9][a-z0-9\\-]{1,47}" required autocomplete="off"></label>') +
      uiMarkup('<label>版本号（SemVer）<input name="pluginVersion" placeholder="1.0.0" required autocomplete="off"></label>') +
    '</div>' +
    uiMarkup('<label>插件名称<input name="title" placeholder="例如：好感度心跳仪表" required maxlength="120"></label>') +
    '<div class="upload-grid">' +
      uiMarkup('<label>分类<select name="category">') +
        uiMarkup('<option value="gameplay">轻玩法</option>') +
        uiMarkup('<option value="media">媒体接口</option>') +
        uiMarkup('<option value="authoring">创作增强</option>') +
        uiMarkup('<option value="asset">素材处理</option>') +
        uiMarkup('<option value="other">其他</option>') +
      '</select></label>' +
      uiMarkup('<label>开源许可（选填）<input name="license" placeholder="Apache-2.0 / MIT" maxlength="40"></label>') +
    '</div>' +
    uiMarkup('<label>能力 ID（逗号分隔）<input name="capabilities" placeholder="例如：gameplay.my-meter" required autocomplete="off"></label>') +
    uiMarkup('<label>插件简介<textarea name="description" rows="3" maxlength="4000" placeholder="说明插件用途、适配场景与依赖条件…"></textarea></label>') +
    '<label class="upload-rights"><input name="rights" type="checkbox" required>' +
      uiMarkup('<span>我已确认拥有此插件及资源的合法分发权，不使用官方保留 ID 或能力；提交 GitHub 链接时确认其为开源仓库。</span>') +
    '</label>' +
    uiMarkup('<progress hidden aria-label="插件上传进度"></progress>') +
    uiMarkup('<button type="submit">提交审核</button>');

  panel.append(form);
  const fields = form.elements;
  const picker = fields.file;
  const bar = form.querySelector('progress');
  const submit = form.querySelector('button[type="submit"]');
  const preview = form.querySelector('output.manifest-preview');
  const ghHint = form.querySelector('[data-gh-hint]');
  const dropLabel = form.querySelector('.dropzone-label');
  const modeButtons = [...form.querySelectorAll('[data-mode]')];

  if (work) {
    for (const key of ['sourceKind', 'pluginId', 'title', 'description', 'category', 'repoUrl', 'releaseTag', 'license']) {
      if (work[key]) fields.namedItem(key).value = work[key];
    }
    if (Array.isArray(work.capabilities)) fields.capabilities.value = work.capabilities.join(', ');
    else if (typeof work.capabilities === 'string') fields.capabilities.value = work.capabilities;
    fields.pluginId.readOnly = true;
    status.classList.remove('is-ok');
    status.textContent = uiText`为「${work.title}」发布新版本，沿用原插件编号。`;
  }

  function setMode(kind) {
    fields.sourceKind.value = kind;
    for (const btn of modeButtons) btn.setAttribute('aria-pressed', String(btn.dataset.mode === kind));
    for (const name of ['package', 'github']) {
      const section = form.querySelector(`[data-${name}]`);
      const hide = name !== kind;
      section.hidden = hide;
      section.disabled = hide;
    }
  }
  for (const btn of modeButtons) btn.onclick = () => setMode(btn.dataset.mode);
  fields.sourceKind.onchange = () => setMode(fields.sourceKind.value);
  setMode(fields.sourceKind.value || 'package');

  fields.repoUrl.addEventListener('input', () => {
    const val = fields.repoUrl.value.trim();
    if (!val) {
      ghHint.textContent = uiText('仅登记公开仓库链接，平台不会自动拉取或执行远程代码。');
      ghHint.dataset.state = '';
      fields.repoUrl.setCustomValidity('');
      return;
    }
    const m = ghPattern.exec(val);
    const repo = m && m[2].replace(/\.git$/, '');
    const ok = Boolean(repo && !['.', '..'].includes(repo));
    ghHint.textContent = ok ? uiText`✓ 仓库地址有效：github.com/${m[1]}/${repo}` : uiMarkup('✗ 仅支持 https://github.com/<owner>/<repo> 格式');
    ghHint.dataset.state = ok ? 'ok' : 'err';
    fields.repoUrl.setCustomValidity(ok ? '' : uiText('请填写有效的 GitHub 仓库地址'));
  });

  let selected = null;
  let sha256 = '';
  async function inspectFile(file) {
    selected = null;
    sha256 = '';
    preview.hidden = true;
    preview.replaceChildren();
    if (!file) return;
    try {
      if (file.size <= 0 || file.size > maxBytes) throw Error(uiText('插件包需非空且不超过 32 MiB'));
      const bytes = await file.arrayBuffer();
      const {manifest} = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
      if (!manifest || !Array.isArray(manifest.capabilities)) throw Error(uiText('缺少有效的 manifest 或 capabilities'));
      const capIds = manifest.capabilities.map(cap => cap?.id).filter(Boolean);
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
      if (signal.aborted || file !== picker.files[0]) return;
      if (!work) fields.pluginId.value = manifest.id || '';
      else if (manifest.id !== work.pluginId) throw Error(uiText`清单 ID（${manifest.id}）与当前插件（${work.pluginId}）不一致`);
      fields.pluginVersion.value = manifest.version || '';
      if (manifest.name) fields.title.value = manifest.name;
      if (manifest.description && !fields.description.value) fields.description.value = manifest.description;
      fields.capabilities.value = capIds.join(', ');
      if (!work) fields.category.value = guessCategory(capIds);
      selected = file;
      sha256 = hash;
      preview.hidden = false;
      const head = document.createElement('strong');
      head.textContent = `${manifest.name || manifest.id} · ${manifest.id}@${manifest.version} · ${fmtSize(file.size)}`;
      const digest = document.createElement('code');
      digest.textContent = 'SHA-256: ' + hash;
      preview.replaceChildren(head, digest);
      status.textContent = uiText('已自动解析插件清单并计算 SHA-256。');
      status.classList.add('is-ok');
    } catch (error) {
      if (file === picker.files[0]) {
        status.classList.remove('is-ok');
        status.textContent = uiText('无法读取插件包：') + error.message;
      }
    }
  }
  picker.onchange = () => { void inspectFile(picker.files[0]); };

  for (const evt of ['dragenter', 'dragover']) {
    dropLabel.addEventListener(evt, e => { e.preventDefault(); dropLabel.classList.add('is-drag'); });
  }
  for (const evt of ['dragleave', 'drop']) {
    dropLabel.addEventListener(evt, e => { e.preventDefault(); dropLabel.classList.remove('is-drag'); });
  }
  dropLabel.addEventListener('drop', e => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    picker.files = dt.files;
    void inspectFile(file);
  });

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    status.classList.remove('is-ok');
    try {
      const data = Object.fromEntries(new FormData(form));
      delete data.file;
      delete data.rights;
      data.pluginId = fields.pluginId.value.trim();
      data.pluginVersion = fields.pluginVersion.value.trim();
      data.title = fields.title.value.trim();
      data.description = fields.description.value.trim();
      data.license = fields.license.value.trim();
      data.rightsConfirmed = fields.rights.checked;
      data.capabilities = data.capabilities.split(/[,，]/).map(v => v.trim()).filter(Boolean);
      if (work) data.pluginEntryId = work.id;
      const file = selected;
      if (data.sourceKind === 'package') {
        if (!file || file !== picker.files[0]) throw Error(uiText('请先选择并读取有效的 .galhub-plugin 插件包'));
        Object.assign(data, {sha256, size: file.size});
      }
      status.textContent = uiText('正在创建插件投稿…');
      const receipt = await request('uploadPlugin', data);
      if (data.sourceKind === 'package') {
        bar.hidden = false;
        bar.max = file.size;
        bar.value = 0;
        status.textContent = uiText('正在上传插件包…');
        await sendFile(receipt.uploadUrl, file, signal, loaded => {
          bar.value = loaded;
          status.textContent = uiText`已上传 ${fmtSize(loaded)} / ${fmtSize(file.size)}`;
        }, 'application/octet-stream');
        bar.removeAttribute('value');
        status.textContent = uiText('正在核对 SHA-256 与清单并送审…');
        await request('finishPluginUpload', {id: receipt.id, version: receipt.version});
      }
      signal.throwIfAborted();
      await showSubmissions();
      status.classList.add('is-ok');
      status.textContent = uiText('插件已送审，审核通过后将在插件市场公开展示。');
    } catch (error) {
      if (!signal.aborted) {
        status.classList.remove('is-ok');
        status.textContent = error.message;
      }
    } finally {
      submit.disabled = false;
      bar.hidden = true;
    }
  };
}
