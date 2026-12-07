import {uiMarkup, uiText} from './ui-text.mjs';
import {createStoryRouting} from './story-routing.mjs';
import {simpleTextModel} from './model-routing.mjs';
import {immersiveInput,immersivePosition,immersiveChoiceInput} from './immersive-input.mjs';

export function createImmersiveUI({state,api,modelAudit,onConfigure,onProject,redraw,renderStage,toast,next,previous,recovery}) {
  const $=id=>document.getElementById(id),interaction=document.querySelector('.interaction'),choices=$('choices'),input=$('player-action');
  const originalPlaceholder=input.placeholder;
  const opening=document.createElement('div');opening.id='immersive-opening';
  opening.innerHTML=uiMarkup('<h1></h1><p></p><button>开启故事</button>');
  $('stage-empty').append(opening);
  document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/immersive.css">');
  const controls=document.createElement('div');controls.id='immersive-controls';controls.className='immersive-only';
  controls.innerHTML=uiMarkup('<button id="immersive-exit" title="返回制作工作台">‹ 返回制作</button><span></span><button id="immersive-path" role="switch" aria-label="简易沉浸"></button><button id="immersive-model-audit" data-simple-model-audit>模型自检</button><button id="immersive-api">文字 API</button><button id="immersive-back" aria-label="上一句，可从历史改变选择">‹</button><button id="immersive-next" aria-label="下一句">›</button><button id="immersive-sound" aria-label="开启或关闭声音">声音</button>');
  $('stage').append(controls);
  const history=document.createElement('select');
  history.id='immersive-history';history.setAttribute('aria-label',uiText('历史回放'));history.title=uiText('历史回放 · 定位镜头后可用 /meta 修改立绘');
  controls.insertBefore(history,controls.querySelector('span'));
  const status=document.createElement('span');status.id='immersive-status';status.className='immersive-only';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const attach=document.createElement('button');attach.id='immersive-attach';attach.className='immersive-only';attach.textContent='＋';attach.title=uiText('添加 /meta 参考图片或文本');attach.setAttribute('aria-label',attach.title);
  const picker=document.createElement('input');picker.type='file';picker.multiple=true;picker.accept='.png,.jpg,.jpeg,.webp,.txt,.md,.json,.csv';picker.hidden=true;picker.id='immersive-files';
  const chips=document.createElement('div');chips.id='immersive-attachments';chips.className='immersive-only';
  const cancel=document.createElement('button');cancel.id='immersive-cancel';cancel.className='immersive-only';cancel.textContent=uiText('停止');cancel.hidden=true;
  const retry=document.createElement('button');retry.id='immersive-media-retry';retry.className='immersive-only';retry.textContent=uiText('重试素材');retry.hidden=true;
  input.before(chips);input.after(picker);document.querySelector('.composer-footer').prepend(attach,status,retry,cancel);
  let projectId='',historyProject,request=null,files=[],wasLive=false,auditProject='',loading=false,polling=false,applied='',mediaApplied='',restoredFailure='',note='',lastPayload=null;
  const routeTrail=[];
  let routingProject,routing;
  function continuation(){
    if(routingProject!==state.project){routingProject=state.project;routing=createStoryRouting(state.project);}
    const f=activeFrame();
    return f&&routing.authored({sessionId:state.sessionId,turnId:f.id});
  }
  const position=()=>({sessionId:state.sessionId,turnId:activeFrame()?.id,line:state.line});
  function seekPosition(target){
    const session=state.project.sessions.find(s=>s.id===target.sessionId);
    const index=session?.frames.findIndex(f=>f.id===target.turnId)??-1;
    if(index<0)return false;
    Object.assign(state,{sessionId:target.sessionId,index,line:Math.min(target.line||0,session.frames[index].scene.lines.length-1)});
    lastPayload=null;redraw();return true;
  }
  function rememberLink(from,to){
    if(from.turnId&&to.turnId&&(from.sessionId!==to.sessionId||from.turnId!==to.turnId)){
      routeTrail.push({from,to});
      if(routeTrail.length>128)routeTrail.shift();
    }
  }
  function rewindLink(){
    const entry=routeTrail.at(-1),current=position();
    if(!entry||entry.to.sessionId!==current.sessionId||entry.to.turnId!==current.turnId)return false;
    routeTrail.pop();return seekPosition(entry.from);
  }
  function followContinuation(){
    const link=continuation();
    if(!link)return false;
    if(link.target){
      const from=position();
      if(seekPosition(link.target)){rememberLink(from,position());render();}
    }
    return true;
  }
  const pending=()=>loading||['queued','generating','validating'].includes(request?.status);
  const safe=fn=>async(...args)=>{try{await fn(...args);}catch(e){toast(e.message,true);}};
  const base=()=>'/projects/'+state.project.id+'/immersive';
  const activeFrame=()=>state.project?.sessions.find(s=>s.id===state.sessionId)?.frames[state.index];
  function clearFiles(){for(const f of files)if(f.url)URL.revokeObjectURL(f.url);files=[];chips.replaceChildren();}
  function renderFiles(){chips.replaceChildren();for(const [index,f] of files.entries()){const chip=document.createElement('span');chip.className='immersive-attachment';if(f.url){const img=document.createElement('img');img.src=f.url;img.alt='';chip.append(img);}const label=document.createElement('span');label.textContent=f.file.name;const remove=document.createElement('button');remove.textContent='×';remove.setAttribute('aria-label',uiText('移除 ')+f.file.name);remove.onclick=()=>{if(f.url)URL.revokeObjectURL(f.url);files.splice(index,1);lastPayload=null;renderFiles();};chip.append(label,remove);chips.append(chip);}}
  async function addFiles(list){
    if(pending())return;
    if(files.length+list.length>4)throw Error(uiText('最多添加 4 个参考文件'));
    for(const file of list){if(file.size>9*1024*1024)throw Error(uiText('单个参考文件不能超过 9 MB'));if(!/\.(png|jpe?g|webp|txt|md|json|csv)$/i.test(file.name))throw Error(uiText('请选择图片或 UTF-8 文本文件'));}
    if(files.reduce((n,f)=>n+f.file.size,0)+list.reduce((n,f)=>n+f.size,0)>24*1024*1024)throw Error(uiText('附件总大小不能超过 24 MB'));
    for(const file of list)files.push({file,url:file.type.startsWith('image/')?URL.createObjectURL(file):null});
    if(immersiveInput(input.value).mode==='play')input.value=input.value.trim()?input.value+'\n/meta 按附件参考制作。':'/meta ';
    lastPayload=null;renderFiles();render();input.focus();
  }
  attach.onclick=()=>picker.click();picker.onchange=safe(async()=>{await addFiles([...picker.files]);picker.value='';});
  interaction.addEventListener('dragover',e=>{if(state.mode==='live'){e.preventDefault();interaction.classList.add('drag-over');}});
  interaction.addEventListener('dragleave',()=>interaction.classList.remove('drag-over'));
  interaction.addEventListener('drop',safe(async e=>{if(state.mode!=='live')return;e.preventDefault();interaction.classList.remove('drag-over');await addFiles([...e.dataTransfer.files]);}));
  input.addEventListener('paste',safe(async e=>{if(state.mode!=='live'||!e.clipboardData.files.length)return;e.preventDefault();await addFiles([...e.clipboardData.files]);}));
  input.addEventListener('input',()=>{lastPayload=null;if(state.mode==='live')render();});
  input.addEventListener('keydown',safe(async e=>{if(state.mode==='live'&&e.key==='Enter'&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing){e.preventDefault();await send();}}));
  $('immersive-api').onclick=()=>onConfigure();
  $('immersive-model-audit').onclick=modelAudit.open;
  $('immersive-path').onclick=safe(()=>enter(state.immersiveExecutionMode==='simple'?'advanced':'simple'));
  $('immersive-exit').onclick=()=>{state.mode='create';redraw();};
  $('immersive-sound').onclick=()=>{state.audio=!state.audio;renderStage();render();};
  $('immersive-back').onclick=()=>previous();$('immersive-next').onclick=()=>next();
  history.onchange=()=>{
    const [sessionId,turnId]=history.value.split('/');
    const index=state.project.sessions.find(s=>s.id===sessionId)?.frames.findIndex(f=>f.id===turnId);
    if(index===undefined||index<0)return;
    routeTrail.length=0;Object.assign(state,{sessionId,index,line:0});lastPayload=null;redraw();
  };
  $('stage').addEventListener('click',e=>{if(state.mode==='live'&&!e.target.closest('button,input,textarea,select,a'))next();});
  cancel.onclick=safe(async()=>{if(request){request=await api(base()+'/'+request.id+'/cancel',{});render();}});
  retry.onclick=safe(async()=>{for(const j of request?.media.jobs||[])if(['failed','interrupted','cancelled'].includes(j.status))await api('/jobs/'+j.id+'/retry',{});request=await api(base()+'/'+request.id+'/media',{});render();});
  function mediaText(){
    if(!request||request.status!=='committed')return '';
    if(request.media.status==='text-only')return ['纯文字 · 已保存',...(request.media.warnings||[])].join(' · ');
    const jobs=request.media.jobs||[],groups=[['画面',['background','portrait']],['CG',['cg']],['配音',['voice']],['音效',['sfx']],['配乐',['bgm']]];
    const parts=groups.map(([label,kinds])=>{const part=jobs.filter(j=>kinds.includes(j.kind)),failed=part.filter(j=>['failed','interrupted','cancelled','missing'].includes(j.status)).length;return part.length?label+' '+(failed?'失败 '+failed:part.filter(j=>j.status==='ready').length+'/'+part.length):'';});
    const download=jobs.find(j=>j.status==='running'&&j.phase==='downloading');
    if(download)parts.push('正在下载 '+download.downloadFile);
    if(request.media.cg?.status==='waiting')parts.push('CG 等待参考素材：'+request.media.cg.missing.join('、'));
    const expressions=request.media.expressions||[];
    if(expressions.length)parts.push('立绘差分 '+(expressions.some(e=>e.status==='waiting')?'等待基础立绘':expressions.some(e=>e.status==='failed')?'生成失败':expressions.filter(e=>e.status==='bound').length+'/'+expressions.length));
    return parts.filter(Boolean).join(' · ')||(request.media.warnings?.length?'素材待配置':'');
  }
  function render(){
    if(!state.project)return;
    const live=state.mode==='live';document.body.classList.toggle('immersive-mode',live);
    const simple=state.immersiveExecutionMode==='simple';
    const auditTarget=live&&simple?state.project.id:'';
    if(auditTarget!==auditProject){auditProject=auditTarget;if(auditTarget)void modelAudit.check();}
    if(projectId!==state.project.id){projectId=state.project.id;request=null;applied='';note='';lastPayload=null;clearFiles();restore().catch(e=>{note=e.message;});}
    if(live){
      const pane=$('visual-preview-pane')||document.querySelector('main');if(interaction.parentElement!==pane)pane.append(interaction);
      if(choices.parentElement!==$('stage'))$('stage').append(choices);
      input.placeholder=activeFrame()?.scene.choices?.length?uiText('点选已有分支继续回放。重做请单独发送「/meta 重新生成选项 2」'):
        activeFrame()?uiText('说话或行动… 也可发送「/meta 把本镜头的角色立绘换成指定差分」'):uiText('说话或行动… 可在后面加 /meta 制作要求，同时发送（可附参考图）');
      input.setAttribute('aria-label',uiText('沉浸互动输入，/meta 为创作指导'));
      if(['failed','cancelled','conflict'].includes(request?.status)&&restoredFailure!==request.id){if(!input.value)input.value=request.inputText||'';restoredFailure=request.id;}
      input.disabled=false;$('advance-button').textContent=pending()?uiText('编排中…'):immersiveInput(input.value).mode==='meta'?uiText('发送指导 ↗'):immersiveInput(input.value).mode==='mixed'?uiText('发送剧情与指导 ↗'):uiText('发送 ↗');$('advance-button').disabled=pending();
      for(const button of chips.querySelectorAll('button'))button.disabled=pending();
      attach.disabled=pending();cancel.hidden=!pending()||!request;retry.hidden=!(request?.status==='committed'&&request.media.status!=='planning'&&(request.media.warnings?.length||request.media.jobs?.some(j=>['failed','interrupted','cancelled'].includes(j.status))));
      retry.textContent=uiText('重试素材');
      const states={queued:'已接收',generating:'导演编排中',validating:'正在校验',failed:'生成失败',cancelled:'已停止',conflict:'设定已改变，请重新发送'};
      status.textContent=loading?uiText('正在提交…'):states[request?.status]||note||request?.feedback||mediaText()||(immersiveInput(input.value).mode==='meta'?uiText('创作指导 · 不进入角色对白'):immersiveInput(input.value).mode==='mixed'?uiText('剧情与制作同时处理'):uiText('你是主角 · 点击画面继续'));
      if(request?.status==='committed'&&mediaText()&&(note||request.feedback))status.textContent+=' · '+mediaText();
      if(request?.status==='failed'&&request.error)status.textContent+=' · '+request.error;
      if(request?.model)status.textContent+=uiText(' · 本轮 ')+request.model;
      status.title=request?.error||[...(request?.media.warnings||[]),...(request?.media.jobs||[]).map(j=>j.error).filter(Boolean)].join('\n')||status.textContent;
      status.classList.toggle('has-error',['failed','conflict'].includes(request?.status));
      $('immersive-api').hidden=!simple||state.boot.access?.role!=='admin';
      $('immersive-model-audit').hidden=!simple;
      $('immersive-path').setAttribute('aria-checked',String(simple));$('immersive-path').textContent=simple?uiText('简易沉浸 开'):uiText('简易沉浸 关');$('immersive-path').disabled=pending();
      $('immersive-sound').textContent=state.audio?uiText('声音 开'):uiText('声音 关');
      const session=state.project.sessions.find(s=>s.id===state.sessionId),f=activeFrame();
      if(historyProject!==state.project){
        historyProject=state.project;
        history.replaceChildren(new Option('历史回放',''),...state.project.sessions.filter(s=>s.frames.length).map(s=>{
          const group=document.createElement('optgroup');group.label=s.name;
          group.append(...s.frames.map((frame,index)=>new Option((index+1)+' · '+frame.scene.title,s.id+'/'+frame.id)));
          return group;
        }));
      }
      history.value=f?state.sessionId+'/'+f.id:'';
      history.disabled=pending()||history.options.length<2;
      const arrival=routeTrail.at(-1)?.to,canReturn=arrival?.sessionId===session.id&&arrival?.turnId===f?.id;
      const link=continuation(),canContinue=link?!!link.target:state.index<session.frames.length-1&&!f?.scene.ending;
      $('immersive-back').disabled=!f||state.index===0&&state.line===0&&!canReturn;
      $('immersive-next').disabled=!f||state.line===f.scene.lines.length-1&&!canContinue;
      if(!f){
        opening.querySelector('h1').textContent=state.project.title;
        opening.querySelector('p').textContent=pending()?uiText('世界正在回应…'):uiText('输入你的第一句话，或直接开启故事');
        opening.querySelector('button').disabled=pending();
      }
    }else if(wasLive){
      routeTrail.length=0;
      ($('text-composer')||document.querySelector('main')).append(interaction);interaction.prepend(choices);input.placeholder=originalPlaceholder;input.removeAttribute('aria-label');$('advance-button').textContent=uiText('AI 续写下一幕 ↗');
    }
    wasLive=live;
  }
  async function apply(){
    if(!request||request.status!=='committed')return;
    const mediaStamp=JSON.stringify({ready:(request.media.jobs||[]).filter(j=>j.status==='ready').map(j=>j.id),expressions:(request.media.expressions||[]).map(e=>[e.characterId,e.id,e.status]),cg:request.media.cg});
    const alreadyApplied=applied===request.id;if(alreadyApplied&&mediaApplied===mediaStamp)return;
    const identity=projectId,requestId=request.id,p=await api('/projects/'+identity);if(state.project.id!==identity||request.id!==requestId)return;
    const from=position();
    onProject(p);mediaApplied=mediaStamp;
    if(alreadyApplied){renderStage();return;}
    Object.assign(state,immersivePosition(p,request,state));applied=request.id;
    if(request.replayed)rememberLink(from,position());
    if(!(request.mode==='play'&&request.choiceId))clearFiles();
    recovery()?.remove('immersive-pending:'+identity);redraw();
  }
  async function restore(){
    const identity=projectId,result=await api(base());if(projectId!==identity)return;
    const remembered=recovery()?.read('immersive-pending:'+identity);
    request=result.requests.find(r=>r.requestId===remembered?.requestId)||result.requests.find(r=>['queued','generating','validating'].includes(r.status))||result.requests.find(r=>r.sessionId===state.sessionId)||null;
    if(request?.status==='committed'&&!remembered)applied=request.id;
    await apply();render();
  }
  async function send(value,options={}){
    if(pending())return;
    if(state.mode!=='live')return;
    const raw=value??input.value,parsed=immersiveInput(raw);
    if(!parsed.text&&!options.opening)return;
    const optionClick=!!options.choiceId&&parsed.mode==='play';
    if(files.length&&parsed.mode==='play'&&!optionClick)throw Error(uiText('请使用 /meta 发送参考附件'));
    const identity=projectId,{sessionId}=state,fromTurnId=activeFrame()?.id;loading=true;note='';render();
    try {
      const attachments=optionClick?[]:await Promise.all(files.map(async({file})=>({name:file.name,base64:await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error(uiText('无法读取参考文件')));reader.readAsDataURL(file);})})));
      // Keep the exact payload for a transport retry; a new revision/request ID
      // could otherwise create a second paid generation after a lost response.
      if(lastPayload&&(lastPayload.sessionId!==sessionId||lastPayload.fromTurnId!==fromTurnId||lastPayload.text!==raw||lastPayload.choiceId!==options.choiceId))lastPayload=null;
      lastPayload||={executionMode:state.immersiveExecutionMode,requestId:crypto.randomUUID(),revision:state.project.revision,sessionId,fromTurnId,text:raw,attachments,...options};
      recovery()?.write('immersive-pending:'+identity,{requestId:lastPayload.requestId});
      request=await api(base(),lastPayload);lastPayload=null;
      if(!optionClick){input.value='';recovery()?.remove('action:'+identity);}
      await apply();
    }catch(e){
      note=e.message;
      if(e.message==='工程已更新，请刷新后重试'&&state.project.id===identity){
        const latest=await api('/projects/'+identity);
        if(state.project.id===identity){
          lastPayload=null;onProject(latest);recovery()?.remove('immersive-pending:'+identity);
          note='工程已更新，输入已保留，请再次发送';renderStage();render();
        }
      }else await restore().catch(()=>{});
      throw e;
    }
    finally{loading=false;if(state.project.id===identity)render();}
  }
  const timer=setInterval(async()=>{
    if(polling||!request||request.replayed||projectId!==state.project?.id||state.mode!=='live')return;
    if(!pending()&&request.status!=='committed')return;
    polling=true;const identity=projectId;
    try {const result=await api(base()+'/'+request.id);if(projectId!==identity)return;request=result;await apply();render();}
    catch(e){note=e.message;render();}finally{polling=false;}
  },900);
  window.addEventListener('pagehide',()=>{clearInterval(timer);clearFiles();});
  async function enter(mode=state.immersiveExecutionMode||'simple'){
    if(mode!==state.immersiveExecutionMode)lastPayload=null;
    state.immersiveExecutionMode=mode;
    state.pane='story';state.mode='live';state.audio=true;redraw();input.focus();
    if(state.project.sessions.find(s=>s.id===state.sessionId)?.frames.length||pending())return;
    if(mode==='simple'&&!simpleTextModel(state.boot.settings).model){
      if(state.boot.access?.role!=='admin')throw Error(uiText('请管理员配置简易沉浸的文字 API'));
      const project=projectId,session=state.sessionId;
      return onConfigure(()=>{
        if(projectId===project&&state.sessionId===session&&state.mode==='live')return send('',{opening:true});
      });
    }
    await send('',{opening:true});
  }
  opening.querySelector('button').onclick=safe(()=>enter(state.immersiveExecutionMode));
  return {render,send,followContinuation,rewindLink,choose(label,choiceId){return send(immersiveChoiceInput(label),{choiceId});},enter};
}
