import {capturePanelFolds} from './panel-folds.mjs';
const panels=new WeakMap();
function detailKey(node,root){
  const path=[];
  for(let current=node;current&&current!==root;current=current.parentElement){
    if(current.tagName!=='DETAILS')continue;
    const summary=[...current.children].find(c=>c.tagName==='SUMMARY');
    path.unshift(current.id||current.dataset.fold||current.dataset.assetGroup||summary?.textContent.trim().replace(/\s*[·（(]\s*\d+.*$/,'')||'');
  }
  return JSON.stringify(path);
}
// Snapshot the live DOM before replacing it: toggle events can still be queued
// when an input change synchronously redraws its containing panel.
export function replacePanelHTML(root,html,scope){
  capturePanelFolds(root);
  let state=panels.get(root);if(!state){state={scopes:new Map(),scope};panels.set(root,state);}
  if(state.scope!==undefined){
    const saved=state.scopes.get(state.scope)||new Map();
    for(const node of root.querySelectorAll('details'))saved.set(detailKey(node,root),node.open);
    state.scopes.set(state.scope,saved);
  }
  const scroll=root.scrollTop;root.innerHTML=html;state.scope=scope;
  const saved=state.scopes.get(scope);
  if(saved)for(const node of root.querySelectorAll('details')){const open=saved.get(detailKey(node,root));if(open!==undefined)node.open=open;}
  root.scrollTop=scroll;
}
