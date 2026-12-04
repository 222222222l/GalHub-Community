import {isMediaTrimDirty, markMediaTrimSaved, mediaTrimRange, mountMediaTrim} from './media-trim-editor.mjs';

const styles = `.refinery-trim{display:grid;gap:10px;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
.refinery-trim-heading,.refinery-trim-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px}
.refinery-trim-heading span,.refinery-trim-actions span{color:var(--muted);font-variant-numeric:tabular-nums}
.refinery-trim-fields{display:grid;grid-template-columns:minmax(90px,1fr) auto minmax(90px,1fr) auto;gap:8px;align-items:end}
.refinery-trim-fields label,.refinery-trim-ranges label{display:grid;gap:5px;font-size:11px;color:var(--muted)}
.refinery-trim-fields input{width:100%;padding:7px;min-width:0;font-variant-numeric:tabular-nums}
.refinery-trim button{font-size:11px;padding:8px}
.refinery-trim-ranges{display:grid;grid-template-columns:1fr 1fr;gap:14px}.refinery-trim-ranges input{width:100%;accent-color:var(--accent)}
.refinery-media video{display:block;margin:auto;max-width:100%;max-height:290px}.refinery-media audio{display:block;width:min(100%,600px);margin:40px auto}
@media(max-width:1000px){.refinery-trim-fields{grid-template-columns:1fr auto}.refinery-trim-ranges{grid-template-columns:1fr}}`;

const isVideo = item => item.asset.mime.startsWith('video/');
const unavailable = '当前未配置可用的本地裁切编码器';
export const defaultSuffix = ' · 片段';
export const saveLabel = item => isVideo(item) ? '另存视频片段' : '另存音频片段';
export const note = '拖动切点、输入秒数，或用当前播放位置标记起止。仅保存选中区间；音频为 WAV、视频为 MP4，原素材与已有镜头绑定保留。';
export const isDirty = data => isMediaTrimDirty(data.range);

export function createDraft(item, {candidate} = {}) {
  const range = {};
  const trim = candidate?.asset.trim, sourceFilename = candidate?.asset.derivedFrom?.filename;
  if (trim && (!sourceFilename || sourceFilename === item.asset.filename)) {
    try {
      const {start, end} = mediaTrimRange(trim.start, trim.end, trim.sourceDuration);
      Object.assign(range, {start, end});
      markMediaTrimSaved(range);
    } catch {}
  }
  return {range, capable: false};
}

export function canSave({data}) {
  if (!data.capable || !isDirty(data)) return false;
  try {
    mediaTrimRange(data.range.start, data.range.end, data.range.duration);
    return true;
  } catch {
    return false;
  }
}

export async function saveDraft(draft, {api, project, payload}) {
  if (!draft.data.capable) throw Error(unavailable);
  const {start, end, duration} = draft.data.range;
  const range = mediaTrimRange(start, end, duration);
  const name = payload.name.trim();
  if (!name) throw Error('请填写片段名称');
  const result = await api('/projects/' + project.id + '/media-trim', {
    ...payload, name, start: range.start, end: range.end
  });
  if (draft.nodeId && result.trim) Object.assign(draft.data.range, {start: result.trim.start, end: result.trim.end});
  markMediaTrimSaved(draft.data.range);
  return {result, notice: '已另存「' + result.name + '」，原素材保留'};
}

export function mount(host, draft, {api, onChange, isBusy}) {
  const video = isVideo(draft.item);
  const media = host.ownerDocument.createElement(video ? 'video' : 'audio');
  media.controls = true;
  media.preload = 'auto';
  media.playsInline = true;
  host.innerHTML = '<style>' + styles + '</style><div class="refinery-surface refinery-media"></div>'
    + '<section class="refinery-trim"></section>';
  host.querySelector('.refinery-media').append(media);
  const editor = mountMediaTrim(host.querySelector('.refinery-trim'), media, {
    video, state: draft.data.range, onChange
  });
  media.src = draft.item.asset.url;

  let disposed = false, busy = false;
  api('/media-edit/capabilities').then(capabilities => {
    if (disposed) return;
    draft.data.capable = video ? capabilities.video : capabilities.audio;
    editor.setNotice(draft.data.capable ? '' : unavailable + '，请检查 FFmpeg / FFprobe。');
  }, error => {
    if (disposed) return;
    draft.data.capable = false;
    editor.setNotice('无法读取裁切能力：' + error.message);
  });

  return {
    refresh() {
      const next = isBusy();
      if (next !== busy) {
        busy = next;
        editor.setBusy(next);
      }
    },
    suspend: editor.suspend,
    dispose() {
      disposed = true;
      editor.dispose();
      media.removeAttribute('src');
      media.load();
    }
  };
}
