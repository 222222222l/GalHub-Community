import {readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {workspaceOptions} from '../server/workspace.mjs';

// User-invoked CLI for the same authenticated, scoped tools used by pi.
const args=process.argv.slice(2),get=key=>{const i=args.indexOf('--'+key);return i>=0?args[i+1]:undefined;};
try{
  if(['list','call'].includes(args[0])){
    const opts=await workspaceOptions(join(dirname(fileURLToPath(import.meta.url)),'..'));
    const base=new URL(get('url')||'http://127.0.0.1:'+opts.port);if(!['http:','https:'].includes(base.protocol)||base.username||base.password)throw Error('服务地址无效');
    if(base.protocol==='http:'&&!['127.0.0.1','localhost','[::1]'].includes(base.hostname))throw Error('远端连接必须使用 HTTPS');
    const token=(await readFile(get('token-file')||join(opts.authDir,'initial-admin-token.txt'),'utf8')).trim();
    const login=await fetch(new URL('/api/auth/login',base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),redirect:'error'});if(!login.ok)throw Error('登录失败，请检查服务地址和 Token 文件');
    const cookie=login.headers.get('set-cookie').split(';')[0];
    const me=await(await fetch(new URL('/api/auth/me',base),{headers:{Cookie:cookie},redirect:'error'})).json();
    async function api(path,body){const r=await fetch(new URL('/api/studio-agent/'+path,base),{method:body?'POST':'GET',headers:{Cookie:cookie,'X-Studio-Token':me.token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error'});const d=await r.json();if(!r.ok)throw Error(d.error||'请求失败');return d;}
    try{
      if(args[0]==='list')console.log(JSON.stringify((await api('info')).tools,null,2));
      else {
        const chat=get('chat')|| (await api('chats',{projectId:get('project'),scope:get('scope')||'project'})).id;
        const input=JSON.parse(await readFile(get('input'),'utf8'));
        let state=await api('chats/'+chat+'/tool',{name:get('tool'),args:input,requestId:get('request-id')||crypto.randomUUID()});
        while(state.status==='running'){await new Promise(r=>setTimeout(r,300));state=await api('chats/'+chat);}
        const turn=state.turns.at(-1);console.log(JSON.stringify({chatId:chat,status:turn.status,tools:turn.tools,error:turn.error},null,2));if(turn.status!=='done')process.exitCode=1;
      }
    }finally{await fetch(new URL('/api/auth/logout',base),{method:'POST',headers:{Cookie:cookie,'X-Studio-Token':me.token,'Content-Type':'application/json'},body:'{}',redirect:'error'});}
  }else console.log('node scripts/game-tools.mjs list\nnode scripts/game-tools.mjs call --project <ID> --tool game_inspect --input <JSON文件> [--scope all] [--chat <ID>] [--request-id <ID>] [--url <工作室地址>] [--token-file <Token文件>]');
}catch(error){console.error(error.message);process.exitCode=1;}
