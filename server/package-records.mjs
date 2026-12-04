// Large .galgame archives keep each resource in its own JSON record, avoiding
// V8's single-string ceiling. Small v1 JSON archives remain unchanged.
import {createGzip} from 'node:zlib';import {Readable} from 'node:stream';import {constants} from 'node:buffer';
import {assert} from './util.mjs';
export const PACKAGE_LIMIT=512*1024*1024;
export const INFLATED_LIMIT=768*1024*1024;
const FORMAT='ai-galgame-studio';
export async function encodePackageRecords(envelope){
 const {resources,fonts,...meta}=envelope;let rawBytes=0;
 function* records(){
  const header={...meta,version:2,encoding:'jsonl',resourceCount:resources.length,fontCount:fonts.length};
  for(const record of [header,...resources.map(resource=>({resource})),...fonts.map(font=>({font}))]){
   const line=JSON.stringify(record)+'\n';rawBytes+=Buffer.byteLength(line);assert(rawBytes<=INFLATED_LIMIT,'工程包解压内容超过 768 MiB');yield line;
  }
 }
 const source=Readable.from(records()),gzip=createGzip({level:6});source.on('error',e=>gzip.destroy(e));source.pipe(gzip);
 const chunks=[];let bytes=0;
 try{for await(const chunk of gzip){bytes+=chunk.length;assert(bytes<=PACKAGE_LIMIT,'工程包超过 512 MiB');chunks.push(chunk);}return Buffer.concat(chunks);}finally{source.destroy();gzip.destroy();}
}
export function decodePackageEnvelope(raw){
 assert(raw.length<=INFLATED_LIMIT,'工程包解压内容过大');
 const end=raw.indexOf(10);let header;
 if(end>=0&&end<32*1024*1024){try{header=JSON.parse(raw.subarray(0,end).toString('utf8'));}catch{}}
 if(header?.format!==FORMAT||header.version!==2||header.encoding!=='jsonl'){
  assert(raw.length<=constants.MAX_STRING_LENGTH,'旧版单JSON工程包过大');return JSON.parse(raw.toString('utf8'));
 }
 assert(Number.isInteger(header.resourceCount)&&header.resourceCount>=0&&header.resourceCount<=20000&&Number.isInteger(header.fontCount)&&header.fontCount>=0&&header.fontCount<=1000,'分块工程包记录数量无效');
 assert(!('resources' in header)&&!('fonts' in header),'分块工程包头部包含资源正文');
 const result={...header,resources:[],fonts:[]};let offset=end+1;
 while(offset<raw.length){const next=raw.indexOf(10,offset);assert(next>offset&&next-offset<=constants.MAX_STRING_LENGTH,'分块工程包记录不完整或过大');const record=JSON.parse(raw.subarray(offset,next).toString('utf8'));assert(record&&Object.keys(record).length===1,'分块工程包记录无效');
  if(record.resource){result.resources.push(record.resource);assert(result.resources.length<=header.resourceCount,'工程资源记录超量');}
  else if(record.font){result.fonts.push(record.font);assert(result.fonts.length<=header.fontCount,'字体记录超量');}
  else throw Error('未知工程包记录');offset=next+1;
 }
 assert(result.resources.length===header.resourceCount&&result.fonts.length===header.fontCount,'分块工程包缺少记录');return result;
}
