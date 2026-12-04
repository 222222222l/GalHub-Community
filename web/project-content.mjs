// Derive the editing/publication target from content, never from the open panel.
// Call with the projected project view (sessions[].frames), not event storage.
export function projectContent(project, preferred) {
  const nativeScenes=(project?.sessions||[]).filter(s=>!s.archivedAt).reduce((n,s)=>n+(s.frames?.length||0),0);
  const sourceScenes=(project?.webgal?.files||[]).filter(f=>/^game\/scene\/.+\.txt$/.test(f.path)).length;
  const hasSource=!!project?.webgal?.files?.length,hasNative=nativeScenes>0;
  const kind=hasNative&&hasSource?'mixed':hasSource?'source':hasNative?'native':'empty';
  const target=kind==='mixed'&&['native','source'].includes(preferred)?preferred:hasSource&&!hasNative?'source':'native';
  return {kind,target,nativeScenes,sourceScenes,canEditStage:target==='native',playableFormat:target==='source'?'web-zip':'html'};
}
