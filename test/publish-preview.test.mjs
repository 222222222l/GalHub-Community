import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Script} from 'node:vm';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,addManualTurn,appendEvent} from '../server/engine.mjs';
import {playbackStory} from '../server/playback.mjs';
import {defaultGameUI,placeUIElement} from '../web/ui-config.mjs';
import {previewBackgroundWarnings} from '../web/publish-preview.mjs';
const scene={title:'选择',location:'海边',lines:[{speaker:'narrator',text:'往哪走？'}],choices:[{id:'a',label:'向左'},{id:'b',label:'向右'},{id:'c',label:'回家'}],stateDelta:{},media:{}};
const frame=(id,action)=>({id,action,scene,assets:{}});
test('preview diagnoses stale branch backgrounds without overriding explicit clears or inherited media',()=>{
  const background={filename:'background.png'},parent={id:'parent',frames:[{...frame('shared','开始'),assets:{background}}]},branch={id:'branch',frames:[frame('shared','开始'),{...frame('next','继续'),assets:{background}},{...frame('inherited','继续')},{...frame('clear','继续'),composition:{actors:[],background:null}}]};
  const project={sessions:[parent,branch]},before=structuredClone(project);
  assert.deepEqual(previewBackgroundWarnings(project,'parent'),[]);
  assert.deepEqual(previewBackgroundWarnings(project,'branch').map(w=>w.turnId),['shared','clear']);
  branch.frames[2].scene={...scene,lines:[...scene.lines,...scene.lines]};
  branch.frames[2].shotCues={1:{stage:{actors:[],background:null}}};
  assert.deepEqual(previewBackgroundWarnings(project,'branch')[1],{turnId:'inherited',title:'选择',lines:[2]});
  delete branch.frames[2].shotCues;branch.frames[2].scene=scene;
  assert.deepEqual(project,before);
});
test('preview follows recorded choice branches only and excludes unrelated worldlines',()=>{
  const first=frame('shared','开始'),project={sessions:[]};
  for(const [id,action] of [['left','向左'],['right','向右'],['unrelated','作者编写']]){const s={id,name:id,parentId:id==='left'?null:'left',events:[]};appendEvent(s,'branch.snapshot',{frames:[id==='unrelated'?frame('different','开始'):first,frame(id+'-next',action)],state:{}});project.sessions.push(s);}
  const story=playbackStory(project,'left');assert.deepEqual(story.sessions.map(s=>s.id),['left','right']);
  assert.equal(story.branches.left[0][0].target.sessionId,'left');assert.equal(story.branches.left[0][1].target.sessionId,'right');assert.equal(story.branches.left[0][2].target,null);
  assert.equal(project.sessions[0].events.length,1);
});

test('preview endpoint validates draft UI, isolates revisions, embeds same player and needs no generated scene',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-preview-')),app=await createApp({dataDir:dir,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
  try{
    let p=await createProject(app.store,{title:'发布预览',premise:'test',characters:[]});const sessionId=p.sessions[0].id,{token}=await (await fetch(base+'/api/bootstrap')).json();
    const config=defaultGameUI();config.screens.title.elements=[{...placeUIElement({label:'新游戏'},30,30),action:'new'}];
    const request=(extra={},authenticated=true)=>fetch(base+'/api/projects/'+p.id+'/preview',{method:'POST',headers:authenticated?{'X-Studio-Token':token}:{},body:JSON.stringify({revision:p.revision,sessionId,gameUI:config,...extra})});
    assert.equal((await request({},false)).status,403);assert.equal((await request({revision:-1})).status,409);
    const before=await app.store.get('projects',p.id),response=await request();assert.equal(response.status,200);const {url}=await response.json(),page=await fetch(base+url),html=await page.text();
    for(const path of ['/app.mjs','/publish-preview.mjs','/gallery.mjs','/gallery-editor.mjs','/game-ui-actions.mjs','/text-reveal.mjs','/playback-controls.mjs','/workspace-splitter.mjs']){const module=await fetch(base+path);assert.equal(module.status,200,path);assert.match(module.headers.get('Content-Type'),/javascript/);}
    assert.equal(page.status,200);assert.equal(page.headers.get('Content-Disposition'),null);assert.match(page.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/);assert.match(page.headers.get('Content-Security-Policy'),/connect-src 'none'/);
    const data=JSON.parse(html.match(/id="story-data">([\s\S]*?)<\/script>/)[1]);assert.equal(data.preview,true);assert.equal(data.frames[0].placeholder,true);assert.equal(data.gameUI.screens.title.elements[0].action,'new');
    assert.match(html,/function createTextReveal/);assert.match(html,/class="game-controls"/);assert.match(html,/function mountPlaybackControlsLayout/);assert.match(html,/--game-controls-height/);
    const controlsCss=await fetch(base+'/playback-controls.css');assert.equal(controlsCss.status,200);assert.match(controlsCss.headers.get('Content-Type'),/css/);
    new Script(html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>')));
    assert.deepEqual(await app.store.get('projects',p.id),before);assert.equal(app.queue.list(p.id).length,0);
    const bad=structuredClone(config);bad.screens.title.elements[0].action='save';assert.equal((await request({gameUI:bad})).status,400);
    assert.equal((await fetch(base+'/preview/'+'0'.repeat(32))).status,404);
    p=await addManualTurn(app.store,p.id,{sessionId,revision:p.revision,scene});const playable=await (await request()).json();assert.equal((await fetch(base+playable.url)).status,200);
  }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true});}
});
