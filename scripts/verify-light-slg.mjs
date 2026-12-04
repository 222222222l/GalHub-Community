import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [releaseDirectory, copyDirectory] = process.argv.slice(2);
assert.ok(releaseDirectory,'Usage: node scripts/verify-light-slg.mjs <release-directory> [preview-copy-directory]');
const release = resolve(releaseDirectory);
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium,request} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');
const launch = {headless:true,executablePath:process.env.GAL_STUDIO_TEST_CHROME || undefined,viewport:{width:1280,height:860}};
const internet = /^(https?|wss?):/i;

async function preparePreview() {
  const copy = resolve(copyDirectory);
  const port = /^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
  assert.ok(port && dirname(copy) === resolve('.tmp'),'Use a workspace scripts/preview-copy.mjs directory');
  const origin = 'http://127.0.0.1:'+port;
  const api = await request.newContext({baseURL:origin});
  async function checked(response, status) {
    assert.equal(response.status(),status,await response.text());
    return response.json();
  }
  try {
    const token = (await readFile(join(copy,'initial-admin-token.txt'),'utf8')).trim();
    await checked(await api.post('/api/auth/login',{data:{token}}),200);
    const boot = await checked(await api.get('/api/bootstrap?pi=skip'),200);
    assert.equal(resolve(boot.storage.path),copy);
    const headers = {'X-Studio-Token':boot.token};
    const catalog = await checked(await api.get('/api/plugins'),200);
    const plugin = catalog.plugins.find(item => item.id === 'light-slg');
    assert.ok(plugin);
    const installed = await checked(await api.put('/api/plugins/light-slg',{headers,data:{version:plugin.version}}),200);
    assert.equal(installed.plugins.find(item => item.id === plugin.id).status,'ready');
    const project = await checked(await api.post('/api/project-import',{headers,data:await readFile(join(release,'light-slg.galgame'))}),201);
    const instance = project.mechanics.modules.find(module => module.pluginId === 'light-slg');
    assert.equal(instance.capabilityId,'gameplay.light-slg');
    const preview = await checked(await api.post('/api/projects/'+project.id+'/preview',{
      headers,data:{revision:project.revision,sessionId:instance.sessionId},
    }),200);
    return {url:origin+preview.url,cookies:(await api.storageState()).cookies,author:{origin,projectId:project.id}};
  } finally {
    await api.dispose();
  }
}

