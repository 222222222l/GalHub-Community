import {animationIssues,animationOverrides} from '../web/webgal-animation.mjs';
import {parseWebgalFile} from '../web/webgal-source.mjs';
export {parseWebgalFile} from '../web/webgal-source.mjs';
import {assert,hash,id,MIME} from './util.mjs';
import {extname} from 'node:path';
import {WEBGAL_COMMAND_MAP,WEBGAL_VERSION} from '../web/webgal-schema.mjs';

export const WEBGAL_LIMIT = 40 * 1024 * 1024;
const textExtensions = /\.(txt|json|css|scss|js|html|svg)$/i;
const resourceExtensions = /\.(png|jpe?g|webp|gif|avif|wav|mp3|ogg|opus|flac|m4a|mp4|webm|ttf|otf|woff2?|moc3?|atlas|skel|bin)$/i;
export function webgalPath(path){
  assert(typeof path==='string'&&path.length<=300&&path.startsWith('game/')&&!/[\\:%?#\x00-\x1f]/.test(path),'WebGAL 文件路径必须位于 game/，且不能包含转义或绝对路径');
  assert(path.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[. ]$/.test(p)&&! /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(p)),'WebGAL 文件路径无效：'+path);
  return path;
}
export function validateWebgalDocument(input,previous){
  assert(input&&input.version===1,'需要 WebGAL 文档 version 1');
  assert(Array.isArray(input.files)&&input.files.length>0&&input.files.length<=2000,'WebGAL 文件数须为 1–2000');
  assert(Array.isArray(input.speakers||[])&&(input.speakers||[]).length<=500,'说话人列表无效');
  const speakers=[...new Set(input.speakers||[])];
  assert(speakers.every(s=>typeof s==='string'&&s.length>0&&s.length<=80&&!/[:;\r\n]/.test(s)),'说话人名称无效');
  let bytes=0;const paths=new Set();
  const files=input.files.map(f=>{
    const path=webgalPath(f.path),key=path.toLowerCase();assert(!paths.has(key),'文件路径重复（包括大小写）：'+path);paths.add(key);
    assert(textExtensions.test(path)&&typeof f.text==='string','不支持的文本文件：'+path);
    bytes+=Buffer.byteLength(f.text);assert(bytes<=8*1024*1024,'文本总量超过 8 MiB');
    const out={path,text:f.text};
    if(path.startsWith('game/scene/')&&path.endsWith('.txt')){
      const old=previous?.files.find(p=>p.path===path),oldCommands=old?parseWebgalFile(old,previous.speakers):[];
      const parsed=parseWebgalFile(out,speakers),used=new Set(),provided=f.commandIds;
      if(provided!==undefined)assert(Array.isArray(provided)&&provided.length===parsed.length&&provided.every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x))&&new Set(provided).size===provided.length,'命令稳定 ID 无效');
      out.commandIds=parsed.map((c,i)=>{
        const match=oldCommands.find(o=>!used.has(o.id)&&o.raw===c.raw)||oldCommands.find(o=>!used.has(o.id)&&o.line===c.line&&o.command===c.command);
        const value=provided?.[i]||match?.id||id();used.add(value);return value;
      });
    }
    return out;
  });
  assert(Array.isArray(input.resources||[])&&(input.resources||[]).length<=2000,'资源列表无效');
  const resources=(input.resources||[]).map(r=>{
    const path=webgalPath(r.path);assert(resourceExtensions.test(path),'不支持的资源文件：'+path);assert(!paths.has(path.toLowerCase()),'资源路径重复：'+path);paths.add(path.toLowerCase());
    assert(typeof r.data==='string'&&r.data.length<=WEBGAL_LIMIT&&/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(r.data),'资源 Base64 无效');
    const data=Buffer.from(r.data,'base64');bytes+=data.length;assert(data.length>0&&bytes<=WEBGAL_LIMIT,'资源为空或工程超过 40 MiB');
    if(r.sha256)assert(hash(data)===r.sha256,'资源校验失败：'+path);
    const digest=hash(data),ext=extname(path).toLowerCase(),mime=MIME[ext],asset=mime&&!['.svg','.psd'].includes(ext)?{filename:digest+ext,mime,hash:digest,bytes:data.length,url:'/assets/'+digest+ext}:null;
    return {path,data:r.data,sha256:digest,...(asset?{asset}:{})};
  });
  const entry=webgalPath(input.entry||'game/scene/start.txt');assert(files.some(f=>f.path===entry&&/^game\/scene\/.+\.txt$/.test(f.path)),'入口场景不存在');
  return {version:1,entry,speakers,files,resources};
}

