// Browser acceptance for the investigation release on a disposable preview copy.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const [copyArg, packageArg, htmlArg, evidenceArg] = process.argv.slice(2);
assert.ok(copyArg && packageArg && htmlArg,
  'Usage: node scripts/verify-investigation-puzzle.mjs <preview-copy> <release.galgame> <release.html> [evidence-directory]');
const copy = resolve(copyArg);
const port = /^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert.ok(port && dirname(copy) === resolve('.tmp'), 'Pass a local scripts/preview-copy.mjs directory');
const base = 'http://127.0.0.1:' + port;
const output = resolve(evidenceArg || join(copy, 'g4-evidence'));
const packageBytes = await readFile(resolve(packageArg));
const offlineUrl = pathToFileURL(resolve(htmlArg)).href;
const sample = JSON.parse(await readFile(new URL('../examples/investigation-puzzle/last-post.json', import.meta.url)));
const {pluginId, capabilityId} = sample;
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium, request} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');
const internetUrl = /^(https?|wss?):/i;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function expected(response, status) {
  assert.equal(response.status(), status, response.ok() ? response.url() : await response.text());
  return response;
}

async function preparePreview() {
  const api = await request.newContext({baseURL: base});
  try {
    const token = (await readFile(join(copy, 'initial-admin-token.txt'), 'utf8')).trim();
    await expected(await api.post('/api/auth/login', {data: {token}}), 200);
    const boot = await (await expected(await api.get('/api/bootstrap?pi=skip'), 200)).json();
    assert.equal(resolve(boot.storage.path), copy, 'Server storage differs from the disposable copy');
    const headers = {'X-Studio-Token': boot.token};
    const catalog = await (await expected(await api.get('/api/plugins'), 200)).json();
    const before = catalog.plugins.find(plugin => plugin.id === pluginId);
    assert.equal(before.capabilities[0].id, capabilityId);
    const pluginUrl = '/api/plugins/' + pluginId;
    const install = await (await expected(await api.put(pluginUrl, {headers, data: {version: before.version}}), 200)).json();
    assert.equal(install.plugins.find(plugin => plugin.id === pluginId).status, 'ready');
    const inspection = await (await expected(await api.post('/api/project-import/inspect', {headers, data: packageBytes}), 200)).json();
    const requirement = inspection.gameplayPlugins.find(item => item.pluginId === pluginId);
    assert.deepEqual([requirement.ready, requirement.bindings], [true, 1]);
    const project = await (await expected(await api.post('/api/project-import', {headers, data: packageBytes}), 201)).json();
    assert.equal(project.title, sample.title);
    const [puzzle] = project.mechanics.modules;
    assert.equal(puzzle.capabilityId, capabilityId);
    assert.deepEqual(puzzle.params, sample.params);
    assert.deepEqual(puzzle.exits.map(exit => exit.outcome), ['unlocked']);
    const refusal = await (await expected(await api.delete(pluginUrl, {headers, data: {version: before.version}}), 409)).json();
    assert.equal(refusal.pluginConflict.pluginId, pluginId);
    assert.ok(refusal.pluginConflict.projects.some(item => item.id === project.id));

    const path = '/api/projects/' + project.id;
    const save = async (revision, config) => (await expected(await api.post(path + '/mechanics', {headers, data: {revision, config}}), 200)).json();
    const makePreview = async revision => (await expected(await api.post(path + '/preview', {
      headers, data: {revision, sessionId: puzzle.sessionId}
    }), 200)).json();
    const config = structuredClone(project.mechanics);
    const edited = {hotspotX0: 66, hotspotY0: 14, hotspotName0: '临时分拣台', recipe: 'pair12'};
    Object.assign(config.modules[0].params, edited);
    const configured = await save(project.revision, config);
    assert.deepEqual(configured.mechanics.modules[0].params, config.modules[0].params);
    const editedPreview = await makePreview(configured.revision);
    const body = await (await expected(await api.get(editedPreview.url), 200)).text();
    const story = JSON.parse(body.match(/<script type="application\/json" id="story-data">(.*?)<\/script>/s)[1]);
    assert.deepEqual(story.mechanics.modules[0].params, config.modules[0].params);
    const restored = await save(configured.revision, project.mechanics);
    const preview = await makePreview(restored.revision);
    assert.equal(preview.revision, restored.revision);
    const {cookies} = await api.storageState();
    return {url: base + preview.url, cookies, puzzle, metadata: {projectId: project.id, catalogBefore: before.status,
      catalogAfter: 'ready', requirement, uninstallStatus: 409, originalRevision: project.revision,
      editedRevision: configured.revision, finalRevision: restored.revision, edited}};
  } finally {
    await api.dispose();
  }
}

