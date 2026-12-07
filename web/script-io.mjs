import {uiMarkup, uiText} from './ui-text.mjs';
export function openScriptIO({$,openModal,closeModal,chooseFile,api,context,onImported,esc,createNew=false}){
  const {project,models=[]}=context(),base=createNew?'/scripts':'/projects/'+project.id;
  let valid=false,busy=false,sourceVersion=0;
  openModal(uiText('导入 / 导出 JSON 剧本'),uiMarkup('<p class="form-note">文本由当前语言模型自动分镜和识别世界线；JSON 直接校验，不调用模型。导入会追加新的世界线和缺少的角色，不覆盖已有剧情。标准版号：galgame-script v1；每条世界线保存完整路径，parentId / forkShotId / entryChoice 表示分叉。</p><button id="script-file">读取 TXT / JSON 文件</button><button id="script-export">导出当前项目 JSON 剧本</button><label class="field">外部剧情文本<textarea id="script-source" rows="8" placeholder="粘贴剧情，建议保留角色名、场景和分支标记"></textarea></label><label class="field">识别模型<select id="script-model"><option value="">跟随连接设置</option>')+models.map((m,i)=>'<option value="'+i+'">pi / '+esc(m.name||m.model)+'</option>').join('')+uiMarkup('</select></label><button id="script-analyze">自动识别角色、镜头和世界线</button><label class="field">标准 JSON 预览（可修改）<textarea id="script-json" class="code" rows="12"></textarea></label><p id="script-status" role="status">读取 JSON 后可直接校验并导入；长文本识别可能需要数分钟。</p><button id="script-inspect">校验 JSON</button><button id="script-apply" class="primary" disabled>追加导入到当前项目</button>'));
  if(createNew){$('modal-title').textContent=uiText('从已有剧本新建项目');$('modal-content').querySelector('p').textContent=uiText('读取 TXT 自动分镜，或直接导入标准 JSON。先预览校验，再一次性创建项目；取消或校验失败不会生成空项目。项目名称取 JSON 的 title，可在预览中修改。');$('script-export').hidden=true;$('script-apply').textContent=uiText('创建项目并导入剧本');}
  $('script-file').insertAdjacentHTML('beforebegin',uiMarkup('<details id="script-skill-help"><summary>给模型的剧本编写 Skill / 格式示例</summary><button id="script-skill-copy">复制 Skill 给模型</button><button id="script-skill-download">下载 SKILL.md</button><button id="script-example-download">下载 JSON 示例</button><textarea id="script-skill-text" readonly rows="10" aria-label="模型阅读的剧本 JSON Skill"></textarea></details>'));
  const editor=$('script-json');
  const alive=()=>$('script-json')===editor&&$('modal').open;
  const status=(s,error=false)=>{if(alive()){$('script-status').textContent=s;$('script-status').classList.toggle('error',error);}};
  const summary=r=>'角色 '+r.characters+' · 世界线 '+r.worldlines+' · 独立镜头 '+r.uniqueShots+' · 完整路径镜头 '+r.shots+' · 对话/旁白 '+r.messages+'（含共享前缀）';
  const lock=value=>{busy=value;for(const id of ['script-analyze','script-inspect','script-file','script-source','script-json','script-model'])if($(id))$(id).disabled=value;if($('script-apply'))$('script-apply').disabled=value||!valid;};
  async function inspect(){const script=JSON.parse($('script-json').value.replace(/^\uFEFF/,''));const r=await api(base+(createNew?'/inspect':'/script-inspect'),{script});if(alive()){$('script-json').value=JSON.stringify(r.script,null,2);valid=true;status(summary(r.summary)+'。请核对后导入。');}return r.script;}
  async function run(fn){if(busy)return;lock(true);try{await fn();}catch(e){status(e.message,true);}finally{if(alive())lock(false);}}
  let bundle;
  const getBundle=async()=>bundle ||= await api('/script-skill');
  const download=(content,type,name)=>{const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $('script-skill-help').ontoggle=()=>{if($('script-skill-help')?.open)void run(async()=>{const b=await getBundle();if(alive())$('script-skill-text').value=b.skill;});};
  $('script-skill-copy').onclick=()=>run(async()=>{const b=await getBundle();if(!alive())return;$('script-skill-text').value=b.skill;try{await navigator.clipboard.writeText(b.skill);status('Skill 已复制，可连同原文一起发送给模型。');}catch{$('script-skill-text').focus();$('script-skill-text').select();status('已选中 Skill，请按 Ctrl+C 复制。');}});
  $('script-skill-download').onclick=()=>run(async()=>download((await getBundle()).skill,'text/markdown;charset=utf-8','SKILL.md'));
  $('script-example-download').onclick=()=>run(async()=>download(JSON.stringify((await getBundle()).example,null,2),'application/json;charset=utf-8','script-example.json'));
  $('script-source').oninput=()=>{sourceVersion++;valid=false;$('script-apply').disabled=true;status('原文已修改，请重新识别。');};
  $('script-json').oninput=()=>{valid=false;$('script-apply').disabled=true;status('JSON 已修改，请重新校验。');};
  $('script-file').onclick=()=>chooseFile('.txt,.json,text/plain,application/json',file=>run(async()=>{
    if(file.size>8*1024*1024)throw Error(uiText('文件不能超过 8 MB'));const content=await file.text();valid=false;sourceVersion++;
    if(/\.json$/i.test(file.name)){$('script-json').value=content;await inspect();}else{$('script-source').value=content;status('文本已读取，请点击自动识别。');}
  }));
  $('script-analyze').onclick=()=>run(async()=>{
    valid=false;const version=sourceVersion;status('正在识别长文本，完成后将检查段落覆盖率和分支关系…');
    const selected=$('script-model').value,m=selected===''?null:models[Number(selected)];
    const r=await api(base+(createNew?'/analyze':'/script-analyze'),{text:$('script-source').value,...(m?{piModel:m.model,piProvider:m.provider}:{})});
    if(!alive()||version!==sourceVersion)return;$('script-json').value=JSON.stringify(r.script,null,2);valid=true;status(summary(r.summary)+' · '+(r.provenance.model||'')+'。请核对角色与分支，再点击追加导入。');
  });
  $('script-inspect').onclick=()=>run(inspect);
  $('script-apply').onclick=()=>run(async()=>{
    if(!valid)throw Error(uiText('请先校验当前 JSON'));const script=await inspect();
    const r=await api(base+(createNew?'/import':'/script-import'),{...(createNew?{}:{revision:project.revision}),script});
    if(alive()){closeModal();await onImported(r);}
  });
  $('script-export').onclick=()=>run(async()=>{
    const script=await api(base+'/script-export');const url=URL.createObjectURL(new Blob([JSON.stringify(script,null,2)],{type:'application/json;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=project.title+'-剧本.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('已导出所有未归档世界线的已保存剧本，不包含素材和密钥。');
  });
}
