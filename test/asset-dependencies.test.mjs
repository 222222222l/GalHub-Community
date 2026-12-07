import test from 'node:test';
import assert from 'node:assert/strict';
import {assetDependencies, downstreamBindings} from '../web/asset-dependencies.mjs';

const file = filename => ({filename, mime:'image/png'});
const entry = filename => ({id:filename, name:filename, kind:'portrait', asset:file(filename)});
const spec = {id:'image-refinery', status:'ready', capabilities:[{id:'edit', name:'精修', assetNode:{inputs:['portrait']}}]};
const edit = (id, source, output) => ({id, pluginId:spec.id, capabilityId:'edit', sourceAssetId:'portrait:' + source,
  ...(output && {resultAssetId:'portrait:' + output})});
function fixture() {
  return {id:'one', revision:7, characters:[{id:'lead', name:'主角', portrait:file('old')}],
    sessions:[{id:'route', name:'分支', frames:[{id:'turn', scene:{title:'序章'}, assets:{portrait:file('final')}}]}],
    libraryAssets:['source','old','new','final'].map(entry),
    assetEditNodes:[edit('up','source','new'), {...edit('down','old','final'), parentNodeId:'up'}],
    projectEvents:[{id:'saved',type:'asset.image.edited',data:{nodeId:'up',sourceAssetId:'portrait:source',sourceProjectId:'one',asset:file('old'),libraryId:'old'}}]};
}
const reasons = (graph, id) => graph.nodes.find(n => n.id === id)?.issues.join(' ');
const has = (g, from, relation, to) => g.edges.some(e => e.from === from && e.relation === relation && e.to === to);

test('fixed inputs retain their historical producer and exact downstream character and shot bindings', () => {
  const p = fixture(), before = structuredClone(p);
  const g = assetDependencies(p,[],[spec]);
  assert.deepEqual(p,before);
  assert.equal(g.revision,7);
  assert.match(reasons(g,'edit:down'),/仍读取固定输入/);
  assert.ok(has(g,'edit:up','历史候选','file:old'));
  assert.ok(has(g,'edit:up','当前候选','file:new'));
  assert.ok(has(g,'file:old','固定输入','edit:down'));
  assert.equal(downstreamBindings(g,'file:new').size,0);
  assert.deepEqual([...downstreamBindings(g,'file:old')].sort(),['binding:["character","lead",""]','binding:["shot","route","turn","portrait"]']);
});

test('missing pinned inputs, incompatible ports, wrong MIME and unavailable plugins carry independent reasons', () => {
  const p = fixture();
  p.removedAssets = [{filename:'old'}];
  p.libraryAssets[0].asset.mime = 'audio/wav';
  const g = assetDependencies(p,[],[{...spec,capabilities:[{id:'edit',assetNode:{inputs:['video']}}]}]);
  assert.match(reasons(g,'edit:up'),/类型错误：能力/);
  assert.match(reasons(g,'edit:up'),/媒体类型/);
  assert.match(reasons(g,'edit:down'),/缺失输入/);
  assert.match(reasons(assetDependencies(p,[],[]),'edit:up'),/未就绪/);
  assert.match(reasons(assetDependencies(p,[],[{...spec,status:'disabled'}]),'edit:down'),/未就绪/);
});

test('failed upstream shows its intended target without invalidating a saved binding or promoting a partial result', () => {
  const j = {id:'fail', projectId:'one', kind:'portrait', characterId:'lead', params:{reference:'source'}, status:'failed', error:'离线工作流拒绝', asset:file('partial')};
  const g = assetDependencies(fixture(),[j],[spec]);
  assert.ok(has(g,'file:source','生成输入','job:fail'));
  assert.match(reasons(g,'job:fail'),/离线工作流拒绝/);
  assert.ok(has(g,'job:fail','未完成绑定','binding:["character","lead",""]'));
  assert.equal(downstreamBindings(g,'job:fail').size,0);
  assert.ok(!g.nodes.some(n => n.id === 'file:partial'));
  assert.ok(has(g,'file:old','当前绑定','binding:["character","lead",""]'));
});

test('superseded adoption, restore and detached late result are distinct from current use', () => {
  const p = fixture(), data = {candidateAssetId:'portrait:new',target:{kind:'character',characterId:'lead',variantId:''}};
  p.projectEvents.push({type:'asset.image.adopted',data});
  const job = {id:'late',projectId:p.id,kind:'portrait',characterId:'lead',attachment:'stale',status:'ready',asset:file('late')};
  const g = assetDependencies(p,[job],[spec]);
  assert.match(reasons(g,'binding:["character","lead",""]'),/绑定已改变/);
  assert.ok(has(g,'file:new','历史采用','binding:["character","lead",""]'));
  assert.ok(has(g,'job:late','生成产物','file:late'));
  assert.equal(downstreamBindings(g,'job:late').size,0);
  p.projectEvents.push({type:'asset.image.adoption.restored',data});
  assert.ok(!assetDependencies(p,[],[spec]).edges.some(e => e.relation === '历史采用'));
});

test('read-only projection respects project and kind boundaries including foreign sources, handles empty legacy projects', () => {
  const p = fixture(), job = {id:'elsewhere',projectId:'two',kind:'portrait',status:'failed'};
  p.projectEvents.push({type:'asset.image.edited',id:'copied',data:{libraryId:'new',asset:file('new'),sourceProjectId:'two',sourceAssetId:'portrait:foreign-file'}});
  const g = assetDependencies(p,[job],[]);
  assert.ok(has(g,'external:copied','固定输入','receipt:copied'));
  assert.doesNotMatch(JSON.stringify(g),/foreign-file|elsewhere/);
  assert.deepEqual(assetDependencies(p,[job],[],() => false).nodes,[]);
  assert.deepEqual(assetDependencies({id:'two',revision:1,sessions:[],characters:[]},[],[]).edges,[]);
});

test('receipt order and repeated identical output bytes do not change reachable bindings', () => {
  const p = fixture();
  const first = {id:'first',projectId:p.id,kind:'portrait',status:'ready',asset:file('intermediate')};
  const second = {...first,id:'second',params:{references:['intermediate','external-reference']},asset:file('old')};
  p.assetEditNodes.push(edit('same','old','old'));
  for (const jobs of [[first,second],[second,first]]) {
    const g = assetDependencies(p,jobs,[spec]);
    assert.ok(has(g,'file:intermediate','生成输入','job:second'));
    assert.equal(downstreamBindings(g,'job:first').size,2);
    assert.doesNotMatch(JSON.stringify(g),/external-reference/);
  }
});
