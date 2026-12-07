import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

export async function reviewTranslations(item, override) {
  if(override)return JSON.parse(await readFile(override,'utf8'));
  const examples=JSON.parse(await readFile(new URL('../examples/community-listing-translations.json',import.meta.url),'utf8'));
  const sample=examples.games[item.id];
  if(sample && sample.edition===item.version)return sample.translations;
  const official=Object.hasOwn(examples.plugins,item.pluginId) && examples.plugins[item.pluginId];
  if(item.official && official && official.sourceTitle===item.title && official.sourceDescription===item.description)return official.translations;
  const configFile=process.env.GALHUB_TRANSLATION_CONFIG ||
    (process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA,'GalHubCommunityPilot','translation.json'));
  if(!configFile)throw Error('未配置本机翻译器');
  const config=JSON.parse(await readFile(configFile,'utf8'));
  const fields={title:item.title,description:item.description||'',tags:item.tags||[]};
  return new Promise((resolve,reject)=>{
    const run=execFile(config.python,['-X','utf8',fileURLToPath(new URL('./community-translate.py',import.meta.url))],
      {windowsHide:true,timeout:120000,maxBuffer:256*1024,env:{...process.env,PYTHONUTF8:'1',GALHUB_TRANSLATION_HOME:config.home}},
      (error,out)=>{if(error)return reject(error);try{resolve(JSON.parse(out));}catch(parseError){reject(parseError);}});
    run.stdin.on('error',()=>{});run.stdin.end(JSON.stringify(fields));
  });
}
