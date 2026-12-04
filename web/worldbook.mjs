const labels = { before_character: '角色设定前', after_character: '角色设定后', before_author: '剧情规划前', after_author: '剧情规划后', at_depth: '上下文深度' };
const cache = new Map();
const pending = new Map();
export function openWorldbookStudio({ saves,context,onSaved,project, api, onApplied, openModal, esc, toast }) {
  const $ = id => document.getElementById(id), key = 'gal-worldbook-draft-' + project.id;
  let draft = cache.get(key);
  if (!draft) { try { draft = JSON.parse(localStorage.getItem(key) || 'null'); } catch {} }
  if (!draft || typeof draft !== 'object') draft = { book: project.worldbook ? structuredClone(project.worldbook) : null, prompt: '', sourceRevision: project.revision, useExisting: false };
  let tab = 'world',jsonEditor=null,addCharacters=null;const saveKey='worldbook/'+project.id;let baseBook=JSON.stringify(project.worldbook);
  async function saveBook(){if(JSON.stringify(context().project.worldbook)!==baseBook)throw Error('世界书已被其他操作修改，请检查草稿');const book=structuredClone(useJson()),p=await api('/projects/'+project.id+'/worldbook/apply',{revision:context().project.revision,worldbook:book,applyCharacters:addCharacters?.checked!==false});baseBook=JSON.stringify(p.worldbook);draft.sourceRevision=p.revision;draft.edited=false;if(jsonEditor)delete jsonEditor.dataset.dirty;persist();onSaved(p);return p;}
  saves.track({key:saveKey,projectId:project.id,label:'世界书编辑',read:()=>draft.book,dirty:()=>!!draft.edited,save:saveBook});
  function persist() { cache.set(key, draft); try { localStorage.setItem(key, JSON.stringify(draft)); } catch { toast('草稿已保留在当前页面，浏览器存储空间不足'); } }
  function select(id, values, selected) { return '<select id="' + id + '">' + Object.entries(values).map(([v, n]) => '<option value="' + v + '"' + (v === selected ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>'; }
  const list = items => '<ul>' + items.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul>';
  const card = (title, content) => '<article class="wb-card"><h4>' + esc(title) + '</h4>' + content + '</article>';
  openModal('世界书工坊 · 一句话搭建完整故事', '<div class="wb-intro"><span class="badge">内置 Skill · gal-worldbook</span><p>按固定字段填写世界观、角色、地点、大纲、变量和条目，生成后先预览再应用。</p></div><label class="field">一句话创意<textarea id="wb-prompt" rows="3" placeholder="例如：海边小镇的夏日照相馆，可以拍到七天后的风景。">' + esc(draft.prompt) + '</textarea></label><label class="checkbox-label"><input type="checkbox" id="wb-existing"' + (draft.useExisting ? ' checked' : '') + '> 参考当前作品与角色（不勾选则独立构思）</label><div class="wb-generate"><button id="wb-generate" class="primary">✦ 生成世界观与大纲</button><span id="wb-progress" role="status" aria-live="polite">生成后先预览，可以修改再应用。</span></div><div id="wb-result"></div>');
  const resultRoot = $('wb-result'), progress = $('wb-progress');
  const ownsModal = () => $('wb-result') === resultRoot;
  const bind = (id, fn) => $(id)?.addEventListener('click', async e => { e.preventDefault(); const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (error) { toast(error.message, true); } finally { if (b.isConnected) b.disabled = false; } });
  function useJson() {
    if (jsonEditor?.dataset.dirty) { const book = JSON.parse(jsonEditor.value); if (!book || !Array.isArray(book.entries) || !book.outline?.acts) throw new Error('JSON 需包含世界书条目和大纲'); draft.book = book; persist(); }
    return draft.book;
  }
  function render() {
    const b = draft.book; if (!b) { $('wb-result').innerHTML = '<div class="wb-empty">将生成背景与规则、人物关系、关键地点、3–5 幕剧情、多结局和关键词世界书。</div>'; return; }
    const facts = '<div class="wb-stats"><span><b>' + b.characters.length + '</b> 角色</span><span><b>' + b.locations.length + '</b> 地点</span><span><b>' + b.outline.acts.length + '</b> 阶段</span><span><b>' + b.outline.endings.length + '</b> 结局方向</span><span><b>' + b.entries.length + '</b> 世界书条目</span></div>';
    let body;
    if (tab === 'world') body = card(b.title, '<p class="wb-logline">' + esc(b.logline) + '</p><p>' + esc(b.premise) + '</p><small>' + esc(b.style) + '</small>') + card('世界规则与主题', list(b.worldRules) + '<p>' + b.themes.map(esc).join(' · ') + '</p>') + '<div class="wb-grid">' + b.characters.map(c => card(c.name + ' · ' + c.role, '<p>' + esc(c.description) + '</p>' + list(c.relationships.map(r => r.kind + ' / ' + r.target + '：' + r.detail)) + '<details><summary>作者资料 · 秘密与外观</summary>' + list(c.secrets) + '<small>' + esc(c.appearance) + '</small></details>')).join('') + b.locations.map(l => card(l.name, '<p>' + esc(l.description) + '</p><small>' + esc(l.mood) + '</small>')).join('') + '</div>' + (b.factions.length ? card('势力与利益', list(b.factions.map(f => f.name + '：' + f.description))) : '') + (b.assumptions?.length ? card('Skill 补全的创作设定', list(b.assumptions)) : '');
    if (tab === 'outline') body = b.outline.acts.map((a, i) => card(String(i + 1).padStart(2, '0') + ' · ' + a.title, '<p><b>目标：</b>' + esc(a.goal) + '</p><p><b>转折：</b>' + esc(a.turningPoint) + '</p>' + list(a.beats) + '<h5>分支选择</h5>' + list(a.branchChoices) + '<small>结局信号：' + a.endingSignals.map(esc).join(' / ') + '</small>')).join('') + '<h3>结局方向</h3><p class="form-note">条件是供编剧使用的规划，不是固定脚本；自由行动仍可产生其他合理结局。</p><div class="wb-grid">' + b.outline.endings.map(e => card(e.title, '<p>' + esc(e.summary) + '</p><small>条件：' + esc(e.condition) + '</small>')).join('') + '</div>' + card('状态变量', list(b.variables.map(v => v.key + ' = ' + JSON.stringify(v.initial) + ' [' + v.type + '] · ' + v.description)));
    if (tab === 'entries') body = '<p class="form-note">按最近消息激活，只注入命中的事实。中文关键词保留原文；常驻、辅助过滤、概率和预算由引擎执行。以下设置为本应用子集。</p><div class="wb-grid wb-settings">' + Object.entries({scanDepth:'扫描消息数',budgetChars:'字符预算',maxRecursion:'递归层数'}).map(([k,n])=>'<label class="field">'+n+'<input type="number" data-wb-setting="'+k+'" value="'+b.retrieval[k]+'"></label>').join('') + '</div><div class="wb-trigger"><label class="field">试一段玩家行动<input id="wb-trigger-text" placeholder="例如：我走进照相馆，询问未来照片的来历。"></label><button id="wb-trigger-test">测试激活（不调用模型）</button><div id="wb-trigger-result" role="status"></div></div>' + b.entries.map((e,i)=>'<details class="wb-card wb-entry"><summary><b>'+esc(e.comment || e.id)+'</b><span>'+(e.enabled ? e.constant ? '常驻' : '关键词' : '禁用')+' · '+e.keys.map(esc).join(' / ')+'</span></summary><div class="wb-grid"><label class="checkbox-label"><input type="checkbox" data-entry="'+i+'" data-field="enabled"'+(e.enabled?' checked':'')+'> 启用</label><label class="checkbox-label"><input type="checkbox" data-entry="'+i+'" data-field="constant"'+(e.constant?' checked':'')+'> 常驻</label></div><label class="field">主关键词（逗号分隔）<input data-entry="'+i+'" data-field="keys" value="'+esc(e.keys.join('，'))+'"></label><label class="field">注入事实<textarea rows="4" data-entry="'+i+'" data-field="content">'+esc(e.content)+'</textarea></label><small>'+esc(labels[e.position])+' · 顺序 '+e.order+' · 激活概率 '+e.probability+'% · 优先级 '+e.priority+'</small><p class="form-note">辅助过滤、插入深度与递归参数可在下方完整 JSON 中编辑。</p></details>').join('');
    $('wb-result').innerHTML = facts + '<div class="wb-tabs">' + Object.entries({world:'世界观与人物',outline:'剧情与结局',entries:'世界书条目'}).map(([id,n])=>'<button data-wb-tab="'+id+'" class="'+(id===tab?'active':'')+'">'+n+'</button>').join('') + '</div><div class="wb-body">' + body + '</div><details class="wb-json"><summary>完整 JSON · 高级编辑 / 复制 / 备份</summary><textarea id="wb-json" class="code" spellcheck="false" aria-label="完整世界书 JSON">'+esc(JSON.stringify(b,null,2))+'</textarea><button id="wb-json-preview">用 JSON 更新预览</button><p class="form-note">应用时会校验必填字段、角色引用、变量类型及条目。不会执行 JSON 中的代码。</p></details><div class="form-note">'+(draft.provenance ? '生成模型：'+esc(draft.provenance.model)+' · Skill '+esc(draft.provenance.version)+(draft.provenance.templateHash?' · 固定 JSON 模板 · 字段已校验':'')+(draft.provenance.generationMode==='staged'?' · 分段生成':'')+(draft.provenance.repaired?' · 已局部重试修复':'') : '当前已保存设定 / 本地草稿')+'</div><div class="wb-apply"><label class="checkbox-label"><input type="checkbox" id="wb-add-characters" checked> 应用时追加新角色，保留已有角色卡</label><p class="form-note">应用到当前作品会更新背景与风格；旧版本留在工程备份中，已记录的镜头不改写。也可以用草稿新建作品。</p><button id="wb-download">导出世界书 JSON</button><button id="wb-apply">应用到当前作品</button><button id="wb-new" class="primary">新建作品并应用</button></div>';
    jsonEditor=$('wb-json');addCharacters=$('wb-add-characters');
    jsonEditor.addEventListener('input', () => { jsonEditor.dataset.dirty = 'true';draft.edited=true; });
    $('wb-result').querySelectorAll('[data-wb-tab]').forEach(el=>el.addEventListener('click',()=>{try{useJson();tab=el.dataset.wbTab;render();}catch(e){toast(e.message,true);}}));
    $('wb-result').querySelectorAll('[data-entry]').forEach(el=>el.addEventListener('input',()=>{ draft.edited=true;const e=b.entries[Number(el.dataset.entry)], f=el.dataset.field; e[f]=el.type==='checkbox'?el.checked:f==='keys'?el.value.split(/[,，\n]/).map(k=>k.trim()).filter(Boolean):el.value; $('wb-json').value=JSON.stringify(b,null,2); delete $('wb-json').dataset.dirty; persist(); }));
    $('wb-result').querySelectorAll('[data-wb-setting]').forEach(el=>el.addEventListener('input',()=>{draft.edited=true;b.retrieval[el.dataset.wbSetting]=Number(el.value);$('wb-json').value=JSON.stringify(b,null,2);persist();}));
    bind('wb-json-preview',()=>{useJson();render();});
    bind('wb-trigger-test',async()=>{const r=await api('/projects/'+project.id+'/worldbook/activate',{worldbook:useJson(),text:$('wb-trigger-text').value});$('wb-trigger-result').textContent='激活 '+r.activatedIds.length+' 条 · '+r.usedChars+'/'+r.budgetChars+' 字符；'+r.entries.map(e=>b.entries.find(x=>x.id===e.id)?.comment||e.id).join('、')+(r.skippedIds.length?'；预算跳过：'+r.skippedIds.join('、'):'');});
    bind('wb-download',()=>{const blob=new Blob([JSON.stringify(useJson(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='gal-worldbook.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
    bind('wb-apply',async()=>{const p=await saveBook();await onApplied(p);toast('世界书与剧情大纲已应用，后续镜头会按需检索');});
    bind('wb-new',async()=>{const book=useJson();const p=await api('/projects',{title:book.title,premise:book.premise,style:book.style,characters:book.characters.map(c=>({id:c.id,name:c.name,description:c.description,appearance:c.appearance})),worldbook:book});await onApplied(p);toast('已根据世界书创建新作品');});
  }
  async function watch(request) {
    if (ownsModal()) { $('wb-generate').disabled = true; progress.textContent='正在分段生成背景、人物、剧情和世界书条目……通常需要几分钟，可关闭窗口，完整草稿完成后会保留。'; }
    try { await request; draft=cache.get(key); if(ownsModal()){render();progress.textContent='生成完成 · 请预览后选择应用或新建作品。';} }
    catch(e){if(ownsModal()){progress.textContent='生成失败：'+e.message+'。已有草稿保持不变，可调整提示后重试。';toast(e.message,true);}}
    finally{if(ownsModal())$('wb-generate').disabled=false;}
  }
  bind('wb-generate',async()=>{
    if(pending.has(key))return;const prompt=$('wb-prompt').value.trim();if(!prompt)throw new Error('请写一句创意提示');draft.prompt=prompt;draft.useExisting=$('wb-existing').checked;persist();
    const useExisting=draft.useExisting;
    const request=api('/projects/'+project.id+'/worldbook/generate',{prompt,useExisting}).then(r=>{draft={book:r.worldbook,prompt,sourceRevision:r.sourceRevision,useExisting,provenance:r.provenance};persist();}).finally(()=>pending.delete(key));
    pending.set(key,request);await watch(request);
  });
  render();
  if(pending.has(key))void watch(pending.get(key));
}
