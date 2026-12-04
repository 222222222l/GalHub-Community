import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {Script} from 'node:vm';
import {assert} from './util.mjs';

// Called only while indexing a trusted, application-shipped package.
// Studio and offline HTML run the same self-contained factory. Node only parses it.
export async function readGameplayPlayer(folder, manifest) {
  if(!manifest.capabilities.some(c=>c.gameplay?.runtime==='package/v1'))return {};
  const module=(await readFile(join(folder,'player.mjs'),'utf8')).replace(/\r\n/g,'\n');
  assert(Buffer.byteLength(module)<=256*1024 && /^export default function [A-Za-z][\w]*\(/.test(module) &&
    !/<\/script/i.test(module),'玩法运行包需要独立的默认导出函数');
  const source=module.slice('export default '.length).trim();
  new Script('('+source+'\n)',{filename:'player.mjs'});
  return {gameplayPlayer:source};
}

export function gameplayPlayerSources(definitions={},plugins){
  const sources={};
  for(const [id,d] of Object.entries(definitions))if(d.runtime==='package/v1'){
    const source=plugins?.gameplayPlayer(id.split('@')[0], d.version);
    assert(source,'玩法运行包不可用：'+id,409);
    sources[id]=source;
  }
  return sources;
}
