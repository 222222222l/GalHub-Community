import {uiMarkup, uiText} from './ui-text.mjs';
export function inspectWorkflow(raw) {
  let data;
  try { data = typeof raw === 'string' ? JSON.parse(raw.replace(/^\uFEFF/, '')) : raw; }
  catch { throw new Error(uiText('JSON 格式不正确，请检查文件是否完整。')); }
  const graph = data?.prompt || data;
  if (Array.isArray(graph?.nodes)) throw new Error(uiText('这是 ComfyUI 画布格式。请在 ComfyUI 开启开发者模式，选择“导出 API 格式”，再导入该 JSON；不能直接提交画布节点。'));
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) throw new Error(uiText('需要 ComfyUI API 工作流对象。'));
  const nodes = Object.entries(graph);
  if (!nodes.length || nodes.length > 1000) throw new Error(uiText('工作流应包含 1–1000 个节点。'));
  const consumers = new Map();
  for (const [id, node] of nodes) {
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || !node || typeof node.class_type !== 'string' || !node.inputs || typeof node.inputs !== 'object' || Array.isArray(node.inputs)) throw new Error(uiText('无效的 API 节点：') + id);
    for (const [input, value] of Object.entries(node.inputs)) if (Array.isArray(value) && value.length === 2 && Number.isInteger(value[1]) && typeof value[0] === 'string') {
      if (!Object.hasOwn(graph,value[0])) throw new Error(uiText('节点 ') + id + ' / ' + input + uiText(' 引用了不存在的节点 ') + value[0]);
      const list = consumers.get(value[0]) || []; list.push({node:id,input}); consumers.set(value[0],list);
    }
  }
  const semantic = name => /^(prompt|positive|text|style)$/.test(name) ? 'prompt' : /^(negative|negative_prompt)$/.test(name) ? 'negative' : /^(seed|noise_seed)$/.test(name) ? 'seed' : name === 'lyrics' ? 'lyrics' : name === 'caption' ? 'caption' : '';
  const candidates = [];
  for (const [node, def] of nodes) for (const [input,value] of Object.entries(def.inputs)) {
    if (!['string','number','boolean'].includes(typeof value)) continue;
    const uses=consumers.get(node)||[];
    const signals=new Set(uses.map(u=>semantic(u.input)).filter(Boolean));
    let suggested=semantic(input);
    if (input==='value' || /CLIPTextEncode/.test(def.class_type)) {
      if(signals.size===1)suggested=[...signals][0];
      else if(signals.size>1)suggested='';
    }
    if(suggested==='seed' ? typeof value!=='number' : typeof value!=='string')suggested='';
    candidates.push({node,input,value,title:def._meta?.title||def.class_type,uses,suggested});
  }
  candidates.sort((a,b)=>Number(!!b.suggested)-Number(!!a.suggested));
  return {graph,candidates};
}

