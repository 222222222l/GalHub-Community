// Run on a disposable scripts/preview-copy.mjs workspace. Uses an optional Playwright install.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const copy=resolve(process.argv[2] || '');
const match=/^preview-(\d+)-\d+$/.exec(basename(copy));
assert.ok(match && dirname(copy)===resolve('.tmp'),'Pass the local .tmp/preview-PORT-TIMESTAMP directory');
const base='http://127.0.0.1:'+match[1];
const driver=process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium}=await import(driver?pathToFileURL(resolve(driver)).href:'playwright');
const browser=await chromium.launch({executablePath:process.env.GAL_STUDIO_TEST_CHROME || undefined});
try {
  const context=await browser.newContext();
  const api=context.request;
  const token=(await readFile(join(copy,'initial-admin-token.txt'),'utf8')).trim();
  assert.ok((await api.post(base+'/api/auth/login',{data:{token}})).ok());
  const boot=await (await api.get(base+'/api/bootstrap?pi=skip')).json();
  assert.equal(resolve(boot.storage.path),copy);
  const headers={'X-Studio-Token':boot.token};
  const data=await readFile(new URL('../resources/acceptance/g0-relay-project.json',import.meta.url));
  const imported=await api.post(base+'/api/project-import',{headers,data});
  assert.equal(imported.status(),201);
  const project=await imported.json();
  const path=base+'/api/projects/'+project.id,sessionId=project.sessions[0].id;
  const preview=await api.post(path+'/preview',{headers,data:{revision:project.revision,sessionId}});
  assert.ok(preview.ok());
  const exportResponse=await api.get(path+'/export?sessionId='+encodeURIComponent(sessionId));
  assert.ok(exportResponse.ok());
  const file=join(copy,'g0-relay-'+project.id+'.html');
  await writeFile(file,await exportResponse.body());
  const checkpoint=await readFile(new URL('../test/fixtures/g0-relay-quicksave.json',import.meta.url),'utf8');
  const golden=JSON.parse(checkpoint);
  const targets=[
    ['preview',base+(await preview.json()).url],
    ['published',pathToFileURL(file).href]
  ];
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const values=()=>page.locator('#mechanics-hud').textContent();
  for(const [mode,url] of targets){
    await context.setOffline(mode==='published');
    const key='gal-'+mode+'-'+project.id+'-'+sessionId+':quick';
    await page.goto(url);
    await click('开始游戏');
    assert.equal(await values(),'电量 · 2信号 · 0');
    await click('接通备用电源');
    assert.equal(await values(),'电量 · 5信号 · 2');
    await page.locator('#save').click();
    const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    for(const field of ['sessionId','index','line','mechanicsState']) assert.deepEqual(saved[field],golden[field]);
    await page.evaluate(([k,v])=>localStorage.setItem(k,v),[key,checkpoint]);
    for(const [choice,signal,ending] of [['发送求援',3,'救援已应答'],['关闭电台',2,'静默守候']]){
      await page.reload();
      await click('开始游戏');
      await page.locator('#quickload').click();
      assert.equal(await values(),'电量 · 5信号 · 2');
      await click(choice);
      assert.equal(await values(),'电量 · 0信号 · '+signal);
      assert.equal(await page.locator('#route').textContent(),'结局 · '+ending);
      assert.ok(await page.locator('#next').isDisabled());
      console.log(mode,choice,await values(),ending);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Playable HTML:',file);
} finally {await browser.close();}
