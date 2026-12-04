import assert from 'node:assert/strict';
import {readFile, realpath, mkdir} from 'node:fs/promises';
import {resolve,join,dirname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';

// Supply the two .galgame files built by scripts/build-gameplay-example.mjs from
// examples/acceptance/resource-allocation.json and field-investigation.json, respectively.
const [copy, strategyFile, investigationFile, output] = process.argv.slice(2);
assert(copy && strategyFile && investigationFile, 'Usage: verify-gameplay-tables.mjs <preview-copy> <strategy.galgame> <investigation.galgame> [evidence]');
const dataDir = await realpath(copy), port = /^preview-(\d+)-\d+$/.exec(basename(dataDir))?.[1];
assert(port && dirname(dataDir) === await realpath('.tmp'), 'Use an isolated preview-copy in this workspace');
const origin = 'http://127.0.0.1:' + port, evidence = resolve(output || join(dataDir,'gameplay-table-evidence'));
await mkdir(evidence,{recursive:true});
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');
const browser = await chromium.launch({headless:true,executablePath:process.env.GAL_STUDIO_TEST_CHROME || undefined});
try {
  const context=await browser.newContext({viewport:{width:1440,height:900}}), api=context.request;
  async function json(response,status) {
    assert.equal(response.status(),status,await response.text());
    return response.json();
  }
  const token=(await readFile(join(dataDir,'initial-admin-token.txt'),'utf8')).trim();
  await json(await api.post(origin+'/api/auth/login',{data:{token}}),200);
  const boot=await json(await api.get(origin+'/api/bootstrap?pi=skip'),200);
  assert.equal(resolve(boot.storage.path),dataDir);
  const headers={'X-Studio-Token':boot.token};
  for (const [plugin,file] of [['light-slg',strategyFile],['investigation-puzzle',investigationFile]]) {
    await json(await api.put(origin+'/api/plugins/'+plugin,{headers,data:{version:'1.1.0'}}),200);
    const packet=await readFile(resolve(file));
    const project=await json(await api.post(origin+'/api/project-import',{headers,data:packet}),201);
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(10000);
    await page.goto(origin);
    await page.locator('#project-select').selectOption(project.id);
    await page.locator('.rail [data-pane="data"]').click();
    await page.getByRole('button',{name:'编辑绑定',exact:true}).click();
    const add=async(list,values) => {
      const table=page.locator('[data-module-list="'+list+'"]');
      await table.locator('[data-list-add]').click();
      const row=table.locator('[data-list-row]').last();
      for (const [key,value] of Object.entries(values)) {
        const input=row.locator('[data-column="'+key+'"]');
        if(await input.evaluate(node=>node.tagName)==='SELECT') await input.selectOption(value);
        else await input.fill(String(value));
      }
    };
    if(plugin==='light-slg') {
      await page.getByText('资源与行动',{exact:true}).click();
      await add('resources',{id:'reserve',name:'备用电池',initial:2,limit:3});
      await page.getByText('结果与条件',{exact:true}).click();
      await add('results',{id:'sleep',name:'暂停观测'});
      await page.locator('[data-module-list="results"] [data-list-row]').last().locator('[data-list-up]').click();
      await add('resultConditions',{result:'sleep',resource:'energy',operator:'eq',value:0});
      assert.equal(await page.locator('#module-exits [data-exit-id="complete"] select[id^=module-route]').inputValue(),'shot');
      assert.equal(await page.locator('#module-exits [data-exit-id="sleep"] input').inputValue(),'暂停观测');
      await page.locator('#module-exits [data-exit-id="sleep"] input').fill('收队');
      const datalist=page.locator('#module-ref-resources option[value="reserve"]');
      assert.equal(await datalist.textContent(),'备用电池');
      const key = page.locator('[data-module-list="results"] [data-column="id"]').nth(3);
      assert.equal(await key.inputValue(),'sleep');
      await key.fill('pause');
      assert.equal(await page.locator('#module-exits [data-exit-id="pause"] input').inputValue(),'收队');
      await page.locator('[data-module-list="resultConditions"] [data-column="result"]').last().fill('pause');
      await page.locator('#module-try').click();
      assert.equal(await page.locator('#module-trial [data-resource="reserve"]').textContent(),'2 / 3');
    } else {
      await page.getByText('热点与证据',{exact:true}).click();
      await add('hotspots',{id:'door',name:'入口',x:64,y:45,clue:'门后的木板夹着一枚检验章。'});
      await add('evidence',{id:'stamp',name:'检验章',hotspot:'door',role:'optional'});
      await page.locator('#module-try').click();
      const trial=page.locator('#module-trial');
      assert.equal(await trial.locator('[data-hotspot="door"]').evaluate(node=>node.style.left),'64%');
      await trial.locator('[data-hotspot="door"]').click();
      assert.equal(await trial.locator('[data-item="stamp"]').textContent(),'检验章');
    }
    await page.screenshot({path:join(evidence,plugin+'-trial.png')});
    await page.locator('#module-save').click();
    await page.locator('#module-save').waitFor({state:'hidden'});
    const result=await json(await api.get(origin+'/api/projects/'+project.id),200);
    const [binding]=result.mechanics.modules;
    if(plugin==='light-slg') {
      assert.equal(binding.params.resources.at(-1).id,'reserve');
      assert.deepEqual(binding.exits.at(-2),{outcome:'pause',ending:'收队'});
      assert.equal(binding.exits.at(-1).outcome,'close');
      assert.deepEqual(binding.exits[0],project.mechanics.modules[0].exits[0]);
    } else {
      assert.equal(binding.params.hotspots.at(-1).x,64);
      assert.equal(binding.params.evidence.at(-1).hotspot,'door');
    }
    await json(await api.post(origin+'/api/projects/'+project.id+'/preview',{headers,data:{
      revision:result.revision, sessionId:binding.sessionId,
    }}),200);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(plugin+': edited row(s), browser trial, saved and reopened project preview');
  }
} finally {
  await browser.close();
}
