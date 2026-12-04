import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';

// Browser seeking needs byte ranges, especially before a long video is loaded.
export async function streamAsset(req,res,filename,mime){
  const {size}=await stat(filename),headers={'Content-Type':mime,'Accept-Ranges':'bytes','Cache-Control':'private, no-store'};
  let start=0,end=size-1,status=200;
  if(req.headers.range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    let valid=!!match&&(match[1]!==''||match[2]!=='');
    if(valid){
      if(!match[1]){const suffix=Number(match[2]);valid=Number.isSafeInteger(suffix)&&suffix>0;start=Math.max(0,size-suffix);}
      else{start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),size-1):end;}
      valid&&=Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<size&&end>=start;
    }
    if(!valid){res.writeHead(416,{...headers,'Content-Range':'bytes */'+size,'Content-Length':0});return res.end();}
    status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  }
  headers['Content-Length']=Math.max(0,end-start+1);res.writeHead(status,headers);
  if(!size)return res.end();
  const stream=createReadStream(filename,{start,end});stream.on('error',()=>res.destroy());res.once('close',()=>stream.destroy());stream.pipe(res);
}
