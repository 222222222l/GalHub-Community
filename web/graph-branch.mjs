import {uiMarkup, uiText} from './ui-text.mjs';
const textPending=new Set(['queued','generating','validating']);
const jobPending=new Set(['queued','running']);
const jobIssue=new Set(['failed','cancelled','interrupted','missing']);
const active=r=>r&&(textPending.has(r.status)||r.status==='committed'&&
  (r.media.status==='planning'||r.media.jobs.some(j=>jobPending.has(j.status))));
const problems=r=>r?.media?.warnings?.length||r?.media?.jobs.some(j=>jobIssue.has(j.status)||j.attachment==='stale');

function status(task){
  const r=task?.receipt;
  if(task?.submitting)return '正在提交分支…';
  if(!r)return task?.error||'等待输入镜头要求';
  if(r.error)return r.error;
  if(textPending.has(r.status))return '导演正在编排镜头…';
  if(r.replayed)return '选项已接到现有镜头';
  if(r.status!=='committed')return '生成已停止，可以重新提交';
  if(r.media.status==='planning')return '镜头已连接，正在安排素材…';
  const {jobs}=r.media,ready=jobs.filter(j=>j.status==='ready'&&j.attachment!=='stale').length;
  if(jobs.some(j=>jobPending.has(j.status)))return '镜头已连接 · 素材 '+ready+'/'+jobs.length;
  if(problems(r))return '镜头已连接，部分素材需要处理';
  return '分支镜头已连接';
}

