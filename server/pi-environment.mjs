import {readFile,access} from 'node:fs/promises';
import {join} from 'node:path';
// Network behavior selected for the service must also reach SDK/CLI children.
export const piNodeArguments=()=>process.execArgv.filter(arg=>arg==='--use-env-proxy'||arg==='--no-use-env-proxy');
// Resolve the standard Windows gcloud ADC location without copying credentials.
// Explicit process configuration always wins. Values never enter public metadata.
export async function piEnvironment(base=process.env){
  const env={...base};
  if(base.APPDATA){
    const root=join(base.APPDATA,'gcloud');
    if(!env.GOOGLE_APPLICATION_CREDENTIALS){const path=join(root,'application_default_credentials.json');try{await access(path);env.GOOGLE_APPLICATION_CREDENTIALS=path;}catch{}}
    if(!env.GOOGLE_CLOUD_PROJECT&&!env.GCLOUD_PROJECT){
      try{const active=(await readFile(join(root,'active_config'),'utf8')).trim();if(/^[a-zA-Z0-9_-]+$/.test(active)){const source=await readFile(join(root,'configurations','config_'+active),'utf8');let section='';for(const line of source.split(/\r?\n/)){const match=line.match(/^\[([^\]]+)\]/);if(match)section=match[1];else if(section==='core'&&/^project\s*=/.test(line))env.GOOGLE_CLOUD_PROJECT=line.slice(line.indexOf('=')+1).trim();else if(section==='ai'&&/^region\s*=/.test(line)&&!env.GOOGLE_CLOUD_LOCATION)env.GOOGLE_CLOUD_LOCATION=line.slice(line.indexOf('=')+1).trim();}}}catch{}
    }
  }
  if(!env.GOOGLE_CLOUD_LOCATION&&!env.CLOUD_ML_REGION)env.GOOGLE_CLOUD_LOCATION='global';
  return env;
}
