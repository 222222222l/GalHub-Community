// Browser acceptance for the released holdout project on a disposable preview-copy workspace.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const {positionals:[copyPath,packagePath,outputPath],values:{html}}=parseArgs({allowPositionals:true,options:{html:{type:'string'}}});
const usage='Usage: node scripts/verify-holdout-release.mjs <preview-copy-directory> <holdout-release.galgame> [evidence-directory] [--html <holdout-release.html>]';
assert.ok(copyPath&&packagePath,usage);
const copy=resolve(copyPath),port=/^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert.ok(port&&dirname(copy)===resolve('.tmp'),'Pass a local scripts/preview-copy.mjs directory');
const base='http://127.0.0.1:'+port,output=resolve(outputPath||join(copy,'g3-evidence'));
const distributedFile=html?resolve(html):null,publishedFile=join(output,'holdout-published.html');
assert.notEqual(distributedFile,publishedFile,'Use a different path for the supplied release HTML and the queued export');
const source=await readFile(resolve(packagePath));
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const driver=process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium,request}=await import(driver?pathToFileURL(resolve(driver)).href:'playwright');
const pluginId='turn-holdout',capabilityId='gameplay.holdout';
const internetUrl=/^(https?|wss?):/i;
const minButtonContrast=4.5;

async function buttonColors(element){
  // Flush the state change and wait for any CSS transitions before sampling.
  getComputedStyle(element).color;
  const transitions=element.getAnimations().filter(animation=>animation instanceof CSSTransition);
  await Promise.allSettled(transitions.map(transition=>transition.finished));
  function rgba(value){
    const match=/^rgba?\(([^)]+)\)$/.exec(value);
    if(!match)throw new Error('Unsupported computed color '+value);
    const [r,g,b,a=1]=match[1].split(',').map(Number);
    return [r,g,b,a];
  }
  function over(top,bottom){
    const alpha=top[3]+bottom[3]*(1-top[3]);
    const rgb=top.slice(0,3).map((channel,index)=>
      alpha?(channel*top[3]+bottom[index]*bottom[3]*(1-top[3]))/alpha:0);
    return [...rgb,alpha];
  }
  const style=getComputedStyle(element);
  const computedForeground=style.webkitTextFillColor;
  const computedBackground=style.backgroundColor;
  let foreground=rgba(computedForeground),background=[0,0,0,0];
  for(let node=element;node;node=node.parentElement){
    const {backgroundColor,backgroundImage,opacity,filter,mixBlendMode}=getComputedStyle(node);
    if(background[3]<1&&backgroundImage!=='none'){
      throw new Error('Cannot resolve a background image visible through the battle button');
    }
    if(mixBlendMode!=='normal')throw new Error('Unsupported blend mode '+mixBlendMode);
    const brightness=filter==='none'?1:Number(/^brightness\(([^)]+)\)$/.exec(filter)?.[1]);
    if(!Number.isFinite(brightness))throw new Error('Unsupported filter '+filter);
    const backdrop=rgba(backgroundColor);
    const paint=color=>{
      const [r,g,b,a]=over(color,backdrop);
      const rgb=[r,g,b].map(channel=>Math.min(255,channel*brightness));
      return [...rgb,a*Number(opacity)];
    };
    foreground=paint(foreground);
    background=paint(background);
  }
  if(foreground[3]<1||background[3]<1)throw new Error('Battle button has no solid background');
  return {computedForeground,computedBackground,opacity:Number(style.opacity),
    foreground:foreground.slice(0,3),background:background.slice(0,3),
    outline:{style:style.outlineStyle,width:style.outlineWidth,color:style.outlineColor},
    hovered:element.matches(':hover'),focusVisible:element.matches(':focus-visible'),disabled:element.disabled};
}

