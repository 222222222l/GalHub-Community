import {uiText} from './ui-text.mjs';
import {WEBGAL_COMMAND_MAP} from './webgal-schema.mjs';
export function parseWebgalFile(file,speakers=[]){
  const physical=file.text.split(/\r\n|\n|\r/),records=[],groups=[];let offset=0;
  for(let n=0;n<physical.length;n++){
    const start=offset,line=physical[n];offset+=line.length+(file.text.slice(offset+line.length).startsWith('\r\n')?2:1);
    const last=groups.at(-1),continuation=last&&(last.text.endsWith('\\')||(/^ +[|\-]/.test(line)&&!line.includes('-concat')));
    if(continuation){last.text=last.text.replace(/\\$/,'')+(line.trimStart().startsWith('-')?' ':'')+line.trim();last.endLine=n+1;last.end=Math.min(file.text.length,offset);continue;}
    groups.push({text:line,start,end:Math.min(file.text.length,offset),line:n+1,endLine:n+1});
  }
  for(const group of groups){
    const {text:line,start,end}=group;
    const semicolon=line.search(/(?<!\\);/),body=(semicolon<0?line:line.slice(0,semicolon)).trim();
    if(!body)continue;
    const colon=body.indexOf(':'),head=colon<0?body:body.slice(0,colon).trim(),known=Object.hasOwn(WEBGAL_COMMAND_MAP,head);
    const command=known?head:colon<0?'say':speakers.includes(head)?'say':'unknown';
    const tail=colon<0?(known?'':body):body.slice(colon+1),argStart=tail.indexOf(' -');
    const content=(argStart<0?tail:tail.slice(0,argStart)).trim().replaceAll('\\;',';');
    const args=argStart<0?[]:tail.slice(argStart+2).split(' -').map(raw=>{const eq=raw.indexOf('=');return {key:(eq<0?raw:raw.slice(0,eq)).trim(),value:eq<0?true:raw.slice(eq+1).trim(),raw};});
    records.push({id:file.commandIds?.[records.length]||'line-'+group.line,path:file.path,line:group.line,endLine:group.endLine,start,end,raw:file.text.slice(start,end),command,head,content,args,comment:semicolon<0?'':line.slice(semicolon+1),multiline:group.endLine!==group.line});
  }
  return records;
}

// Insert a selected library item without rewriting unrelated commands or comments.
export function sceneWithAsset(file,speakers,index,item,path){
  const folders={background:'background',portrait:'figure',bgm:'bgm',sfx:'vocal',voice:'vocal',video:'video',ui:'background'},folder=folders[item.kind];
  if(!/^game\/scene\/.+\.txt$/.test(file.path))throw Error(uiText('请先选择要使用素材的场景'));
  if(!folder||!path.startsWith('game/'+folder+'/')||/[\r\n;\\]/.test(path)||path.includes('..'))throw Error(uiText('素材路径与类别不匹配'));
  const name=path.slice(('game/'+folder+'/').length),row=parseWebgalFile(file,speakers)[index],eol=file.text.includes('\r\n')?'\r\n':'\n';
  if(item.kind==='voice'){
    if(row?.command!=='say'||row.multiline)throw Error(uiText('请先选择一条单行对白，再为它绑定配音'));
    const args=row.args.filter(a=>a.key!=='vocal').map(a=>'-'+a.raw).concat('-vocal='+name).join(' ');
    const replacement=row.head+':'+row.content.replaceAll(';','\\;')+' '+args+';'+row.comment+eol;
    return file.text.slice(0,row.start)+replacement+file.text.slice(row.end);
  }
  const command={background:'changeBg',ui:'changeBg',portrait:'changeFigure',bgm:'bgm',sfx:'playEffect',video:'playVideo'}[item.kind];
  const actor=item.kind==='portrait'?' -id='+String(item.characterId||'figure_'+item.asset.filename.slice(0,12)).replace(/[^a-zA-Z0-9_-]/g,'_'):'';
  const offset=row?.start??file.text.length,prefix=offset&&file.text[offset-1]!=='\n'?eol:'';
  return file.text.slice(0,offset)+prefix+command+':'+name+actor+';'+eol+file.text.slice(offset);
}
