import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,dirname,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const version='4.6.6',url='https://registry.npmjs.org/webgal-engine/-/webgal-engine-4.6.6.tgz';
const integrity='+DLscXnc/NF2SW7/SzzIlQyRqecZJgJfQk4LqKdl4p3KK+iszxn/yqAlUwPnkuoAHY0laKkEkWmrrLL6nLGO4Q==';
const root=fileURLToPath(new URL('../.runtime/webgal-4.6.6/',import.meta.url));
const archive=process.argv[2]?await readFile(resolve(process.argv[2])):Buffer.from(await (await fetch(url,{signal:AbortSignal.timeout(180000)})).arrayBuffer());
if(createHash('sha512').update(archive).digest('base64')!==integrity)throw Error('官方运行时包校验失败；未安装');
const tar=gunzipSync(archive,{maxOutputLength:120*1024*1024});let count=0;
for(let offset=0;offset+512<=tar.length;){
  const header=tar.subarray(offset,offset+512);if(header.every(v=>!v))break;
  const name=header.toString('utf8',0,100).split('\0')[0],size=parseInt(header.toString('ascii',124,136).replace(/\0/g,'').trim(),8),type=header[156];
  if(!Number.isFinite(size))throw Error('无效 tar');
  const path=name.replace(/^package\//,'');
  if((path.startsWith('dist/')||path==='LICENSE'||path==='package.json')&&[0,48].includes(type)){
    if(path.split('/').some(p=>!p||p==='..')||/[\\:]/.test(path))throw Error('无效包路径');
    const target=join(root,path);await mkdir(dirname(target),{recursive:true});await writeFile(target,tar.subarray(offset+512,offset+512+size));count++;
  }
  offset+=512+Math.ceil(size/512)*512;
}
const fontLicense=fileURLToPath(new URL('../../WebGAL-reference/packages/webgal/src/assets/fonts/LICENSE-ResourceHanRounded',import.meta.url));
try{await copyFile(fontLicense,join(root,'LICENSE-ResourceHanRounded'));}catch{}
await writeFile(join(root,'installation.json'),JSON.stringify({version,url,integrity:'sha512-'+integrity,files:count,sourceReference:'https://github.com/OpenWebGAL/WebGAL/tree/15173bc21339a65da34b78463fca8a304e4d503a',note:'Official npm prebuilt package; no claim of byte equivalence to a locally rebuilt checkout.'},null,2));
console.log('WebGAL '+version+' installed; '+count+' verified package files.');