function contrastRatio(foreground,background){
  function luminance(rgb){
    const [r,g,b]=rgb.map(channel=>{
      const srgb=channel/255;
      return srgb<=0.04045?srgb/12.92:((srgb+0.055)/1.055)**2.4;
    });
    return 0.2126*r+0.7152*g+0.0722*b;
  }
  const a=luminance(foreground),b=luminance(background);
  return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
}

async function responseWithStatus(response,status){
  assert.equal(response.status(),status,response.ok()?response.url():await response.text());
  return response;
}

async function prepareProducts(){
  const api=await request.newContext({baseURL:base});
  try{
    const token=(await readFile(join(copy,'initial-admin-token.txt'),'utf8')).trim();
    await responseWithStatus(await api.post('/api/auth/login',{data:{token}}),200);
    const boot=await (await responseWithStatus(await api.get('/api/bootstrap?pi=skip'),200)).json();
    assert.equal(resolve(boot.storage.path),copy);
    const headers={'X-Studio-Token':boot.token};
    const catalog=await (await responseWithStatus(await api.get('/api/plugins'),200)).json();
    const plugin=catalog.plugins.find(item=>item.id===pluginId);
    assert.ok(plugin,'回合制守点战插件缺失');
    const installed=await (await responseWithStatus(await api.put('/api/plugins/'+pluginId,{headers,data:{version:plugin.version}}),200)).json();
    assert.equal(installed.plugins.find(item=>item.id===pluginId).status,'ready');

    const imported=await responseWithStatus(await api.post('/api/project-import',{headers,data:source}),201);
    const project=await imported.json();
    assert.equal(project.title,'岚口值夜');
    const encounter=project.mechanics.modules.find(module=>module.capabilityId===capabilityId);
    assert.ok(encounter,'Imported project is missing the holdout encounter');
    assert.equal(encounter.pluginId,pluginId);
    const installedPlugin=installed.plugins.find(item=>item.id===pluginId);
    assert.ok([...installedPlugin.capabilities,...(installedPlugin.compatibilityCapabilities||[])].some(capability =>
      capability.id===capabilityId && capability.version===encounter.version && capability.ready));
    assert.deepEqual(encounter.exits.map(exit=>exit.outcome).sort(),['defeat','held','victory']);
    const path='/api/projects/'+project.id;
    const settings={revision:project.revision,sessionId:encounter.sessionId};
    const preview=await (await responseWithStatus(await api.post(path+'/preview',{headers,data:settings}),200)).json();
    const started=await (await responseWithStatus(await api.post(path+'/game-export',{headers,data:settings}),202)).json();
    assert.equal(preview.revision,settings.revision);
    assert.equal(started.task.status,'queued');
    const statuses=[started.task.status];
    let task=started.task;
    const deadline=Date.now()+120000;
    while(['queued','running'].includes(task.status) && Date.now()<deadline){
      await delay(150);
      task=await (await responseWithStatus(await api.get(path+'/game-export',{params:{id:task.id}}),200)).json();
      if(task.status!==statuses.at(-1))statuses.push(task.status);
    }
    assert.equal(task.status,'ready',task.error||'Timed out waiting for the queued HTML export');
    assert.equal(task.revision,settings.revision);
    assert.equal(task.sessionId,settings.sessionId);
    const download=await responseWithStatus(await api.get(task.downloadUrl),200);
    const bytes=await download.body();
    assert.equal(download.headers()['x-studio-revision'],String(settings.revision));
    assert.equal(bytes.length,task.bytes);
    assert.equal(sha256(bytes),task.sha256);
    await mkdir(output,{recursive:true});
    await writeFile(publishedFile,bytes);
    const {cookies}=await api.storageState();
    return {projectId:project.id,encounter,cookies,previewUrl:base+preview.url,task,statuses};
  }finally{await api.dispose();}
}

