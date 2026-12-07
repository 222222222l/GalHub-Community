import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,relative} from 'node:path';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject} from '../server/engine.mjs';

test('client setup backs up exact bytes, survives revoke, and preserves later client edits',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'galhub-config-'));
  const env={HOME:dir,USERPROFILE:dir,CODEX_HOME:join(dir,'codex'),CLAUDE_CONFIG_DIR:join(dir,'claude'),GEMINI_CLI_HOME:dir};
  for(const [k,v] of Object.entries(env)){
    const old=process.env[k];process.env[k]=v;
    t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old;});
  }
  const app=await createApp({dataDir:join(dir,'data'),seedExample:false});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.server.address().port+'/api';
  const {token}=await (await fetch(base+'/bootstrap?pi=skip')).json();
  const headers={'X-Studio-Token':token,'Content-Type':'application/json'};
  const http=(url,method='GET',body)=>fetch(base+url,{method,headers,body:body&&JSON.stringify(body)});
  async function ok(path,method,body){const res=await http(path,method,body),data=await res.json();assert.ok(res.ok,JSON.stringify(data));return data;}
  await ok('/plugins/project-mcp','PUT',{});
  const project=await createProject(app.store,{title:'Config acceptance',premise:'test',characters:[]});
  const route='/projects/'+project.id+'/mcp-grants',settings=route+'/config';
  const status=async()=>(await ok(settings)).clients;
  const grant=()=>ok(route,'POST',{name:'config test',mode:'read',days:1});
  const g=await grant(),key='galhub-'+g.id.slice(0,8);
  const install=(client,id=g.id)=>ok(settings,'POST',{action:'install',client,grantId:id});
  const restore=async client=>{const {backup}= (await status())[client];return ok(settings,'POST',{action:'restore',client,backupId:backup.id});};
  const files=await status();
  for(const v of Object.values(files))assert.ok(!relative(dir,resolve(v.path)).startsWith('..'));
  const originals={codex:'# 保留注释\r\nmodel = "demo"\r\n[mcp_servers.other]\r\ncommand = "other"\r\n',
    claude:'\uFEFF{"mcpServers":{"other":{"command":"test"}},"counter":9007199254740993}\r\n',
    agy:null,gemini:'{\n// 项目模型\n"model": {"name":"test"},\n}\n'};
  for(const [client,original] of Object.entries(originals)){
    const {path}=files[client];
    if(original!==null){await mkdir(dirname(path),{recursive:true});await writeFile(path,original);}
    await install(client);
    const first=(await status())[client].backup;
    if(original!==null)assert.equal(await readFile(first.file,'utf8'),original);
    else assert.equal(first.createdFile,true);
    const contents=await readFile(path,'utf8');assert.ok(contents.includes(key));
    if(client==='claude')assert.ok(contents.includes('9007199254740993'));
    if(client==='gemini')assert.ok(contents.includes('// 项目模型'));
    await install(client);assert.equal((await status())[client].backup.id,first.id);
    await restore(client);assert.equal((await status())[client].backup,null);
    if(original===null)await assert.rejects(readFile(path),{code:'ENOENT'});else assert.equal(await readFile(path,'utf8'),original);
  }
  const h=await grant();
  await Promise.all([install('codex'),install('codex',h.id)]);
  const config=files.codex.path;
  let current=await readFile(config,'utf8');assert.match(current,new RegExp(key));assert.ok(current.includes(h.id.slice(0,8)));
  await restore('codex');
  await writeFile(config,(await readFile(config,'utf8'))+'\n[user]\nextra = true\n');
  await restore('codex');current=await readFile(config,'utf8');
  assert.match(current,/extra = true/);assert.ok(!current.includes('[mcp_servers.galhub-'));
  await install('claude');await ok(route+'/'+g.id,'DELETE');
  let edited=(await readFile(files.claude.path,'utf8')).replace('"counter":','"later":true,"counter":');
  await writeFile(files.claude.path,edited);await restore('claude');
  const restored=await readFile(files.claude.path,'utf8');
  assert.ok(!restored.includes(key)&&restored.includes('"later":true')&&restored.includes('9007199254740993'));
  const bad='[mcp_servers';await writeFile(config,bad);
  assert.equal((await http(settings,'POST',{client:'codex',action:'install',grantId:h.id})).ok,false);
  assert.equal(await readFile(config,'utf8'),bad);
  assert.equal((await status()).codex.backup,null);
});
