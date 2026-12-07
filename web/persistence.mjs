import {uiText} from './ui-text.mjs';
// Only editor state and drafts belong here. Credentials stay on the server.
export function createRecovery(storage, namespace, onError = () => {}) {
  const prefix = 'gal-studio:' + namespace + ':';
  let warned = false;
  function failed() { if (!warned) { warned = true; onError(); } }
  return {
    read(key) { try { return JSON.parse(storage.getItem(prefix + key) || 'null'); } catch { return null; } },
    write(key, value) { try { storage.setItem(prefix + key, JSON.stringify(value)); return true; } catch { failed(); return false; } },
    remove(key) { try { storage.removeItem(prefix + key); return true; } catch { failed(); return false; } }
  };
}

export function restorePosition(project, saved = {}) {
  const session = project.sessions.find(s => s.id === saved?.sessionId) || project.sessions[0];
  const frames = session.frames || [];
  const located = frames.findIndex(f => f.id === saved?.turnId);
  const index = located >= 0 ? located : Math.max(0, frames.length - 1);
  const line = located >= 0 && Number.isInteger(saved?.line) ? Math.max(0, Math.min(saved.line, (frames[index]?.scene.lines.length || 1) - 1)) : 0;
  return { sessionId: session.id, index, line,
    mode: ['create', 'live', 'replay'].includes(saved?.mode) ? saved.mode : 'create',
    pane: ['story', 'script', 'assets', 'stage', 'ui', 'live2d', 'data', 'workflows'].includes(saved?.pane) ? saved.pane : 'story' };
}

// Sequential writes keep project revisions current. Failed/unsubmitted drafts remain intact.
export function createSaveCoordinator({projectId}){
 const entries=new Map();let running=null;
 const tasks=()=>[...entries.values()].filter(t=>t.projectId===projectId()&&t.dirty());
 function track(task){entries.set(task.key,task);}
 function peek(key){const t=entries.get(key);return t?.dirty()?structuredClone(t.read()):undefined;}
 function forget(key){entries.delete(key);}
 async function run(steps=[]){
  if(running)return running;
  const pid=projectId();
  running=(async()=>{let completed=0;for(const step of [...steps,...tasks()]){if(projectId()!==pid)throw Error(uiText('作品已切换，停止保存；其余草稿仍保留'));if(step.dirty&&!step.dirty())continue;try{await step.save();completed++;}catch(error){throw Error(uiText('保存中止：')+step.label+' · '+error.message+uiText('。已保存 ')+completed+uiText(' 项，其余改动仍保留。'));}}return completed;})();
  try{return await running;}finally{running=null;}
 }
 return {track,peek,forget,pending:tasks,run,busy:()=>!!running};
}
