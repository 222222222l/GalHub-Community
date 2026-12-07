import {readFile,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function fogRadio(root=new URL('../examples/fog-radio/',import.meta.url)){
  let html=await readFile(new URL('index.html',root),'utf8');
  for(const name of ['station.jpg','rin.jpg','dawn.png']){
    const bytes=await readFile(new URL(name,root));
    html=html.replace("'"+name+"'","'data:image/"+(name.endsWith('.png')?'png':'jpeg')+";base64,"+bytes.toString('base64')+"'");
  }
  return Buffer.from(html);
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [directory,destination]=process.argv.slice(2);
  if(!directory||!destination)throw Error('用法：node fog-radio.mjs <修改后的示例目录> <新的 HTML 文件>');
  const file=resolve(destination);
  const bytes=await fogRadio(pathToFileURL(resolve(directory)+sep));
  await writeFile(file,bytes,{flag:'wx'});
  console.log('已导出',file,bytes.length,'bytes');
}
