import {readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {AppError} from './util.mjs';

const nativeCrop = profile => profile?.stageCrop?.processor === 'native-rgba-crop-v1' || profile?.stageCrop?.pixelExact === true;

// Installation belongs to the workspace. Only successful admissions add a project dependency.
// Bookkeeping shares the project write lock without invalidating an editor's content revision.
export async function recordPluginUse(store, projectId, pluginId) {
  await store.lock('project:'+projectId, async () => {
    const p = await store.get('projects',projectId);
    if (p.usedPlugins?.includes(pluginId)) return;
    p.usedPlugins = [...(p.usedPlugins || []),pluginId].sort();
    await store.put('projects',p);
  });
}

export async function assertPluginUnused(store, manifest, pending) {
  const id = manifest.id, owners = new Set(pending);
  const projects = await store.list('projects');
  const protocols = new Set(manifest.capabilities.filter(c=>c.id.startsWith('media.')).map(c=>c.id.slice(6)));
  const profiles = protocols.size ? (await store.readJson(join(store.root,'settings.json'),{})).media?.profiles || [] : [];
  const workflows = new Set(profiles.filter(p=>protocols.has(p.protocol)).map(p=>'api-'+p.id));
  for (const p of projects) {
    const characters = p.characters || [];
    if (p.usedPlugins?.includes(id) ||
        id==='live2d-studio' && (p.live2dModels?.length || p.live2dEvents?.length) ||
        id==='native-portrait-crop' && (characters.some(c=>nativeCrop(c.mediaProfile) || c.portrait?.source==='native-crop') ||
          p.characterEvents?.some(e=>e.type==='character.media.configured' && (nativeCrop(e.data?.profile) || nativeCrop(e.data?.previous)))) ||
        characters.some(c=>workflows.has(c.mediaProfile?.voice?.workflowId))) owners.add(p.id);
  }
  for (const j of await store.list('jobs')) {
    if (j.plugin?.id===id || !j.plugin && j.backend==='api' && protocols.has(j.apiProfile?.protocol) ||
        id==='native-portrait-crop' && j.target==='portrait-crop' ||
        id==='live2d-studio' && j.target==='live2d' ||
        id==='prompt-enhancer' && (j.enhancePrompt===true || j.promptEnhancement)) owners.add(j.projectId);
  }
  if (id==='studio-assistant') {
    const dir=join(store.root,'studio-agent','chats');
    const files=await readdir(dir).catch(error=>{if(error.code==='ENOENT')return [];throw error;});
    for (const file of files.filter(name=>name.endsWith('.json'))) {
      const chat=await store.readJson(join(dir,file));
      if (chat.turns?.length) owners.add(chat.projectId);
      for (const turn of chat.turns || []) for (const tool of turn.tools || []) {
        if (tool.status==='done') owners.add(tool.result?.projectId || tool.args?.projectId);
      }
    }
  }
  const blocking = projects.filter(p=>owners.has(p.id)).map(p=>({id:p.id,title:p.title,archived:!!p.archivedAt}));
  if (blocking.length) {
    const error=new AppError('插件占用：'+manifest.name+' 已被项目使用，无法卸载。',409);
    error.pluginConflict={pluginId:id,projects:blocking};
    throw error;
  }
}