function contrast(a, b) {
  function luminance(color) {
    const values = color.match(/[\d.]+/g).slice(0, 3).map(value => {
      const s = Number(value) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
  }
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

async function exercise({url, cookies = [], puzzle, mobile = false}) {
  const offline = url.startsWith('file:');
  const mode = mobile ? 'offline-mobile' : offline ? 'offline' : 'preview';
  const profile = await mkdtemp(join(copy, 'g4-chrome-'));
  const requests = [], errors = [];
  let context, page, saveKey;

  async function open() {
    context = await chromium.launchPersistentContext(profile, {headless: true, offline, serviceWorkers: 'block',
      executablePath: process.env.GAL_STUDIO_TEST_CHROME || undefined, hasTouch: mobile, isMobile: mobile,
      viewport: mobile ? {width: 390, height: 844} : {width: 1366, height: 900}});
    if (offline) {
      assert.deepEqual(await context.cookies(), []);
      await context.route(internetUrl, route => route.abort('internetdisconnected'));
      await context.addInitScript(() => {
        window.offlineViolations = [];
        addEventListener('securitypolicyviolation', event => {
          if (/^(https?|wss?):/i.test(event.blockedURI)) window.offlineViolations.push(event.blockedURI);
        });
      });
      context.on('request', req => { if (internetUrl.test(req.url())) requests.push(req.url()); });
    } else await context.addCookies(cookies);
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('websocket', socket => { if (offline) requests.push(socket.url()); });
    await page.goto(url);
    assert.equal(await page.title(), sample.title);
    if (offline) assert.deepEqual(await page.evaluate(() => [location.protocol, navigator.onLine]), ['file:', false]);
    const story = JSON.parse(await page.locator('#story-data').textContent());
    assert.equal(story.sessionId, puzzle.sessionId);
    assert.deepEqual(story.mechanics.modules[0].params, sample.params);
    saveKey = 'gal-' + (offline ? 'published' : 'preview') + '-' + story.projectId + '-' + puzzle.sessionId + ':quick';
  }

  async function close() {
    if (!context) return;
    try {
      if (offline && page && !page.isClosed()) requests.push(...await page.evaluate(() => window.offlineViolations));
    } finally {
      await context.close();
      context = null;
    }
  }

  const panel = () => page.locator('[data-investigation]');
  const find = selector => panel().locator(selector);
  const hotspot = index => find('[data-hotspot="hotspot' + index + '"]');
  const item = index => find('[data-item="hotspot' + index + '"]');
  const combine = () => find('[data-puzzle-combine]');
  const exit = () => find('[data-puzzle-exit]');
  const feedback = () => find('[data-puzzle-feedback]');
  const control = (action, id) => page.locator(`#game-ui-layer [data-action="${action}"]:visible, #${id}:visible`);
  const readSave = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);

  async function start() {
    const newButton = control('new', 'ui-fallback');
    await (mobile ? newButton.tap() : newButton.click());
    await panel().waitFor();
    assert.equal(await page.locator('#text').getAttribute('aria-label'), sample.intro.lines[0].text);
    for (const index of [0, 1, 2]) {
      const coordinates = await hotspot(index).evaluate(node => [node.style.left, node.style.top]);
      assert.deepEqual(coordinates, [sample.params['hotspotX' + index] + '%', sample.params['hotspotY' + index] + '%']);
    }
    assert.equal(await combine().isDisabled(), true);
    assert.equal(await exit().isDisabled(), true);
  }

  async function quicksave() {
    await control('quicksave', 'save').click();
    const dialog = page.getByRole('dialog', {name: '快速存档', exact: true});
    await dialog.getByText('已保存当前游戏位置。').waitFor();
    const {at, savedAt, ...position} = await readSave();
    assert.ok(at && savedAt);
    await dialog.getByRole('button', {name: '关闭', exact: true}).click();
    return position;
  }

  async function reachEnding() {
    await panel().waitFor({state: 'hidden'});
    const ending = sample.outcomes.unlocked;
    await page.getByRole('dialog', {name: ending.title + ' · END 达成', exact: true}).waitFor();
    assert.equal(await page.locator('#text').getAttribute('aria-label'), ending.lines[0].text);
    return ending.title;
  }

  async function measure(button, kind, state) {
    const colors = await button.evaluate(node => {
      const style = getComputedStyle(node);
      const backdrop = node.closest('[data-puzzle-map],[data-investigation]');
      const adjacent = getComputedStyle(backdrop);
      return {foreground: style.webkitTextFillColor, background: style.backgroundColor, opacity: style.opacity,
        outline: [style.outlineStyle, parseFloat(style.outlineWidth), style.outlineColor],
        backdrop: [adjacent.backgroundColor, ...adjacent.backgroundImage.matchAll(/\brgb\([^)]+\)/g)].map(String),
        hovered: node.matches(':hover'), focused: node.matches(':focus-visible'), disabled: node.disabled};
    });
    assert.deepEqual([colors.hovered, colors.focused, colors.disabled], [state === 'hover', state === 'focus', state === 'disabled']);
    assert.equal(colors.opacity, '1');
    assert.match(colors.background, /^rgb\(/, kind + ' does not have an opaque computed fill');
    const ratio = contrast(colors.foreground, colors.background);
    assert.ok(ratio >= 4.5, `${kind} ${state} text is ${ratio.toFixed(2)}:1`);
    let focusRatio;
    if (state === 'focus') {
      assert.equal(colors.outline[0], 'solid');
      assert.ok(colors.outline[1] >= 2);
      focusRatio = Math.min(...colors.backdrop.map(color => contrast(colors.outline[2], color)));
      assert.ok(focusRatio >= 3, `${kind} focus is ${focusRatio.toFixed(2)}:1`);
    }
    return {kind, state, ratio, focusRatio, ...colors};
  }

  async function measureEnabled(button, kind) {
    await page.mouse.move(0, 0);
    await button.blur();
    const normal = await measure(button, kind, 'normal');
    await button.hover();
    const hover = await measure(button, kind, 'hover');
    await page.mouse.move(0, 0);
    await button.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const focus = await measure(button, kind, 'focus');
    await button.blur();
    return [normal, hover, focus];
  }

  try {
    await open();
    assert.equal(await readSave(), null);
    await start();
    if (mobile) {
      const hits = [], swipes = [];
      const scrollport = page.locator('#published-choices');
      const input = await context.newCDPSession(page);
      async function tap(target, label) {
        const {x, y, width, height} = await scrollport.boundingBox();
        const center = async () => {
          const rect = await target.boundingBox();
          return [rect.x + rect.width / 2, rect.y + rect.height / 2];
        };
        let [hitX, hitY] = await center();
        for (let attempt = 0; attempt < 12 && (hitY < y + 3 || hitY > y + height - 3); attempt++) {
          const before = await scrollport.evaluate(node => node.scrollTop);
          const down = hitY > y + height - 3;
          const start = y + height * (down ? 0.8 : 0.2);
          const step = height * (down ? -0.10 : 0.10);
          const touch = (type, position) => input.send('Input.dispatchTouchEvent', {
            type, touchPoints: position === undefined ? [] : [{x: x + 5, y: position}]
          });
          await touch('touchStart', start);
          for (let move = 1; move <= 6; move++) {
            await touch('touchMove', start + step * move);
            await delay(25);
          }
          await delay(100);
          await touch('touchEnd');
          await delay(100);
          const after = await scrollport.evaluate(node => node.scrollTop);
          assert.notEqual(after, before, 'Touch swipe did not scroll to ' + label);
          swipes.push({label, before, after});
          [hitX, hitY] = await center();
        }
        assert.equal(await target.evaluate((node, [px, py]) => node.contains(document.elementFromPoint(px, py)), [hitX, hitY]), true, label + ' is obscured');
        await page.touchscreen.tap(hitX, hitY);
        hits.push(label);
      }
      const speaker = await page.locator('footer #speaker:visible, .ui-dialogue-region .dialogue-nameplate:visible').boundingBox();
      const rect = await scrollport.boundingBox();
      const gap = speaker.y - (rect.y + rect.height);
      assert.ok(gap >= 8, `Mobile dialogue overlaps the puzzle scrollport (gap ${gap}px)`);
      const header = await page.locator('main > header').boundingBox();
      const headerGap = rect.y - (header.y + header.height);
      assert.ok(headerGap >= 4, `Mobile header crowds the puzzle scrollport (gap ${headerGap}px)`);
      for (const index of [0, 1, 2]) {
        await tap(hotspot(index), 'hotspot' + index);
        assert.equal(await feedback().textContent(), sample.params['hotspotClue' + index]);
      }
      await page.screenshot({path: join(output, mode + '.png')});
      await tap(item(0), 'wrong first item');
      await tap(item(2), 'wrong second item');
      await tap(combine(), 'wrong combination');
      assert.equal(await feedback().textContent(), sample.params.wrongFeedback);
      await tap(item(1), 'correct first item');
      await tap(item(0), 'correct second item');
      await tap(combine(), 'correct combination');
      assert.equal(await feedback().textContent(), sample.params.successFeedback);
      assert.deepEqual(await find('[data-item]').allTextContents(), [sample.params.hotspotItem2, sample.params.combinedItem]);
      await page.screenshot({path: join(output, mode + '-inventory.png')});
      await tap(exit(), 'exit');
      const ending = await reachEnding();
      assert.ok(swipes.some(record => record.after > record.before), 'No mobile controls needed downward scrolling');
      await close();
      assert.deepEqual(requests, []);
      assert.deepEqual(errors, []);
      return {gap, headerGap, hits, swipes, ending, requests, errors};
    }

    const colors = await measureEnabled(hotspot(0), 'hotspot');
    colors.push(await measure(exit(), 'exit', 'disabled'), await measure(combine(), 'combine', 'disabled'));
    await hotspot(0).focus();
    await page.keyboard.press('Enter');
    assert.equal(await hotspot(0).evaluate(node => node === document.activeElement), true);
    assert.equal(await feedback().textContent(), sample.params.hotspotClue0);
    await page.keyboard.press('Enter');
    assert.equal(await find('[data-item]').count(), 1);
    await page.keyboard.press('Tab');
    assert.equal(await hotspot(1).evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('Space');
    await hotspot(2).click();
    assert.deepEqual(await find('[data-item]').allTextContents(), [0, 1, 2].map(index => sample.params['hotspotItem' + index]));
    colors.push(...await measureEnabled(item(0), 'item'));
    await item(0).click();
    colors.push(...await measureEnabled(item(0), 'selected item'));
    await item(2).click();
    await page.mouse.move(0, 0);
    colors.push(await measure(item(1), 'third item', 'disabled'), ...await measureEnabled(combine(), 'combine'));
    await combine().click();
    assert.equal(await feedback().textContent(), sample.params.wrongFeedback);
    assert.equal(await exit().isDisabled(), true);
    assert.equal(await find('[data-item][aria-pressed="true"]').count(), 0);
    assert.equal(await item(0).evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('Space');
    assert.equal(await item(0).getAttribute('aria-pressed'), 'true');
    const saved = await quicksave();
    assert.deepEqual(saved.mechanicsState.modules[puzzle.id].data, {
      investigated: ['hotspot0', 'hotspot1', 'hotspot2'], selected: ['hotspot0'], unlocked: false, feedback: 'select', activeHotspot: null
    });
    const persisted = await readSave();
    await close();
    await open();
    assert.deepEqual(await readSave(), persisted);
    await start();
    assert.equal(await find('[data-item]').count(), 0);
    await control('quickload', 'quickload').click();
    assert.equal(await item(0).getAttribute('aria-pressed'), 'true');
    assert.equal(await find('[data-visited="true"]').count(), 3);
    assert.equal(await find('.puzzle-clues li p').nth(2).textContent(), sample.params.hotspotClue2);
    assert.deepEqual(await quicksave(), saved);
    await item(1).click();
    await combine().focus();
    await page.keyboard.press('Enter');
    assert.equal(await exit().evaluate(node => node === document.activeElement), true);
    assert.equal(await feedback().textContent(), sample.params.successFeedback);
    const inventory = await find('[data-item]').allTextContents();
    assert.deepEqual(inventory, [sample.params.hotspotItem2, sample.params.combinedItem]);
    colors.push(...await measureEnabled(exit(), 'unlocked exit'));
    await page.screenshot({path: join(output, mode + '.png')});
    await exit().click();
    const ending = await reachEnding();
    await page.getByRole('button', {name: '关闭', exact: true}).click();
    const final = await quicksave();
    assert.equal(final.mechanicsState.modules[puzzle.id].done, true);
    assert.notEqual(final.sessionId, puzzle.sessionId);
    await close();
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    return {saved, final, ending, inventory, colors, requests, errors, browserRestarts: 1};
  } finally {
    await close();
    await rm(profile, {recursive: true, force: true, maxRetries: 4, retryDelay: 100});
  }
}

await mkdir(output, {recursive: true});
const {url, cookies, puzzle, metadata} = await preparePreview();
const preview = await exercise({url, cookies, puzzle});
const offline = await exercise({url: offlineUrl, puzzle});
const mobile = await exercise({url: offlineUrl, puzzle, mobile: true});
assert.deepEqual({saved: preview.saved, final: preview.final}, {saved: offline.saved, final: offline.final});
const evidence = join(output, 'investigation-verification.json');
await writeFile(evidence, JSON.stringify({workspace: metadata, package: {file: resolve(packageArg), sha256: sha256(packageBytes)},
  html: {file: resolve(htmlArg), sha256: sha256(await readFile(resolve(htmlArg)))}, preview, offline, mobile}, null, 2) + '\n');
console.log('Verified investigation in live preview and standalone HTML, including a full browser restart and completion by mobile touch.');
console.log('Evidence:', evidence);
