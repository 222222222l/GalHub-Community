import {readFile,writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';

const base='http://127.0.0.1:8188';
const prompt=JSON.parse(await readFile(new URL('../examples/fog-radio/dawn.api.json',import.meta.url)));
const response=await fetch(base+'/prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt}),signal:AbortSignal.timeout(15000)});
if(!response.ok)throw Error('工作流未受理，请检查 ComfyUI 模型清单：'+await response.text());
const {prompt_id:id}=await response.json();
console.log('已加入本机队列',id);
const deadline=Date.now()+20*60*1000;
while(Date.now()<deadline){
  await delay(1000);
  const response=await fetch(base+'/history/'+id,{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('无法读取 ComfyUI 任务历史');
  const job=(await response.json())[id];
  if(!job)continue;
  const file=job.outputs?.['7']?.images?.[0];
  if(job.status?.status_str!=='success'||!file)throw Error('任务未成功生成图片，请在 ComfyUI 中查看任务 '+id);
  const query=new URLSearchParams({filename:file.filename,subfolder:file.subfolder,type:file.type});
  const image=await fetch(base+'/view?'+query,{signal:AbortSignal.timeout(30000)});
  if(!image.ok)throw Error('生成成功，读取图片失败。任务 '+id);
  const bytes=Buffer.from(await image.arrayBuffer()),path=resolve(process.argv[2]||('dawn-'+id+'.png'));
  await writeFile(path,bytes,{flag:'wx'});
  console.log(path,'SHA-256',createHash('sha256').update(bytes).digest('hex'));process.exit(0);
}
throw Error('仍未取得结果，可在 ComfyUI 历史中查看 '+id);
