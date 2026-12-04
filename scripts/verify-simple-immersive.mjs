import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {Store} from '../server/store.mjs';
import {createProject,attachCharacterPortrait} from '../server/engine.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {hash} from '../server/util.mjs';

// The browser driver is a verification dependency, never loaded by the engine.
const driver=process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium}=await import(driver?pathToFileURL(resolve(driver)).href:'playwright');
await mkdir('.tmp',{recursive:true});
const seed=await mkdtemp(resolve('.tmp','simple-seed-'));
const store=new Store(seed);await store.init();
const voice=process.env.GAL_STUDIO_VERIFY_VOICE==='1';
const npc={id:'guide',name:'站务员',description:'夜班站务员',appearance:'blue coat',color:'#555599'};
const project=await createProject(store,{title:'雨夜车站',premise:'旅客在候车室寻找一封信。',characters:voice?[npc]:[]});
if(voice){
  const bytes=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([10,30,50,255])}),filename=hash(bytes)+'.png';
  await writeFile(join(seed,'assets',filename),bytes);
  await store.transaction(project.id,undefined,p=>attachCharacterPortrait(p,npc.id,{filename,mime:'image/png',url:'/assets/'+filename}));
}
const out=resolve(process.argv[2]||join(seed,'evidence'));await mkdir(out,{recursive:true});
const calls=[];
const fixture=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw),prompt=JSON.parse(body.messages[1].content);
  calls.push({model:body.model,path:req.url,catalogSize:prompt.workflowCatalog.length,capability:prompt.mediaGeneration});
  const scene={title:'站台回声',location:'候车室',lines:[{speaker:'narrator',text:'车站的时钟响了。'}],cast:[],choices:[{label:'前往站台'},{label:'等候列车'}],stateDelta:{},ending:null,media:{bgm:'piano'}};
  if(voice&&prompt.mediaGeneration){scene.lines=[{speaker:'guide',text:'列车即将进站。'}];scene.media={};}
  if(!prompt.mediaGeneration)scene.media={};
  const voiceDirections=voice&&prompt.mediaGeneration?[{lineIndex:0,text:'まもなく列車が到着します。',emotion:'穏やか'}]:[];
  const characters=voice&&prompt.world.characters.some(c=>c.id==='guide'&&c.needsVoiceDesign)?[{id:'guide',voiceDescription:'落ち着いた中音域。明瞭な発音でゆっくり話す。'}]:[];
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({scene,voiceDirections,characters})},finish_reason:'stop'}]}));
});
fixture.listen(0,'127.0.0.1');await once(fixture,'listening');
const lease=createServer();lease.listen(0,'127.0.0.1');await once(lease,'listening');
const port=lease.address().port,base='http://127.0.0.1:'+port;await new Promise(done=>lease.close(done));
const env={...process.env,GAL_STUDIO_API_KEY:'',GAL_STUDIO_COMFY_KEY:''};
if(!voice){
  env.GAL_STUDIO_MEDIA_PYTHON=join(seed,'no-media-python');
  env.GAL_STUDIO_MEDIA_HOME=join(seed,'fixed-media');
  await mkdir(env.GAL_STUDIO_MEDIA_HOME);
}
const proc=spawn(process.execPath,['scripts/preview-copy.mjs',String(port),seed],{windowsHide:true,env,stdio:['ignore','pipe','pipe']});
let browser;
try{
  const copy=await new Promise((ok,fail)=>{
    const timer=setTimeout(()=>fail(Error('副本启动超时')),30000);
    proc.once('error',e=>{clearTimeout(timer);fail(e);});
    proc.once('exit',code=>{clearTimeout(timer);fail(Error('副本退出 '+code));});
    let log='';
    proc.stdout.on('data',chunk=>{
      log+=chunk;
      const match=log.match(/Copy: ([^\r\n]+)[\r\n]/);
      if(match){clearTimeout(timer);ok(match[1]);}
    });
  });
  browser=await chromium.launch({headless:true,executablePath:process.env.GAL_STUDIO_TEST_CHROME||undefined});
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});
  const token=(await readFile(join(copy,'initial-admin-token.txt'),'utf8')).trim();
  assert((await ctx.request.post(base+'/api/auth/login',{data:{token}})).ok());
  const page=await ctx.newPage();const errors=[],routes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>routes.push(new URL(req.url()).pathname+new URL(req.url()).search));
  await page.goto(base);
  await page.waitForFunction(()=>document.querySelector('#save-status').title.includes('工程目录')||document.querySelector('#save-status').textContent.includes('失败'));
  const auditPath='/api/models/simple-immersive';
  const waitForAudit=(suffix='',method='GET')=>page.waitForResponse(res=>res.url()===base+auditPath+suffix&&res.request().method()===method);
  await page.locator('#top-menu>summary').click();
  const automaticPanelAudit=waitForAudit('?refresh=1');
  await page.locator('#simple-model-audit-menu').click();
  assert((await automaticPanelAudit).ok());
  const audit=page.locator('#simple-model-audit');
  const rows=audit.locator('[data-capability]');
  await rows.last().waitFor();
  assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(node=>node.dataset.capability)),['text','image','voice','sfx','bgm-score','bgm']);
  const initialAudit=await (await automaticPanelAudit).json();
  assert.equal(initialAudit.capabilities.find(item=>item.id==='text').status,'missing');
  assert.equal(await audit.getByRole('button',{name:'配置文字 API'}).count(),1);
  const refresh=waitForAudit('?refresh=1');
  await audit.getByRole('button',{name:'重新检测',exact:true}).click();
  assert((await refresh).ok());
  if(!voice){
    const fullCheck=waitForAudit('/check','POST');
    await audit.getByRole('button',{name:'完整离线自检',exact:true}).click();
    assert.equal((await fullCheck).status(),202);
    await page.waitForFunction(()=>document.querySelector('[data-audit-operation]')?.textContent.includes('已完成'),null,{timeout:45000});
  }
  await page.screenshot({path:join(out,'simple-model-audit.png'),animations:'disabled'});
  const imageRow=audit.locator('[data-capability="image"]');
  await imageRow.locator('summary').click();
  assert(await imageRow.locator('details li').first().isVisible());
  await audit.getByRole('button',{name:'打开图像模型准备'}).click();
  await page.locator('#model-preparation').waitFor();
  await page.locator('#modal-close').click();
  assert.equal(calls.length,0);
  await page.locator('[data-pane="workflows"]').click();
  const workshopAudit=waitForAudit('?refresh=1');
  await page.locator('#workshop-model-audit').click();
  assert((await workshopAudit).ok());
  await rows.last().waitFor();
  await audit.getByRole('button',{name:'配置文字 API'}).click();
  await page.locator('#simple-save').waitFor();
  await page.locator('#modal-close').click();
  await page.locator('[data-pane="story"]').click();
  const automaticEntryAudit=waitForAudit();
  await page.locator('[data-mode="live"]').click();
  assert((await automaticEntryAudit).ok());
  await page.locator('#modal-close').click();
  await page.locator('#immersive-exit').click();
  await page.locator('#empty-manual-button').click();
  assert(await page.locator('#modal').isVisible());
  await page.locator('#modal-close').click();
  await page.locator('[data-mode="live"]').click();
  await page.locator('#simple-url').fill('http://127.0.0.1:'+fixture.address().port+'/v1');
  await page.locator('#simple-model').fill('fixture-direct');
  await page.locator('#simple-save').click();
  if(voice)await page.waitForFunction(()=>document.querySelector('#voice')?.currentTime>0,null,{timeout:240000});
  else await page.waitForFunction(()=>document.querySelector('#immersive-status')?.textContent.includes('纯文字 · 已保存'));
  await page.locator('#player-action').fill('我查看时钟');
  await page.locator('#advance-button').click();
  await page.waitForFunction(()=>document.querySelector('#dialogue-text')?.textContent.includes('我查看时钟'));
  if(voice)await page.waitForFunction(()=>document.querySelector('#immersive-status')?.textContent.includes('配音 1/1'),null,{timeout:240000});
  await page.screenshot({path:join(out,'simple-immersive.png')});
  await page.setViewportSize({width:390,height:844});
  const mobileAudit=waitForAudit('?refresh=1');
  await page.locator('#immersive-model-audit').click();
  assert((await mobileAudit).ok());
  await rows.last().waitFor();
  await page.screenshot({path:join(out,'simple-model-audit-mobile.png'),animations:'disabled'});
  await page.locator('#modal-close').click();
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('#immersive-exit').click();await page.reload();await page.locator('[data-mode="live"]').click();
  await page.locator('#immersive-exit').click();
  await page.locator('#simple-immersive-toggle').uncheck();await page.locator('[data-mode="live"]').click();
  await page.reload();await page.locator('#immersive-exit').waitFor();
  assert(await page.locator('#immersive-api').isHidden());
  assert(await page.locator('#immersive-model-audit').isHidden());
  const frames=(await (await ctx.request.get(base+'/api/projects/'+project.id)).json()).sessions[0].frames;
  assert.equal(frames.length,2);assert(frames[1].scene.lines.some(l=>l.text==='我查看时钟'));
  assert.equal(calls.length,2);assert(calls.every(c=>c.path==='/v1/chat/completions'&&c.model==='fixture-direct'&&c.catalogSize===0&&c.capability===(voice?'fixed-scripts':'text-only')));
  assert(routes.includes('/api/bootstrap?pi=skip'));assert(!routes.includes('/api/studio-agent/info'));
  const jobs=await (await ctx.request.get(base+'/api/jobs')).json();
  assert.equal(jobs.length,voice?2:0);
  if(voice){assert(jobs.every(j=>j.status==='ready'&&j.kind==='voice'));assert(frames.every(f=>Object.values(f.voices).some(v=>v.text==='まもなく列車が到着します。')));}
  assert.deepEqual(errors,[]);
  const boot=await (await ctx.request.get(base+'/api/bootstrap?pi=skip')).json();
  const issued=await ctx.request.post(base+'/api/auth/tokens',{headers:{'X-Studio-Token':boot.token},data:{name:'model-audit-editor',role:'editor'}});
  assert.equal(issued.status(),201);
  const editor=await browser.newContext();
  assert((await editor.request.post(base+'/api/auth/login',{data:{token:(await issued.json()).token}})).ok());
  const editorPage=await editor.newPage();
  await editorPage.goto(base);
  await editorPage.locator('#top-menu>summary').click();
  await editorPage.locator('#simple-model-audit-menu').click();
  const editorAudit=editorPage.locator('#simple-model-audit');
  await editorAudit.locator('[data-capability="bgm"]').waitFor();
  assert.equal(await editorAudit.getByRole('button',{name:'完整离线自检'}).count(),0);
  assert.equal(await editorAudit.getByRole('button',{name:'配置文字 API'}).count(),0);
  await editorAudit.getByRole('button',{name:'打开图像模型准备'}).click();
  await editorPage.locator('#model-preparation-status').filter({hasText:/待|可用/}).waitFor();
  assert.equal(await editorPage.locator('[data-model-action="install"]:visible,[data-model-action="check"]:visible').count(),0);
  await editor.close();
  assert((await ctx.request.put(base+'/api/settings?pi=skip',{headers:{'X-Studio-Token':boot.token},
    data:{modelRouting:{immersive:{transport:'api',model:'fixture-advanced'}}}})).ok());
  await page.locator('#player-action').fill('普通模式下走向站台');await page.locator('#advance-button').click();
  await page.waitForFunction(()=>document.querySelector('#dialogue-text')?.textContent.includes('普通模式下走向站台'));
  assert.equal(calls[2].model,'fixture-advanced');assert(calls[2].catalogSize>0);assert.equal(calls[2].capability,undefined);
  const report={textApi:'local HTTP fixture',simpleTurns:frames.length,ordinaryTurns:1,calls,mediaJobs:jobs.length,pageErrors:errors,verified:['first-run setup','free input','reload','ordinary turn with workflow catalog','automatic model audit on opening and entering','workshop and mobile audit entry points','editor read-only model audit',...(voice?['real Irodori WAV playback']:['explicit complete offline audit'])]};
  await writeFile(join(out,'browser.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser?.close();proc.kill();fixture.close();}
