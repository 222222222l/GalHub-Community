import {readFile} from 'node:fs/promises';

export async function fogRadio(root=new URL('../examples/fog-radio/',import.meta.url)){
  let html=await readFile(new URL('index.html',root),'utf8');
  for(const name of ['station.jpg','rin.jpg','dawn.png']){
    const bytes=await readFile(new URL(name,root));
    html=html.replace("'"+name+"'","'data:image/"+(name.endsWith('.png')?'png':'jpeg')+";base64,"+bytes.toString('base64')+"'");
  }
  return Buffer.from(html);
}
