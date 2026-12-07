import {uiMarkup, uiText} from './ui-text.mjs';
import {openStudioCommunity} from './studio-community.mjs';
import {connectCommunityPanel} from './community-publish.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const size=n=>(n/1024/1024).toFixed(2)+' MiB';
export async function prepareGameExport({save,project,sessionId,options,api,episodeId,versionId}){
  const saved=await save();
  if(saved.id!==project.id)throw Error(uiText('作品已切换，停止导出；请重新打开导出窗口'));
  return api('/projects/'+saved.id+'/game-export',{revision:saved.revision,sessionId,options,...(episodeId?{episodeId,versionId}:{})});
}
export function openGameExport({project,sessionId,api,openModal,beforeExport=async()=>project,episodeId,versionId}){
  if(!document.querySelector('link[data-game-export]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/game-export.css';link.dataset.gameExport='true';document.head.append(link);}
  const $=id=>document.getElementById(id),route='/projects/'+project.id+'/game-export';let busy=false,current,webp=false,mp3=false;
  const imageFields=(key,title)=>'<fieldset class="export-image"><legend>'+title+uiMarkup('</legend><label>格式<select id="export-')+key+uiMarkup('-format"><option value="original">原格式 · 无损保留</option><option value="webp">WebP · 保留透明</option></select></label><label>质量 <output id="export-')+key+'-value">90</output><input id="export-'+key+uiMarkup('-quality" type="range" min="30" max="100" value="90"></label><label>最长边<select id="export-')+key+'-edge">'+[0,256,512,768,1024,1280,1600,1920,2560,3840,8192].map(n=>'<option value="'+n+'">'+(n?n+' px':'保持原尺寸')+'</option>').join('')+'</select></label></fieldset>';
  const audioFields=(key,title,rate,mono)=>'<fieldset class="export-image"><legend>'+title+uiMarkup('</legend><label>编码<select id="export-')+key+uiMarkup('-format"><option value="original">保留原音频</option><option value="mp3">MP3 · 压缩体积</option></select></label><label>目标码率（越低压缩越强）<select id="export-')+key+'-bitrate">'+[32,48,64,80,96,128,160,192,256,320].map(n=>'<option value="'+n+'"'+(n===rate?' selected':'')+'>'+n+' kbps</option>').join('')+'</select></label><label class="export-mono"><input type="checkbox" id="export-'+key+'-mono"'+(mono?' checked':'')+uiMarkup('>转为单声道</label></fieldset>');
  openModal(uiText('导出游戏 HTML'),uiMarkup('<section class="game-export-panel"><p>保存当前改动后，导出所选世界线和可到达的剧情分支。单个 HTML 可离线打开游玩。</p><div class="export-top"><label class="field">世界线<select id="export-session">')+project.sessions.filter(s=>!s.archivedAt).map(s=>'<option value="'+s.id+'"'+(s.id===sessionId?' selected':'')+'>'+esc(s.name)+'</option>').join('')+uiMarkup('</select></label><label class="field">导出预设<select id="export-preset"><option value="original">原画质 · 保留全部素材</option><option value="balanced">均衡 · WebP 高清</option><option value="light">轻量 · 缩小图片，省略鉴赏库</option></select></label></div><fieldset class="export-includes"><legend>包含素材</legend>')+Object.entries({voices:'对白配音',portraits:'立绘与表情',backgrounds:'背景与 CG',bgm:'背景音乐',sfx:'环境与攻击音效',gallery:'鉴赏库素材'}).map(([k,v])=>'<label><input id="export-include-'+k+'" type="checkbox" checked>'+v+'</label>').join('')+'</fieldset><div class="export-images">'+audioFields('voice-audio','对白配音压缩',96,true)+audioFields('bgm-audio','BGM 压缩',160,false)+uiMarkup('</div><p class="form-note">配音与 BGM 可分别设置码率。均衡推荐配音 96 / BGM 160 kbps；轻量推荐 64 / 96 kbps。压缩只处理导出副本；已更小的音频保留原编码，音效保持原样。</p><div class="export-images">')+imageFields('background','背景与 CG 压缩')+imageFields('portrait','立绘压缩')+uiMarkup('</div><p class="form-note">质量越低、最长边越小，包体通常越小。UI 和动态模型保持原样；局部表情补丁保持原尺寸以避免错位。取消鉴赏库可排除未在剧情使用的收藏素材。原工程不变。</p><p id="export-location" class="form-note">正在读取导出目录与编码器…</p><div id="export-status" class="export-status" role="status" aria-live="polite">准备导出</div><progress id="export-progress" hidden></progress><div id="export-result"></div><div class="form-actions"><button id="export-cancel" hidden>取消本次导出</button><button id="export-confirm" class="primary" disabled>保存全部改动并导出</button></div><details id="export-history"><summary>最近导出</summary><div id="export-history-list">正在读取…</div></details></section>'));
  const status=$('export-status'),confirm=$('export-confirm'),cancel=$('export-cancel'),result=$('export-result'),progress=$('export-progress'),alive=()=>status.isConnected&&status.closest('dialog')?.open;
  connectCommunityPanel(status.parentElement,{project,api});
  if(episodeId){const e=project.episodes.find(e=>e.id===episodeId),v=e.versions.find(v=>v.id===versionId);$('export-session').parentElement.hidden=true;status.parentElement.querySelector('p').textContent=uiText('导出冻结章节「')+e.title+'」v'+v.number+'（'+(v.status==='release'?uiText('正式'):uiText('测试'))+uiText('）。后续编辑不会改变此版本。');}
  $('export-preset').disabled=true;
  function message(text,error=false){status.textContent=text;status.classList.toggle('error',error);}
  function controls(locked){for(const input of status.parentElement.querySelectorAll('select,input'))input.disabled=locked;confirm.disabled=locked;cancel.hidden=!locked||!current;}
  function syncImage(key){const original=$('export-'+key+'-format').value==='original';$('export-'+key+'-quality').disabled=original;$('export-'+key+'-edge').disabled=original;$('export-'+key+'-value').textContent=$('export-'+key+'-quality').value;}
  function syncAudio(key){const included=$('export-include-'+(key==='voice-audio'?'voices':'bgm')).checked,original=$('export-'+key+'-format').value==='original';$('export-'+key+'-format').disabled=!included;$('export-'+key+'-bitrate').disabled=!included||original;$('export-'+key+'-mono').disabled=!included||original;}
  function unlock(){controls(false);for(const k of ['background','portrait'])syncImage(k);for(const k of ['voice-audio','bgm-audio'])syncAudio(k);cancel.hidden=true;}
  const readyTasks=new Map();
  status.parentElement.addEventListener('click',event=>{
    const button=event.target.closest('[data-upload-export]');
    const task=button&&readyTasks.get(button.dataset.uploadExport);
    if(task)openStudioCommunity({task,title:project.title});
  });
  function link(t){
    readyTasks.set(t.id,t);
    const upload=t.bytes<=50*1024*1024?' <button type="button" data-upload-export="'+esc(t.id)+uiMarkup('">上传到作品社区</button>'):uiMarkup(' <span class="form-note">社区上限 50 MB，请压缩后重新导出。</span>');
    return '<a class="button primary" href="'+esc(t.downloadUrl)+'" download="'+esc(t.filename)+'">下载 HTML · '+size(t.bytes)+'</a>'+upload+((t.episodeId && project.episodes?.find(e=>e.id===t.episodeId)?.versions.some(v=>v.id===t.versionId&&v.status==='release'))?' <button type="button" data-community-task="'+esc(t.id)+uiMarkup('">管理冻结章节发行</button>'):'');}
  function completed(t){
    busy=false;unlock();progress.hidden=true;
    if(t.status!=='ready'){message(t.error||uiText('导出已取消'),t.status==='failed');return;}
    message(uiText('导出完成 · 修订 ')+t.revision+' · '+size(t.bytes));
    const r=t.report,saved=r?.sourceBytes?Math.max(0,(1-r.embeddedBytes/r.sourceBytes)*100).toFixed(1):'0.0';
    const audio=r?.audio?['voice','bgm'].map(k=>{const a=r.audio[k];return '<p>'+(k==='voice'?'配音':'BGM')+'：'+a.count+' 项 · '+size(a.sourceBytes)+' → '+size(a.embeddedBytes)+' · 压缩 '+a.compressed+uiMarkup(' 项</p>');}).join(''):'';
    result.innerHTML='<div class="export-ready"><strong>'+esc(t.filename)+'</strong><p>'+link(t)+uiMarkup('</p><p>已保存到服务器目录：</p><code>')+esc(t.outputPath)+'</code>'+(r?'<p>'+r.assetCount+' 项素材 · 图像压缩 '+r.imagesCompressed+' 张 · 已选素材减少 '+saved+'%'+(r.dimensionProtected?' · '+r.dimensionProtected+' 张表情素材保持尺寸':'')+'</p>':'')+audio+uiMarkup('<p class="form-note">文件已写入以上目录。点击下载还可另存一份，浏览器副本的位置由下载设置决定。</p></div>');
  }
  async function poll(){
    if(!alive()||!current)return;
    try{
      current=await api(route+'?id='+current.id);if(!alive())return;
      if(!['queued','running'].includes(current.status)){completed(current);void history().catch(()=>{});return;}
      const p=current;message(p.phase==='assets'?(p.processing==='voice'?uiText('正在处理配音'):p.processing==='bgm'?uiText('正在处理 BGM'):uiText('正在整理与压缩素材'))+' '+p.completed+' / '+p.total+' · '+size(p.embeddedBytes):p.status==='queued'?uiText('等待导出…'):uiText('正在准备离线游戏…'));
      if(p.total){progress.max=p.total;progress.value=p.completed;}else progress.removeAttribute('value');
      setTimeout(poll,800);
    }catch(error){if(!alive())return;busy=false;unlock();progress.hidden=true;message(error.message+uiText('。后台任务可能仍在继续，可重新打开窗口查看最近导出。'),true);}
  }
  async function history(){
    const data=await api(route);if(!alive())return;
    $('export-history-list').innerHTML=data.items.slice(0,5).map(t=>'<div class="export-history-item"><p><strong>'+esc(t.sessionName)+' · r'+t.revision+' · '+esc({ready:'已完成',failed:'失败',cancelled:'已取消',queued:'排队中',running:'导出中'}[t.status])+'</strong> '+(t.status==='ready'?link(t):esc(t.error||''))+'</p><p class="form-note">'+esc(({original:'原画质',balanced:'均衡',light:'轻量'})[t.options.preset])+' · '+(t.options.voices?'含配音':'无配音')+' · '+(t.options.gallery?'含鉴赏库':'无鉴赏库')+'</p>'+(t.outputPath?'<code>'+esc(t.outputPath)+'</code>':'')+'</div>').join('')||uiMarkup('<p class="form-note">还没有导出记录。</p>');
    return data.items;
  }
  for(const k of ['background','portrait']){$('export-'+k+'-format').onchange=()=>syncImage(k);$('export-'+k+'-quality').oninput=()=>syncImage(k);syncImage(k);}
  for(const k of ['voice-audio','bgm-audio']){$('export-'+k+'-format').onchange=()=>syncAudio(k);$('export-include-'+(k==='voice-audio'?'voices':'bgm')).onchange=()=>syncAudio(k);syncAudio(k);}
  $('export-preset').onchange=()=>{
    const preset=$('export-preset').value;if(preset!=='original'&&!webp){$('export-preset').value='original';message(uiText('当前环境不能使用 WebP 压缩，请选择原画质，或配置本地 Python/Pillow。'),true);return;}
    for(const k of ['background','portrait']){const values=preset==='original'?['original',90,0]:preset==='balanced'?['webp',k==='portrait'?90:88,k==='portrait'?1600:1920]:['webp',k==='portrait'?82:75,k==='portrait'?1024:1280];['format','quality','edge'].forEach((v,i)=>{$('export-'+k+'-'+v).value=values[i];});syncImage(k);}
    $('export-include-gallery').checked=preset!=='light';
    for(const k of ['voice-audio','bgm-audio']){$('export-'+k+'-format').value=preset==='original'||!mp3?'original':'mp3';$('export-'+k+'-bitrate').value=preset==='light'?(k==='voice-audio'?64:96):(k==='voice-audio'?96:160);$('export-'+k+'-mono').checked=k==='voice-audio';syncAudio(k);}
  };
  confirm.onclick=async()=>{
    if(busy)return;busy=true;current=null;controls(true);result.innerHTML='';message(uiText('正在保存剧本、舞台、UI 和图片精修…'));progress.hidden=false;progress.removeAttribute('value');
    const options={preset:$('export-preset').value};for(const k of ['voices','portraits','backgrounds','bgm','sfx','gallery'])options[k]=$('export-include-'+k).checked;
    for(const k of ['background','portrait'])options[k]={format:$('export-'+k+'-format').value,quality:Number($('export-'+k+'-quality').value),maxEdge:Number($('export-'+k+'-edge').value)};
    for(const [key,id] of [['voiceAudio','voice-audio'],['bgmAudio','bgm-audio']])options[key]={format:$('export-'+id+'-format').value,bitrate:Number($('export-'+id+'-bitrate').value),mono:$('export-'+id+'-mono').checked};
    try{const response=await prepareGameExport({save:beforeExport,project,sessionId:$('export-session').value,options,api,episodeId,versionId});if(!alive())return;current=response.task;cancel.hidden=false;await poll();}
    catch(error){if(!alive())return;busy=false;unlock();progress.hidden=true;message(error.message,true);}
  };
  cancel.onclick=async()=>{if(!current)return;cancel.disabled=true;try{current=await api(route+'-cancel',{id:current.id});if(alive())completed(current);}catch(e){if(alive())message(e.message,true);}finally{cancel.disabled=false;}};
  void (async()=>{try{
    const capabilities=await api(route+'-options');if(!alive())return;webp=capabilities.webp;mp3=capabilities.mp3;$('export-preset').disabled=false;
    $('export-location').textContent=uiText('服务器导出目录：')+capabilities.outputDir+(webp?uiText(' · WebP 可用'):uiText(' · WebP 需要本地 Python/Pillow'))+(mp3?uiText(' · MP3 可用'):uiText(' · 音频压缩需要 FFmpeg/libmp3lame'));
    for(const k of ['background','portrait'])$('export-'+k+'-format').querySelector('[value="webp"]').disabled=!webp;
    for(const k of ['voice-audio','bgm-audio'])$('export-'+k+'-format').querySelector('[value="mp3"]').disabled=!mp3;
    const items=await history();if(!alive())return;confirm.disabled=false;const running=items?.find(t=>['queued','running'].includes(t.status));if(running){current=running;busy=true;controls(true);progress.hidden=false;void poll();}
  }catch(error){if(alive())message(error.message,true);}})();
}
