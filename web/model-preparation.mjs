import {uiMarkup, uiText} from './ui-text.mjs';
const modelPath = '/models/qwen-image';
const sources = {modelscope:'国内 · 魔搭 ModelScope', huggingface:'国际 · Hugging Face'};
const locations = {external:'外部模型库', managed:'工作台模型缓存', missing:'待下载'};
const stages = {starting:'正在检测本机环境', download:'正在下载权重', verify:'正在校验权重并检查运行环境'};
const fmtBytes = bytes => {
  if (bytes == null) return '待检测';
  if (bytes >= 1e9) return (bytes / 1e9).toFixed(2)+' GB';
  if (bytes >= 1e6) return (bytes / 1e6).toFixed(1)+' MB';
  if (bytes >= 1e3) return (bytes / 1e3).toFixed(1)+' kB';
  return bytes+' B';
};

export function modelPreparationState(model) {
  const task = model.operation;
  const active = ['running','cancelling'].includes(task?.status);
  const resumable = task?.action === 'install' && ['cancelled','interrupted','failed'].includes(task.status);
  const allDetected = model.files?.length && model.files.every(file=>file.verified || file.candidateMatchesSize);
  const canInstall = model.canManage && !active && !model.ready;
  const installLabel = resumable ? (task.status === 'failed' ? '重试准备' : '恢复准备') : '准备模型';
  const downloadBytes = model.remainingBytes == null ? null : model.files.reduce((sum,file)=>{
    if (file.verified || file.candidateMatchesSize) return sum;
    return sum+Math.max(0,file.size-file.partialBytes);
  },0);
  const checkFailed = task?.action === 'check' && task.status === 'failed';
  const operationError = checkFailed && !model.venvReady && ['venv_missing','venv_failed'].includes(task.code)
    ? model.venv?.reason || task.error : task?.error;
  let guidance = '';
  if (!model.canManage) guidance = '你可以查看状态。请联系管理员准备、取消或重新自检。';
  else if (!active && model.freeBytes != null && downloadBytes != null && model.freeBytes < downloadBytes) guidance = '请先清理缓存盘空间，或请工作台维护者将模型缓存移到空间充足的磁盘。';
  else if (resumable && task.status !== 'failed') guidance = '点击「恢复准备」继续使用已保留的下载数据。';
  else if (resumable) guidance = '处理上面的错误后重试。下载连接失败时可切换优先源。';
  else if (canInstall && model.inspectionUnavailable) guidance = `按上面的环境提示处理后，再点击「${installLabel}」。`;
  else if (canInstall && !model.venvReady) {
    guidance = model.venv?.location === 'managed'
      ? `点击「${installLabel}」自动准备图像 Python 环境，再校验本机权重、补齐缺件并完成离线自检。`
      : `请检查已配置或共享的 Python 环境，然后点击「${installLabel}」。`;
  } else if (checkFailed && canInstall && ['offline_missing','runtime_missing'].includes(task.code)) {
    guidance = `点击「${installLabel}」补齐缺件并完成离线自检。`;
  } else if (checkFailed && model.venvReady) guidance = '处理上面的错误后，重新运行离线自检。';
  else if (canInstall) guidance = '准备会复用本机权重，下载缺少的文件并运行离线自检。优先源失败时会尝试另一源。';
  const nextLabel = model.venvReady ? '待完成离线自检' : '待准备图像 Python 环境';
  return {
    active,
    canInstall,
    canCheck: model.canManage && !active && model.venvReady === true,
    canCancel: model.canManage && task?.status === 'running',
    downloadBytes,
    readyLabel: model.ready ? '可用 · 已通过离线自检' : model.weightsReady ? '权重齐全 · '+nextLabel : allDetected ? '已检测权重 · '+nextLabel : '待准备权重',
    installLabel,
    guidance,
    operationError
  };
}

function operationLabel(task) {
  if (!task) return '';
  return {
    running:task.action === 'install' ? '正在准备' : '正在离线自检',
    cancelling:'正在取消',
    cancelled:'已取消',
    interrupted:'准备中断',
    failed:task.action === 'install' ? '准备失败' : '离线自检失败',
    completed:task.action === 'install' ? '准备完成' : '离线自检完成'
  }[task.status] || '';
}

