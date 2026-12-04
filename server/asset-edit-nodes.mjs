import {assert, safeId} from './util.mjs';

export const maxEditNodes = 200;
export function canvasCoordinate(value) {
  assert(Number.isFinite(value) && Math.abs(value) <= 100000, '画布坐标无效');
  return Math.round(value);
}

// Called inside the same project transaction that registers the new library asset.
export function bindAssetEditResult(project, {nodeId, pluginId, sourceAssetId, resultAssetId}) {
  if (nodeId === undefined) return;
  const node = project.assetEditNodes?.find(n => n.id === nodeId);
  assert(node && node.pluginId === pluginId && node.sourceAssetId === sourceAssetId, '素材修改节点已变更，请重新打开', 409);
  node.resultAssetId = resultAssetId;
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
    assert(assets.has(n.sourceAssetId) && (n.resultAssetId === undefined || assets.has(n.resultAssetId)), '节点引用的工程素材不存在');
    assert(n.parentNodeId === undefined || prior.has(n.parentNodeId), '节点上游不存在或连线形成环路');
    canvasCoordinate(n.x); canvasCoordinate(n.y);
    prior.add(n.id);
  }
}
