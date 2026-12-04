// Requires a fresh scripts/preview-copy.mjs workspace, Playwright, and Chrome.
import assert from 'node:assert/strict';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {encodeRgbaPng} from '../server/png-alpha.mjs';

const [copyPath, evidencePath] = process.argv.slice(2);
assert(copyPath, 'Usage: node scripts/verify-candidate-adoption.mjs <preview-copy directory> [evidence directory]');
const copy = await realpath(copyPath);
const port = /^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert(port && dirname(copy) === await realpath('.tmp'), 'Use a preview-copy directory under this workspace .tmp');
const base = 'http://127.0.0.1:' + port;
const evidence = resolve(evidencePath || join(copy, 'candidate-adoption-evidence'));
await mkdir(evidence, {recursive: true});
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');
const browser = await chromium.launch({headless: true, executablePath: process.env.GAL_STUDIO_TEST_CHROME || undefined});

function samplePng(left, right) {
  const width = 64, height = 32;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const color = x < width / 2 ? left : right;
    pixels.set([...color, 255], (y * width + x) * 4);
  }
  return encodeRgbaPng({width, height, pixels});
}

const portraitBytes = samplePng([195, 45, 80], [50, 136, 208]);
const shotBytes = samplePng([238, 133, 38], [56, 158, 104]);
const changedBytes = samplePng([104, 66, 172], [71, 168, 170]);
const portraitName = '验收立绘原图';
const portraitCandidateName = '验收立绘透明候选';
const shotName = '验收镜头原图';
const shotCandidateName = '验收镜头透明候选';
const characterId = 'candidate-character';
const variantId = 'focused', otherVariantId = 'neutral';
const errors = [];
let page;
try {
  const context = await browser.newContext({viewport: {width: 1500, height: 1100}});
  const request = context.request;
  const token = (await readFile(join(copy, 'initial-admin-token.txt'), 'utf8')).trim();
  const login = await request.post(base + '/api/auth/login', {data: {token}});
  assert(login.ok(), 'Preview login failed');
  const boot = await (await request.get(base + '/api/bootstrap?pi=skip')).json();
  assert.equal(await realpath(boot.storage.path), copy, 'Server uses the disposable copy');
  const headers = {'X-Studio-Token': boot.token};
  async function api(path, method = 'GET', data) {
    const response = await request.fetch(base + '/api/' + path, {method, data, headers});
    assert(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`);
    return response.json();
  }

  const pluginId = 'image-refinery';
  const imagePlugin = () => api('plugins').then(value => value.plugins.find(plugin => plugin.id === pluginId));
  if ((await imagePlugin()).status === 'not-installed') await api('plugins/' + pluginId, 'PUT', {});
  if ((await imagePlugin()).status === 'disabled') await api('plugins/' + pluginId + '/enabled', 'PUT', {enabled: true});
  assert.equal((await imagePlugin()).status, 'ready');

  let project = await api('projects', 'POST', {title: '图片候选采用浏览器验收', premise: '浏览器验收用合成工程。',
    style: '', characters: [{id: characterId, name: '顾星', description: '', appearance: ''}]});
  const path = 'projects/' + project.id;
  const sessionId = project.sessions[0].id;
  for (const title of ['采用目标镜头', '未选对照镜头']) {
    project = await api(path + '/manual', 'POST', {revision: project.revision, sessionId,
      scene: {title, location: '候选验收场景', lines: [{speaker: 'narrator', text: title}], choices: [],
        stateDelta: {}, continuation: true}});
  }
  const [turnId, otherTurnId] = project.sessions[0].frames.map(frame => frame.id);
  const upload = (action, state, kind, name, bytes, target) => api(path + '/' + action, 'POST', {
    revision: state.revision, kind, filename: name + '.png', base64: bytes.toString('base64'), ...target
  });
  for (const [id, label] of [[variantId, '专注'], [otherVariantId, '平静']]) {
    project = await upload('library-upload', project, 'portrait', portraitName, portraitBytes, {characterId, variant: {id, label}});
  }
  for (const shotId of [turnId, otherTurnId]) {
    project = await upload('upload', project, 'cg', shotName, shotBytes, {sessionId, turnId: shotId});
  }
  const library = (state, name) => state.libraryAssets.find(item => item.name === name);
  const portraitOriginal = library(project, portraitName).asset;
  const shotOriginal = library(project, shotName).asset;
  const variant = (state, id) => state.characters.find(character => character.id === characterId)
    .portraitVariants.find(item => item.id === id);
  const frame = (state, id) => state.sessions.find(session => session.id === sessionId).frames.find(shot => shot.id === id);
  const binding = (state, id) => frame(state, id).assets.cg?.filename;
  const verifyOriginal = async (item, bytes) => {
    const response = await request.get(base + item.url);
    assert(response.ok(), 'Original asset is still served: ' + item.filename);
    assert.deepEqual(await response.body(), bytes, 'Original asset is byte-for-byte unchanged');
  };

  page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  const click = name => page.getByRole('button', {name, exact: true}).click();
  const pane = name => page.locator(`.rail [data-pane="${name}"]`).click();
  const selectProject = page.locator('#project-select');
  const screenshot = name => page.screenshot({path: join(evidence, name + '.png'), animations: 'disabled'});
  const postBy = (endpoint, click, match = () => true) => Promise.all([
    page.waitForResponse(response => response.url() === base + '/api/' + path + '/' + endpoint
      && response.request().method() === 'POST' && match(response.request().postDataJSON())),
    click()
  ]).then(([response]) => response);
  const node = id => page.locator(`#asset-edit-nodes [data-edit-node-id="${id}"]`);
  const card = name => page.locator('.ui-asset-card').filter({has: page.getByText(name, {exact: true})});
  const workbench = page.locator('#asset-edit-nodes');
  async function openWorkbench() {
    await page.waitForFunction(() => document.querySelector('#save-status')?.title.startsWith('工程目录：'));
    if (await selectProject.inputValue() !== project.id) {
      await Promise.all([page.waitForResponse(r => r.url() === base + '/api/jobs?projectId=' + project.id),
        selectProject.selectOption(project.id)]);
    }
    await pane('ui');
  }
  async function addCandidate(sourceName, candidateName) {
    if (await workbench.isVisible()) await click('返回界面编排');
    const added = await postBy('asset-edit-nodes', () => card(sourceName).locator('[data-edit-node-add]').click(),
      data => data?.action === 'add');
    assert(added.ok(), await added.text());
    const editNode = (await added.json()).assetEditNodes.at(-1);
    const selectedNode = node(editNode.id);
    await selectedNode.locator('[data-edit-node-open]').click();
    await page.locator('#refinery-tool').selectOption('wand');
    const overlay = page.locator('#refinery-overlay');
    const size = await overlay.boundingBox();
    assert(size, 'Refinery loaded the original image');
    await overlay.click({position: {x: size.width / 4, y: size.height / 2}});
    await page.locator('#refinery-remove').click();
    await page.locator('#refinery-name').fill(candidateName);
    const saved = await postBy('image-edit', () => page.locator('#refinery-save').click());
    assert(saved.ok(), await saved.text());
    assert.equal(saved.request().postDataJSON().nodeId, editNode.id);
    const {asset} = await saved.json();
    await page.waitForFunction(name => document.querySelector('#refinery-receipt')?.textContent.includes(name), candidateName);
    await selectedNode.locator('[data-edit-node-adopt]').waitFor();
    return {editNode, asset};
  }

  const modal = page.locator('#candidate-adoption');
  const targetSelect = modal.locator('#candidate-target');
  const apply = modal.locator('#candidate-apply');
  const restore = modal.locator('#candidate-restore');
  const status = modal.locator('[data-adopt-status]');
  async function compare(trigger, original, candidate) {
    await trigger.click();
    await modal.waitFor();
    assert.equal(await targetSelect.inputValue(), '', 'Adoption requires an explicit target');
    assert.equal(await apply.isEnabled(), false);
    for (const [selector, asset, expectedAlpha] of [
      ['[data-compare-source]', original, [255, 255]], ['[data-compare-candidate]', candidate, [0, 255]]
    ]) {
      const img = modal.locator(selector);
      await img.waitFor();
      const loaded = await img.evaluate(async image => {
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return {url: image.getAttribute('src'), width: canvas.width, height: canvas.height,
          alpha: [16, 48].map(x => context.getImageData(x, 16, 1, 1).data[3])};
      });
      assert.deepEqual(loaded, {url: asset.url, width: 64, height: 32, alpha: expectedAlpha});
    }
  }
  const selectTarget = option => targetSelect.selectOption({value: option});
  async function targetValue(kind, key, id) {
    const option = targetSelect.locator(`option[data-kind="${kind}"][data-${key}="${id}"]`);
    assert.equal(await option.count(), 1, 'Only one option matches the exact binding');
    return option.getAttribute('value');
  }
  await page.goto(base);
  await openWorkbench();

  const portrait = await addCandidate(portraitName, portraitCandidateName);
  const beforePortrait = await api(path);
  assert.equal(variant(beforePortrait, variantId).asset.filename, portraitOriginal.filename, 'Saving a candidate does not adopt it');
  await compare(node(portrait.editNode.id).locator('[data-edit-node-adopt]'), portraitOriginal, portrait.asset);
  await selectTarget(await targetValue('character', 'variant-id', variantId));
  await screenshot('01-portrait-compare');
  const portraitAdoption = await postBy('adopt-image-candidate', () => apply.click());
  assert(portraitAdoption.ok(), await portraitAdoption.text());
  await restore.waitFor();
  await screenshot('02-portrait-adopted');
  await page.reload();
  await openWorkbench();
  const afterPortrait = await api(path);
  assert.equal(afterPortrait.revision, beforePortrait.revision + 1);
  assert.equal(variant(afterPortrait, variantId).asset.filename, portrait.asset.filename);
  assert.deepEqual(variant(afterPortrait, otherVariantId), variant(beforePortrait, otherVariantId), 'Other variant keeps the original');
  assert.deepEqual(afterPortrait.sessions, beforePortrait.sessions, 'Adopting for a character leaves all shots unchanged');
  assert.deepEqual(afterPortrait.libraryAssets, beforePortrait.libraryAssets);
  await verifyOriginal(portraitOriginal, portraitBytes);

  const shot = await addCandidate(shotName, shotCandidateName);
  const beforeShot = await api(path);
  await compare(node(shot.editNode.id).locator('[data-edit-node-adopt]'), shotOriginal, shot.asset);
  await selectTarget(await targetValue('shot', 'turn-id', turnId));
  await screenshot('03-shot-compare');
  const concurrent = await upload('upload', beforeShot, 'cg', '第二个编辑已更换镜头素材', changedBytes, {sessionId, turnId});
  const currentFilename = binding(concurrent, turnId);
  assert.notEqual(currentFilename, shotOriginal.filename);
  const conflict = await postBy('adopt-image-candidate', () => apply.click());
  assert.equal(conflict.status(), 409, await conflict.text());
  await modal.locator('#candidate-reload').waitFor();
  assert.match(await status.innerText(), /刷新工程并重新核对目标/);
  await screenshot('04-shot-conflict');
  const afterConflict = await api(path);
  assert.equal(afterConflict.revision, concurrent.revision, 'Conflict writes no project revision');
  assert.equal(binding(afterConflict, turnId), currentFilename, 'Conflict preserves the newer binding');
  assert.equal(binding(afterConflict, otherTurnId), shotOriginal.filename);
  await modal.locator('#candidate-reload').click();
  await status.getByText('已读取最新绑定，请核对并重新选择目标。', {exact: true}).waitFor();
  assert.equal(await targetSelect.inputValue(), '', 'Conflict refresh asks for an explicit new selection');
  await selectTarget(await targetValue('shot', 'turn-id', turnId));
  const shotAdoption = await postBy('adopt-image-candidate', () => apply.click());
  assert(shotAdoption.ok(), await shotAdoption.text());
  await restore.waitFor();
  const afterShot = await api(path);
  assert.equal(afterShot.revision, concurrent.revision + 1);
  assert.equal(binding(afterShot, turnId), shot.asset.filename);
  assert.deepEqual(frame(afterShot, otherTurnId), frame(concurrent, otherTurnId), 'The other shot still uses the original');
  assert.deepEqual(afterShot.characters, concurrent.characters, 'Adopting for a shot leaves character variants unchanged');
  assert.deepEqual(afterShot.libraryAssets, concurrent.libraryAssets);
  await screenshot('05-shot-adopted');

  await page.reload();
  await openWorkbench();
  const reopenedShot = await api(path);
  assert.equal(reopenedShot.revision, afterShot.revision);
  assert.equal(binding(reopenedShot, turnId), shot.asset.filename, 'The shot binding survives reload');
  await compare(card(shotCandidateName).locator('[data-adopt-candidate]'), shotOriginal, shot.asset);
  await selectTarget(await targetValue('shot', 'turn-id', turnId));
  await restore.waitFor();
  const restored = await postBy('adopt-image-candidate', () => restore.click());
  assert(restored.ok(), await restored.text());
  await status.getByText('已恢复采用前的绑定。', {exact: true}).waitFor();
  await screenshot('06-shot-restored');
  await page.reload();
  await openWorkbench();
  const final = await api(path);
  assert.equal(final.revision, afterShot.revision + 1);
  assert.equal(binding(final, turnId), currentFilename, 'Restore returns to the binding immediately before adoption');
  assert.deepEqual(frame(final, otherTurnId), frame(beforeShot, otherTurnId));
  assert.deepEqual(final.characters, afterPortrait.characters);
  assert.deepEqual(final.libraryAssets, concurrent.libraryAssets);
  assert.equal(library(final, portraitCandidateName).asset.filename, portrait.asset.filename);
  assert.equal(library(final, shotCandidateName).asset.filename, shot.asset.filename);
  await verifyOriginal(portraitOriginal, portraitBytes);
  await verifyOriginal(shotOriginal, shotBytes);
  assert.deepEqual(errors, []);
  await writeFile(join(evidence, 'verification.json'), JSON.stringify({
    copy, port, projectId: project.id, browser: browser.version(), portrait: {
      nodeId: portrait.editNode.id, variantId, original: portraitOriginal.filename, candidate: portrait.asset.filename,
      persistedRevision: afterPortrait.revision
    }, shot: {nodeId: shot.editNode.id, turnId, otherTurnId, original: shotOriginal.filename,
      candidate: shot.asset.filename, conflictStatus: conflict.status(), conflictRevision: afterConflict.revision,
      adoptedRevision: afterShot.revision, restoredRevision: final.revision, restoredBinding: currentFilename}
  }, null, 2) + '\n');
  console.log('Chrome verified PNG comparison, single-target adoption, conflict handling, and restoration. ' + evidence);
} catch (error) {
  await page?.screenshot({path: join(evidence, 'failure.png'), animations: 'disabled'}).catch(() => {});
  if (errors.length) console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
}
