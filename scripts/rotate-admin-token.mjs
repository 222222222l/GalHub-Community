import {createServer} from 'node:net';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {workspaceOptions} from '../server/workspace.mjs';
import {Store} from '../server/store.mjs';
import {createAuth} from '../server/auth.mjs';

// Explicit local-owner recovery only. Never rotate automatically at startup.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const {dataDir,authDir,port}=await workspaceOptions(root);
const guard=createServer();
try{
  await new Promise((resolve,reject)=>{guard.once('error',reject);guard.listen(port,'127.0.0.1',resolve);});
  const auth=await createAuth(new Store(authDir),{legacyRoot:dataDir});
  const result=await auth.rotateAdmin();
  console.log('管理员 Token 已手动轮换。新 Token 保存在：'+result.adminTokenFile+'\n旧本机管理员 Token 已撤销；其他使用者 Token 保留。请重新启动服务。');
}catch(error){console.error(error.code==='EADDRINUSE'?'请先停止工作室服务，再运行管理员 Token 轮换命令。':error.message);process.exitCode=1;}
finally{if(guard.listening)await new Promise(r=>guard.close(r));}
