import {createHash,randomUUID} from 'node:crypto';
import {chmod,lstat,mkdir,readFile,readdir,rename,unlink,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';

const hash=bytes=>bytes===null?null:createHash('sha256').update(bytes).digest('hex');
const absent=error=>{if(error.code!=='ENOENT')throw error;return null;};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const check=(condition,message)=>{if(!condition)throw Object.assign(new Error(message),{status:409});};

function targets(){
  const home=homedir();
  return {
    codex:resolve(process.env.CODEX_HOME||join(home,'.codex'),'config.toml'),
    claude:resolve(process.env.CLAUDE_CONFIG_DIR||home,'.claude.json'),
    agy:join(home,'.gemini','config','mcp_config.json'),
    gemini:join(process.env.GEMINI_CLI_HOME||home,'.gemini','settings.json')
  };
}

async function readConfig(path){
  const stat=await lstat(path).catch(absent);
  if(!stat)return {bytes:null,mode:0o600};
  check(stat.isFile()&&stat.size<=16*1024*1024,'自动配置只支持 16 MiB 以内的普通文件；请检查目标路径。');
  return {bytes:await readFile(path),mode:stat.mode&0o777};
}

// Only replace a configuration after rechecking the exact bytes used to prepare the edit.
async function replace(path,previous,next){
  const tmp=join(dirname(path),'.galhub-'+randomUUID()+'.tmp');
  try{
    if(next!==null){
      await writeFile(tmp,next,{flag:'wx',mode:0o600});
      await chmod(tmp,previous.mode);
    }
    const current=await readConfig(path);
    check(hash(current.bytes)===hash(previous.bytes),'客户端刚修改了配置。请关闭客户端后重试。');
    if(next===null){if(current.bytes!==null)await unlink(path);}
    else await rename(tmp,path);
  }finally{await unlink(tmp).catch(absent);}
}

function decode(bytes){
  if(bytes===null)return '';
  try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}
  catch{throw Error('配置文件不是 UTF-8 编码，请使用手动配置。');}
}

function editText(parsers,client,original,key,entry,remove=false){
  const bom=original.startsWith('\uFEFF')?'\uFEFF':'';
  const source=original.slice(bom.length);
  const eol=source.includes('\r\n')?'\r\n':'\n';
  if(client==='codex'){
    const parse=text=>{
      try{return parsers.parseToml(text);}
      catch{throw Error('Codex TOML 配置无法安全合并，请检查文件语法或使用手动配置。');}
    };
    const table=parse(source).mcp_servers;
    check(table===undefined||object(table),'mcp_servers 需要是 TOML 表。');
    const existing=table?.[key];
    const block=['[mcp_servers.'+key+']','command = '+JSON.stringify(entry.command),'args = '+JSON.stringify(entry.args)].join(eol);
    if(existing!==undefined){
      check(object(existing)&&Object.keys(existing).length===2&&existing.command===entry.command&&isDeepStrictEqual(existing.args,entry.args),'同名服务配置已有改动，请在客户端核对该条目。');
      if(!remove)return original;
      const at=source.lastIndexOf(block);
      check(at>=0,'客户端重新排版了该服务配置，请使用备份手动核对。');
      const result=source.slice(0,at)+source.slice(at+block.length);
      check(parse(result).mcp_servers?.[key]===undefined,'无法单独移除此服务配置，请手动核对。');
      return bom+result;
    }
    if(remove)return original;
    const result=(source?source+eol+eol:'')+block+eol;
    check(parse(result).mcp_servers?.[key]?.command===entry.command,'现有 TOML 表无法追加服务，请使用手动配置。');
    return bom+result;
  }
  const text=source||'{}';
  const errors=[];
  const root=parsers.parseTree(text,errors,{allowTrailingComma:client==='gemini',disallowComments:client!=='gemini'});
  check(!errors.length&&root?.type==='object','客户端配置格式有误，请检查原文件后重试。');
  function property(parent,name){
    const matches=parent?.children?.filter(node=>node.children[0].value===name)||[];
    check(matches.length<=1,'配置中有重复字段，请先核对原文件。');
    return matches[0]?.children[1];
  }
  const servers=property(root,'mcpServers');
  check(!servers||servers.type==='object','mcpServers 需要是 JSON 对象。');
  const service=property(servers,key);
  if(service)check(isDeepStrictEqual({...parsers.getNodeValue(service)},entry),'同名服务配置已有改动，请在客户端核对该条目。');
  if((remove&&!service)||(!remove&&service))return original;
  // Insert before existing fields so comments, large numbers and unrelated formatting survive.
  if(!remove){
    const parent=servers||root,at=parent.offset+1;
    const member=servers?{[key]:entry}:{mcpServers:{[key]:entry}};
    const field=JSON.stringify(member,null,2).slice(1,-1).trimEnd().replaceAll('\n',eol);
    return bom+text.slice(0,at)+field+(parent.children.length?',':'')+eol+text.slice(at);
  }
  return bom+parsers.applyEdits(text,parsers.modify(text,['mcpServers',key],undefined,{}));
}

