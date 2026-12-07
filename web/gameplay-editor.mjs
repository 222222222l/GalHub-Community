import {uiMarkup, uiText} from './ui-text.mjs';
import {createGameplayFields} from './gameplay-tables.mjs';
import {GAMEPLAY_PANEL_PRESETS,GAMEPLAY_PANEL_ORNAMENTS,resolveGameplayPreset} from './ui-config.mjs';
// This section loads the workspace catalog each time the State pane opens.
export async function mountGameplayEditor(host, {context, api, save, openModal, closeModal, safe, esc, unique}) {
  const p=context().project;
  const bindings=p.mechanics?.modules || [];
  const shots=p.sessions.filter(s=>!s.archivedAt).flatMap(s=>(s.frames||[]).map(f=>({
    sessionId:s.id,turnId:f.id,label:s.name+' / '+f.scene.title
  })));
  const shotIndex=ref=>shots.findIndex(s=>s.sessionId===ref?.sessionId && s.turnId===ref?.turnId);
  const shotName=ref=>shots[shotIndex(ref)]?.label || ref.turnId;
  const shotOptions=selected=>shots.map((s,i)=>'<option value="'+i+'"'+(i===selected?' selected':'')+'>'+esc(s.label)+'</option>').join('');
  let catalog;
  try { catalog=await api('/plugins'); }
  catch(error){if(host.isConnected)host.textContent=uiText('读取工作区插件失败 · ')+error.message;return;}
  if(!host.isConnected || context().project.id!==p.id)return;
  const ready = catalog.plugins.filter(pkg => pkg.status === 'ready');
  const installed = ready.filter(pkg => !pkg.updateAvailable).flatMap(pkg => pkg.capabilities.filter(c => c.ready && c.gameplay));
  const definitions = ready.flatMap(pkg => [...pkg.capabilities, ...(pkg.compatibilityCapabilities || [])]);
  const lookup = m => definitions.find(c => c.gameplay && c.ready && c.id === m.capabilityId && c.pluginId === m.pluginId && c.version === m.version);
  const rows=bindings.map((m,i)=>{
    const c=lookup(m);
    return '<article class="mechanics-rule"><div><b>'+esc(c?.name || ('需要安装 '+m.pluginId+' v'+m.version))+
      '</b><p>'+esc(shotName(m))+'</p><small>'+esc(m.exits.map(exit=>exit.ending || shotName(exit.target)).join(' / '))+'</small></div><div>'+
      (c?'<button data-module-edit="'+i+uiMarkup('">编辑绑定</button> '):'')+'<button data-module-remove="'+i+uiMarkup('">移除绑定</button></div></article>');
  }).join('');
  host.innerHTML=uiMarkup('<div class="section-heading"><h3>玩法模块</h3></div>')+rows+
    ready.filter(pkg => pkg.updateAvailable && pkg.capabilities.some(c=>c.gameplay)).map(pkg => uiMarkup('<p class="form-note">在工坊更新')+esc(pkg.thirdParty?pkg.name:uiText(pkg.name))+uiMarkup('后即可创建新版绑定。</p>')).join('')+
    (installed.length?installed.map((c,i)=>'<button data-module-add="'+i+'"'+(!shots.length?' disabled':'')+'>'+uiText('绑定')+esc(uiText(c.name))+'</button>').join(' ')+
      (!shots.length?uiMarkup('<p class="form-note">先创建一个原生镜头。</p>'):''):uiMarkup('<p class="form-note">请在工坊的插件管理中安装玩法插件，安装后可在各工程绑定。</p>'));
  function config(){
    if(context().project.id!==p.id || context().project.revision!==p.revision)throw Error(uiText('工程已更新，请重新打开绑定'));
    const next=structuredClone(p.mechanics || {enabled:true,stats:[],changes:[],triggers:[]});
    next.modules ??= [];
    return next;
  }
  function modal(c, instance){
    const g=c.gameplay;
    const defaultShot=shots.findIndex(s=>s.sessionId===context().sessionId);
    const fields = createGameplayFields(g.parameters,instance?.params,esc);
    const dynamicIndex = g.parameters.findIndex(p => p.id === g.outcomesParam);
    const outcomes = () => dynamicIndex < 0 ? g.outcomes : fields.read(dynamicIndex,false);
    openModal(c.name+uiText(' · 镜头绑定'),
      uiMarkup('<label class="field">绑定镜头<select id="module-shot">')+shotOptions(instance?shotIndex(instance):defaultShot)+'</select></label>'+
      fields.html+
      (g.runtime==='actions/v1'?'':uiMarkup('<button id="module-try">试玩当前配置</button><div id="module-trial"></div>'))+
      uiMarkup('<div id="module-exits"></div><div class="form-actions"><button id="module-save" class="primary">保存绑定</button></div>'));
    const element=id=>document.getElementById(id);
    const readParams=fields.params;
    const routeDrafts=new WeakMap();
    let displayedRows=[];
    function renderRoutes() {
      const root=element('module-exits');
      for (const label of root.querySelectorAll('[data-exit-index]')) {
        const i=label.dataset.exitIndex;
        if (!displayedRows[i]) continue;
        routeDrafts.set(displayedRows[i], {route:element('module-route-'+i).value,
          name:element('module-ending-'+i).value, target:Number(element('module-target-'+i).value),
          oldName:label.dataset.exitName});
      }
      displayedRows = dynamicIndex < 0 ? [] : [...element('module-param-'+dynamicIndex).querySelectorAll('[data-list-row]')];
      root.innerHTML=outcomes().map((o,i)=>{
        const draft=routeDrafts.get(displayedRows[i]), previous=instance?.exits.find(e=>e.outcome===o.id);
        const route=draft?.route ?? (previous?.target?'shot':'ending');
        const name=draft ? (draft.oldName===draft.name ? o.name : draft.name) : previous?.ending ?? o.name;
        const target=draft?.target ?? shotIndex(previous?.target);
        return '<div data-exit-index="'+i+'" data-exit-id="'+esc(o.id)+'" data-exit-name="'+esc(o.name)+'">'+
          '<label class="field">'+esc(o.name || o.id)+uiMarkup('后<select id="module-route-')+i+uiMarkup('"><option value="ending">达成结局</option>')+
          '<option value="shot"'+(route==='shot'?' selected':'')+uiMarkup('>进入镜头</option></select></label>')+
          uiMarkup('<label class="field">结局名称<input id="module-ending-')+i+'" value="'+esc(name)+'"></label>'+
          uiMarkup('<label class="field">目标镜头<select id="module-target-')+i+'">'+shotOptions(target)+'</select></label></div>';
      }).join('');
      outcomes().forEach((o,i)=>{
        const route=element('module-route-'+i);
        route.onchange=()=>{
          element('module-ending-'+i).closest('label').hidden=route.value!=='ending';
          element('module-target-'+i).closest('label').hidden=route.value!=='shot';
        };
        route.onchange();
      });
    }
    fields.mount(id=>{if(id===g.outcomesParam)renderRoutes();});
    renderRoutes();
    const tryButton=element('module-try');
    if(tryButton)tryButton.onclick=safe(async()=>{
      if(!document.querySelector('link[href="/ui-components.css"]'))document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/ui-components.css">');
      const params=readParams(), root=element('module-trial');
      const gp=p.gameUI?.gameplay||{};
      let previewTheme=resolveGameplayPreset(gp.preset,p.gameUI?.designPresetId);
      let previewOrnament=gp.ornament||'auto';
      const {default:create}=await import('/api/gameplay-player.mjs?capability='+encodeURIComponent(c.id)+'&version='+encodeURIComponent(c.version));
      const player=create(params);let state=player.initial();
      function draw(){
        root.replaceChildren();
        const bar=document.createElement('div');bar.className='gp-trial-bar';
        bar.innerHTML=uiMarkup('<span>预览皮肤</span><select data-trial-theme>')+GAMEPLAY_PANEL_PRESETS.filter(x=>x.id!=='auto').map(x=>'<option value="'+x.id+'"'+(x.id===previewTheme?' selected':'')+'>'+esc(x.name)+'</option>').join('')+uiMarkup('</select><span>雕饰</span><select data-trial-orn>')+GAMEPLAY_PANEL_ORNAMENTS.map(x=>'<option value="'+x.id+'"'+(x.id===previewOrnament?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>';
        const stage=document.createElement('div');
        stage.dataset.gpTheme=previewTheme;stage.dataset.gpOrnament=previewOrnament;
        stage.style.setProperty('--gp-opacity',String(gp.opacity??0.94));
        if(Number.isFinite(gp.radius))stage.style.setProperty('--gp-custom-radius',gp.radius+'px');
        if(gp.accent)stage.style.setProperty('--gp-custom-accent',gp.accent);
        bar.querySelector('[data-trial-theme]').onchange=e=>{previewTheme=e.target.value;stage.dataset.gpTheme=previewTheme;};
        bar.querySelector('[data-trial-orn]').onchange=e=>{previewOrnament=e.target.value;stage.dataset.gpOrnament=previewOrnament;};
        root.append(bar,stage);
        player.draw(stage,state,command=>{
          const result=player.act(state,command);
          if(!result)return;
          state=result.state;
          if(result.outcome)stage.textContent=uiText('试玩结果 · ')+(outcomes().find(o=>o.id===result.outcome)?.name || result.outcome);
          else draw();
        });
      }
      draw();root.scrollIntoView({block:'nearest'});
    });
    const readShot=id=>{
      const {sessionId,turnId}=shots[Number(element(id).value)];
      return {sessionId,turnId};
    };
    element('module-save').onclick=safe(async()=>{
      const next=config();
      const exits=outcomes().map((o,i)=>({outcome:o.id,...(element('module-route-'+i).value==='shot'
        ? {target:readShot('module-target-'+i)} : {ending:element('module-ending-'+i).value.trim()})}));
      const binding={id:instance?.id||unique('module'),pluginId:c.pluginId,capabilityId:c.id,version:c.version,...readShot('module-shot'),
        params:readParams(),exits};
      if(instance)next.modules[next.modules.findIndex(m=>m.id===instance.id)]=binding;
      else next.modules.push(binding);
      await save(next);closeModal();
    });
  }
  host.querySelectorAll('[data-module-add]').forEach(b=>b.onclick=()=>modal(installed[Number(b.dataset.moduleAdd)]));
  host.querySelectorAll('[data-module-edit]').forEach(b=>b.onclick=()=>{
    const m=bindings[Number(b.dataset.moduleEdit)];modal(lookup(m),m);
  });
  host.querySelectorAll('[data-module-remove]').forEach(b=>b.onclick=safe(async()=>{
    const next=config();next.modules.splice(Number(b.dataset.moduleRemove),1);await save(next);
  }));
}
