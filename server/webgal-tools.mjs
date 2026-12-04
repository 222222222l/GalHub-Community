import {mkdir,readFile,stat} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {assert,hash,id,safeId} from './util.mjs';
import {inspectWebgal,webgalPath,renameWebgalResource,renameWebgalScene,WEBGAL_LIMIT} from './webgal-script.mjs';
import {assetLibrary} from './assets.mjs';
import {saveWebgalScript} from './engine.mjs';
import {WEBGAL_COMMANDS,WEBGAL_SAMPLE_FILES} from '../web/webgal-schema.mjs';

// Used by the same studio tool executor for assistant and authenticated CLI calls.
// Proposals never evaluate expressions or call a provider.
export async function executeWebgalTool(store,project,args,guard=()=>{},owner){
  const baseHash=project.webgal?hash(project.webgal):null;
  if(args.operation==='inspect'){
    const result=project.webgal?inspectWebgal(project.webgal,project.webgal):null;
    return {projectId:project.id,revision:project.revision,baseHash,initialized:!!project.webgal,entry:project.webgal?.entry,speakers:project.webgal?.speakers||[],files:project.webgal?.files.map(f=>({path:f.path,characters:f.text.length}))||[],resources:project.webgal?.resources.map(r=>({path:r.path,sha256:r.sha256,references:result.dependencies.filter(d=>d.path===r.path)}))||[],...(args.path?{file:project.webgal?.files.find(f=>f.path===args.path)||null}:{commands:WEBGAL_COMMANDS}),...(!project.webgal?{note:'空工程尚未建立 WebGAL 文档，无需逐个读取不存在的文件。propose 可首次创建，默认 start.txt/wait.txt/leave.txt 请一并覆盖；使用 speakers 声明姓名，实际换行和分号分隔命令。'}:{}),diagnostics:result?.diagnostics||[]};
  }
  assert(Number.isInteger(args.revision)&&args.revision===project.revision,'项目已更新，请重新读取 revision',409);
  if(args.operation==='apply'){
    const proposal=await store.readJson(join(store.root,'webgal-proposals',safeId(args.proposalId)+'.json'));
    assert(proposal.projectId===project.id&&proposal.owner===owner,'提案不属于当前项目或用户',403);assert(proposal.expires>Date.now(),'提案已过期，请重新验证',409);assert(proposal.revision===args.revision,'提案版本过期',409);await guard();
    const result=await saveWebgalScript(store,project.id,{revision:args.revision,baseHash:proposal.baseHash,document:proposal.document});
    return {ok:true,projectId:project.id,revision:result.project.revision,eventId:result.eventId,hash:result.hash};
  }
  assert(['validate','propose','rename-resource','rename-scene','bind-asset'].includes(args.operation),'未知 WebGAL 工具操作');
  let document=structuredClone(project.webgal||{version:1,entry:'game/scene/start.txt',speakers:['旁白'],files:WEBGAL_SAMPLE_FILES,resources:[]});
  const changes=[];
  if(args.operation==='bind-asset'){
    assert(!args.files&&!args.entry&&!args.speakers,'绑定素材不能同时替换文本或设置');
    const item=(await assetLibrary(store)).items.find(a=>a.id===args.assetId&&a.references.some(r=>r.projectId===project.id));
    assert(item,'素材不属于当前项目或已被移除',403);
    const filename=item.asset.filename,path=webgalPath(args.path),ext=extname(filename).toLowerCase();
    assert(/^[a-f0-9]{64}\.(png|jpe?g|webp|gif|wav|mp3|ogg|flac|m4a|mp4|webm)$/.test(filename),'不支持的素材文件');
    const dirs=item.asset.mime.startsWith('image/')?['background','figure']:item.asset.mime.startsWith('audio/')?['bgm','vocal']:item.asset.mime.startsWith('video/')?['video']:[];
    assert(dirs.includes(path.split('/')[1])&&extname(path).toLowerCase()===ext,'资源目录与扩展名必须匹配素材类型');
    const old=document.resources.find(r=>r.path.toLowerCase()===path.toLowerCase());assert(!old||args.replace===true,'目标资源已存在；确认替换后传 replace=true');
    const file=join(store.root,'assets',filename);assert((await stat(file)).size<=WEBGAL_LIMIT,'素材超过 WebGAL 资源上限');
    const bytes=await readFile(file);assert(hash(bytes)===filename.slice(0,64),'素材哈希校验失败');
    document.resources=document.resources.filter(r=>r!==old);document.resources.push({path,data:bytes.toString('base64')});
    changes.push({path,assetId:item.id,bytes:bytes.length,before:old?.sha256||null,after:hash(bytes)});
  }
  if(args.operation.startsWith('rename-')){
    assert(!args.files&&!args.entry&&!args.speakers,'重命名不能同时替换文本或设置');
    const result=(args.operation==='rename-resource'?renameWebgalResource:renameWebgalScene)(document,args.from,args.to);document=result.document;
    changes.push({from:args.from,to:args.to,references:result.references});
  }
  for(const patch of args.files||[]){const path=webgalPath(patch.path);assert(/\.(txt|json|css)$/.test(path),'AI 仅可修改文本剧本、JSON 与 CSS');assert(!path.endsWith('.txt')||path==='game/config.txt'||path.startsWith('game/scene/'),'场景 TXT 必须放在 game/scene/，配置使用 game/config.txt');assert(typeof patch.text==='string'&&patch.text.length<=80000,'提案文件过大');const old=document.files.find(f=>f.path===path);changes.push({path,before:old?.text||'',after:patch.text});if(old){old.text=patch.text;delete old.commandIds;}else document.files.push({path,text:patch.text});}
  if(args.speakers)document.speakers=args.speakers;if(args.entry)document.entry=args.entry;
  const report=inspectWebgal(document,project.webgal),receipt={projectId:project.id,revision:project.revision,baseHash,valid:report.valid,diagnostics:report.diagnostics,summary:report.summary,changes};
  if(args.operation==='validate')return receipt;
  assert(report.valid,'提案未通过检查：'+report.diagnostics.filter(d=>d.severity==='error').slice(0,8).map(d=>d.path+':'+d.line+' '+d.message).join('；'));
  assert(changes.length||args.speakers||args.entry,'提案没有变更');
  const proposalId=id();await guard();await mkdir(join(store.root,'webgal-proposals'),{recursive:true});await store.atomic(join(store.root,'webgal-proposals',proposalId+'.json'),{projectId:project.id,owner,revision:project.revision,baseHash,document:report.document,expires:Date.now()+86400000});
  return {...receipt,proposalId,note:'仅保存提案，尚未修改工程。核对 changes 后使用 apply；revision 变化时必须重新读取并提案。'};
}
