import {parentPort,workerData} from 'node:worker_threads';
import {writeFile} from 'node:fs/promises';
import {Store} from './store.mjs';
import {exportHtml} from './export.mjs';
import {hash,redact} from './util.mjs';
const controller=new AbortController();parentPort.on('message',m=>{if(m.cancel)controller.abort();});
try{
  let report;
  const html=await exportHtml(new Store(workerData.dataDir),workerData.project,workerData.sessionId,{gameplayPlayers:workerData.gameplayPlayers,gameplayDefinitions:workerData.gameplayDefinitions,episode:workerData.episode,frozenFonts:workerData.frozenFonts,signal:controller.signal,verifyAssets:true,options:workerData.options,onProgress:p=>parentPort.postMessage(p),onReport:r=>{report=r;}});
  const bytes=Buffer.from(html);await writeFile(workerData.output,bytes,{flag:'wx',mode:0o600});
  parentPort.postMessage({phase:'complete',bytes:bytes.length,sha256:hash(bytes),report});
}catch(error){parentPort.postMessage({phase:'failed',error:error.code==='ENOENT'?'导出所需素材文件不存在，请在素材库检查绑定':redact(error.message)});}finally{parentPort.close();}