export function openModelPreparation({api, openModal}) {
  openModal(uiText('本地图像模型准备'), uiMarkup`<section id="model-preparation">
    <h3 class="form-heading">Qwen Image 2.1 Turbo INT8 ConvRot</h3>
    <p id="model-preparation-status" role="status"></p>
    <div id="model-preparation-details" hidden>
      <dl class="model-sizes"></dl>
      <p id="model-preparation-estimate" class="form-note"></p>
      <ul class="model-files"></ul>
      <p id="model-preparation-runtime" class="form-note"></p>
      <progress hidden aria-label="当前准备进度"></progress>
      <p id="model-preparation-progress" class="form-note"></p>
      <p id="model-preparation-guidance" class="form-note"></p>
      <label class="field" hidden>准备所用的优先下载源<select id="model-preparation-source"><option value="modelscope">${sources.modelscope}</option><option value="huggingface">${sources.huggingface}</option></select></label>
    </div>
    <p id="model-preparation-error" role="alert" class="form-note error" hidden></p>
    <div class="form-actions">
      <button type="button" data-model-action="refresh">刷新状态</button>
      <button type="button" data-model-action="check" hidden>离线自检</button>
      <button type="button" data-model-action="cancel" hidden>取消准备</button>
      <button type="button" data-model-action="install" class="primary" hidden>准备模型</button>
    </div>
  </section>`);
  const root = document.getElementById('model-preparation');
  const dialog = root.closest('dialog');
  const find = id => root.querySelector('#model-preparation-'+id);
  const source = find('source');
  const status = find('status');
  const buttons = Object.fromEntries([...root.querySelectorAll('[data-model-action]')].map(button=>[button.dataset.modelAction,button]));
  let model, requesting = false, timer;
  const isOpen = () => root.isConnected && dialog.open;
  dialog.addEventListener('close', () => clearTimeout(timer), {once:true});

  function render(error) {
    const state = model && modelPreparationState(model);
    const task = model?.operation;
    const message = [state?.readyLabel,operationLabel(task)].filter(Boolean).join(' · ') || (requesting ? '正在读取模型状态…' : '暂时无法读取模型状态');
    if (status.textContent !== message) status.textContent = message;
    find('error').hidden = !error;
    find('error').textContent = error || '';
    buttons.refresh.disabled = requesting;
    if (!model) return;

    find('details').hidden = false;
    const sizes = [['全部权重',model.totalBytes],['已验证',model.verifiedBytes],['预计新增下载',state.downloadBytes],['缓存盘可用',model.freeBytes]];
    const unverifiedBytes = model.totalBytes-model.verifiedBytes;
    const mayReuse = state.downloadBytes != null && state.downloadBytes < unverifiedBytes;
    if (mayReuse) sizes.push(['待校验或下载上限',unverifiedBytes]);
    find('estimate').textContent = mayReuse ? uiText('预计新增下载量按可复用的本机权重和下载断点计算，也是新增权重的预计缓存占用。校验失败时会补下载对应文件。') : '';
    root.querySelector('.model-sizes').replaceChildren(...sizes.map(([label,bytes])=>{
      const row = document.createElement('div');
      const title = document.createElement('dt'); title.textContent = label;
      const value = document.createElement('dd'); value.textContent = fmtBytes(bytes);
      row.append(title,value);
      return row;
    }));
    root.querySelector('.model-files').replaceChildren(...model.files.map(file=>{
      const row = document.createElement('li');
      const name = document.createElement('strong'); name.textContent = file.name;
      const detail = document.createElement('span');
      detail.textContent = [fmtBytes(file.size),locations[file.location],file.verified?'已校验':file.location==='missing'?'':file.candidateMatchesSize?'待校验':'尺寸不符',file.partialBytes>0?'已暂存 '+fmtBytes(file.partialBytes):''].filter(Boolean).join(' · ');
      row.append(name,detail);
      return row;
    }));

    find('runtime').textContent = ['图像执行器 '+(model.runtimeReady?'已通过自检':'待确认'),'独立 Python 环境 '+(model.venvReady?'已检测':'待准备'),model.runtime?.reason,model.venv?.reason].filter(Boolean).join(' · ');
    const progress = root.querySelector('progress');
    progress.hidden = !state.active;
    if (task?.totalBytes > 0 && Number.isFinite(task.completedBytes)) {
      progress.max = task.totalBytes;
      progress.value = Math.min(task.completedBytes,task.totalBytes);
    } else progress.removeAttribute('value');
    find('progress').textContent = [state.active && stages[task?.stage],task?.source && sources[task.source],task?.file,task?.totalBytes>0 ? fmtBytes(task.completedBytes)+' / '+fmtBytes(task.totalBytes) : ''].filter(Boolean).join(' · ');

    find('guidance').textContent = [state.operationError,state.guidance].filter(Boolean).join(' ');
    find('guidance').classList.toggle('error', !!state.operationError);

    source.closest('label').hidden = !model.canManage || model.ready;
    source.disabled = state.active || requesting;
    buttons.install.hidden = !state.canInstall;
    buttons.install.textContent = state.installLabel;
    buttons.check.hidden = !state.canCheck;
    buttons.cancel.hidden = !model.canManage || !state.active;
    buttons.cancel.disabled = requesting || !state.canCancel;
    buttons.cancel.textContent = task?.status === 'cancelling' ? uiText('正在取消…') : task?.action === 'check' ? uiText('取消自检') : uiText('取消准备');
    buttons.check.disabled = buttons.install.disabled = requesting;
  }

  async function update(action) {
    if (!isOpen() || requesting) return;
    clearTimeout(timer);
    requesting = true;
    if (action || !model) render();
    let error;
    try {
      const latest = action ? await api(modelPath+'/'+action,action==='install'?{source:source.value}:{}) : await api(modelPath);
      if (!model) source.value = latest.operation?.source || latest.source || 'modelscope';
      model = latest;
    } catch (failure) {
      error = '模型'+({install:'准备',cancel:'取消',check:'自检'}[action] || '状态读取')+'请求失败。'+failure.message;
    }
    requesting = false;
    if (!isOpen()) return;
    render(error);
    if (model && modelPreparationState(model).active) timer = setTimeout(()=>void update(),1500);
  }
  root.addEventListener('click',event=>{
    const button = event.target.closest('[data-model-action]');
    if (button && !button.disabled) void update(button===buttons.refresh?undefined:button.dataset.modelAction);
  });
  return update();
}
