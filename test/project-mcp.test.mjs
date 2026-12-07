import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject} from '../server/engine.mjs';
import {clientConfig} from '../extensions/project-mcp/settings.mjs';

async function connect(grant,t){
  const child=spawn(grant.command,grant.args,{windowsHide:true,stdio:['pipe','pipe','inherit']});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const closed=new Promise(resolve=>child.once('close',resolve));
  t.after(async()=>{child.stdin.end();await closed;});
  let seq=0;
  const send=message=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...message})+'\n');
  async function rpc(method,params={}){
    const id=++seq;send({method,id,params});
    const line=await lines.next();assert.equal(line.done,false);
    const response=JSON.parse(line.value);assert.equal(response.id,id);return response;
  }
  const init=await rpc('initialize',{protocolVersion:'2025-06-18',clientInfo:{name:'test',version:'1'},capabilities:{}});
  assert.equal(init.result?.protocolVersion,'2025-06-18',JSON.stringify(init));
  send({method:'notifications/initialized'});
  return {rpc,call:async(name,args)=>(await rpc('tools/call',{name,arguments:args})).result};
}

test('installed project MCP bridge scopes clients, persists edits and revokes live grants', {timeout:30000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'galhub-mcp-'));
  const app=await createApp({dataDir:dir,seedExample:false});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.server.address().port;
  const {token}=await (await fetch(base+'/api/bootstrap?pi=skip')).json();
  const headers={'X-Studio-Token':token,'Content-Type':'application/json'};
  async function http(path,method='GET',body){
    return fetch(base+'/api'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  }
  const p=await createProject(app.store,{title:'MCP acceptance',premise:'test',characters:[]});
  const route='/projects/'+p.id+'/mcp-grants';
  assert.equal((await http(route)).status,409);
  assert.equal((await globalThis.fetch(base+'/api'+route)).status,401);
  assert.equal((await http('/plugins/project-mcp','PUT',{})).status,200);
  assert.equal((await http('/studio-agent/info')).status,409);
  assert.equal((await fetch(base+'/plugin-assets/project-mcp/settings.mjs')).status,200);
  async function issue(mode){
    const res=await http(route,'POST',{name:mode,mode,days:1});
    const grant=await res.json();assert.equal(res.status,201,JSON.stringify(grant));
    assert.doesNotMatch(JSON.stringify(grant),/gmcp_/);
    const config=clientConfig(grant,'claude');
    assert.deepEqual(Object.values(JSON.parse(config).mcpServers)[0],{command:grant.command,args:grant.args});
    assert.match(clientConfig(grant,'codex'),/^\[mcp_servers\.galhub-/);
    return grant;
  }
  const reader=await issue('read'),writer=await issue('edit');
  const r=await connect(reader,t),w=await connect(writer,t);
  assert.deepEqual((await r.rpc('tools/list')).result.tools.map(t=>t.name),['game_inspect']);
  const tools=(await w.rpc('tools/list')).result.tools;
  assert.equal(tools.length,6);
  assert.ok(tools.every(t=>!Object.hasOwn(t.inputSchema.properties,'projectId')));
  const assetGrant=await issue('assets'),assetClient=await connect(assetGrant,t);
  assert.deepEqual((await assetClient.rpc('tools/list')).result.tools.map(t=>t.name).sort(),['game_asset_state','game_inspect']);
  const states=await r.call('game_inspect',{section:'asset_states'});
  assert.deepEqual(JSON.parse(states.content[0].text).items,[]);
  assert.equal((await r.call('game_asset_state',{action:'publish',nodeId:'x',revision:0})).isError,true);
  const summary=JSON.parse((await r.call('game_inspect',{section:'summary'})).content[0].text);
  assert.equal(summary.projectId,p.id);
  assert.equal((await r.call('game_inspect',{section:'summary',projectId:'other'})).isError,true);
  assert.equal((await w.call('game_inspect',{section:'workflows'})).isError,true);
  const append={mode:'append',sessionId:p.sessions[0].id,revision:summary.revision,title:'Through MCP',lines:[{speaker:'narrator',text:'one'}]};
  assert.equal((await r.call('game_scene_write',append)).isError,true);
  const saved=await w.call('game_scene_write',append);
  assert.ok(!saved.isError,JSON.stringify(saved));assert.ok(JSON.parse(saved.content[0].text).revision>summary.revision);
  assert.equal((await w.call('game_scene_write',append)).isError,true);
  const scenes=await r.call('game_inspect',{section:'scenes',sessionId:p.sessions[0].id});
  assert.match(scenes.content[0].text,/Through MCP/);
  assert.equal((await http(route)).status,200);
  const file=JSON.parse(await readFile(reader.args[1],'utf8'));
  assert.equal((await globalThis.fetch(base+'/api/project-mcp/rpc',{method:'POST',headers:{Authorization:'Bearer '+file.token,Origin:base},body:'{}'})).status,403);
  assert.equal((await http(route+'/'+reader.id,'DELETE')).status,200);
  assert.ok((await r.rpc('tools/list')).error);
  assert.ok((await w.rpc('tools/list')).result);
  assert.equal((await http('/plugins/project-mcp/enabled','PUT',{enabled:false})).status,200);
  assert.ok((await w.rpc('tools/list')).error);
  assert.equal((await http('/plugins/project-mcp/enabled','PUT',{enabled:true})).status,200);
  assert.ok((await w.rpc('tools/list')).result);
  const recordPath=writer.args[1].replace(/\.json$/,'.grant');
  const expired=JSON.parse(await readFile(recordPath,'utf8'));
  expired.expiresAt=new Date(0).toISOString();await writeFile(recordPath,JSON.stringify(expired));
  assert.ok((await w.rpc('tools/list')).error);
});
