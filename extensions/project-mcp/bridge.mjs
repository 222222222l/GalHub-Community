import {request} from 'node:http';
import {readFile} from 'node:fs/promises';

const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const serverInfo={name:'galhub-project',version:'1.0.0'};
const pending=new Map();
const limit=256*1024;
let state='new';
const credential=await readFile(process.argv[2],'utf8').then(JSON.parse).catch(()=>null);
if(!credential||!Number.isInteger(credential.port)||credential.port<1||credential.port>65535||!/^gmcp_[a-f0-9-]{36}_[a-f0-9]{64}$/.test(credential.token)){
  console.error('GalHub 工程连接文件不可用，请从工作台重新配置连接。');process.exit(1);
}
function send(body){process.stdout.write(JSON.stringify({jsonrpc:'2.0',...body})+'\n');}
function error(id,code,message){send({id,error:{code,message}});}
async function host(method,params,signal){
  const response=await new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:credential.port,path:'/api/project-mcp/rpc',method:'POST',agent:false,signal,
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+credential.token}},resolve);
    req.on('error',reject);req.end(JSON.stringify({method,params}));
  });
  const chunks=[];
  for await(const chunk of response)chunks.push(chunk);
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(response.statusCode!==200)throw new Error(data.error||'工作台拒绝了请求');
  return data;
}
async function handle(line){
  let msg;
  try{msg=JSON.parse(line);}catch{return error(null,-32700,'Parse error');}
  if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(null,-32600,'Invalid request');
  const {id,method,params={}}=msg;
  if(id===undefined){
    if(method==='notifications/initialized'&&state==='negotiated')state='ready';
    if(method==='notifications/cancelled')pending.get(params?.requestId)?.abort();
    return;
  }
  if(typeof id!=='string'&&!Number.isSafeInteger(id))return error(null,-32600,'Invalid request id');
  if(pending.has(id)||pending.size>=16)return error(id,-32600,'Duplicate id or too many pending requests');
  if(method==='ping')return send({id,result:{}});
  if(!params||typeof params!=='object'||Array.isArray(params))return error(id,-32602,'Invalid parameters');
  const ctl=new AbortController();pending.set(id,ctl);
  try{
    let result;
    if(method==='initialize'){
      if(state!=='new'||typeof params.protocolVersion!=='string')return error(id,-32602,'Invalid initialize');
      state='initializing';
      await host('tools/list',{},ctl.signal);
      result={protocolVersion:versions.includes(params.protocolVersion)?params.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo,
        instructions:'仅操作本连接的工程。先调用 game_inspect 的 summary 读取 revision；写冲突后重新读取，外部调用中断后先核对结果。'};
      state='negotiated';
    }else{
      if(state!=='ready')return error(id,-32002,'Server not initialized');
      if(!['tools/list','tools/call'].includes(method))return error(id,-32601,'Method not found');
      if(method==='tools/call'&&typeof params.name!=='string')return error(id,-32602,'Missing tool name');
      result=await host(method,params,ctl.signal);
    }
    if(!ctl.signal.aborted)send({id,result});
  }catch(e){
    if(method==='initialize')state='new';
    if(ctl.signal.aborted)return;
    if(method==='tools/call')send({id,result:{isError:true,content:[{type:'text',text:e.message}]}});
    else error(id,-32001,e.message);
  }finally{pending.delete(id);}
}
let remainder='';
process.stdin.setEncoding('utf8');
for await(const chunk of process.stdin){
  const lines=(remainder+chunk).split('\n');remainder=lines.pop();
  if(Buffer.byteLength(remainder)>limit){console.error('MCP message too large');break;}
  for(const line of lines)if(line.trim()){
    if(Buffer.byteLength(line)>limit)error(null,-32600,'Message too large');
    else void handle(line);
  }
}
for(const ctl of pending.values())ctl.abort();
