import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCGSize,cgReferencePlan,cgEditPrompt} from '../server/cg-scene.mjs';
import {BUILTIN_WORKFLOWS} from '../server/builtin-workflows.mjs';

test('CG defaults fit the workflow grid at 16:9 without inheriting portrait or square dimensions',()=>{
  const qwen=BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-qwen-image21-edit');
  assert.deepEqual(defaultCGSize(qwen),{width:1536,height:864});
  const small={controls:[{input:'width',min:256,max:1024,step:32},{input:'height',min:256,max:1024,step:32}]};
  assert.deepEqual(defaultCGSize(small),{width:1024,height:576});
  assert.throws(()=>defaultCGSize({controls:[{input:'width',min:512,max:512,step:32},{input:'height',min:512,max:512,step:32}]}),/16:9/);
});

test('CG reference order includes original background, each identity and monster without using the prior CG',()=>{
  const project={characters:[{id:'knight',name:'骑士',portrait:{filename:'knight.png'},portraitVariants:[{id:'battle',asset:{filename:'knight-battle.png'}}]},{id:'elf',name:'精灵',portrait:{filename:'elf.png'}},{id:'monster',name:'曼德拉草',portrait:{filename:'monster.png'}}]};
  const cast=[{characterId:'knight',variantId:'battle'},{characterId:'elf'},{characterId:'monster'}];
  const frames=[{assets:{background:{filename:'forest.png'}},scene:{location:'森林',cast,lines:[]}},{assets:{cg:{filename:'wrong-square-cg.png'}},scene:{location:'森林',cast:[],lines:[{speaker:'knight'},{speaker:'elf'}]}}];
  const plan=cgReferencePlan(project,frames,1);assert.deepEqual(plan.references.map(r=>r.filename),['forest.png','knight.png','elf.png','monster.png']);assert.deepEqual(plan.missing,[]);
  frames[1].scene.cast=cast;assert.equal(cgReferencePlan(project,frames,1).references[1].filename,'knight-battle.png');
  delete project.characters[1].portrait;assert.deepEqual(cgReferencePlan(project,frames,1).missing,[{id:'elf',name:'精灵'}]);
  const prompt=cgEditPrompt('两人迎战怪物',plan.references,'沿用本作画风');for(let i=1;i<=4;i++)assert(prompt.includes('<image'+i+'>'));assert(prompt.includes('骑士'));assert(prompt.includes('精灵'));assert(prompt.includes('两人迎战怪物'));
});
