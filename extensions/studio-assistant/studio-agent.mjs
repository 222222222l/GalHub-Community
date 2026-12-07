export function clampAgentPosition(x,y,width,height,viewportWidth,viewportHeight){return {x:Math.max(8,Math.min(Number.isFinite(x)?x:viewportWidth-width-20,Math.max(8,viewportWidth-width-8))),y:Math.max(8,Math.min(Number.isFinite(y)?y:80,Math.max(8,viewportHeight-height-8)))};}

export function createStudioAgentPanel({api,context,beforeSend,onChange,toast,uiText=s=>s,uiMarkup=(s,...v)=>typeof s==='string'?s:s.reduce((a,b,i)=>a+v[i-1]+b)}){
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  const panel=el('section','studio-agent-panel');panel.id='studio-agent-panel';panel.setAttribute('aria-label','游戏制作助手');
  panel.innerHTML=uiMarkup('<header class="agent-drag" tabindex="0" aria-label="拖动助手窗口，方向键移动"><span class="agent-avatar">✦</span><div><strong>制作助手</strong><small>当前模型 · 把想法变成游戏</small></div><button type="button" class="agent-minimize" aria-label="最小化为悬浮球" title="最小化">−</button></header><div class="agent-context"></div><div class="agent-options"><label>可用工程<select class="agent-scope"><option value="project">当前项目沙箱</option><option value="all">所有游戏项目</option></select></label><label>助手模型（仅影响助手）<select class="agent-model"></select><button type="button" class="agent-refresh-models" title="重新读取本机 pi 可用供应商与模型">刷新模型</button></label></div><div class="agent-history-row"><select class="agent-history" aria-label="制作对话历史"></select><button type="button" class="agent-new">新对话</button></div><div class="agent-messages" role="log" aria-label="制作对话" aria-live="polite"></div><p class="agent-status" role="status"></p><button type="button" class="agent-refresh" hidden>同步工程到编辑器</button><form class="agent-compose"><textarea rows="3" maxlength="12000" aria-label="游戏制作指令" placeholder="例如：添加一位沉默寡言的灯塔守望者，为他写一段初次见面的对白……"></textarea><div><small>Enter 发送 · Shift+Enter 换行</small><button type="button" class="agent-stop" hidden>停止</button><button type="submit" class="primary agent-send">发送 ↗</button></div></form>');
  const q=s=>panel.querySelector(s),header=q('.agent-drag'),messages=q('.agent-messages'),input=q('textarea'),status=q('.agent-status'),scope=q('.agent-scope'),model=q('.agent-model'),history=q('.agent-history');
  const ball=el('button','studio-agent-ball','✦');ball.id='studio-agent-ball';ball.type='button';ball.title=uiText('打开游戏制作助手');ball.setAttribute('aria-label','打开游戏制作助手，可拖动');
  const top=el('button','icon-only','✦');top.id='studio-agent-button';top.title=uiText('游戏制作助手');top.setAttribute('aria-label','打开游戏制作助手');document.getElementById('command-button')?.before(top);
  document.body.append(panel,ball);
  let pref={minimized:true},chat=null,info=null,projectId='',busy=false,polling=false,renderKey='',lastDone='',pending=null,changed=[],disposed=false,dragging=false,suppressClick=false;
  try{pref={...pref,...JSON.parse(localStorage.getItem('gal-studio-agent-layout')||'{}')};}catch{}
  const running=()=>busy||chat?.status==='running';
  const saveLayout=()=>{try{localStorage.setItem('gal-studio-agent-layout',JSON.stringify(pref));}catch{}};
  function place(){const box=panel.getBoundingClientRect(),p=clampAgentPosition(pref.x,pref.y,box.width||420,box.height||620,innerWidth,innerHeight);panel.style.left=p.x+'px';panel.style.top=p.y+'px';const b=clampAgentPosition(pref.bx??innerWidth-80,pref.by??innerHeight-100,58,58,innerWidth,innerHeight);ball.style.left=b.x+'px';ball.style.top=b.y+'px';}
  function minimize(value){pref.minimized=value;panel.hidden=value;ball.hidden=!value;place();saveLayout();if(!value){void sync();input.focus();}}
  function drag(node,target,keys){let start;
    node.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button')&&node!==ball)return;const r=target.getBoundingClientRect();start={px:e.clientX,py:e.clientY,x:r.left,y:r.top,moved:false};node.setPointerCapture(e.pointerId);dragging=true;});
    node.addEventListener('pointermove',e=>{if(!start)return;const dx=e.clientX-start.px,dy=e.clientY-start.py;if(Math.abs(dx)+Math.abs(dy)>4)start.moved=true;const r=target.getBoundingClientRect(),p=clampAgentPosition(start.x+dx,start.y+dy,r.width,r.height,innerWidth,innerHeight);target.style.left=p.x+'px';target.style.top=p.y+'px';pref[keys[0]]=p.x;pref[keys[1]]=p.y;});
    const end=e=>{if(!start)return;if(node===ball&&start.moved)suppressClick=true;if(node.hasPointerCapture(e.pointerId))node.releasePointerCapture(e.pointerId);start=null;dragging=false;saveLayout();};node.addEventListener('pointerup',end);node.addEventListener('pointercancel',end);
    node.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const r=target.getBoundingClientRect();pref[keys[0]]=r.left+({ArrowLeft:-20,ArrowRight:20}[e.key]||0);pref[keys[1]]=r.top+({ArrowUp:-20,ArrowDown:20}[e.key]||0);place();saveLayout();});
  }
  drag(header,panel,['x','y']);drag(ball,ball,['bx','by']);
  q('.agent-refresh-models').onclick=async()=>{info=null;try{await sync();}catch(error){showError(error);}};
  q('.agent-minimize').onclick=()=>minimize(true);top.onclick=()=>minimize(false);ball.onclick=()=>{if(suppressClick){suppressClick=false;return;}minimize(false);};header.ondblclick=e=>{if(!e.target.closest('button'))minimize(true);};
  function showError(error){status.textContent=error.message||String(error);status.classList.add('is-error');}
  function controls(){const active=running();q('.agent-send').disabled=active||!context().projectId;q('.agent-stop').hidden=!active;q('.agent-stop').disabled=busy;scope.disabled=active||!!chat;model.disabled=active;history.disabled=active;q('.agent-new').disabled=active;ball.classList.toggle('is-running',active);ball.title=active?uiText('助手正在制作 · 点击查看'):uiText('打开游戏制作助手');}
  function bubble(role,text){const row=el('div','agent-bubble '+role);row.append(el('small','',role==='user'?'你':'制作助手'),el('div','agent-bubble-text',text));messages.append(row);}
  function render(){controls();const c=context();q('.agent-context').textContent=((!chat||chat.projectId===c.projectId?c.title:chat.projectTitle)||uiText('请先选择作品'))+' · '+((chat?.scope||scope.value)==='all'?uiText('可访问所有项目'):uiText('仅当前项目'))+(chat&&chat.projectId!==c.projectId?uiText(' · 正在处理先前作品'):'');
    const key=JSON.stringify(chat?.turns||[]);if(key===renderKey)return;renderKey=key;const bottom=messages.scrollHeight-messages.scrollTop-messages.clientHeight<90;const opened=new Map([...messages.querySelectorAll('details[data-tool-id]')].map(d=>[d.dataset.toolId,d.open]));messages.replaceChildren();
    if(!chat?.turns.length){bubble('assistant','告诉我想做什么：写剧情、设定角色、调整画面、生成素材，或者检查当前作品。\n默认只访问当前项目；每一步操作都会显示在这里。');return;}
    for(const turn of chat.turns){
      bubble('user',turn.user);
      const activity=turn.activity?.length?turn.activity:[...(turn.tools||[]).map(t=>({type:'tool',toolId:t.id})),...(turn.assistant?[{type:'text',text:turn.assistant}]:[])];
      for(const a of activity){if(a.type==='retry'){messages.append(el('p','agent-progress','后台重试 '+a.attempt+' / '+a.maxRetries+' · '+(a.status?'HTTP '+a.status:'连接或响应中断')+' · '+Math.ceil(a.delayMs/1000)+' 秒后重新请求'+(a.partialText?'（上一段为中断的输出，未执行其中的工具）':'')));continue;}if(a.type==='text'){if(a.text)bubble('assistant',a.text);continue;}if(a.type==='request'){messages.append(el('p','agent-progress','模型请求 '+a.index+' / '+(turn.progress?.maxRequests??'不限')));continue;}const tool=turn.tools.find(t=>t.id===a.toolId);if(!tool)continue;const details=el('details','agent-tool '+tool.status),label=info?.tools.find(t=>t.name===tool.name)?.label||tool.name;details.append(el('summary','',({running:'◌ ',done:'✓ ',failed:'! ',unknown:'? '})[tool.status]+label),el('pre','',JSON.stringify({参数:tool.args,结果:tool.result,错误:tool.error},null,2)));details.dataset.toolId=turn.id+'/'+tool.id;details.open=opened.get(details.dataset.toolId)??tool.status==='failed';messages.append(details);
        if(tool.status==='done'&&tool.name==='game_scene_sequence'){
          const r=tool.result;
          messages.append(el('p','agent-receipt',r.operation==='preview'?(r.valid?'预编排检查通过 · '+r.shots.length+' 个镜头，尚未写入':'预编排缺少素材 · 尚未写入'):r.ok?'已保存 '+r.shots.length+' 个镜头及演出 · 修订 '+r.revision:'镜头序列未保存'));
          for(const d of [...(r.diagnostics||[]),...(r.warnings||[])])messages.append(el('p','agent-receipt','镜头 '+(d.shot+1)+'：'+d.message));
        }
        if(tool.status==='done'&&tool.name==='game_episode'){
          const r=tool.result;messages.append(el('p','agent-receipt',r.versionId?'章节已冻结 · 修订 '+r.revision+' · 可按此版本导出':r.episode?'章节范围已保存 · 修订 '+r.revision:r.report?(r.report.ok?'章节检查通过':'章节检查未通过'):'已读取 '+(r.episodes?.length||0)+' 个章节'));
        }
        if(tool.status==='done'&&/^\/api\/projects\/[a-zA-Z0-9_-]+\/export(?:\?|\-package$)/.test(tool.result?.url||'')){const a=el('a','agent-download','下载 '+(tool.result.format==='html'?'游戏 HTML':'工程包'));a.href=tool.result.url;a.target='_blank';a.rel='noopener';messages.append(a);}
        if(tool.status==='done'&&tool.result?.status==='ready'&&/^\/api\/projects\/[a-zA-Z0-9_-]+\/webgal-build-download\?id=[a-f0-9]{32}$/.test(tool.result.downloadUrl||'')){const a=el('a','agent-download','下载 WebGAL ZIP · 修订 '+tool.result.revision);a.href=tool.result.downloadUrl;a.download='WebGAL-r'+tool.result.revision+'.zip';messages.append(a);}
        if(tool.status==='done'&&tool.result?.status==='ready'&&/^\/api\/projects\/[a-zA-Z0-9_-]+\/game-export-download\?id=[a-f0-9]{32}$/.test(tool.result.downloadUrl||'')){const a=el('a','agent-download','下载游戏 HTML · 修订 '+tool.result.revision);a.href=tool.result.downloadUrl;a.download=tool.result.filename;messages.append(a);}
      }
      if(turn.progress)messages.append(el('p','agent-progress','请求 '+turn.progress.requests+(turn.progress.maxRequests?' / '+turn.progress.maxRequests:'')+' · 工具 '+turn.tools.length+' / '+(turn.progress.maxTools??'不限')+' · '+(turn.status==='running'?turn.progress.phase:'本轮已结束')));if(turn.error)bubble('error',turn.error);if(turn.status==='running'&&!turn.assistant)messages.append(el('p','agent-typing','✦ 正在理解和制作…'));
      if(turn.status!=='running'){const writes=turn.tools.filter(t=>t.status==='done'&&t.result?.ok).length,build=turn.tools.some(t=>t.status==='done'&&t.name==='game_webgal_publish');messages.append(el('p','agent-receipt',writes?'服务端回执：已执行 '+writes+' 次修改 / 任务提交。':build?'服务端回执：已取得发布任务状态；仅 ready 产物可下载。':'服务端回执：本轮没有工程写入或素材提交。'));}
    }
    if(bottom)messages.scrollTop=messages.scrollHeight;
  }
  async function reloadHistory(){const c=context();if(!c.projectId)return;const list=await api('/studio-agent/chats?projectId='+encodeURIComponent(c.projectId));history.replaceChildren();const blank=el('option','','新对话');blank.value='';history.append(blank);for(const item of list.chats){const o=el('option','',item.title+' · '+new Date(item.updatedAt).toLocaleString());o.value=item.id;history.append(o);}history.value=chat?.id||'';return list.chats;}
  async function attach(id){chat=id?await api('/studio-agent/chats/'+id):null;if(chat){chat.projectTitle=context().title;scope.value=chat.scope;}else scope.value='project';history.value=chat?.id||'';lastDone=chat&&chat.status!=='running'?chat.turns.at(-1)?.id||'':'';renderKey='';render();}
  async function newChat(){if(running())return;chat=null;pending=null;scope.value='project';scope.disabled=false;history.value='';renderKey='';render();input.focus();}
  q('.agent-new').onclick=()=>void newChat();history.onchange=()=>void attach(history.value).catch(showError);
  scope.onchange=()=>{if(scope.value==='all'&&!confirm('为新对话开放所有游戏项目的读取和修改权限？不会开放系统文件、密钥或全局连接设置。'))scope.value='project';render();};
  async function synchronize(){if(!changed.length)return;const result=await onChange(changed);q('.agent-refresh').hidden=result!==false;if(result!==false)changed=[];}
  q('.agent-refresh').onclick=()=>void synchronize().catch(showError);
  async function sync(){
    if(disposed||polling||dragging)return;const c=context();if(!c.projectId)return;polling=true;
    try{
      if(!info&&!pref.minimized){const selected=model.value;info=await api('/studio-agent/info');model.replaceChildren();const follow=el('option','','使用工坊助手配置 · '+(info.model||'未配置'));follow.value='';model.append(follow);for(const m of info.models){const o=el('option','','pi · '+m.provider+' · '+(m.name||m.model));o.value=JSON.stringify({provider:m.provider,model:m.model});model.append(o);}model.value=[...model.options].some(o=>o.value===selected)?selected:'';if(!info.available)status.textContent=uiText('请在连接设置配置 OpenAI Chat 模型或本机 pi。');}
      scope.querySelector('[value=all]').disabled=c.role!=='admin';
      if(projectId!==c.projectId&&!running()){projectId=c.projectId;chat=null;pending=null;const list=await reloadHistory();await attach(list?.[0]?.id||'');}
      if(chat?.id){const title=chat.projectTitle;chat=await api('/studio-agent/chats/'+chat.id);chat.projectTitle=title;
        const last=chat.turns.at(-1);if(last&&last.status!=='running'&&last.id!==lastDone){lastDone=last.id;changed=[...new Set(last.tools.filter(t=>t.result?.ok).map(t=>t.result.projectId).filter(Boolean))];await synchronize();status.textContent=({done:last.tools.some(t=>t.result?.ok)?'本轮已执行，请查看回执':last.tools.some(t=>t.status==='done'&&t.name==='game_webgal_publish')?'已回复 · 查看发布任务状态':'已回复 · 本轮没有工程写入',partial:'部分操作未完成，请查看工具回执',failed:'本轮未全部完成，请查看记录',cancelled:'已停止；已提交内容保留',interrupted:'上次任务已中断'})[last.status]||last.status;await reloadHistory();}
      }render();
    }catch(error){showError(error);}finally{polling=false;}
  }
  q('form').onsubmit=async e=>{
    e.preventDefault();const value=input.value.trim();if(!value||running())return;busy=true;controls();status.classList.remove('is-error');status.textContent=uiText('正在保存编辑器改动…');
    try{
      const c=await beforeSend();if(chat&&chat.projectId!==c.projectId)throw Error('作品已切换，请新建当前作品的对话');
      if(!chat){chat=await api('/studio-agent/chats',{projectId:c.projectId,scope:scope.value});chat.projectTitle=c.title;projectId=c.projectId;await reloadHistory();}
      if(!pending||pending.text!==value||pending.chatId!==chat.id)pending={requestId:crypto.randomUUID(),text:value,chatId:chat.id};
      const selected=model.value?JSON.parse(model.value):undefined;const result=await api('/studio-agent/chats/'+chat.id+'/messages',{requestId:pending.requestId,text:value,context:{sessionId:c.sessionId,turnId:c.turnId,lineIndex:c.lineIndex},...(selected?{model:selected}:{})});
      chat={...result,projectTitle:c.title};input.value='';pending=null;status.textContent=(model.value?'pi':info?.transport==='openai-chat'?uiText('当前连接模型'):'pi')+uiText(' 正在制作，可随时停止');renderKey='';render();
    }catch(error){showError(error);}finally{busy=false;controls();}
  };
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();q('form').requestSubmit();}if(e.key==='Escape')minimize(true);});
  q('.agent-stop').onclick=async()=>{if(!chat)return;try{await api('/studio-agent/chats/'+chat.id+'/cancel',{});status.textContent=uiText('正在停止，已提交内容保留');}catch(e){showError(e);}};
  const timer=setInterval(()=>{if(!pref.minimized||running()||!projectId)void sync();},1000);
  const resize=()=>place();window.addEventListener('resize',resize);
  const settingsChanged=()=>{info=null;void sync();};window.addEventListener('studio-settings-changed',settingsChanged);
  const leave=e=>{if(running()){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',leave);
  minimize(pref.minimized);void sync();
  return {open:()=>minimize(false),refresh:sync,dispose(){disposed=true;clearInterval(timer);window.removeEventListener('studio-settings-changed',settingsChanged);window.removeEventListener('resize',resize);window.removeEventListener('beforeunload',leave);panel.remove();ball.remove();top.remove();}};
}