export function openWorkflowImport({$,openModal,field,area,labels,esc,chooseFile,api,complete}) {
  let parsed=null, parsedText='',saved=null,busy=false;
  openModal(uiText('导入 ComfyUI 工作流'), uiMarkup('<p class="form-note">支持 API JSON 和包含 prompt 的导出文件。读取后自动解析并建议输入映射，请核对后保存。未映射的值（包括歌词）保持原样。</p><div class="form-grid">')+field('工作流名称','wf-name')+uiMarkup('<label class="field">素材类型<select id="wf-kind">')+Object.entries(labels).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+uiMarkup('</select></label></div><div id="wf-drop" tabindex="0" class="result-note">拖入 JSON 文件，或 <button id="wf-file">选择文件</button></div>')+area('工作流 JSON','wf-json','','class="code"')+uiMarkup('<button id="wf-parse">重新解析输入</button><div class="workflow-import-actions"><button id="wf-save" class="primary">保存并设为该类型默认</button><p id="wf-status" role="status" aria-live="polite">请先读取或粘贴工作流。</p></div><div id="wf-mapping"></div>'));
  const status=(message,error=false)=>{ $('wf-status').textContent=message;$('wf-status').classList.toggle('error',error); };
  const sources={'':'保留原值',prompt:'提示词 / 音乐风格',negative:'负向提示词',seed:'随机种子',reference:'参考文件名称',lyrics:'歌词（由生成请求提供）',caption:'音色与情绪'};
  function parse(){
    parsed=null;saved=null;$('wf-mapping').innerHTML='';
    try{
      parsed=inspectWorkflow($('wf-json').value);parsedText=$('wf-json').value;
      $('wf-mapping').innerHTML=uiMarkup('<h3>输入映射 · 建议已选中，可手动调整</h3><p class="form-note">至少一个提示词映射。歌词默认保留文件内容；映射歌词后将使用生成请求的歌词，空歌词表示纯音乐。</p>')+parsed.candidates.map((c,i)=>'<div class="mapping"><span><b>'+esc(c.node+' / '+c.input)+'</b><br>'+esc(c.title+' · '+String(c.value).slice(0,100))+'<br><small>'+esc(c.uses.length?'连接到 '+c.uses.map(u=>u.node+' / '+u.input).join('、'):'')+'</small></span><select aria-label="'+esc(c.node+' / '+c.input)+'" id="binding-'+i+'">'+Object.entries(sources).map(([key,label])=>'<option value="'+key+'"'+(key===(['prompt','negative','seed'].includes(c.suggested)?c.suggested:'')?' selected':'')+'>'+label+'</option>').join('')+'</select></div>').join('');
      status('已解析 '+Object.keys(parsed.graph).length+' 个节点。核对建议后点击上方保存。');
    }catch(error){status(error.message,true);}
  }
  async function read(file){try{if(file.size>4*1024*1024)throw new Error(uiText('工作流文件不能超过 4 MB'));$('wf-json').value=await file.text();if(!$('wf-name').value)$('wf-name').value=file.name.replace(/\.json$/i,'');parse();}catch(error){status(error.message,true);}}
  $('wf-file').onclick=()=>chooseFile('.json,application/json',read);
  $('wf-drop').ondragover=e=>e.preventDefault();$('wf-drop').ondrop=e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f)void read(f);};
  $('wf-parse').onclick=parse;
  $('wf-json').oninput=()=>{parsed=null;saved=null;$('wf-mapping').innerHTML='';status('JSON 已修改，请重新解析后保存。');};
  $('wf-save').onclick=async()=>{
    if(busy)return;
    try{
      if(!parsed||parsedText!==$('wf-json').value)throw new Error(uiText('请先解析当前 JSON，再核对输入映射。'));
      if(!$('wf-name').value.trim())throw new Error(uiText('请填写工作流名称。'));
      const bindings=parsed.candidates.map((c,i)=>({node:c.node,input:c.input,source:$('binding-'+i).value})).filter(b=>b.source);
      if(!bindings.some(b=>b.source==='prompt'))throw new Error(uiText('请选择至少一个“提示词 / 音乐风格”映射。YUE2 通常是连接到 style 的上游文本输入。'));
      if(bindings.length>40)throw new Error(uiText('最多允许 40 个输入映射。'));
      busy=true;$('wf-save').disabled=true;status('正在保存工作流…');
      const payload={name:$('wf-name').value.trim(),kind:$('wf-kind').value,graph:parsed.graph,bindings};
      const key=JSON.stringify(payload);
      if(!saved||saved.key!==key)saved={key,workflow:await api('/workflows',payload)};
      status('工作流已保存，正在设置默认工作流…');
      await complete(saved.workflow);
    }catch(error){status((saved?'工作流已保存；设置默认失败，可再次点击重试：':'')+error.message,true);}
    finally{busy=false;if($('wf-save'))$('wf-save').disabled=false;}
  };
}