export function createGraphBranchAuthoring({host,context,api,beforeRestructure,recovery,openModal,apply}){
  let projectId='',task=null,timer=0;
  const storage=id=>'story-graph-branch:'+id;
  const route=id=>'/projects/'+id+'/immersive';
  const byId=id=>document.getElementById(id);
  function persist(value){
    const {submitting,...saved}=value;
    if(value.payload)recovery()?.write(storage(value.projectId),saved);
  }
  function paint(){
    const button=host.querySelector('[data-graph-branch-task]');
    if(button){button.hidden=!task?.payload;button.title=button.textContent=status(task);}
    const out=byId('graph-branch-status');
    if(!out||out.dataset.project!==projectId)return;
    out.textContent=task?.error||status(task);
    const warning=byId('graph-branch-warning');
    if(warning){
      const r=task?.receipt;
      warning.textContent=[...(r?.media?.warnings||[]),...(r?.media?.jobs||[]).filter(j=>jobIssue.has(j.status)).map(j=>j.error||j.kind)].slice(0,6).join(' · ');
      warning.hidden=!warning.textContent;
    }
    const submit=byId('graph-branch-submit');
    if(submit)submit.disabled=!!(task?.submitting||active(task?.receipt)||task?.receipt?.status==='committed');
  }
  function wait(value,delay=1050){
    clearTimeout(timer);
    if(value===task)timer=setTimeout(()=>poll(value),delay);
  }
  async function accept(value,receipt){
    value.receipt=receipt;value.error='';persist(value);
    if(value!==task)return;
    paint();
    if(receipt.status==='committed'&&receipt.turnId&&(!value.applied||!active(receipt)&&!value.finished)){
      const p=await api('/projects/'+value.projectId);
      if(value!==task)return;
      const first=!value.applied;
      value.applied=true;value.finished=!active(receipt);persist(value);
      apply(p,receipt,value,first);
    }
    if(active(receipt))wait(value);
    else if(receipt.status!=='committed'&&byId('graph-branch-form')?.closest('dialog')?.open&&!byId('graph-branch-submit'))open(value);
  }
  async function poll(value){
    try{
      const receipt=value.receipt?.id?await api(route(value.projectId)+'/'+value.receipt.id):
        (await api(route(value.projectId))).requests.find(r=>r.requestId===value.payload.requestId);
      if(receipt)await accept(value,receipt);
      else {value.error||='未收到任务回执，可用同一请求重新提交';if(value===task)paint();}
    }catch(error){
      value.error=error.message;
      if(value===task){paint();wait(value,5000);}
    }
  }
  async function submit(value,direction,modelId){
    if(value!==task||value.submitting||active(value.receipt)||value.receipt?.status==='committed')return;
    value.submitting=true;value.error='';paint();
    try{
      await beforeRestructure?.();
      const current=context().project;
      if(current?.id!==value.projectId)throw Error(uiText('作品已切换'));
      const graphBranch={choiceLabel:value.choice.label,direction,...(modelId?{modelId}:{})};
      if(!value.payload||value.receipt||value.payload.graphBranch.direction!==direction||value.payload.graphBranch.modelId!==graphBranch.modelId){
        value.payload={revision:current.revision,executionMode:value.executionMode,requestId:crypto.randomUUID(),
          sessionId:value.from.sessionId,fromTurnId:value.from.turnId,choiceId:value.choice.id,graphBranch};
      }
      value.direction=direction;value.modelId=modelId;value.receipt=null;persist(value);
      await accept(value,await api(route(value.projectId),value.payload));
    }catch(error){
      value.error=error.message;
      if(error.message==='工程已更新，请刷新后重试'){
        value.payload=null;
        recovery()?.remove(storage(value.projectId));
        if(value===task){
          const latest=await api('/projects/'+value.projectId).catch(()=>null);
          if(value===task&&latest)apply(latest,null,value,false);
        }
      }
      if(value.payload&&value===task)wait(value,2000);
    }finally{
      value.submitting=false;
      if(value===task)paint();
    }
  }
  function open(value=task){
    if(!value)return;
    const r=value.receipt,readOnly=!!(value.submitting||active(r)||r?.status==='committed');
    openModal(uiText('生成分支镜头'),
      '<p id="graph-branch-choice" class="form-note"></p>'+
      '<form id="graph-branch-form">'+(readOnly?'':uiMarkup('<label class="field">镜头内容与要求<textarea id="graph-branch-direction" rows="5" maxlength="6000" placeholder="例如：到达农场，先以远景交代环境，保留角色现有立绘，加入风声与轻快纯音乐。"></textarea></label>')+
      uiMarkup('<label class="field">文字模型<select id="graph-branch-model"><option value="">跟随工作台默认</option></select></label><p id="graph-branch-model-note" class="form-note"></p>'))+
      '<p id="graph-branch-status" role="status"></p><p id="graph-branch-warning" class="form-note" hidden></p>'+
      (readOnly?'':uiMarkup('<button id="graph-branch-submit" class="primary" type="submit">生成并连接</button>'))+'</form>');
    byId('graph-branch-choice').textContent=uiText('从「')+value.choice.label+uiText('」继续 · ')+(value.executionMode==='simple'?uiText('简易沉浸'):uiText('普通沉浸'))+uiText('媒体流程')+(r?.model?' · '+r.model:'');
    byId('graph-branch-status').dataset.project=value.projectId;
    if(!readOnly){
      const form=byId('graph-branch-form'),field=byId('graph-branch-direction'),select=byId('graph-branch-model'),note=byId('graph-branch-model-note');
      field.value=value.direction||'';
      field.oninput=()=>{value.direction=field.value;};
      select.onchange=()=>{value.modelId=select.value;};
      field.focus();
      form.onsubmit=e=>{e.preventDefault();submit(value,field.value.trim(),select.value);};
      api(route(value.projectId)+'?models='+value.executionMode).then(data=>{
        if(!form.isConnected||value!==task)return;
        if(data.defaultLabel)select.options[0].textContent=uiText('跟随工作台默认 · ')+data.defaultLabel;
        for(const item of data.models)select.add(new Option(item.label,item.id));
        if(value.modelId&&data.models.some(item=>item.id===value.modelId))select.value=value.modelId;
      }).catch(error=>{if(form.isConnected)note.textContent=error.message;});
    }
    paint();
  }
  function attachProject(id){
    if(projectId!==id){
      clearTimeout(timer);projectId=id;task=recovery()?.read(storage(id))||null;
      if(task?.payload&&(!task.receipt||active(task.receipt)||task.receipt.status==='committed'&&!task.finished))wait(task,0);
    }
    const button=host.querySelector('[data-graph-branch-task]');
    if(button)button.onclick=()=>open();
    paint();
  }
  function create({from,choice,position},place){
    attachProject(context().project.id);
    if(task?.submitting||textPending.has(task?.receipt?.status)){open();return;}
    if(!choice)return;
    clearTimeout(timer);
    const same=task?.receipt?.status!=='committed'&&task?.from.sessionId===from.sessionId&&task.from.turnId===from.turnId&&task.choice.label===choice.label;
    const executionMode=context().immersiveExecutionMode==='advanced'?'advanced':'simple';
    task=same&&task.executionMode===executionMode?{...task,position,place}:{projectId,from,choice,position,place,executionMode};
    open();
  }
  return {attachProject,create};
}
