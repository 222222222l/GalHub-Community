import {uiMarkup, uiText} from './ui-text.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const WORKFLOW_ROLES={video:'视频',background:'场景背景',cg:'特殊 CG',portrait:'角色立绘',bgm:'背景音乐',sfx:'环境音效',voice:'对白配音',ui:'界面素材',cover:'开始界面封面',titleArt:'标题图片',layout:'区域布局生图'};
export const SPECIAL_WORKFLOW_ROLES=['cover','titleArt','layout'];
export function defaultWorkflow(settings,role,workflows=[]){
 const saved=settings.comfy?.assignments||{};
 if(SPECIAL_WORKFLOW_ROLES.includes(role)&&Object.hasOwn(saved,role))return saved[role];
 if(role==='cover')return settings.media?.assignments?.portrait?'api-'+settings.media.assignments.portrait:'builtin-krea2-t2i';
 if(role==='titleArt')return 'builtin-qwen-image21-title-art';
 if(role==='layout')return workflows.find(w=>(w.qwenImage21||Object.values(w.graph||{}).some(n=>n.class_type==='TextEncodeQwenImage21'))&&w.bindings?.some(b=>b.source==='reference')&&!w.uiAtlas&&!w.uiTitleArt)?.id||'';
 return settings.media?.assignments?.[role]?'api-'+settings.media.assignments[role]:saved[role]||'';
}
export function workflowOptions(workflows,selected='',{emptyLabel='请选择工作流',empty=true}={}){
 const seen=new Set(),rows=[];for(const w of workflows)if(w.id&&!seen.has(w.id)){seen.add(w.id);rows.push(w);}
 return (empty?'<option value=""'+(!selected?' selected':'')+'>'+esc(uiText(emptyLabel))+'</option>':'')+(selected&&!seen.has(selected)?'<option value="'+esc(selected)+'" selected>'+esc(selected)+uiMarkup('（当前配置，工作流不可用）</option>'):'')+rows.map(w=>'<option value="'+esc(w.id)+'"'+(w.id===selected?' selected':'')+'>'+esc(w.name||w.id)+'</option>').join('');
}
// Keep the existing Comfy/API storage contracts while exposing a single picker.
export function workflowAssignmentPayload(settings,selections){
 const assignments={...settings.comfy?.assignments},apiAssignments={...settings.media?.assignments};
 for(const [role,value]of Object.entries(selections)){
  if(!Object.hasOwn(WORKFLOW_ROLES,role))throw Error(uiText('未知的工作流用途'));
  if(SPECIAL_WORKFLOW_ROLES.includes(role)){assignments[role]=value;continue;}
  if(value.startsWith('api-'))apiAssignments[role]=value.slice(4);
  else{assignments[role]=value;apiAssignments[role]='';}
 }
 return {comfy:{assignments},media:{assignments:apiAssignments}};
}
export function workflowAssignmentHtml(settings,workflows){return '<div class="form-grid">'+Object.entries(WORKFLOW_ROLES).map(([role,label])=>'<label class="field">'+esc(uiText(label))+uiMarkup('默认工作流<select id="workshop-workflow-')+role+'">'+workflowOptions(workflows,defaultWorkflow(settings,role,workflows),{emptyLabel:SPECIAL_WORKFLOW_ROLES.includes(role)?'每次手动选择':'不自动生成'})+'</select></label>').join('')+uiMarkup('</div><button id="workshop-save-workflows" class="primary full">保存默认工作流</button><p class="form-note">全部已导入工作流均可选择；原分类仅作目录信息。各生成窗口还可临时改选本次工作流。</p>');}
export function bindWorkflowAssignments({root,settings,api,onSaved,toast}){const button=root.querySelector('#workshop-save-workflows');if(!button)return;button.onclick=async()=>{const controls=[...button.closest('.model-routing-panel').querySelectorAll('input,select,button')];controls.forEach(e=>e.disabled=true);try{const selections=Object.fromEntries(Object.keys(WORKFLOW_ROLES).map(role=>[role,root.querySelector('#workshop-workflow-'+role).value]));await api('/settings',workflowAssignmentPayload(settings,selections),'PUT');await onSaved();toast(uiText('默认工作流已保存，后续生成使用所选工作流'));}catch(error){toast(error.message,true);}finally{controls.filter(e=>e.isConnected).forEach(e=>e.disabled=false);}};}
