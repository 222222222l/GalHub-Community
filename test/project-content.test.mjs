import test from 'node:test';
import assert from 'node:assert/strict';
import {projectContent} from '../web/project-content.mjs';

test('editing and publication follow real content, ignoring stale selection and open panels',()=>{
  const empty={sessions:[{frames:[]}]},native={sessions:[{frames:[{id:'one'}]}]},source={...empty,webgal:{files:[{path:'game/scene/start.txt'},{path:'game/config.txt'}]}};
  for(const pane of ['story','assets','ui','live2d','data','workflows']){
    assert.equal(projectContent({...empty,pane},'source').target,'native');
    assert.equal(projectContent({...native,pane},'source').playableFormat,'html');
    assert.equal(projectContent({...source,pane},'native').playableFormat,'web-zip');
    assert.equal(projectContent({...source,pane},'native').canEditStage,false);
  }
  const mixed={...native,webgal:source.webgal};assert.equal(projectContent(mixed).target,'native');assert.equal(projectContent(mixed,'source').target,'source');assert.equal(projectContent(mixed).kind,'mixed');
  assert.equal(projectContent(source).sourceScenes,1);
  assert.equal(projectContent({...source,sessions:[{archivedAt:'date',frames:[{}]}]}).kind,'source');
  assert.deepEqual(empty,{sessions:[{frames:[]}]});
});

import {sceneWithAsset} from '../web/webgal-source.mjs';
test('library insertion preserves unrelated source and binds voice to the selected dialogue',()=>{
 const f={path:'game/scene/start.txt',text:'; keep\n旁白:雨停了吗 -vocal=old.wav -unknown=yes; trailing\nend;\n'};
 const image={kind:'background',asset:{filename:'cover.png'}},voice={kind:'voice',asset:{filename:'new.wav'}};
 const added=sceneWithAsset(f,['旁白'],0,image,'game/background/cover.png');
 assert.equal(added,'; keep\nchangeBg:cover.png;\n'+f.text.slice(7));
 const voiced=sceneWithAsset(f,['旁白'],0,voice,'game/vocal/new.wav');
 assert.match(voiced,/-unknown=yes -vocal=new.wav; trailing/);assert(!voiced.includes('old.wav'));assert(voiced.endsWith('end;\n'));
 assert.throws(()=>sceneWithAsset(f,['旁白'],1,voice,'game/vocal/new.wav'),/单行对白/);
 assert.throws(()=>sceneWithAsset(f,['旁白'],0,image,'game/vocal/wrong.png'),/类别/);
});
