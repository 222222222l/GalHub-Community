import {cropImage,wandSelection,lassoSelection,eraseSelection,imageHistory} from './image-edit.mjs';
import {imageViewScale,imageZoom,zoomScroll} from './image-viewport.mjs';

export const draftLimit = 3;
export const defaultSuffix = ' · 精修';
export const saveLabel = () => '另存精修素材';
export const note = '透明棋盘格仅用于预览。删除、保留和裁剪均可撤销/重做；保存为新 PNG，原图可继续使用。角色应用仅更新所选立绘绑定，已有手工舞台编排可另行替换。';
export const canSave = () => true;
export const isDirty = data => data.saved !== data.history.value;

export function targets({item, nodeId}, project) {
  if (item.kind !== 'portrait' || nodeId) return [];
  return project.characters.flatMap(character => [
    {value: JSON.stringify({characterId: character.id, variantId: ''}), label: character.name + ' · 主立绘'},
    ...(character.portraitVariants || []).map(variant => ({
      value: JSON.stringify({characterId: character.id, variantId: variant.id}),
      label: character.name + ' · ' + variant.label
    }))
  ]);
}

async function readImage(asset) {
  const img = new Image();
  img.src = asset.url;
  await img.decode();
  if (img.naturalWidth * img.naturalHeight > 16777216) throw Error('图片超过 1600 万像素，请先缩小');
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.drawImage(img, 0, 0);
  return {width: canvas.width, height: canvas.height, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data};
}

export async function createDraft(item, {candidate} = {}) {
  const original = await readImage(item.asset);
  const current = candidate && candidate.asset.filename !== item.asset.filename ? await readImage(candidate.asset) : original;
  const history = imageHistory(current);
  return {original, history, saved: history.value, operations:new WeakMap()};
}

export async function saveDraft(draft, {api, project, payload}) {
  const snapshot = draft.data.history.value;
  const canvas = document.createElement('canvas');
  canvas.width = snapshot.width;
  canvas.height = snapshot.height;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(snapshot.pixels), snapshot.width, snapshot.height), 0, 0);
  const target = draft.target ? JSON.parse(draft.target) : null;
  const character = target && project.characters.find(c => c.id === target.characterId);
  if (target && !character) throw Error('所选角色已删除，请重新检查此精修草稿');
  const prior = target?.variantId ? character?.portraitVariants?.find(v => v.id === target.variantId)?.asset : character?.portrait;
  const result = await api('/projects/' + project.id + '/image-edit', {
    ...payload,
    editParameters:{width:snapshot.width,height:snapshot.height,operations:draft.data.operations.get(snapshot)||[]},
    base64: canvas.toDataURL('image/png').split(',')[1],
    ...(target ? {replacePortrait: {...target, expectedFilename: prior?.filename || null}} : {})
  });
  draft.data.saved = snapshot;
  return {result, notice: target ? '精修图已另存并应用到所选角色' : '精修图已保存到当前项目素材库'};
}

export function status(draft) {
  const {width, height} = draft.data.history.value;
  const state = isDirty(draft.data) ? '待保存' : draft.savedItem ? '已另存 · ' + draft.savedItem.title : '已载入';
  return width + ' × ' + height + ' · ' + state;
}

const styles = `.refinery-toolbar,.refinery-selection{display:flex;align-items:center;flex-wrap:wrap;gap:6px}.refinery-toolbar label{font-size:11px;display:flex;align-items:center;gap:5px}.refinery-toolbar input[type=range]{width:70px}.refinery-toolbar select{padding:6px;font-size:11px;width:auto}.refinery-toolbar input[type=checkbox]{width:auto}.refinery-toolbar button,.refinery-selection button{font-size:11px;padding:7px 9px}
.refinery-canvases{position:relative;flex:none;margin:auto;background:repeating-conic-gradient(#a1a7af 0 25%,#e2e6eb 0 50%) 50%/16px 16px}.refinery-canvases canvas{position:absolute;inset:0;width:100%;height:100%}#refinery-overlay{touch-action:none;cursor:crosshair}
.refinery-selection>span{font-size:11px;color:var(--muted);flex:1 1 180px}
.refinery-navigation-hint{font-size:10px;color:var(--muted)}#refinery-zoom-value{font-size:11px;min-width:32px;color:var(--accent)}.refinery-surface.hand-tool #refinery-overlay,.refinery-surface.pan-ready #refinery-overlay{cursor:grab}.refinery-surface.panning #refinery-overlay{cursor:grabbing}.refinery-canvases{max-width:none;max-height:none}.refinery-surface{scrollbar-gutter:stable}
#asset-refinery .refinery-toolbar,#asset-refinery .refinery-selection,#asset-refinery .refinery-navigation-hint{flex-shrink:0}
@media(max-width:700px){.refinery-toolbar{gap:5px}}`;

