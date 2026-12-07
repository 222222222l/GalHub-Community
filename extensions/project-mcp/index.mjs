import {createHash,randomUUID,randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,readdir,writeFile,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const sections=['summary','characters','worldbook','scenes','scene','playback','assets','chapters','asset_states'];
const edits=['game_scene_write','game_shot','game_stage','game_audio','game_style'];
const digest=value=>createHash('sha256').update(value).digest();

export function activate(){ return {createProjectMcp}; }

function createProjectMcp({store,authDir,auth,plugins,assert,tools,executor}){
  const workspace=resolve(store.root);
  const root=join(resolve(authDir),'project-mcp',digest(workspace).toString('hex'));
  const isId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
  const recordPath=id=>join(root,id+'.grant');
  const clientPath=id=>join(root,id+'.json');
  const implementation=plugins.implementation('project-mcp');
  const bridge=plugins.asset('project-mcp','bridge.mjs');
  const bridgePath=join(root,'bridge-'+digest(bridge).toString('hex').slice(0,16)+'.mjs');
  function publicGrant({id,name,projectId,mode,expiresAt}){
    return {id,name,projectId,mode,expiresAt,command:process.execPath,args:[bridgePath,clientPath(id)]};
  }
  async function record(id){
    if(!isId(id))return null;
    try{return JSON.parse(await readFile(recordPath(id),'utf8'));}
    catch(e){if(e.code==='ENOENT')return null;throw e;}
  }
  async function ensureBridge(){
    try{await writeFile(bridgePath,bridge,{mode:0o600,flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
  }
  async function list(projectId,user){
    const files=await readdir(root).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
    const rows=await Promise.all(files.filter(f=>f.endsWith('.grant')).map(f=>record(f.slice(0,-6))));
    const owned=rows.filter(r=>r&&r.owner===user.tokenId&&r.projectId===projectId);
    if(owned.length)await ensureBridge();
    return owned.map(publicGrant);
  }
  async function issue(projectId,user,input,port){
    assert(typeof input?.name==='string'&&input.name.trim()&&input.name.length<=80,'请输入 1–80 字的连接名称');
    assert(['read','edit','assets'].includes(input.mode),'授权范围无效');
    assert([1,7,30].includes(input.days),'有效期只支持 1、7、30 天');
    await store.get('projects',projectId);
    await mkdir(root,{recursive:true,mode:0o700});
    await ensureBridge();
    const id=randomUUID(), secret=randomBytes(32).toString('hex');
    const row={id,owner:user.tokenId,projectId,name:input.name.trim(),mode:input.mode,expiresAt:new Date(Date.now()+input.days*86400000).toISOString(),hash:digest(secret).toString('hex')};
    await writeFile(clientPath(id),JSON.stringify({port,token:'gmcp_'+id+'_'+secret}),{mode:0o600,flag:'wx'});
    try{await store.atomic(recordPath(id),row);}catch(e){await unlink(clientPath(id));throw e;}
    return publicGrant(row);
  }
  async function revoke(projectId,user,id){
    const row=await record(id);
    assert(row?.owner===user.tokenId&&row.projectId===projectId,'找不到此连接',404);
    await unlink(recordPath(id));
    await unlink(clientPath(id)).catch(e=>{if(e.code!=='ENOENT')throw e;});
    return {ok:true};
  }
  async function configure(projectId,user,input){
    const moduleFromAsset=name=>import('data:text/javascript;base64,'+plugins.asset('project-mcp',name).toString('base64'));
    const [{createClientFiles},parsers]=await Promise.all([moduleFromAsset('client-files.mjs'),moduleFromAsset('vendor/config-parsers.mjs')]);
    const files=createClientFiles({root,store,parsers});
    if(input===undefined)return {clients:await files.describe(projectId,user.tokenId)};
    assert(input&&['install','restore'].includes(input.action)&&typeof input.client==='string','配置操作无效');
    const context={projectId,owner:user.tokenId,client:input.client};
    if(input.action==='restore')return files.change({...context,backupId:input.backupId});
    const row=await record(input.grantId);
    assert(row&&row.owner===user.tokenId&&row.projectId===projectId,'找不到此连接',404);
    assert(Date.parse(row.expiresAt)>Date.now(),'此连接已过期',409);
    await ensureBridge();
    return files.change({...context,grant:publicGrant(row)});
  }
  function catalog(mode){
    return tools().filter(t=>t.name==='game_inspect'||mode==='edit'&&edits.includes(t.name)||mode==='assets'&&t.name==='game_asset_state').map(t=>{
      const inputSchema=structuredClone(t.parameters);
      delete inputSchema.properties.projectId;
      if(t.name==='game_inspect'){
        inputSchema.properties.section.enum=sections;
        delete inputSchema.properties.workflowId;
      }
      return {name:t.name,description:t.name==='game_inspect'?'读取当前授权工程。先读取 summary 获取 revision，再按 section 分页。':t.description,inputSchema};
    });
  }
  async function request(header,body,signal){
    const match=/^Bearer gmcp_([a-f0-9-]{36})_([a-f0-9]{64})$/.exec(header||'');
    const guard=async()=>{
      signal.throwIfAborted();
      const row=match&&await record(match[1]);
      assert(row&&Date.parse(row.expiresAt)>Date.now()&&auth.activeAdmin(row.owner)&&timingSafeEqual(Buffer.from(row.hash,'hex'),digest(match[2])),'工程连接无效、已撤销或已过期',401);
      assert(plugins.implementation('project-mcp')===implementation,'项目 MCP 插件已停用',409);
      return row;
    };
    const row=await guard();
    assert(body&&typeof body==='object','MCP 请求无效');
    const allowed=catalog(row.mode);
    if(body.method==='tools/list')return {tools:allowed};
    assert(body.method==='tools/call','未知 MCP 操作');
    const {name,arguments:args={}}=body.params||{};
    const spec=allowed.find(t=>t.name===name);
    assert(spec,'此连接未授权该工具',403);
    assert(args&&typeof args==='object'&&!Array.isArray(args)&&Object.keys(args).every(k=>Object.hasOwn(spec.inputSchema.properties,k)),'工具参数不在授权范围');
    if(name==='game_inspect')assert(sections.includes(args.section),'读取范围无效');
    if(name!=='game_inspect')assert(Number.isInteger(args.revision),'写操作需要当前工程修订号');
    const run=executor({owner:row.owner,projectId:row.projectId,scope:'project',role:'editor',signal,guard});
    const result=await run(name,args);
    return {content:[{type:'text',text:JSON.stringify(result)}]};
  }
  return {list,issue,revoke,request,configure};
}
