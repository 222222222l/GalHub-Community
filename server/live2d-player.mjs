import {readFile} from 'node:fs/promises';

// Self-contained playback document: no CDN, worker imports, models or devices
// are fetched at playback time. PSD bytes are supplied by the parent player.
export async function live2DPlayerDocument(){
  const root=new URL('../web/vendor/anime25/',import.meta.url);
  let html=await readFile(new URL('index.html',root),'utf8');
  html=html.replace('<html lang="zh-CN">','<html lang="zh-CN" data-player="1" data-offline="1">');
  for(const match of [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)]){
    html=html.replace(match[0],'<style>'+await readFile(new URL(match[1],root),'utf8')+'</style>');
  }
  for(const match of [...html.matchAll(/<script src="([^"]+)"><\/script>/g)]){
    const source=await readFile(new URL(match[1],root),'utf8');
    html=html.replace(match[0],'<script>'+source.replace(/<\/script/gi,'<\\/script')+'</script>');
  }
  const notices=await Promise.all(['LICENSE','AG-PSD-LICENSE.txt'].map(f=>readFile(new URL(f,root),'utf8')));
  return html.replace('</body>','<pre hidden aria-label="Third-party licenses">'+notices.join('\n').replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</pre></body>');
}