async function checkColors(panel) {
  const colors = await panel.evaluate(async element => {
    const ancestors = [];
    for (let current = element; current; current = current.parentElement) ancestors.push(current);
    await Promise.allSettled(ancestors.flatMap(node => node.getAnimations()).filter(animation =>
      Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished));
    function rgb(value) {
      const channels = value.match(/[\d.]+/g)?.map(Number);
      if (!channels || channels.length !== 3) throw new Error('Expected an opaque color: '+value);
      return channels;
    }
    const paint = node => {
      for (let current = node; current; current = current.parentElement) {
        const style = getComputedStyle(current);
        if (style.opacity !== '1' || style.filter !== 'none') {
          throw new Error(`${node.textContent} is affected by ${current.tagName}#${current.id} opacity ${style.opacity}, filter ${style.filter}`);
        }
      }
      const style = getComputedStyle(node);
      let surface = node;
      while (getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement;
      return {text:node.textContent, foreground:rgb(style.webkitTextFillColor),background:rgb(getComputedStyle(surface).backgroundColor),
        outline:style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2 && node.matches(':focus-visible')
          ? [rgb(style.outlineColor),rgb(getComputedStyle(node.parentElement.closest('[data-light-slg]')).backgroundColor)]:null};
    };
    return Array.from(element.querySelectorAll('h2, dt, dd, p, button, button strong, button span')).map(paint);
  });
  const luminance = rgb => rgb.map(channel => channel/255).map(value => value <= 0.04045 ? value/12.92 : ((value+0.055)/1.055)**2.4)
    .reduce((sum,value,index) => sum+[0.2126,0.7152,0.0722][index]*value,0);
  const ratio = (first,second) => {
    const a = luminance(first), b = luminance(second);
    return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
  };
  const text = colors.map(({text,foreground,background}) => {
    const value = ratio(foreground,background);
    assert.ok(value >= 4.5,`${text} has text contrast ${value.toFixed(2)}:1`);
    return value;
  });
  const outline = colors.find(row => row.outline)?.outline;
  const focus = outline ? ratio(...outline) : undefined;
  if (outline) assert.ok(focus >= 3,`Focus ring contrast ${focus.toFixed(2)}:1`);
  return {text:Math.min(...text),focus};
}

async function play({url,cookies=[],author}, offline) {
  const profile = await mkdtemp(join(tmpdir(),'galhub-light-slg-browser-'));
  const requests = [], errors = [];
  let context, page;
  async function open() {
    context = await chromium.launchPersistentContext(profile,{...launch,offline,serviceWorkers:'block'});
    if (offline) {
      assert.deepEqual(await context.cookies(),[]);
      await context.route(internet, route => route.abort('internetdisconnected'));
      context.on('request', item => { if (internet.test(item.url())) requests.push(item.url()); });
      await context.addInitScript(() => {
        window.lightSlgNetworkViolations = [];
        addEventListener('securitypolicyviolation', event => {
          if (/^(https?|wss?):/i.test(event.blockedURI)) window.lightSlgNetworkViolations.push(event.blockedURI);
        });
      });
    } else await context.addCookies(cookies);
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    if (offline) page.on('websocket', socket => requests.push(socket.url()));
    page.setDefaultTimeout(10000);
    await page.goto(url);
    assert.equal(await page.title(),'潮汐前哨');
    if (offline) assert.deepEqual(await page.evaluate(() => [location.protocol,navigator.onLine]),['file:',false]);
  }
  async function close() {
    if (offline) requests.push(...await page.evaluate(() => window.lightSlgNetworkViolations));
    await context.close();
    context = undefined;
  }
  const panel = () => page.locator('[data-light-slg]');
  const control = id => panel().locator('[data-slg-action="'+id+'"]');
  const fallback = (action,id) => page.locator(`#game-ui-layer button[data-action="${action}"]:visible, #${id}:visible`);
  async function start() {
    await fallback('new','ui-fallback').click();
    const story = JSON.parse(await page.locator('#story-data').textContent());
    const instance = story.mechanics.modules.find(module => module.pluginId === 'light-slg');
    assert.equal(story.gameplayDefinitions[instance.capabilityId].runtime,'package/v1');
    for (let count=0; count<2; count++) {
      await page.waitForFunction(() => document.querySelector('#text').textContent === document.querySelector('#text').getAttribute('aria-label'));
      await page.locator('#next').click();
    }
    await panel().waitFor();
    return {instance,key:'gal-'+(offline?'published':'preview')+'-'+story.projectId+'-'+story.sessionId+':quick'};
  }
  const state = async () => ({watch:await panel().locator('h2').textContent(),
    totals:await panel().locator('dd').allTextContents(), message:await panel().getByRole('status').textContent(),
    pressed:await panel().locator('[aria-pressed=true]').evaluateAll(nodes => nodes[0]?.dataset.slgAction ?? null)});
  async function save(key) {
    await fallback('quicksave','save').click();
    const dialog = page.getByRole('dialog',{name:'快速存档',exact:true});
    await dialog.getByText('已保存当前游戏位置。').waitFor();
    const saved = await page.evaluate(name => JSON.parse(localStorage.getItem(name)),key);
    await dialog.getByRole('button',{name:'关闭',exact:true}).click();
    return saved;
  }
  async function settled(id) {
    await control(id).click();
    await control('settle').click();
  }
  async function ending(name) {
    const dialog = page.getByRole('dialog',{name:name+' · END 达成',exact:true});
    await dialog.waitFor();
    assert.equal(await page.locator('#route').textContent(),'结局 · '+name);
    await dialog.getByRole('button',{name:'关闭',exact:true}).click();
  }

  async function verifyTrial() {
    await page.goto(author.origin);
    await page.waitForFunction(() => document.body.dataset.workspacePane);
    if (await page.locator('#project-select').inputValue() !== author.projectId) {
      await Promise.all([
        page.waitForResponse(response => response.url().endsWith('/api/jobs?projectId='+author.projectId)),
        page.locator('#project-select').selectOption(author.projectId),
      ]);
    }
    await page.locator('.rail [data-pane="data"]').click();
    await page.getByRole('button',{name:'编辑绑定',exact:true}).click();
    await page.locator('#module-try').click();
    await panel().waitFor();
    assert.ok(await control('settle').isDisabled());
    const measurements = [await checkColors(panel())];
    await control('repair').focus();
    await page.keyboard.press('Tab');
    assert.equal(await control('light').evaluate(el => el.matches(':focus-visible')),true);
    measurements.push(await checkColors(panel()));
    assert.ok(measurements.at(-1).focus >= 3);
    await settled('repair');
    assert.equal((await state()).watch,'第 2 / 3 班');
    assert.ok(await control('repair').isDisabled());
    assert.ok(await control('light').isDisabled());
    measurements.push(await checkColors(panel()));
    await settled('gather');
    assert.equal((await state()).watch,'第 3 / 3 班');
    await settled('light');
    assert.equal(await page.locator('#module-trial').textContent(),'试玩结果 · 今夜照常靠岸');
    return measurements;
  }

  try {
    await open();
    const {instance,key} = await start();
    assert.deepEqual((await state()).totals,['4','1 / 3','0 / 2']);
    assert.ok(await control('settle').isDisabled());
    const colors = [await checkColors(panel())];
    await control('repair').hover();
    colors.push(await checkColors(panel()));
    await page.mouse.move(0,0);
    await control('repair').focus();
    await page.keyboard.press('Tab');
    assert.equal(await control('light').evaluate(el => el.matches(':focus-visible')),true);
    colors.push(await checkColors(panel()));
    assert.ok(colors.at(-1).focus >= 3);
    await settled('repair');
    assert.ok(await control('repair').isDisabled());
    assert.ok(await control('light').isDisabled());
    colors.push(await checkColors(panel()));
    await control('gather').click();
    colors.push(await checkColors(panel()));
    const planned = await state();
    assert.equal(planned.watch,'第 2 / 3 班');
    assert.deepEqual(planned.totals,['1','3 / 3','0 / 2']);
    assert.equal(planned.pressed,'gather');
    const receipt = (await save(key)).mechanicsState.modules[instance.id];
    assert.deepEqual(receipt.data,{settled:1,supplies:1,levee:3,beacon:0,planned:'gather',last:'repair'});
    assert.equal(receipt.sequence,3);

    const trial = author ? await verifyTrial() : null;
    await close();
    await open();
    await start();
    await fallback('quickload','quickload').click();
    assert.deepEqual(await state(),planned);
    assert.deepEqual((await save(key)).mechanicsState.modules[instance.id],receipt);
    await control('settle').click();
    assert.equal((await state()).watch,'第 3 / 3 班');
    assert.deepEqual((await state()).totals,['3','3 / 3','0 / 2']);
    await settled('light');
    await ending('今夜照常靠岸');
    const final = (await save(key)).mechanicsState.modules[instance.id];
    assert.deepEqual(final.data,{settled:3,supplies:1,levee:3,beacon:2,planned:null,last:'light'});
    assert.equal(final.done,true);
    const endings = {'今夜照常靠岸':final.data};
    if (offline) {
      for (const [name, moves, totals] of [
        ['堤内的灯',['repair','gather','gather'],[5,3,0]],
        ['沿坡上行',['light','gather','light'],[2,1,4]],
      ]) {
        await fallback('title','title-screen').click();
        await start();
        for (const move of moves) await settled(move);
        await ending(name);
        const route = (await save(key)).mechanicsState.modules[instance.id];
        assert.equal(route.done,true);
        assert.deepEqual([route.data.supplies,route.data.levee,route.data.beacon],totals);
        endings[name] = route.data;
      }
    }
    await close();
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[]);
    return {receipt,final,endings,colors,requests,trial};
  } finally {
    await context?.close();
    await rm(profile,{recursive:true,force:true});
  }
}

const offline = await play({url:pathToFileURL(join(release,'light-slg.html')).href},true);
const preview = copyDirectory ? await play(await preparePreview(),false) : null;
if (preview) {
  assert.deepEqual(preview.receipt,offline.receipt);
  assert.deepEqual(preview.final,offline.final);
}
const sha256 = async filename => createHash('sha256').update(await readFile(join(release,filename))).digest('hex');
const artifacts = {htmlSha256:await sha256('light-slg.html'),packageSha256:await sha256('light-slg.galgame')};
console.log(JSON.stringify({artifacts,offline,preview},null,2));
