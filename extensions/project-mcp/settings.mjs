const clients={
  codex:'Codex CLI',
  claude:'Claude Code',
  agy:'Antigravity CLI',
  gemini:'Gemini CLI',
  generic:'其他 stdio 客户端 · JSON'
};

export function clientConfig(grant,client){
  const key='galhub-'+grant.id.slice(0,8);
  const {command,args}=grant;
  if(client==='codex')return '[mcp_servers.'+key+']\ncommand = '+JSON.stringify(command)+'\nargs = '+JSON.stringify(args);
  return JSON.stringify({mcpServers:{[key]:{command,args}}},null,2);
}

export async function showMcpSettings({api,project,openModal,uiText=s=>s,uiMarkup=s=>s[0]}){
  const route='/projects/'+encodeURIComponent(project.id)+'/mcp-grants';
  openModal(uiText('外部 Agent · 项目 MCP'),uiMarkup`<div class="mcp-panel">
    <p><strong class="mcp-project"></strong></p>
    <label>接入客户端 <select class="mcp-client"></select></label>
    <p class="mcp-path" style="overflow-wrap:anywhere"></p>
    <form class="mcp-create">
      <label>连接名称 <input name="name" maxlength="80" required placeholder="例如：本机 Codex"></label>
      <label>权限 <select name="mode"><option value="read">只读工程</option><option value="assets">读取并编辑素材状态</option><option value="edit">读取并编辑剧情、舞台和音轨</option></select></label>
      <label>有效期 <select name="days"><option value="1">1 天</option><option value="7" selected>7 天</option><option value="30">30 天</option></select></label>
      <button type="submit" class="primary">创建并接入</button>
    </form>
    <hr>
    <label>已有连接 <select class="mcp-grants"></select></label>

    <p class="mcp-detail"></p>
    <button class="mcp-install">将所选连接接入客户端</button> <button class="mcp-revoke">撤销所选连接</button>
    <details class="mcp-manual"><summary>手动配置</summary>
    <textarea class="mcp-config" rows="8" readonly aria-label="MCP 客户端配置" style="width:100%"></textarea>
    <p class="mcp-hint"></p>
    <button class="mcp-copy">复制配置</button></details>
    <section class="mcp-history" hidden><p class="mcp-backup" style="overflow-wrap:anywhere"></p><button class="mcp-restore">恢复上次配置</button></section>
    <p role="status" class="mcp-status"></p></div>`);
  const panel=document.querySelector('#modal-content .mcp-panel');
  const q=s=>panel.querySelector(s);
  q('.mcp-project').textContent=project.title+' · '+project.id;
  const form=q('form'),select=q('.mcp-grants'),client=q('.mcp-client'),config=q('textarea'),status=q('[role=status]');
  for(const [key,label] of Object.entries(clients))client.add(new Option(uiText(label),key));
  let grants=[],targets={},busy=false;
  const selected=()=>grants.find(g=>g.id===select.value);
  const hints={
    codex:uiText('将此段追加到 Codex 的 config.toml，重启 Codex 后输入 /mcp。'),
    claude:uiText('将服务条目合并到 CLI 工作目录的 .mcp.json，启动 Claude Code 并确认该工程连接，在 /mcp 查看。'),
    agy:uiText('将服务条目合并到 CLI 工作目录的 .agents/mcp_config.json，输入 /mcp 查看连接状态。'),
    gemini:uiText('将服务条目合并到 CLI 工作目录的 .gemini/settings.json，重启 Gemini CLI 后输入 /mcp。'),
    generic:uiText('在支持本机 stdio 的客户端中添加此服务，分别填写 command 和 args，保留参数顺序。')
  };
  function draw(){
    const target=targets[client.value],backup=target?.backup;
    q('.mcp-path').textContent=target?uiText('将写入本机用户配置，已有文件会先备份。文件位置为 ')+target.path:uiText('此客户端可通过下方的手动配置接入。');
    q('.mcp-hint').textContent=hints[client.value];
    q('.mcp-history').hidden=!backup;
    q('.mcp-backup').textContent=backup?uiText('上次写入「')+backup.name+'」 · '+new Date(backup.at).toLocaleString()+(backup.file?uiText('。原文件备份在 ')+backup.file:uiText('。原先没有配置文件，恢复可撤销本次创建。')):'';
    q('.mcp-restore').disabled=busy||!backup;
    client.disabled=select.disabled=busy;
    form.querySelector('button').textContent=target?uiText('创建并接入'):uiText('创建连接');
    q('.mcp-install').hidden=!target;
    q('.mcp-manual').open=!target;
    const grant=selected(),expired=grant&&Date.parse(grant.expiresAt)<=Date.now();
    config.value=grant&&!expired?clientConfig(grant,client.value):'';
    q('.mcp-detail').textContent=grant?(grant.mode==='assets'?uiText('素材编辑'):grant.mode==='edit'?uiText('剧情编辑'):uiText('只读'))+' · '+new Date(grant.expiresAt).toLocaleString()+(expired?uiText(' 已过期'):uiText(' 到期')):uiText('当前工程还没有连接。');
    form.querySelector('button').disabled=busy;
    q('.mcp-install').disabled=q('.mcp-copy').disabled=busy||!config.value;
    q('.mcp-revoke').disabled=busy||!grant;
  }
  async function refresh(id){
    const [list,settings]=await Promise.all([api(route),api(route+'/config')]);
    grants=list.grants;targets=settings.clients;
    select.replaceChildren(...grants.map(g=>new Option(g.name,g.id)));
    if(grants.some(g=>g.id===id))select.value=id;
    draw();
  }
  async function action(fn){
    if(busy)return;
    busy=true;draw();status.textContent='';
    try{await fn();}catch(e){status.textContent=e.message;}finally{busy=false;draw();}
  }
  async function install(id){
    const target=client.value;
    try{
      const result=await api(route+'/config',{action:'install',client:target,grantId:id});
      status.textContent=uiText(result.message);
    }finally{await refresh(id);}
  }
  form.onsubmit=e=>{e.preventDefault();void action(async()=>{
    const row=await api(route,{name:form.elements.name.value,mode:form.elements.mode.value,days:Number(form.elements.days.value)});
    form.reset();await refresh(row.id);
    if(targets[client.value]){try{await install(row.id);}catch(e){throw Error(uiText('连接已创建。')+e.message+uiText(' 可选中该连接后重试。'));}}
    else status.textContent=uiText('连接已创建，请使用下方的手动配置。');
  });};
  select.onchange=client.onchange=()=>{status.textContent='';draw();};
  q('.mcp-install').onclick=()=>action(()=>install(select.value));
  q('.mcp-restore').onclick=()=>action(async()=>{
    const result=await api(route+'/config',{action:'restore',client:client.value,backupId:targets[client.value].backup.id});
    await refresh(select.value);status.textContent=uiText(result.message);
  });
  q('.mcp-copy').onclick=()=>action(async()=>{await navigator.clipboard.writeText(config.value);status.textContent=uiText('已复制客户端配置。');});
  q('.mcp-revoke').onclick=()=>action(async()=>{const g=selected();await api(route+'/'+g.id,undefined,'DELETE');await refresh();status.textContent=uiText('已撤销 ')+g.name;});
  await action(()=>refresh());
}
