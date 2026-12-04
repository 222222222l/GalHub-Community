import test from 'node:test';
import assert from 'node:assert/strict';
import {assetFacets,filterCatalog,groupCatalog} from '../web/asset-catalog.mjs';

test('gallery intersects chapters, characters and shots, without treating audition provenance as a binding',()=>{
 const project={id:'p',characters:[{id:'a',name:'角色 A'},{id:'b',name:'角色 B'}],assetChapters:[{id:'ep2',name:'第二章'}],sessions:[{id:'s',name:'主线',shotGroups:[{id:'ep1',name:'第一章',turnIds:['t']}],frames:[{id:'t',scene:{title:'相遇',lines:[{speaker:'a',text:'原文'}]},voices:{0:{asset:{filename:'bound.wav'},speaker:'a',text:'translation',lineText:'原文'}},composition:{actors:[{characterId:'b',asset:{filename:'portrait.png'}}]}}]}]};
 const asset=(id,kind,refs=[],folder='common')=>({id,kind,folder,asset:{filename:id},references:refs});
 const items=[asset('bound.wav','voice'),asset('trial.wav','voice',[{projectId:'p',type:'generation',characterId:'a'}]),asset('old.wav','voice',[{projectId:'p',type:'history',characterId:'a',sessionId:'s',turnId:'t'}]),asset('portrait.png','portrait',[{projectId:'p',type:'scene',sessionId:'s',turnId:'t'}]),asset('music.wav','bgm',[],'chapter:ep2'),asset('foreign.wav','voice',[{projectId:'other',type:'character',characterId:'b'}])];
 const facets=assetFacets(project,items),ids=o=>filterCatalog(items,facets,o).map(a=>a.id);
 assert.deepEqual(ids({character:'a'}),['bound.wav','trial.wav']);
 assert.deepEqual(ids({character:'a',usage:'voice-unbound'}),['trial.wav']);
 assert.deepEqual(ids({chapter:'group:s/ep1',character:'a'}),['bound.wav']);
 assert.deepEqual(ids({chapter:'chapter:ep2'}),['music.wav']);
 assert.deepEqual(ids({shot:'s/t',character:'b'}),['portrait.png']);
 assert.equal(facets.get('old.wav').used,false);assert.equal(facets.get('foreign.wav').characters.length,0);
 for(const mode of ['kind','chapter','character','shot','usage']){
   const groups=groupCatalog(items,facets,mode);assert.equal(new Set(groups.flatMap(g=>g.items.map(a=>a.id))).size,items.length);assert(groups.every(g=>g.key&&g.label));
 }
});

test('same-name characters remain separate groups and shared voice appears in each current speaker group',()=>{
 const p={id:'p',characters:[{id:'a',name:'同名'},{id:'b',name:'同名'}],sessions:[{id:'s',name:'主线',frames:[{id:'t',scene:{title:'会话',lines:[{speaker:'a',text:'你好'},{speaker:'b',text:'你好'}]},voices:{0:{asset:{filename:'v'},speaker:'a',text:'你好'},1:{asset:{filename:'v'},speaker:'b',text:'你好'}}}]}]};
 const items=[{id:'voice:v',kind:'voice',asset:{filename:'v'},references:[]}],facets=assetFacets(p,items);
 const groups=groupCatalog(items,facets,'character');assert.equal(groups.length,2);assert.notEqual(groups[0].key,groups[1].key);
});
