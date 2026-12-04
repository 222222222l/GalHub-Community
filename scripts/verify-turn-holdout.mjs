// Browser acceptance on a disposable scripts/preview-copy.mjs data directory.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const copy=resolve(process.argv[2]||''), port=/^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert.ok(port && dirname(copy)===resolve('.tmp'),'Pass a local preview-copy directory');
const base='http://127.0.0.1:'+port,driver=process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium}=await import(driver?pathToFileURL(resolve(driver)).href:'playwright');
const browser=await chromium.launch({executablePath:process.env.GAL_STUDIO_TEST_CHROME||undefined});
try{
  const context=await browser.newContext({viewport:{width:1500,height:960}}),api=context.request;
  const token=(await readFile(join(copy,'initial-admin-token.txt'),'utf8')).trim();
  assert.ok((await api.post(base+'/api/auth/login',{data:{token}})).ok());
  const boot=await (await api.get(base+'/api/bootstrap?pi=skip')).json();
  assert.equal(resolve(boot.storage.path),copy);
  const headers={'X-Studio-Token':boot.token};
  const imported=await api.post(base+'/api/project-import',{headers,data:await readFile(new URL('../resources/acceptance/g2-holdout-project.json',import.meta.url))});
  assert.equal(imported.status(),201,await imported.text());
  const project=await imported.json(),sid=project.sessions[0].id,path=base+'/api/projects/'+project.id;
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const arena=page.locator('[data-encounter="holdout"]');
  const act=async(actor,move,target)=>{
    await arena.getByLabel('守卫',{exact:true}).selectOption(actor);
    await arena.getByLabel('行动',{exact:true}).selectOption(move);
    await arena.getByLabel('目标',{exact:true}).selectOption(target);await click('执行行动');
  };
  async function products(revision,filename){
    const preview=await api.post(path+'/preview',{headers,data:{revision,sessionId:sid}});
    assert.ok(preview.ok(),await preview.text());
    const response=await api.get(path+'/export?sessionId='+sid);assert.ok(response.ok());
    const file=join(copy,filename);await writeFile(file,await response.body());
    return [base+(await preview.json()).url,pathToFileURL(file).href];
  }
  const lobby=async()=>{
    await page.goto(base);await page.waitForFunction(()=>document.body.dataset.workspacePane);
    if(await page.locator('#project-select').inputValue()!==project.id)
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/jobs?projectId='+project.id)),page.locator('#project-select').selectOption(project.id)]);
  };
  await lobby();await page.locator('.rail [data-pane="workflows"]').click();await page.locator('#workshop-plugins').click();
  await page.locator('#plugin-cards article').filter({hasText:'回合制对抗'}).waitFor();
  if(await page.getByRole('button',{name:'安装回合制对抗',exact:true}).count())await click('安装回合制对抗');
  await page.getByRole('button',{name:'卸载回合制对抗',exact:true}).waitFor();await page.locator('#modal-close').click();
  const urls=await products(project.revision,'G2-holdout.html');
  async function start(url){await page.goto(url);await click('开始游戏');await arena.waitFor();}
  const ending=async name=>{await page.waitForFunction(name=>document.getElementById('route').textContent==='结局 · '+name,name);};
  for(const [i,url] of urls.entries()){
    await context.setOffline(i===1);
    await start(url);await act('ally0','attack','foe0');await page.locator('#save').click();await click('关闭');
    await act('ally0','attack','foe0');await page.reload();await click('开始游戏');await page.locator('#quickload').click();
    assert.match(await arena.locator('[data-roster="foe"]').textContent(),/前锋 2\/4/);
    assert.match(await arena.locator('[data-roster="ally"]').textContent(),/鸢 5\/5 · 1 AP/);
    await act('ally0','attack','foe0');await act('ally1','attack','foe1');await act('ally1','attack','foe1');await ending('山路放晴');
    await start(url);for(let round=1;round<=3;round++){await act('ally0','guard','ally0');await click('结束回合');}
    await ending('车队穿过山口');
    await start(url);await click('结束回合');await click('结束回合');await ending('岗亭失联');
    console.log(i?'Offline HTML':'Preview','passed 3 exits and battle save/load');
  }
  await context.setOffline(false);await lobby();await page.locator('.rail [data-pane="data"]').click();await click('编辑绑定');
  const originalShot=await page.locator('#module-shot').inputValue();
  await page.getByText('我方行动',{exact:true}).click();await page.getByLabel('攻击消耗',{exact:true}).fill('2');
  await click('试玩当前配置');await act('ally0','attack','foe0');
  assert.match(await arena.locator('[data-roster="ally"]').textContent(),/鸢 5\/5 · 0 AP/);
  await click('结束回合');assert.match(await arena.textContent(),/第 2 \/ 3 回合/);
  const [saved]=await Promise.all([page.waitForResponse(r=>r.url()===path+'/mechanics'),click('保存绑定')]);
  assert.ok(saved.ok(),await saved.text());
  const edited=await products((await saved.json()).revision,'G2-edited.html');
  for(const [i,url] of edited.entries()){
    await context.setOffline(i===1);await start(url);await act('ally0','attack','foe0');
    await arena.getByLabel('守卫',{exact:true}).selectOption('ally0');
    assert.ok(await arena.getByLabel('行动',{exact:true}).locator('option[value="attack"]').isDisabled());
  }
  await context.setOffline(false);await lobby();await page.locator('.rail [data-pane="data"]').click();
  const remove=page.waitForResponse(r=>r.url()===path+'/mechanics');
  await click('移除绑定');assert.ok((await remove).ok());
  await click('绑定回合制对抗');
  await page.locator('#module-shot').selectOption(originalShot);
  for(const group of ['面板与回合','单位','我方行动']){
    const section=page.locator('details').filter({has:page.getByText(group,{exact:true})});
    await section.evaluate(element=>{element.open=true;});
  }
  await page.getByLabel('面板标题',{exact:true}).fill('小队演习');
  await page.getByLabel('回合上限',{exact:true}).fill('1');
  const table=id=>page.locator('[data-module-list="'+id+'"]');
  const row=(id,i)=>table(id).locator('[data-list-row]').nth(i);
  for(const [id,names] of [['allies',['领队','接应','观察员']],['foes',['目标一','目标二','目标三']]]){
    for(const [i,name] of names.entries()){
      if(i)await table(id).locator('[data-list-add]').click();
      await row(id,i).locator('[data-column="name"]').fill(name);
      if(id==='foes')await row(id,i).locator('[data-column="damage"]').fill('0');
    }
  }
  await table('moves').locator('[data-list-add]').click();
  await row('moves',3).locator('[data-column="name"]').fill('标记目标');
  await row('moves',3).locator('[data-column="amount"]').fill('3');
  await page.locator('#module-ending-1').fill('演习结束');
  await click('试玩当前配置');
  const battle=page.locator('[data-encounter="battle"]');
  async function mark(){
    await battle.getByLabel('行动单位',{exact:true}).selectOption('ally2');
    const move=battle.getByLabel('行动',{exact:true});
    await move.getByRole('option',{name:'标记目标 · 1 AP',exact:true}).waitFor({state:'attached'});
    await move.selectOption('move3');
    await battle.getByLabel('目标',{exact:true}).selectOption('foe2');
    await battle.getByRole('button',{name:'执行行动',exact:true}).click();
    assert.match(await battle.locator('[data-roster="foe"]').textContent(),/目标三 5\/8/);
  }
  await mark();
  const [custom]=await Promise.all([page.waitForResponse(r=>r.url()===path+'/mechanics'),click('保存绑定')]);
  assert.ok(custom.ok(),await custom.text());
  const customUrls=await products((await custom.json()).revision,'G2-custom-battle.html');
  for(const [i,url] of customUrls.entries()){
    await context.setOffline(i===1);await page.goto(url);await click('开始游戏');
    await battle.getByText('小队演习',{exact:true}).waitFor();
    await mark();await click('结束回合');await ending('演习结束');
  }
  console.log('Custom battle used the third unit and fourth action in editor, preview and offline HTML.');
  assert.deepEqual(errors,[]);console.log('Edited attack cost applied in editor trial, preview and offline HTML.');
  console.log('Verified',join(copy,'G2-holdout.html'));
}finally{await browser.close();}
