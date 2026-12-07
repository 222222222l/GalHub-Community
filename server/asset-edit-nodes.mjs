import {assert, safeId, id} from './util.mjs';

export const maxEditNodes = 200;
export function canvasCoordinate(value) {
  assert(Number.isFinite(value) && Math.abs(value) <= 100000, '画布坐标无效');
  return Math.round(value);
}

// Called inside the same project transaction that registers the new library asset.
export function bindAssetEditResult(project, {nodeId, pluginId, sourceAssetId, resultAssetId,version,parameters}) {
  if (nodeId === undefined) return;
  let node = project.assetEditNodes?.find(n => n.id === nodeId);
  assert(node && node.pluginId === pluginId && node.sourceAssetId === sourceAssetId, '素材修改节点已变更，请重新打开', 409);
  if(node.resultAssetId && node.resultAssetId!==resultAssetId){
    assert(project.assetEditNodes.length<maxEditNodes,'素材节点数量达到上限');
    node={...node,id:id(),y:canvasCoordinate(Math.max(...project.assetEditNodes.map(n=>n.y))+330)};
    project.assetEditNodes.push(node);
  }
  node.resultAssetId=resultAssetId;node.version=version;
  node.parameters=workflowParameters(parameters);
  return node;
}

export function validateAssetEditNodes(project) {
  if (project.assetEditNodes === undefined) return;
  const nodes = project.assetEditNodes;
  assert(Array.isArray(nodes) && nodes.length <= maxEditNodes, '素材修改节点列表无效');
  const assets = new Set((project.libraryAssets || []).map(a => a.kind + ':' + a.asset.filename));
  const prior = new Set();
  for (const n of nodes) {
    safeId(n.id); safeId(n.pluginId);
    assert(!prior.has(n.id) && /^[a-z][a-z0-9.-]{0,99}$/.test(n.capabilityId), '素材修改节点标识无效');
    assert((assets.has(n.sourceAssetId) || n.imported===true && validAssetKey(n.sourceAssetId)) && (n.resultAssetId === undefined || assets.has(n.resultAssetId) || n.imported===true && validAssetKey(n.resultAssetId)), '节点引用的工程素材不存在');
    assert(n.parentNodeId === undefined || prior.has(n.parentNodeId), '节点上游不存在或连线形成环路');
    canvasCoordinate(n.x); canvasCoordinate(n.y);
    prior.add(n.id);
  }
}

const validAssetKey = key => typeof key==='string' && /^(portrait|background|cg|ui|video|bgm|sfx|voice):[a-f0-9]{64}\.[a-z0-9]{1,8}$/.test(key);
function workflowParameters(params){
  const out={};
  for(const [key,v] of Object.entries(params||{})){
    if(['start','end','sourceDuration','duration','width','height','tolerance'].includes(key)&&Number.isFinite(v))out[key]=v;
    if(key==='operations'&&Array.isArray(v))out.operations=v.slice(0,100).map(op=>{
      assert(op && ['crop','keep-selection','erase-selection'].includes(op.type),'图片步骤参数无效');
      const step={type:op.type};
      for(const field of ['x','y','w','h','width','height','tolerance'])if(Number.isFinite(op[field]))step[field]=op[field];
      if(['wand','lasso'].includes(op.tool))step.tool=op.tool;
      for(const field of ['contiguous','checkpointOnly'])if(typeof op[field]==='boolean')step[field]=op[field];
      if(Array.isArray(op.points)){assert(op.points.length<=256 && op.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)),'选区路径无效');step.points=op.points;}
      return step;
    });
  }
  return out;
}

export function importWorkflow(project,w){
  assert(w?.format==='galhub.asset-workflow/v1' && Array.isArray(w.nodes) && w.nodes.length>0,'工作流格式无效');
  const nodes=project.assetEditNodes ||= [];
  assert(w.nodes.length+nodes.length<=maxEditNodes,'素材节点数量达到上限');
  const imported=new Map();
  for(const row of w.nodes){
    safeId(row.id);safeId(row.pluginId);
    assert(!imported.has(row.id) && validAssetKey(row.sourceAssetId) && validAssetKey(row.resultAssetId) &&
      typeof row.capabilityId==='string' && /^[a-z][a-z0-9.-]{0,99}$/.test(row.capabilityId),'工作流状态无效');
    const parent=imported.get(row.parentNodeId);
    assert(!row.parentNodeId || parent && parent.resultAssetId===row.sourceAssetId,'工作流上游不匹配');
    const node={id:id(),imported:true,pluginId:row.pluginId,capabilityId:row.capabilityId,
      sourceAssetId:row.sourceAssetId,resultAssetId:row.resultAssetId,version:String(row.version||'').slice(0,80),
      parameters:workflowParameters(row.parameters),x:canvasCoordinate(row.x),y:canvasCoordinate(row.y)};
    if(parent)node.parentNodeId=parent.id;
    imported.set(row.id,node);nodes.push(node);
  }
  assert(imported.has(w.selected),'工作流缺少所选成品');
  return imported.get(w.selected).id;
}