const assetKinds={changeBg:'background',changeFigure:'figure',changeFigureDiff:'figure',miniAvatar:'figure',bgm:'bgm',playEffect:'vocal',playVideo:'video',unlockCg:'background',unlockBgm:'bgm'};
export function renameWebgalResource(input,from,to){
  const document=validateWebgalDocument(input);
  for(const path of [from,to]){webgalPath(path);assert(!/[;|{}=]/.test(path)&&!path.includes(' -'),'资源路径不能包含命令分隔符或动态表达式');}
  const dir=from.split('/')[1],prefix='game/'+dir+'/';
  assert(['background','figure','bgm','vocal','video'].includes(dir)&&to.startsWith(prefix),'只能在原媒体分类目录内重命名');
  assert(extname(from).toLowerCase()===extname(to).toLowerCase(),'重命名不能改变资源格式扩展名');
  assert(from!==to,'新旧路径相同');const target=document.resources.find(r=>r.path===from);assert(target,'资源不存在');
  assert(![...document.files,...document.resources].some(f=>f.path.toLowerCase()===to.toLowerCase()),'目标路径已存在');
  const oldName=from.slice(prefix.length),newName=to.slice(prefix.length),basename=oldName.split('/').at(-1);let references=0;
  const configKinds={Title_img:'background',Game_Logo:'background',Title_bgm:'bgm'};
  for(const file of document.files){
    const edits=[];
    const replace=(value,start,end)=>{
      assert(!/[{}]/.test(value),'存在动态资源引用，请先改为静态引用：'+file.path);
      if(value.trim()!==oldName)return;
      const raw=file.text.slice(start,end),leading=raw.match(/^\s*/)[0],trailing=raw.match(/\s*$/)[0];
      edits.push({start,end,text:leading+newName+trailing});references++;
    };
    if(/^game\/scene\/.+\.txt$/.test(file.path)){
      for(const c of parseWebgalFile(file,document.speakers)){
        const relevantContent=assetKinds[c.command]===dir;
        const relevantArgs=c.args.filter(a=>dir==='vocal'&&(a.key==='vocal'||/\.(ogg|mp3|wav|opus)$/i.test(a.key)));
        const values=[...(relevantContent?[c.content]:[]),...relevantArgs.map(a=>a.key==='vocal'?String(a.value):a.key)];
        assert(!values.some(v=>/[{}]/.test(v)),'存在动态资源引用，请先改为静态引用：'+file.path+':'+c.line);
        assert(!c.args.some(a=>!relevantArgs.includes(a)&&a.raw.includes(oldName)),'未支持的参数可能引用此资源，请先手动处理：'+file.path+':'+c.line);
        assert(c.command!=='unknown'||!c.content.includes(oldName),'未支持的命令可能引用此资源：'+file.path+':'+c.line);
        if(!values.includes(oldName))continue;
        assert(!c.multiline,'被引用的多行语句请先在源码中合为一行：'+file.path+':'+c.line);
        const semi=c.raw.search(/(?<!\\);/),body=semi<0?c.raw.replace(/[\r\n]+$/,''):c.raw.slice(0,semi),colon=body.indexOf(':'),argStart=body.indexOf(' -');
        if(relevantContent)replace(c.content,c.start+colon+1,c.start+(argStart<0?body.length:argStart));
        if(dir==='vocal')for(const match of body.matchAll(/ -([^\r\n]*?)(?= -|$)/g)){
          const raw=match[1],eq=raw.indexOf('='),key=(eq<0?raw:raw.slice(0,eq)).trim();
          if(key==='vocal'&&eq>=0)replace(raw.slice(eq+1).trim(),c.start+match.index+2+eq+1,c.start+match.index+match[0].length);
          else if(/\.(ogg|mp3|wav|opus)$/i.test(key))replace(key,c.start+match.index+2,c.start+match.index+2+(eq<0?raw.length:eq));
        }
      }
    }else if(file.path==='game/config.txt'){
      for(const match of file.text.matchAll(/^([ \t]*)(Title_img|Title_bgm|Game_Logo):([^;\r\n]*)/gm))if(configKinds[match[2]]===dir){const start=match.index+match[1].length+match[2].length+1;replace(match[3].trim(),start,match.index+match[0].length);}
    }else assert(!file.text.includes(oldName)&&!file.text.includes(basename),'未支持的配置或样式可能引用此资源，请先手动处理：'+file.path);
    for(const edit of edits.sort((a,b)=>b.start-a.start))file.text=file.text.slice(0,edit.start)+edit.text+file.text.slice(edit.end);
  }
  target.path=to;return {document:validateWebgalDocument(document),references};
}
// Rename only parsed static scene references. Never replace dialogue, comments or expressions.
export function renameWebgalScene(input,from,to){
  const document=validateWebgalDocument(input);
  for(const path of [from,to]){webgalPath(path);assert(/^game\/scene\/.+\.txt$/.test(path),'只能重命名 .txt 场景');assert(!/[|;]/.test(path),'场景路径不能包含选项分隔符');}
  assert(from!==to,'新旧路径相同');
  const target=document.files.find(f=>f.path===from);assert(target,'场景不存在');
  assert(![...document.files,...document.resources].some(f=>f.path.toLowerCase()===to.toLowerCase()),'目标路径已存在');
  const oldName=from.slice(11),newName=to.slice(11);let references=0;
  for(const file of document.files){
    if(!file.path.startsWith('game/scene/')||!file.path.endsWith('.txt'))continue;
    const edits=[];
    for(const c of parseWebgalFile(file,document.speakers)){
      if(!['changeScene','callScene','choose'].includes(c.command))continue;
      // Dynamic targets cannot be rewritten safely; require the author to resolve them first.
      assert(!/[{}]/.test(c.content),'存在动态场景引用，请先将其改为静态引用再重命名：'+file.path+':'+c.line);
      const rewrite=value=>{const trimmed=value.trim();if(trimmed!==oldName)return value;references++;return value.replace(trimmed,newName);};
      const content=c.command==='choose'?c.content.split(/(?<!\\)\|/).map(choice=>{const parts=choice.split(/(?<!\\):/);if(parts.length===2)parts[1]=rewrite(parts[1]);return parts.join(':');}).join('|'):rewrite(c.content);
      if(content===c.content)continue;
      assert(!c.multiline,'被引用的多行语句请先在源码中合为一行：'+file.path+':'+c.line);
      const colon=c.raw.indexOf(':'),tail=c.raw.slice(colon+1),semi=tail.search(/(?<!\\);/),arg=tail.indexOf(' -'),end=Math.min(...[semi,arg,tail.length].filter(n=>n>=0));
      const rawContent=tail.slice(0,end),leading=rawContent.match(/^\s*/)[0],trailing=rawContent.match(/\s*$/)[0];
      edits.push({start:c.start+colon+1,end:c.start+colon+1+end,text:leading+content.replaceAll(';','\\;')+trailing});
    }
    for(const edit of edits.reverse())file.text=file.text.slice(0,edit.start)+edit.text+file.text.slice(edit.end);
  }
  target.path=to;if(document.entry===from)document.entry=to;
  return {document:validateWebgalDocument(document),references};
}
export function inspectWebgal(input,previous){
  const document=validateWebgalDocument(input,previous),diagnostics=[],commands=[],dependencies=[],edges=[],labels=new Map(),paths=new Set([...document.files,...document.resources].map(f=>f.path));
  const add=(severity,code,message,c={path:document.entry,line:1})=>diagnostics.push({severity,code,message,path:c.path,line:c.line,commandId:c.id});
  const dependency=(value,dir,c)=>{
    if(!value||['none','restore'].includes(value))return;
    if(/[{}]/.test(value)){add('warning','dynamic-reference','动态资源引用需在运行时核验：'+value,c);return;}
    let path='game/'+dir+'/'+value;
    try{webgalPath(path);}catch{add('error','unsafe-reference','不允许外部或越界引用：'+value,c);return;}
    dependencies.push({path,from:c.path,line:c.line,commandId:c.id});
    if(!paths.has(path))add('error','missing-resource','缺少文件：'+path,c);
    return path;
  };
  for(const f of document.files){
    if(/\.(js|html|svg|scss)$/i.test(f.path))add('error','extension-disabled','已保留源文件；此版本不执行自定义 JS/HTML/SVG/SCSS 扩展',{path:f.path,line:1});
    if(f.path.endsWith('.json'))try{
      const value=JSON.parse(f.text);
      if(f.path==='game/animation/animationTable.json'){
        if(!Array.isArray(value)||!value.every(v=>typeof v==='string'))add('error','animation-table','动画索引必须是动画名称数组',{path:f.path,line:1});
        else for(const name of value)dependency(name+'.json','animation',{path:f.path,line:1});
      }
      if(/^game\/animation\/.+\.json$/.test(f.path)&&f.path!=='game/animation/animationTable.json')for(const issue of animationIssues(value))add(issue.severity,'animation-frames',issue.message,{path:f.path,line:1});
      if(f.path==='game/flowchart.json'&&(!value||!Array.isArray(value.flowcharts)))add('error','flowchart-format','流程图文件需要 flowcharts 数组',{path:f.path,line:1});
      if(/\.model3?\.json$/i.test(f.path))add('error','sdk-required','模型源文件已保留；Cubism SDK 尚未配置与验证',{path:f.path,line:1});
      if(f.path==='game/template/template.json')for(const font of value.fonts||[])if(font.url)dependency(font.url,'template',{path:f.path,line:1});
    }catch{add('error','invalid-json','JSON 文件格式错误',{path:f.path,line:1});}
    if(f.path==='game/config.txt')for(const [index,line] of f.text.split(/\r?\n/).entries()){const m=line.match(/^\s*(Title_img|Title_bgm|Game_Logo):([^;]*)/);if(m&&m[2])dependency(m[2].trim(),m[1]==='Title_bgm'?'bgm':'background',{path:f.path,line:index+1});}
    if(/(?:https?:|javascript:|data:|@import|url\s*\()/i.test(f.text)&&!/scene\//.test(f.path))add('error','external-content','配置或样式包含外部/可执行引用，请改用工程内资源',{path:f.path,line:1});
    if(!/^game\/scene\/.+\.txt$/.test(f.path))continue;
    const rows=parseWebgalFile(f,document.speakers);commands.push(...rows);
    const names=new Set();labels.set(f.path,names);
    for(const c of rows)if(c.command==='label'){if(names.has(c.content))add('error','duplicate-label','标签重复：'+c.content,c);names.add(c.content);}
  }
  for(const c of commands){
    const schema=WEBGAL_COMMAND_MAP[c.command];
    if(!schema){add('error','unknown-command','未知命令或未声明说话人：'+c.head+'；请修正命令，或在说话人列表中声明名称',c);continue;}
    if(schema.runtime==='unregistered')add('error','unregistered-command','固定版 WebGAL 未注册 '+c.command+'；请使用 when / choose / jumpLabel 明确表达流程',c);
    if(schema.runtime==='no-op')add('error','runtime-no-op','固定版 setFilter 仅返回空演出；请用 setTransform 中已支持的滤镜属性，不能将此命令标为有效',c);
    if(schema.runtime==='host-required')add('error','host-required','callSteam 需要已验证的 Electron/Steamworks 宿主；网页目标不支持',c);
    if(c.command==='pixiPerform'&& !['rain','snow','heavySnow','cherryBlossoms'].includes(c.content))add('error','extension-disabled','仅支持固定版内置 rain / snow / heavySnow / cherryBlossoms；扩展未启用：'+c.content,c);
    if(c.command==='setVar'&&!/^[A-Za-z_$][\w$]*\s*=.+/.test(c.content))add('error','invalid-assignment','变量赋值需要 name=value',c);
    if(c.command==='wait'&&(!Number.isFinite(Number(c.content))||Number(c.content)<0))add('error','invalid-duration','等待时长须为非负数',c);
    if(['setTransform','setTempAnimation'].includes(c.command))try{const value=JSON.parse(c.content);if(!value||typeof value!=='object')throw Error();}catch{add('error','invalid-animation-json','变换 / 临时动画需要有效 JSON 内容',c);}
    if(c.command==='setTempAnimation')try{for(const issue of animationIssues(JSON.parse(c.content),animationOverrides(c.args)))add(issue.severity,'animation-frames',issue.message,c);}catch{}
    if(c.command==='setComplexAnimation'&&!['universalSoftIn','universalSoftOff','testblur'].includes(c.content))add('error','missing-complex-animation','固定版没有此组合动画：'+c.content,c);
    if(c.command==='jumpLabel'&&!labels.get(c.path)?.has(c.content))add('error','missing-label','当前场景没有标签：'+c.content,c);
    if(c.command==='jumpLabel')edges.push({from:c.path,to:c.path,label:c.content,line:c.line});
    if(assetKinds[c.command])dependency(c.content,assetKinds[c.command],c);
    if(['changeScene','callScene'].includes(c.command)){const path=dependency(c.content,'scene',c);if(path)edges.push({from:c.path,to:path,kind:c.command,line:c.line});}
    if(c.command==='choose')for(const choice of c.content.split(/(?<!\\)\|/)){const parts=choice.split(/(?<!\\):/);if(parts.length!==2){add('error','invalid-choice','选项需要 文字:场景 或 文字:标签；文字内冒号应转义',c);continue;}const dest=parts[1].trim();if(dest.endsWith('.txt')){const path=dependency(dest,'scene',c);if(path)edges.push({from:c.path,to:path,kind:'choose',line:c.line});}else if(!labels.get(c.path)?.has(dest))add('error','missing-label','选项标签不存在：'+dest,c);}
    for(const arg of c.args){
      if(arg.key==='vocal')dependency(String(arg.value),'vocal',c);
      else if(/\.(ogg|mp3|wav|opus)$/i.test(arg.key))dependency(arg.key,'vocal',c);
      else if(!schema.params.includes(arg.key))add('warning','unknown-parameter','参数原样保留，尚未验证其语义：-'+arg.key,c);
      if(['duration','volume'].includes(arg.key)&&!Number.isFinite(Number(arg.value)))add('error','invalid-number','参数需要数值：'+arg.key,c);
      if(arg.key==='when'&&/[;`]|\b(?:eval|Function|window|document|fetch)\b/.test(String(arg.value)))add('error','unsafe-expression','条件包含不支持的表达式',c);
    }
  }
  const reachable=new Set([document.entry]);let changed=true;while(changed){changed=false;for(const e of edges)if(reachable.has(e.from)&&!reachable.has(e.to)){reachable.add(e.to);changed=true;}}
  for(const f of document.files.filter(f=>/^game\/scene\/.+\.txt$/.test(f.path)))if(!reachable.has(f.path))add('warning','unreachable-scene','入口无法静态到达此场景（动态引用除外）',{path:f.path,line:1});
  for(const e of edges)if(e.to===e.from&&e.kind==='callScene')add('warning','recursive-call','场景调用自身，需确认退出条件以免调用栈持续增长',{path:e.from,line:e.line});
  return {document,hash:hash(document),runtimeVersion:WEBGAL_VERSION,commands,dependencies,edges,diagnostics,valid:!diagnostics.some(d=>d.severity==='error'),summary:{files:document.files.length,resources:document.resources.length,commands:commands.length,errors:diagnostics.filter(d=>d.severity==='error').length,warnings:diagnostics.filter(d=>d.severity==='warning').length}};
}
