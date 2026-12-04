import {cp,mkdir,writeFile,readFile,access} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createApp} from '../server/index.mjs';
import {fixedMediaHome,fixedRuntime} from '../server/fixed-media.mjs';

// New port + disposable copy: never restart the user's running editor for tests.
const port=Number(process.argv[2]),source=resolve(process.argv[3]||'.data-e2e');
const settingsOption=process.argv.indexOf('--settings-from'),settingsSource=settingsOption>=0?resolve(process.argv[settingsOption+1]||source):null;
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Usage: node scripts/preview-copy.mjs <new-port> [source-data-directory]');
await access(join(source,'projects'));
const dataDir=resolve('.tmp','preview-'+port+'-'+Date.now());
await mkdir(dataDir,{recursive:true});
for(const folder of ['projects','assets','workflows','jobs','plugins','fonts','fonts.json']){
  try{await cp(join(source,folder),join(dataDir,folder),{recursive:true,errorOnExist:true,force:false});}
  catch(error){if(error.code!=='ENOENT')throw error;}
}
const settings=settingsSource?JSON.parse(await readFile(join(settingsSource,'settings.json'),'utf8')):{provider:'demo',agent:{enabled:false},promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:1',concurrency:1,autoGenerate:false,assignments:{},references:{}}};
await writeFile(join(dataDir,'settings.json'),JSON.stringify(settings),{mode:0o600});
if(!process.env.GAL_STUDIO_MEDIA_HOME){
  const previous=fixedMediaHome(),home=join(dataDir,'fixed-media');
  let config={};
  try{config=JSON.parse((await readFile(join(previous,'local.json'),'utf8')).replace(/^\uFEFF/,''));}catch(error){if(error.code!=='ENOENT')throw error;}
  const interpreters={};
  for(const kind of ['voice','portrait','cg','background','sfx','bgm']){
    const runtime=fixedRuntime(kind,previous);
    if(runtime.installed)interpreters[kind]=runtime.python;
  }
  const shared=fixedRuntime(undefined,previous);
  if(shared.installed)config.python=shared.python;
  else if(config.python)config.python=resolve(previous,config.python);
  // Copy only configuration. Existing models become read-only library candidates.
  config.modelDirs=[...(config.modelDirs||[]),resolve(config.modelCache||join(previous,'models'))];
  config.modelCache=join(home,'models');
  config.interpreters={...Object.fromEntries(Object.entries(config.interpreters||{}).map(([kind,path])=>[kind,resolve(previous,path)])),...interpreters};
  if(config.sdCli)config.sdCli=resolve(previous,config.sdCli);
  else{
    const manifest=JSON.parse(await readFile(new URL('./fixed-media/qwen-image-2.1.json',import.meta.url),'utf8'));
    const installed=join(previous,manifest.runtime.release);
    try{await access(join(installed,'.ready'));await access(join(installed,'sd-cli.exe'));config.sdCli=join(installed,'sd-cli.exe');}catch{}
  }
  await mkdir(home,{recursive:true});
  await writeFile(join(home,'local.json'),JSON.stringify(config),{mode:0o600});
  process.env.GAL_STUDIO_MEDIA_HOME=home;
}
const app=await createApp({dataDir,seedExample:false});
app.server.on('error',error=>{console.error(error.message);app.queue.stop();process.exitCode=1;});
app.server.listen(port,'127.0.0.1',()=>console.log('Isolated preview: http://127.0.0.1:'+port+'\nCopy: '+dataDir+'\n'+(settingsSource?'Existing connection settings copied locally.':'Demo settings; remote generation is disabled.')));