async function exercise({url,offline,cookies,projectId,encounter}){
  const profile=await mkdtemp(join(copy,offline?'g3-offline-chrome-':'g3-preview-chrome-'));
  const requests=[],violations=[],errors=[];
  let context,page,saveKey;
  const mode=offline?'published':'preview';
  async function open(){
    context=await chromium.launchPersistentContext(profile,{headless:true,offline,serviceWorkers:'block',
      executablePath:process.env.GAL_STUDIO_TEST_CHROME||undefined,viewport:{width:1500,height:960}});
    if(offline){
      assert.deepEqual(await context.cookies(),[],'Offline player has cookies from another profile');
      await context.route(internetUrl,route=>route.abort('internetdisconnected'));
      context.on('request',req=>{if(internetUrl.test(req.url()))requests.push(req.url());});
      context.on('page',tab=>tab.on('websocket',socket=>requests.push(socket.url())));
      await context.addInitScript(()=>{
        window.holdoutNetworkViolations=[];
        window.addEventListener('securitypolicyviolation',event=>{
          if(/^(https?|wss?):/i.test(event.blockedURI))window.holdoutNetworkViolations.push(event.blockedURI);
        });
      });
    }else await context.addCookies(cookies);
    page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.goto(url);
    assert.equal(await page.title(),'岚口值夜');
    const story=JSON.parse(await page.locator('#story-data').textContent());
    if(projectId)assert.equal(story.projectId,projectId);
    assert.equal(story.sessionId,encounter.sessionId);
    assert.ok(story.mechanics.modules.some(module=>module.id===encounter.id));
    saveKey='gal-'+mode+'-'+story.projectId+'-'+encounter.sessionId+':quick';
    if(offline)assert.deepEqual(await page.evaluate(()=>[location.protocol,navigator.onLine]),['file:',false]);
  }
  async function close(){
    if(!context)return;
    try{if(offline&&page&&!page.isClosed())violations.push(...await page.evaluate(()=>window.holdoutNetworkViolations??[]));}
    finally{await context.close();context=null;}
  }

  const button=name=>page.getByRole('button',{name,exact:true});
  const arena=()=>page.locator('[data-encounter="holdout"]');
  const field=name=>arena().getByLabel(name,{exact:true});
  const action=(name,fallback)=>page.locator(`#game-ui-layer button[data-action="${name}"]:visible, #${fallback}:visible`);
  const next=()=>page.locator('#next').click();
  async function dialogue(){
    await page.waitForFunction(()=>{
      const line=document.querySelector('#text');
      return line.textContent&&line.textContent===line.getAttribute('aria-label')&&line.style.opacity==='1';
    });
    return page.locator('#text').textContent();
  }
  async function start(){
    await button('接班').click();
    const opening=[await dialogue()];
    assert.equal(opening[0],'岚口有两盏灯。一盏照路，一盏朝村里亮着，告诉他们山口还有人守。');
    for(let i=0;i<5;i++){await next();opening.push(await dialogue());}
    assert.equal(opening.at(-1),'车灯从弯道上晃过来。路障前，两道影子同时逼近。');
    await arena().waitFor();
    return opening;
  }
  async function act(actor,move,target){
    await field('守卫').selectOption(actor);
    await field('行动').selectOption(move);
    await field('目标').selectOption(target);
    await button('执行行动').click();
  }
  async function buttonContrast(name,state){
    const control=arena().getByRole('button',{name,exact:true});
    const colors=await control.evaluate(buttonColors);
    assert.deepEqual([colors.hovered,colors.focusVisible,colors.disabled],
      [state==='hover',state==='focus',state==='disabled'],name+' did not enter '+state);
    if(state==='focus'){
      assert.ok(colors.outline.style!=='none'&&parseFloat(colors.outline.width)>0,name+' has no keyboard focus outline');
    }
    const ratio=contrastRatio(colors.foreground,colors.background);
    assert.ok(ratio>=minButtonContrast,
      `${mode} ${name} ${state} contrast ${ratio.toFixed(2)}:1 is below ${minButtonContrast}:1 (RGB ${colors.foreground} on ${colors.background})`);
    return {name,state,ratio,...colors};
  }
  async function enabledButtonContrast(){
    const results=[];
    for(const [name,previous] of [['执行行动',field('目标')],['结束回合',button('执行行动')]]){
      const control=arena().getByRole('button',{name,exact:true});
      await page.mouse.move(0,0);
      results.push(await buttonContrast(name,'normal'));
      await control.hover();
      results.push(await buttonContrast(name,'hover'));
      await page.mouse.move(0,0);
      await previous.focus();
      await page.keyboard.press('Tab');
      results.push(await buttonContrast(name,'focus'));
      await control.blur();
    }
    return results;
  }
  const end=()=>button('结束回合').click();
  const options=locator=>locator.locator('option').evaluateAll(nodes=>nodes.map(node=>({id:node.value,label:node.textContent,enabled:!node.disabled})));
  async function battle(){
    await arena().waitFor();
    const legal=[];
    for(const actor of await options(field('守卫'))){
      await field('守卫').selectOption(actor.id);
      const actions=[];
      for(const move of await options(field('行动'))){
        if(move.enabled)await field('行动').selectOption(move.id);
        actions.push({...move,targets:move.enabled?await options(field('目标')):[]});
      }
      legal.push({...actor,actions});
    }
    return {round:await arena().locator('header strong').textContent(),stock:await arena().locator('header span').textContent(),
      allies:await arena().locator('[data-roster="ally"] .unit').allTextContents(),foes:await arena().locator('[data-roster="foe"] .unit').allTextContents(),
      log:await arena().getByRole('status').textContent(),legal};
  }
  const readSave=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
  async function quicksave(){
    await action('quicksave','save').click();
    const dialog=page.getByRole('dialog',{name:'快速存档',exact:true});
    await dialog.getByText('已保存当前游戏位置。').waitFor();
    const saved=await readSave();
    assert.ok(saved?.savedAt&&saved.at);
    const {at,savedAt,...position}=saved;
    await dialog.getByRole('button',{name:'关闭',exact:true}).click();
    return position;
  }
  async function ending(name,narrative){
    await arena().waitFor({state:'hidden'});
    const lines=[await dialogue()];
    for(let i=0;i<2;i++){await next();lines.push(await dialogue());}
    const dialog=page.getByRole('dialog',{name:name+' · END 达成',exact:true});
    await dialog.waitFor();
    assert.equal(await page.locator('#route').textContent(),'结局 · '+name);
    assert.ok(lines.some(line=>line.includes(narrative)),name+' did not play its narrative outlet');
    await dialog.getByRole('button',{name:'关闭',exact:true}).click();
    const position=await quicksave();
    assert.equal(position.mechanicsState.modules[encounter.id].done,true);
    assert.notEqual(position.sessionId,encounter.sessionId);
    return {name,lines,position};
  }

  try{
    await open();
    assert.equal(await readSave(),null,'New browser profile already has a holdout save');
    const opening=await start(),initial=await battle();
    const combatButtonContrast=await enabledButtonContrast();
    await act('ally0','attack','foe0');await act('ally0','attack','foe0');
    await field('守卫').selectOption('ally0');
    await page.mouse.move(0,0);
    combatButtonContrast.push(await buttonContrast('执行行动','disabled'));
    await end();
    await act('ally0','item','ally0');await act('ally1','guard','ally1');
    const savedBattle=await battle(),saved=await quicksave();
    assert.deepEqual(saved.mechanicsState.modules[encounter.id],{pluginId,capabilityId,version:encounter.version,sequence:5,done:false,
      data:{round:2,stock:1,hp:{ally0:5,ally1:5,foe0:0,foe1:4},ap:{ally0:1,ally1:1},guard:['ally1'],log:'舟 · 防御 → 舟（本回合减伤 3）。'}});
    assert.equal(savedBattle.round,'守点 · 第 2 / 3 回合');
    assert.equal(savedBattle.stock,'补给 × 1');
    assert.deepEqual(savedBattle.allies,['鸢 5/5 · 1 AP','舟 5/5 · 1 AP · 防御']);
    assert.deepEqual(savedBattle.foes,['前锋 0/4 · 倒下','后卫 4/4']);
    for(const actor of savedBattle.legal)assert.deepEqual(actor.actions.map(move=>[move.id,move.enabled,move.targets.map(target=>target.id)]),
      [['attack',true,['foe1']],['guard',true,['ally0']],['item',false,[]]]);
    const persisted=await readSave();
    await close();
    await open();
    assert.deepEqual(await readSave(),persisted,'The save changed across a full browser restart');
    await start();
    assert.deepEqual(await battle(),initial);
    await action('quickload','quickload').click();
    assert.deepEqual(await battle(),savedBattle);
    assert.deepEqual(await quicksave(),saved,'The reloaded player changed the full mechanics receipt');

    await act('ally0','guard','ally0');await end();
    const roundThree=await battle();
    assert.equal(roundThree.round,'守点 · 第 3 / 3 回合');
    await act('ally0','guard','ally0');await end();
    const held=await ending('接防钟声','巡队赶到了');
    await action('title','title-screen').click();
    await start();
    await act('ally0','attack','foe0');await act('ally0','attack','foe0');
    await act('ally1','attack','foe1');await act('ally1','attack','foe1');
    const victory=await ending('一路放行','最后一辆车终于开过石桥');
    await action('title','title-screen').click();
    await start();await end();await end();
    const defeat=await ending('从水渠撤离','大伙把伤员扶进水渠');
    await close();
    assert.deepEqual(errors,[],'Uncaught browser errors');
    assert.deepEqual([...requests,...violations],[],'The offline player attempted network access');
    return {opening,initial,savedBattle,saved,roundThree,held,victory,defeat,combatButtonContrast,
      browserRestarts:1,offline,serverRequests:offline?requests:null,blockedServerRequests:offline?violations:null};
  }finally{
    await close();
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:100});
  }
}