export function createClientFiles({root,store,parsers}){
  const journals=join(root,'config-history');
  async function history(projectId,owner){
    const names=await readdir(journals).catch(absent)||[];
    const rows=await Promise.all(names.filter(n=>n.endsWith('.json')).map(n=>store.readJson(join(journals,n))));
    return rows.filter(r=>r.projectId===projectId&&r.owner===owner&&!r.restored)
      .sort((a,b)=>b.at.localeCompare(a.at));
  }
  async function describe(projectId,owner){
    const rows=await history(projectId,owner);
    return Object.fromEntries(Object.entries(targets()).map(([client,path])=>{
      const r=rows.find(r=>r.client===client&&r.path===path);
      return [client,{path,backup:r?{id:r.id,name:r.name,at:r.at,file:r.backup,createdFile:r.before===null}:null}];
    }));
  }
  async function change({projectId,owner,client,grant,backupId}){
    const paths=targets();check(Object.hasOwn(paths,client),'客户端不支持自动配置。');
    const path=paths[client];
    return store.lock('mcp-client-config:'+path,async()=>{
      await mkdir(dirname(path),{recursive:true,mode:0o700});
      // Serializes independent GalHub workbenches that target the same client.
      const lock=path+'.galhub-lock';
      try{await writeFile(lock,String(process.pid),{flag:'wx',mode:0o600});}
      catch(e){if(e.code==='EEXIST')throw Error('配置正在写入。若工作台曾异常退出，请核对 '+lock+' 中的进程已退出后删除锁文件。');throw e;}
      try{
        const current=await readConfig(path);
        if(grant){
          const key='galhub-'+grant.id.slice(0,8),entry={command:grant.command,args:grant.args};
          const source=decode(current.bytes),result=editText(parsers,client,source,key,entry);
          if(result===source)return {message:'此连接已在客户端配置中。'};
          const next=Buffer.from(result);
          const id=randomUUID(),at=new Date().toISOString();
          const backupDir=join(dirname(path),'.galhub-mcp-backups');
          let backup=null;
          if(current.bytes!==null){
            await mkdir(backupDir,{recursive:true,mode:0o700});
            backup=join(backupDir,basename(path)+'.'+at.replaceAll(':','-')+'.'+id+'.bak');
            await writeFile(backup,current.bytes,{mode:0o600,flag:'wx'});
          }
          await mkdir(journals,{mode:0o700,recursive:true});
          const row={id,at,projectId,owner,client,path,backup,name:grant.name,key,entry,before:hash(current.bytes),after:hash(next)};
          await store.atomic(join(journals,id+'.json'),row);
          try{await replace(path,current,next);}
          catch(error){await unlink(join(journals,id+'.json')).catch(absent);throw error;}
          return {message:'已接入，重新加载客户端即可使用。'};
        }
        const row=(await history(projectId,owner)).find(r=>r.client===client&&r.path===path);
        check(row&&row.id===backupId,'备份记录已变更，请重新打开设置查看最新备份。');
        const original=row.backup?await readFile(row.backup):null;
        check(hash(original)===row.before,'备份校验失败，已保留当前配置。');
        const now=hash(current.bytes);
        let message='已恢复写入前的配置。';
        if(now===row.after)await replace(path,current,original);
        else if(now!==row.before&&current.bytes!==null){
          const source=decode(current.bytes),result=editText(parsers,client,source,row.key,row.entry,true);
          if(source!==result)await replace(path,current,Buffer.from(result));
          message='已移除该连接，保留了后续的其他配置改动。';
        }else if(now===null&&row.before!==null)message='配置文件已被移除，原文件备份仍保留。';
        await store.atomic(join(journals,row.id+'.json'),{...row,restored:true});
        return {message};
      }finally{await unlink(lock).catch(absent);}
    });
  }
  return {describe,change};
}
