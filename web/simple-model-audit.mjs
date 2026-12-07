import {uiMarkup, uiText} from './ui-text.mjs';
const auditPath = '/models/simple-immersive';
const states = {ready:'通过',missing:'缺少资源',invalid:'检测异常',unverified:'待确认'};
const stages = {image:'Qwen 图像',voice:'Irodori 配音',sfx:'Stable Audio 音效',bgm:'YuE2 配乐'};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function createSimpleModelAudit({api, openModal, openText, openImage}) {
  let current, error, pending, panel, pollTimer, renderedCapabilities;
  let starting = false;
  const isOpen = () => panel?.isConnected && panel.closest('dialog')?.open;

  function poll() {
    clearTimeout(pollTimer);
    if (isOpen() && current?.operation?.status === 'running' && !pending && !starting && !error) {
      pollTimer = setTimeout(() => { if (isOpen()) void check(); }, 1800);
    }
  }

  function paint() {
    const capabilities = current?.capabilities || [];
    const ready = capabilities.filter(item => item.status === 'ready').length;
    const summary = pending ? '正在检测模型与本地资源…' : error ? '模型自检失败' :
      current ? `${ready} / ${capabilities.length} 项通过` : '查看模型自检结果';
    for (const button of document.querySelectorAll('[data-simple-model-audit]')) {
      button.title = summary;
      button.dataset.auditAttention = String(!pending && Boolean(error || current && ready < capabilities.length));
    }
    if (!isOpen()) return;

    const status = panel.querySelector('[role="status"]');
    status.textContent = summary;
    const alert = panel.querySelector('[role="alert"]');
    alert.textContent = error || '';
    alert.hidden = !error;
    const time = panel.querySelector('time');
    time.hidden = !current;
    if (current) {
      time.dateTime = current.checkedAt;
      time.textContent = (pending || error ? uiText('上次成功检测于 ') : uiText('检测于 ')) + new Date(current.checkedAt).toLocaleString('zh-CN');
    }
    const operation = current?.operation;
    const running = operation?.status === 'running';
    const progress = panel.querySelector('[data-audit-operation]');
    const progressText = starting ? '正在启动完整离线自检…' : operation ? {
      running: ['完整离线自检进行中', stages[operation.stage]].filter(Boolean).join(' · '),
      completed: '完整离线自检已完成。请查看各项结果。',
      failed: '完整离线自检失败。'+(operation.error || ''),
      interrupted: '完整离线自检已中断。'
    }[operation.status] : '';
    if (progress.textContent !== progressText) progress.textContent = progressText;
    progress.hidden = !progressText;
    panel.querySelector('[data-audit-refresh]').disabled = !!pending || starting;
    const full = panel.querySelector('[data-audit-full]');
    full.hidden = !current?.canManage;
    full.disabled = running || !!pending || starting;
    const signature = JSON.stringify([current?.canManage, capabilities]);
    if (signature === renderedCapabilities) return;
    renderedCapabilities = signature;
    panel.querySelector('.model-audit-results').replaceChildren(...capabilities.map(item => {
      const row = element('li');
      row.dataset.capability = item.id;
      const heading = element('div', '', 'model-audit-heading');
      const badge = element('span', states[item.status] || states.unverified, 'model-audit-state');
      badge.dataset.state = item.status;
      heading.append(element('h3', item.label), badge);
      row.append(heading);
      if (item.model) row.append(element('p', item.model, 'model-audit-model'));
      if (item.detail) row.append(element('p', item.detail));
      if (item.checks?.length) {
        const details = element('details');
        const checks = element('ul');
        const outstanding = item.checks.filter(check => check.status !== 'ready').length;
        for (const check of item.checks) {
          const label = `${check.label} · ${states[check.status] || states.unverified}`;
          checks.append(element('li', check.detail ? `${label} — ${check.detail}` : label));
        }
        details.append(element('summary', outstanding ? `检测明细 · ${outstanding} 项待处理` : '检测明细'), checks);
        row.append(details);
      }
      if (item.guidance) row.append(element('p', item.guidance, 'model-audit-guidance'));
      if (item.id === 'image' || (item.id === 'text' && current.canManage)) {
        const button = element('button', item.id === 'image' ? '打开图像模型准备' : '配置文字 API');
        button.type = 'button';
        button.onclick = item.id === 'image' ? openImage : openText;
        row.append(button);
      } else if (item.id === 'text' && item.status !== 'ready') {
        row.append(element('p', '请联系管理员配置文字 API。', 'model-audit-guidance'));
      }
      return row;
    }));
  }

  function check(refresh = false) {
    if (pending) return refresh ? pending.then(() => check(true)) : pending;
    error = undefined;
    pending = api(auditPath + (refresh ? '?refresh=1' : '')).then(result => {
      current = result;
    }).catch(failure => {
      error = failure.message;
    }).finally(() => {
      pending = undefined;
      paint();
      poll();
    });
    paint();
    return pending;
  }

  async function runFullCheck() {
    if (starting || pending || current?.operation?.status === 'running') return;
    clearTimeout(pollTimer);
    starting = true;
    error = undefined;
    paint();
    try {
      const {operation} = await api(auditPath+'/check', {});
      current = {...current, operation};
    } catch (failure) {
      error = failure.message;
    } finally {
      starting = false;
      paint();
      poll();
    }
  }

  function open() {
    openModal(uiText('简易沉浸 · 模型自检'), uiMarkup`<section id="simple-model-audit">
      <p class="form-note">自动自检读取文字 API 配置与本机媒体资源。完整离线自检会校验现有大权重，耗时取决于磁盘。面板关闭后仍可继续检查。</p>
      <div class="model-audit-toolbar">
        <p role="status"></p><time hidden></time>
        <button type="button" data-audit-refresh>重新检测</button>
        <button type="button" data-audit-full hidden>完整离线自检</button>
      </div>
      <p role="status" class="form-note" data-audit-operation hidden></p>
      <p role="alert" class="form-note error" hidden></p>
      <ul class="model-audit-results"></ul>
    </section>`);
    panel = document.getElementById('simple-model-audit');
    renderedCapabilities = undefined;
    panel.closest('dialog').addEventListener('close', () => clearTimeout(pollTimer), {once:true});
    panel.querySelector('[data-audit-refresh]').onclick = () => void check(true);
    panel.querySelector('[data-audit-full]').onclick = () => void runFullCheck();
    if (pending) paint();
    void check(true);
  }

  return {check, open};
}