const {projectId,encounter,cookies,previewUrl,task,statuses}=await prepareProducts();
const preview=await exercise({url:previewUrl,offline:false,cookies,projectId,encounter});
const published=await exercise({url:pathToFileURL(publishedFile).href,offline:true,projectId,encounter});
const gameplay=({offline,serverRequests,blockedServerRequests,combatButtonContrast,...result})=>result;
assert.deepEqual(gameplay(preview),gameplay(published),'Preview and downloaded HTML diverged');
let distributed;
if(distributedFile){
  const sha=sha256(await readFile(distributedFile));
  const player=await exercise({url:pathToFileURL(distributedFile).href,offline:true,encounter});
  assert.deepEqual(gameplay(preview),gameplay(player),'Preview and supplied release HTML diverged');
  distributed={file:distributedFile,sha256:sha,player};
}
const evidence=join(output,'holdout-release-verification.json');
await writeFile(evidence,JSON.stringify({projectId,source:{file:resolve(packagePath),sha256:sha256(source)},
  export:{id:task.id,revision:task.revision,statuses,bytes:task.bytes,sha256:task.sha256,file:publishedFile},preview,published,distributed},null,2)+'\n');
console.log('Verified preview and downloaded HTML after full browser restart at round 2.');
if(distributed)console.log('Verified the supplied release HTML with the same paths on a separate offline Chromium profile.');
console.log('Matched legal actions, full save receipt, and narrative outcomes:',[published.held.name,published.victory.name,published.defeat.name].join(' / '));
console.log('Verified battle button contrast in each build at '+minButtonContrast+':1 or higher.');
console.log('Offline player used a fresh Chromium profile and made 0 server requests.');
console.log('Evidence:',evidence);