export function mount(host, draft, {onChange, isBusy, uiText = text => text}) {
  const {history, original} = draft.data;
  let tool = draft.data.tool || 'wand';
  let selectionParameters;
  function commit(next,operation){
    const previous=draft.data.operations.get(history.value)||[];
    if(history.commit(next))draft.data.operations.set(history.value,[...previous,operation].slice(-100));
  }
  let mask = null, selected = 0, rect = null, path = [], gesture = null;
  let zoom = 0, pan = null, space = false;
  const q = selector => host.querySelector(selector);
  host.innerHTML = '<style>' + styles + '</style>'
    + '<div class="refinery-toolbar">'
    + '<label>工具<select id="refinery-tool"><option value="wand">魔棒选区</option><option value="lasso">套索选区</option>'
    + '<option value="crop">矩形裁剪</option><option value="hand">抓手平移</option></select></label>'
    + '<label>容差<input id="refinery-tolerance" type="range" min="0" max="128" value="24"><output id="refinery-tolerance-value">24</output></label>'
    + '<label><input id="refinery-contiguous" type="checkbox" checked>仅连续区域</label>'
    + '<label>缩放<select id="refinery-zoom"><option value="0">适合窗口</option>'
    + [.25,.5,1,2,4].map(value => '<option value="' + value + '">' + value * 100 + '%</option>').join('') + '</select></label>'
    + '<button id="refinery-zoom-fit">适合窗口</button><button id="refinery-zoom-actual">1:1</button>'
    + '<button id="refinery-zoom-in">＋ 放大</button><button id="refinery-zoom-out">− 缩小</button>'
    + '<button id="refinery-undo" title="Ctrl+Z">撤销</button><button id="refinery-redo" title="Ctrl+Shift+Z / Ctrl+Y">重做</button>'
    + '<button id="refinery-compare">按住对比原图</button><output id="refinery-zoom-value"></output></div>'
    + '<small class="refinery-navigation-hint">滚轮缩放 · 空格 / 中键 / 抓手拖动画布</small>'
    + '<div class="refinery-surface" tabindex="0" aria-label="图片编辑画布，可拖入素材">'
    + '<div class="refinery-canvases"><canvas id="refinery-image"></canvas><canvas id="refinery-overlay" aria-label="图片选区操作区"></canvas></div></div>'
    + '<div class="refinery-selection"><span id="refinery-selection-info"></span>'
    + '<button id="refinery-clear">取消选区</button><button id="refinery-remove">删除选区</button>'
    + '<button id="refinery-keep">仅保留选区</button><button id="refinery-crop">执行裁剪</button>'
    + '<button id="refinery-lasso-finish">完成套索</button></div>';

  const surface = q('.refinery-surface'), wrap = q('.refinery-canvases'), overlay = q('#refinery-overlay');
  const zoomSelect = q('#refinery-zoom'), toolSelect = q('#refinery-tool');
  toolSelect.value = tool;
  toolSelect.onchange = () => {
    tool = draft.data.tool = toolSelect.value;
    clearSelection();
  };
  q('#refinery-tolerance').oninput = event => q('#refinery-tolerance-value').textContent = event.target.value;
  zoomSelect.onchange = () => setZoom(Number(zoomSelect.value));
  q('#refinery-zoom-out').onclick = () => setZoom(imageZoom(currentScale(), -1));
  q('#refinery-zoom-in').onclick = () => setZoom(imageZoom(currentScale(), 1));
  q('#refinery-zoom-actual').onclick = () => setZoom(1);
  q('#refinery-zoom-fit').onclick = () => setZoom(0);
  q('#refinery-undo').onclick = () => stepHistory('undo');
  q('#refinery-redo').onclick = () => stepHistory('redo');
  q('#refinery-clear').onclick = clearSelection;
  q('#refinery-remove').onclick = () => applySelection(false);
  q('#refinery-keep').onclick = () => applySelection(true);
  q('#refinery-lasso-finish').onclick = finishLasso;
  q('#refinery-crop').onclick = () => {
    if (rect && !isBusy()) {
      commit(cropImage(history.value, rect),{type:'crop',...rect});
      clearSelection();
      draw();
    }
  };
  const compare = q('#refinery-compare');
  compare.onpointerdown = event => {
    compare.setPointerCapture(event.pointerId);
    draw(original);
  };
  compare.onlostpointercapture = () => draw();
  surface.addEventListener('wheel', event => {
    if (isBusy() || event.shiftKey) return;
    event.preventDefault();
    setZoom(imageZoom(currentScale(), -event.deltaY / 180), {x: event.clientX, y: event.clientY});
  }, {passive: false});
  const panButton = event => event.button === 1 || event.button === 0 && (space || tool === 'hand');
  surface.onpointerdown = event => { if (event.target !== overlay && panButton(event)) startPan(event); };
  surface.onpointermove = event => {
    if (!pan || pan.id !== event.pointerId) return;
    event.preventDefault();
    surface.scrollLeft = pan.left + pan.x - event.clientX;
    surface.scrollTop = pan.top + pan.y - event.clientY;
  };
  const stopPan = event => {
    if (!pan || pan.id !== event.pointerId) return;
    pan = null;
    surface.classList.remove('panning');
    if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
  };
  for (const name of ['pointerup','pointercancel','lostpointercapture']) surface.addEventListener(name, stopPan);
  const releaseSpace = () => { space = false; surface.classList.remove('pan-ready'); };
  surface.onkeydown = event => {
    if (event.target.matches('input,select,textarea')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      space = true;
      surface.classList.add('pan-ready');
    } else if ((event.ctrlKey || event.metaKey) && ['z','y'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      stepHistory(event.key.toLowerCase() === 'y' || event.shiftKey ? 'redo' : 'undo');
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      applySelection(false);
    } else if (event.key === 'Enter' && path.length >= 3) {
      finishLasso();
    } else if (event.key === 'Escape') {
      clearSelection();
    }
  };
  surface.onkeyup = event => { if (event.code === 'Space') releaseSpace(); };
  surface.onblur = releaseSpace;
  overlay.onpointerdown = event => {
    if (panButton(event)) {
      startPan(event);
      return;
    }
    if (event.button !== 0 || isBusy()) return;
    event.preventDefault();
    surface.focus({preventScroll: true});
    overlay.setPointerCapture(event.pointerId);
    const p = point(event);
    if (tool !== 'lasso' || mask) clearSelection();
    if (tool === 'wand') {
      const {width, height} = history.value;
      selectionParameters={tool,x:p.x,y:p.y,tolerance:Number(q('#refinery-tolerance').value),contiguous:q('#refinery-contiguous').checked};
      setMask(wandSelection(history.value, Math.min(width - 1, p.x), Math.min(height - 1, p.y),
        Number(q('#refinery-tolerance').value), q('#refinery-contiguous').checked));
    } else {
      gesture = {id: event.pointerId, start: p, moved: false};
      path.push(p);
    }
    drawOverlay();
    notify();
  };
  overlay.onpointermove = move;
  overlay.onpointerup = event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    move(event);
    if (tool === 'lasso' && gesture.moved && path.length >= 3) finishLasso();
    gesture = null;
    if (overlay.hasPointerCapture(event.pointerId)) overlay.releasePointerCapture(event.pointerId);
    drawOverlay();
    notify();
  };
  overlay.onpointercancel = clearSelection;

  const observer = new ResizeObserver(() => {
    if (host.isConnected && surface.clientWidth) layoutViewport();
  });
  observer.observe(surface);
  draw();
  render();
  return {refresh: render, dispose: () => observer.disconnect()};

  function notify() {
    render();
    onChange();
  }

  function render() {
    const busy = isBusy();
    for (const id of ['tool','tolerance','contiguous','zoom','compare','zoom-in','zoom-out','zoom-actual','zoom-fit']) {
      q('#refinery-' + id).disabled = busy;
    }
    q('#refinery-zoom-value').textContent = Math.round(currentScale() * 100) + '%';
    surface.classList.toggle('hand-tool', tool === 'hand');
    q('#refinery-undo').disabled = !history.canUndo || busy;
    q('#refinery-redo').disabled = !history.canRedo || busy;
    q('#refinery-remove').disabled = q('#refinery-keep').disabled = !selected || busy;
    q('#refinery-clear').disabled = !selected && !rect && !path.length;
    q('#refinery-crop').disabled = !rect || busy;
    q('#refinery-lasso-finish').disabled = path.length < 3 || busy;
    q('#refinery-selection-info').textContent = rect ? uiText('裁剪：') + rect.width + ' × ' + rect.height + ' px'
      : selected ? uiText('已选 ') + selected + uiText(' 个像素 · 删除背景或仅保留主体')
      : path.length ? uiText('套索已放置 ') + path.length + uiText(' 个点 · 继续点选后「完成套索」')
      : uiText('魔棒点击背景；套索拖动圈选，或逐点点击后完成。');
  }

  function setMask(next) {
    mask = next;
    selected = next?.reduce((count, pixel) => count + pixel, 0) || 0;
  }

  function clearSelection() {
    setMask(null);
    rect = gesture = null;
    path = [];
    drawOverlay();
    notify();
  }

  function stepHistory(direction) {
    if (isBusy()) return;
    history[direction]();
    clearSelection();
    draw();
  }

  function applySelection(keep) {
    if (isBusy() || !selected) return;
    commit(eraseSelection(history.value, mask, keep),{type:keep?'keep-selection':'erase-selection',...selectionParameters});
    clearSelection();
    draw();
  }

  function finishLasso() {
    if (isBusy() || path.length < 3) return;
    selectionParameters={tool:'lasso',points:path.length<=256?path.map(p=>[p.x,p.y]):undefined,checkpointOnly:path.length>256};
    setMask(lassoSelection(history.value.width, history.value.height, path));
    path = [];
    gesture = null;
    drawOverlay();
    notify();
  }

  function draw(image = history.value) {
    const canvas = q('#refinery-image');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image.pixels), image.width, image.height), 0, 0);
    layoutViewport(image);
  }

  function scaleFor(image) {
    return imageViewScale(image, {width: surface.clientWidth, height: surface.clientHeight}, zoom);
  }

  function currentScale() { return scaleFor(history.value); }

  function layoutViewport(image = history.value) {
    const scale = scaleFor(image);
    wrap.style.width = Math.max(1, Math.round(image.width * scale)) + 'px';
    wrap.style.height = Math.max(1, Math.round(image.height * scale)) + 'px';
    drawOverlay();
    q('#refinery-zoom-value').textContent = Math.round(scale * 100) + '%';
  }

  function setZoom(value, anchor) {
    if (isBusy()) return;
    const bounds = surface.getBoundingClientRect(), before = wrap.getBoundingClientRect(), oldScale = currentScale();
    const scroll = {left: surface.scrollLeft, top: surface.scrollTop};
    const point = anchor || {x: bounds.left + surface.clientWidth / 2, y: bounds.top + surface.clientHeight / 2};
    zoom = value > 0 ? Math.max(.05, Math.min(8, value)) : 0;
    layoutViewport();
    const after = wrap.getBoundingClientRect(), position = zoomScroll({point,before,after,oldScale,newScale:currentScale(),scroll});
    surface.scrollLeft = position.left;
    surface.scrollTop = position.top;
    zoomSelect.querySelector('[data-custom-zoom]')?.remove();
    if (![...zoomSelect.options].some(option => Number(option.value) === zoom)) {
      const option = new Option(Math.round(zoom * 100) + '%', String(zoom));
      option.dataset.customZoom = 'true';
      zoomSelect.append(option);
    }
    zoomSelect.value = String(zoom);
  }

  function startPan(event) {
    if (isBusy()) return;
    event.preventDefault();
    surface.focus({preventScroll: true});
    pan = {id: event.pointerId, x: event.clientX, y: event.clientY, left: surface.scrollLeft, top: surface.scrollTop};
    surface.setPointerCapture(event.pointerId);
    surface.classList.add('panning');
  }

  function drawOverlay() {
    const image = history.value, ctx = overlay.getContext('2d');
    overlay.width = image.width;
    overlay.height = image.height;
    const scale = overlay.getBoundingClientRect().width / image.width || 1;
    if (mask) {
      const preview = ctx.createImageData(image.width, image.height);
      for (let i = 0; i < mask.length; i++) {
        if (mask[i]) preview.data.set([54,194,230,95], i * 4);
      }
      ctx.putImageData(preview, 0, 0);
    }
    ctx.strokeStyle = '#ffe195';
    ctx.lineWidth = 1.5 / scale;
    ctx.setLineDash([5 / scale, 4 / scale]);
    if (rect) ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
    if (path.length) {
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (const p of path.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  function point(event) {
    const bounds = overlay.getBoundingClientRect(), {width,height} = history.value;
    return {
      x: Math.max(0, Math.min(width, (event.clientX - bounds.left) / bounds.width * width)),
      y: Math.max(0, Math.min(height, (event.clientY - bounds.top) / bounds.height * height))
    };
  }

  function move(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const p = point(event), {start} = gesture;
    if (Math.hypot(p.x - start.x, p.y - start.y) > 2) gesture.moved = true;
    if (tool === 'crop') {
      const image = history.value, x = Math.floor(Math.min(start.x, p.x)), y = Math.floor(Math.min(start.y, p.y));
      const width = Math.min(image.width - x, Math.ceil(Math.abs(p.x - start.x)));
      const height = Math.min(image.height - y, Math.ceil(Math.abs(p.y - start.y)));
      rect = width && height ? {x,y,width,height} : null;
    } else if (path.length < 4000 && Math.hypot(p.x - path.at(-1).x, p.y - path.at(-1).y) > 1) {
      path.push(p);
    }
    drawOverlay();
  }
}
