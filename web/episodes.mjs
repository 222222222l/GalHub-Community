import {uiMarkup, uiText} from './ui-text.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function openEpisodes({episodeId,project,sessionId,api,openModal,beforeSave,onProject,onPreview,onExport,onContinue}){
  let selected=episodeId||'',busy=false;
  openModal(uiText('章节发布'),uiMarkup('<section id="episode-panel"><p>将同一世界线的一段完整镜头冻结为独立章节。旧版本保留当时的画面、音频、UI 和字体；继续创作不会改变旧版本。</p><div id="episode-content"></div><p id="episode-status" role="status" aria-live="polite"></p></section>'));
  const root=document.getElementById('episode-panel'),body=root.querySelector('#episode-content'),status=root.querySelector('#episode-status');
  const episodes=()=>project.episodes||[],current=()=>episodes().find(e=>e.id===selected);
  function render(){
    const e=current(),sessions=project.sessions.filter(s=>s.frames?.length),s=project.sessions.find(s=>s.id===(e?.sessionId||sessionId))||sessions[0],frames=s?.frames||[];
    body.innerHTML=uiMarkup('<label>章节<select id="episode-select"><option value="">新建章节</option>')+episodes().slice().sort((a,b)=>a.order-b.order).map(e=>'<option value="'+e.id+'"'+(selected===e.id?' selected':'')+'>'+e.order+' · '+esc(e.title)+'</option>').join('')+uiMarkup('</select></label><div class="form-grid"><label>章节名称<input id="episode-title" maxlength="120" value="')+esc(e?.title||'第 '+(episodes().length+1)+' 章')+uiMarkup('"></label><label>顺序<input id="episode-order" type="number" min="1" max="1000" value="')+(e?.order||episodes().length+1)+uiMarkup('"></label><label>世界线<select id="episode-session">')+sessions.map(x=>'<option value="'+x.id+'"'+(x.id===s?.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label></div><div class="form-grid">'+['start','end'].map((key,i)=>'<label>'+(i?'结束镜头（包含）':'开始镜头（包含）')+'<select id="episode-'+key+'">'+frames.map((f,n)=>'<option value="'+f.id+'"'+(f.id===(i?e?.endTurnId||frames.at(-1)?.id:e?.startTurnId||frames[0]?.id)?' selected':'')+'>'+(n+1)+' · '+esc(f.scene.title)+'</option>').join('')+'</select></label>').join('')+'</div><div class="form-actions"><button data-episode-action="save" '+(!frames.length?'disabled':'')+uiMarkup('>保存章节范围</button>')+(e?uiMarkup('<button data-episode-action="check">检查章节</button><button data-episode-action="release" class="primary">正式冻结新版本</button><button data-episode-action="draft">测试冻结 · 使用当前素材</button><button data-episode-action="continue">返回此世界线继续制作</button>'):'')+uiMarkup('</div><p class="form-note">按完整镜头切章；跨边界的范围音轨需要先拆分。正式冻结要求相关生成任务完成且素材完整。测试冻结会在播放器显示缺失/等待提示。数值触发跳转与视频演出暂不支持冻结。</p>')+(e?uiMarkup('<h3>已冻结版本</h3>')+e.versions.slice().reverse().map(v=>'<div class="card"><strong>v'+v.number+' · '+(v.status==='release'?'正式':'测试')+' · 源修订 '+v.sourceRevision+'</strong><p>'+esc(new Date(v.createdAt).toLocaleString())+' · '+v.report.turns+' 镜头 · '+v.report.assets+' 项素材 · '+esc(v.exit.label)+'</p><small>'+v.contentHash.slice(0,16)+'</small><div class="form-actions"><button data-episode-preview="'+v.id+uiMarkup('">预览此版本</button><button data-episode-export="')+v.id+uiMarkup('">导出此版本 HTML</button></div></div>')).join(''):'');
    root.querySelector('#episode-select').onchange=ev=>{selected=ev.target.value;status.textContent='';render();};
    root.querySelector('#episode-session').onchange=ev=>{sessionId=ev.target.value;const s=project.sessions.find(s=>s.id===sessionId);for(const [key,i] of [['start',0],['end',1]])root.querySelector('#episode-'+key).innerHTML=s.frames.map((f,n)=>'<option value="'+f.id+'"'+(i&&n===s.frames.length-1?' selected':'')+'>'+(n+1)+' · '+esc(f.scene.title)+'</option>').join('');};
  }
  async function saved(){const next=await beforeSave();if(next.id!==project.id)throw Error(uiText('作品已切换，请重新打开章节发布'));project=next;return next;}
  async function saveDefinition(){
    const value=id=>root.querySelector('#episode-'+id).value,input={episodeId:selected||undefined,title:value('title'),order:Number(value('order')),sessionId:value('session'),startTurnId:value('start'),endTurnId:value('end')};
    await saved();const result=await api('/projects/'+project.id+'/episode-save',{...input,revision:project.revision});project=result.project;selected=result.episodeId;onProject(project);return result;
  }
  root.onclick=async ev=>{
    const button=ev.target.closest('button');if(!button||busy)return;busy=true;status.textContent=uiText('正在处理…');for(const b of root.querySelectorAll('button'))b.disabled=true;
    try{
      const action=button.dataset.episodeAction;
      if(action==='continue'){onContinue(current());return;}
      if(button.dataset.episodePreview){await saved();await onPreview(project,selected,button.dataset.episodePreview);status.textContent=uiText('预览使用已冻结版本');return;}
      if(button.dataset.episodeExport){await saved();onExport(project,selected,button.dataset.episodeExport);return;}
      if(action==='save'){await saveDefinition();render();status.textContent=uiText('章节范围已保存');return;}
      if(action==='check'||action==='draft'||action==='release'){
        await saveDefinition();
        if(action==='check'){const report=await api('/projects/'+project.id+'/episode-check',{episodeId:selected,revision:project.revision});render();status.textContent=(report.ok?uiText('检查通过'):uiText('检查未通过'))+' · '+report.turns+uiText(' 镜头 · ')+report.assets+uiText(' 项素材。')+[...report.issues,...report.warnings].map(i=>i.message).join('；');return;}
        const result=await api('/projects/'+project.id+'/episode-freeze',{episodeId:selected,revision:project.revision,status:action==='release'?'release':'draft',acceptCurrentAssets:action==='draft'});project=result.project;onProject(project);render();status.textContent=uiText('已冻结 v')+current().versions.at(-1).number+uiText('，可预览或导出。')+result.report.issues.map(i=>i.message).join('；');
      }
    }catch(error){status.textContent=error.message;}
    finally{busy=false;for(const b of root.querySelectorAll('button'))b.disabled=false;}
  };
  render();
}
