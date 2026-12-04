import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {decodeRgbaPng, encodeRgbaPng} from '../server/png-alpha.mjs';

// Start scripts/preview-copy.mjs on an unused port and pass its printed Copy path.
const [copyPath, evidencePath] = process.argv.slice(2);
assert(copyPath, 'Usage: node scripts/verify-refinery-drafts.mjs <preview-copy directory> [evidence directory]');
const copy = await realpath(copyPath);
const port = /^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert(port && dirname(copy) === await realpath('.tmp'), 'Use a preview-copy directory under this workspace .tmp');
const base = 'http://127.0.0.1:' + port;
const evidence = resolve(evidencePath || join(copy, 'refinery-evidence'));
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');
const browser = await chromium.launch({executablePath: process.env.GAL_STUDIO_TEST_CHROME || undefined});

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function image(width, height, pixel) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixels.set(pixel(x, y), (y * width + x) * 4);
  }
  return encodeRgbaPng({width, height, pixels});
}

const aPixel = x => x < 48 ? [180, 20, 15, 255] : [15, 160, 45, 255];
const bPixel = (x, y) => [x + 30, y + 40, 190, 255];
const originals = [image(96, 64, aPixel), image(100, 80, bPixel)];
const names = ['Refinery A', 'Refinery B'];
const outputs = ['Refinery A erased', 'Refinery B cropped'];
async function verify(failSecond) {
  const out = join(evidence, failSecond ? 'retry' : 'save-all');
  await mkdir(out, {recursive: true});
  const context = await browser.newContext({viewport: {width: 1500, height: 1100}});
  let page;
  try {
    const request = context.request;
    // Confirm the server's data directory before any project writes.
    const token = (await readFile(join(copy, 'initial-admin-token.txt'), 'utf8')).trim();
    assert((await request.post(base + '/api/auth/login', {data: {token}})).ok(), 'Preview login failed');
    const boot = await (await request.get(base + '/api/bootstrap?pi=skip')).json();
    assert.equal(await realpath(boot.storage.path), copy);
    const headers = {'X-Studio-Token': boot.token};
    const installed = await request.put(base + '/api/plugins/image-refinery', {data: {}, headers});
    assert(installed.ok(), `Install image-refinery: ${installed.status()} ${await installed.text()}`);
    const post = async (path, data) => {
      const response = await request.post(base + '/api/' + path, {data, headers});
      assert(response.ok(), `POST ${path}: ${response.status()} ${await response.text()}`);
      return response.json();
    };
    let project = await post('project-import?title=Refinery+drafts+browser+verification',
      await readFile(new URL('../resources/acceptance/g0-relay-project.json', import.meta.url)));
    const projectPath = '/api/projects/' + project.id;
    for (const [index, png] of originals.entries()) {
      project = await post('projects/' + project.id + '/library-upload', {
        revision: project.revision, kind: 'cg', filename: names[index] + '.png', base64: png.toString('base64')
      });
    }
    const originalsInLibrary = names.map(name => project.libraryAssets.find(item => item.name === name));
    assert(originalsInLibrary.every(Boolean), 'Both source images were uploaded');

    page = await context.newPage();
    page.setDefaultTimeout(8000);
    const ready = () => page.waitForFunction(() => document.querySelector('#save-status').title.startsWith('工程目录：'));
    const pickProject = page.locator('#project-select');
    const pane = name => page.locator(`.rail [data-pane="${name}"]`).click();
    const position = page.locator('#quicksave-button');
    const toast = page.locator('#toast');
    const selectProject = () => Promise.all([
      page.waitForResponse(response => response.url() === base + '/api/jobs?projectId=' + project.id),
      pickProject.selectOption(project.id)
    ]);
    if (failSecond) {
      // Open the editor while startup is still loading the module that builds its preview pane.
      const held = Promise.withResolvers();
      await page.route(base + '/text-workspace.mjs', async route => {
        await held.promise;
        await route.continue();
      });
      await page.goto(base, {waitUntil: 'commit'});
      try {
        await selectProject();
        assert.equal(await page.locator('#visual-preview-pane').count(), 0);
        await pane('ui');
        assert.equal(await page.locator('body').getAttribute('data-workspace-pane'), 'ui');
        assert.equal(await page.locator('#asset-composition-pane').count(), 0, 'Early editor opening does not create an orphan pane');
      } finally {
        held.resolve();
      }
      await ready();
      if (await pickProject.inputValue() !== project.id) await selectProject();
      await pane('ui');
      assert.equal(await page.locator('#asset-composition-pane').count(), 1);
      await pane('story');
      assert.equal(await page.locator('#asset-composition-pane').count(), 0);
      await position.click();
      assert.equal(await toast.textContent(), '播放位置已保存');
      await page.screenshot({path: join(out, 'startup-position.png'), animations: 'disabled'});
      await page.unroute(base + '/text-workspace.mjs');
    } else {
      await page.goto(base);
      await ready();
      if (await pickProject.inputValue() !== project.id) await selectProject();
    }
    const overlay = page.locator('#refinery-overlay');
    const info = page.locator('#refinery-info');
    const waitForImage = async name => {
      await overlay.waitFor();
      await page.waitForFunction(name => {
        const status = document.querySelector('#refinery-info').textContent;
        return status.startsWith(name + ' · ') && !status.includes('正在载入处理器');
      }, name);
      return info.textContent();
    };
    const open = async name => {
      await page.locator('.ui-asset-card').filter({has: page.getByText(name, {exact: true})})
        .locator('[data-ui-refine]').click();
      return waitForImage(name);
    };
    const all = page.locator('#save-all-button');
    const drafts = page.locator('#refinery-drafts');
    const draftLinks = drafts.locator('.refinery-draft-link');
    const receipt = page.locator('#refinery-receipt');
    const readProject = async () => (await request.get(base + projectPath)).json();
    const submit = async () => {
      await all.click();
      await page.waitForFunction(() => !document.querySelector('#save-all-button').disabled);
    };

    await pane('ui');
    await open(names[0]);
    await page.locator('#refinery-tool').selectOption('wand');
    await page.locator('#refinery-zoom').selectOption('2');
    await overlay.click({position: {x: 30, y: 30}});
    await page.locator('#refinery-remove').click();
    await page.locator('#refinery-name').fill(outputs[0]);
    assert.match(await info.textContent(), /待保存/);

    await open(names[1]);
    await page.locator('#refinery-tool').selectOption('crop');
    await page.locator('#refinery-zoom').selectOption('2');
    await overlay.scrollIntoViewIfNeeded();
    const box = await overlay.boundingBox();
    assert(box);
    const x = box.x + 21, y = box.y + 17;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y + 60, {steps: 8});
    await page.mouse.up();
    await page.locator('#refinery-crop').click();
    await page.locator('#refinery-name').fill(outputs[1]);
    assert.match(await info.textContent(), /40 × 30 · 待保存/);

    await pane('story');
    await position.click();
    const positionNotice = await toast.textContent();
    assert.match(positionNotice, /播放位置已保存.*工程仍有未保存/);
    assert.equal(await position.getAttribute('data-unsaved'), 'true');
    assert.equal(await all.textContent(), '一键保存所有改动 · 2');
    assert.equal((await readProject()).revision, project.revision, 'Position-only save leaves project revision untouched');
    await page.screenshot({path: join(out, 'position-only-pending.png'), animations: 'disabled'});

    await pane('ui');
    assert.deepEqual(await draftLinks.allTextContents(), outputs, 'Position-only save retains both named workbench drafts');
    for (const [index, name] of names.entries()) {
      const draft = drafts.getByRole('button', {name: outputs[index], exact: true});
      await draft.click();
      assert.match(await waitForImage(name), /待保存/);
      assert.equal(await draft.getAttribute('aria-current'), 'true');
      assert.equal(await page.locator('#refinery-name').inputValue(), outputs[index]);
    }
    await page.screenshot({path: join(out, 'named-drafts.png'), animations: 'disabled'});
    const contrast = {};
    for (let mode = 0; mode < 2; mode++) {
      const scheme = await page.locator('html').getAttribute('data-theme');
      const ratios = await draftLinks.evaluateAll(buttons => buttons.map(button => {
        const style = getComputedStyle(button);
        const luminance = color => color.match(/\d+/g).slice(0, 3).map(Number).reduce((sum, value, index) => {
          const channel = value / 255;
          const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          return sum + linear * [0.2126, 0.7152, 0.0722][index];
        }, 0);
        const [darker, lighter] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b);
        return (lighter + 0.05) / (darker + 0.05);
      }));
      assert(ratios.length === 2 && ratios.every(ratio => ratio >= 4.5), 'Draft buttons are readable in both themes');
      contrast[scheme] = ratios;
      await page.locator('#theme-toggle').click();
    }
    assert.deepEqual(Object.keys(contrast).sort(), ['dark', 'light']);

    const editPath = projectPath + '/image-edit';
    const sourceIds = originalsInLibrary.map(item => item.kind + ':' + item.asset.filename);
    const saves = [];
    page.on('response', response => {
      if (new URL(response.url()).pathname !== editPath) return;
      saves.push({source: response.request().postDataJSON().sourceAssetId, status: response.status()});
    });
    let partialReceipt, finalReceipt;
    if (failSecond) {
      await page.route(base + editPath, route => {
        if (route.request().postDataJSON().sourceAssetId !== sourceIds[1]) return route.continue();
        return route.fulfill({status: 503, json: {error: 'Forced second refinery save failure'}});
      });
      await submit();
      assert.deepEqual(saves, [{source: sourceIds[0], status: 200}, {source: sourceIds[1], status: 503}]);
      assert.equal(await position.getAttribute('data-unsaved'), 'true');
      assert.equal(await all.textContent(), '一键保存所有改动 · 1');
      assert.deepEqual(await draftLinks.allTextContents(), [outputs[1]]);
      partialReceipt = await receipt.textContent();
      assert.equal(await receipt.isVisible(), true);
      assert.match(partialReceipt, /本次已另存 1 项：Refinery A erased/);
      assert.match(partialReceipt, /保存失败：Refinery B cropped/);
      const partial = await readProject();
      assert.equal(partial.revision, project.revision + 1);
      assert.deepEqual(partial.libraryAssets.filter(item => item.asset.source === 'image-edit').map(item => item.name), [outputs[0]]);
      assert.match(await open(names[0]), /已另存 · Refinery A erased/);
      await drafts.getByRole('button', {name: outputs[1], exact: true}).click();
      assert.match(await waitForImage(names[1]), /40 × 30 · 待保存/);
      await page.screenshot({path: join(out, 'partial-save.png'), animations: 'disabled'});
      await page.unroute(base + editPath);
      await submit();
      assert.deepEqual(saves.slice(2), [{source: sourceIds[1], status: 200}], 'Retry saves only the remaining draft');
      finalReceipt = await receipt.textContent();
      assert.match(finalReceipt, /本次已另存 1 项：Refinery B cropped/);
    } else {
      await submit();
      assert.deepEqual(saves, sourceIds.map(source => ({source, status: 200})), await toast.textContent());
      finalReceipt = await receipt.textContent();
      assert.match(finalReceipt, /本次已另存 2 项：/);
      assert(outputs.every(name => finalReceipt.includes(name)), finalReceipt);
    }
    assert.equal(await receipt.isVisible(), true);
    assert.equal(await drafts.isVisible(), false);
    assert.equal(await position.getAttribute('data-unsaved'), 'false');
    assert.equal(await all.textContent(), '一键保存所有改动');
    for (const [index, name] of names.entries()) {
      assert((await open(name)).endsWith(' · 已另存 · ' + outputs[index]));
    }
    await pane('story');
    await position.click();
    assert.equal(await toast.textContent(), '播放位置已保存');
    assert.equal((await readProject()).revision, project.revision + 2);
    await pane('ui');
    assert.equal(await receipt.textContent(), finalReceipt, 'Position-only save preserves the last refinement receipt');
    await page.screenshot({path: join(out, 'save-receipt.png'), animations: 'disabled'});

    // A fresh page can reopen both PNGs using the persisted asset library.
    await page.reload();
    await ready();
    await pane('ui');
    const saved = await readProject();
    assert.equal(saved.revision, project.revision + 2);
    const edits = saved.projectEvents.filter(event => event.type === 'asset.image.edited');
    assert.equal(edits.length, 2);
    const expected = [image(96, 64, x => x < 48 ? [0, 0, 0, 0] : aPixel(x)),
      image(40, 30, (x, y) => bPixel(x + 10, y + 8))];
    const artifacts = [];
    for (const [index, name] of outputs.entries()) {
      const source = originalsInLibrary[index];
      const originalResponse = await request.get(base + source.asset.url);
      assert.deepEqual(await originalResponse.body(), originals[index], 'Original PNG is preserved');
      const entry = saved.libraryAssets.find(item => item.name === name);
      assert(entry, `${name} is registered in the reopened project`);
      assert.equal(entry.asset.source, 'image-edit');
      assert.equal(entry.asset.derivedFrom.filename, source.asset.filename);
      assert(edits.some(event => event.data.libraryId === entry.id &&
        event.data.sourceProjectId === project.id && event.data.sourceAssetId === source.kind + ':' + source.asset.filename));
      const response = await request.get(base + entry.asset.url);
      assert(response.ok());
      const bytes = await response.body();
      assert.equal(digest(bytes), entry.asset.hash);
      assert.deepEqual(decodeRgbaPng(bytes), decodeRgbaPng(expected[index]), `${name} pixels`);
      assert.equal(entry.asset.alpha.transparentPixels, index === 0 ? 48 * 64 : 0);
      assert.match(await open(name), /已载入/);
      await page.screenshot({path: join(out, `reopened-${index ? 'crop' : 'erase'}.png`), animations: 'disabled'});
      await writeFile(join(out, name + '.png'), bytes);
      artifacts.push({name, source: source.asset.filename, filename: entry.asset.filename, alpha: entry.asset.alpha});
    }
    await writeFile(join(out, 'verification.json'), JSON.stringify({browser: browser.version(), copy, port, projectId: project.id,
      ...(failSecond ? {earlyWorkbenchOpen: {orphanPanes: 0, positionMouseClick: true}} : {}),
      positionNotice, partialReceipt, finalReceipt, edits: saves, contrast, artifacts}, null, 2) + '\n');
    console.log('Chrome verified refinery ' + (failSecond ? 'partial save and retry' : 'one-click save') + '. ' + out);
  } catch (error) {
    await page?.screenshot({path: join(out, 'failure.png'), animations: 'disabled'}).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

try {
  await verify(false);
  await verify(true);
} finally {
  await browser.close();
}
