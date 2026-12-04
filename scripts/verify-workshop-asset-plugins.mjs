// Run from the served repository against a fresh scripts/preview-copy.mjs directory.
import assert from 'node:assert/strict';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {decodeRgbaPng, encodeRgbaPng} from '../server/png-alpha.mjs';

const [copyPath, evidencePath] = process.argv.slice(2);
assert(copyPath, 'Usage: node scripts/verify-workshop-asset-plugins.mjs <preview-copy directory> [evidence directory]');
const copy = await realpath(copyPath);
const port = /^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert(port && dirname(copy) === await realpath('.tmp'), 'Use a preview-copy directory under the served repository .tmp');
const base = 'http://127.0.0.1:' + port;
const evidence = resolve(evidencePath || join(copy, 'workshop-asset-plugin-evidence'));
await mkdir(evidence, {recursive: true});
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');

const imageId = 'image-refinery', mediaId = 'media-trim';
const sourceImage = 'Workshop red and blue PNG', sourceAudio = 'Workshop audio sample';
const editedImage = 'Workshop transparent result', editedAudio = 'Workshop trimmed result';
const width = 64, height = 32;
const pixels = Buffer.alloc(width * height * 4);
for (let i = 0; i < width * height; i++) {
  pixels.set(i % width < 32 ? [195, 45, 80, 255] : [50, 136, 208, 255], i * 4);
}
const png = encodeRgbaPng({width, height, pixels});
const sampleRate = 8000, wav = Buffer.alloc(44 + sampleRate * 2 * 2);
wav.write('RIFF', 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sampleRate, 24);
wav.writeUInt32LE(sampleRate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(wav.length - 44, 40);
for (let i = 44; i < wav.length; i += 2) wav.writeInt16LE((i * 517 % 24001) - 12000, i);

const browser = await chromium.launch({
  executablePath: process.env.GAL_STUDIO_TEST_CHROME || undefined,
  args: ['--disable-audio-output']
});
const errors = [];
let page;
try {
  const context = await browser.newContext({viewport: {width: 1500, height: 1100}});
  const request = context.request;
  const token = (await readFile(join(copy, 'initial-admin-token.txt'), 'utf8')).trim();
  assert((await request.post(base + '/api/auth/login', {data: {token}})).ok(), 'Preview login failed');
  const boot = await (await request.get(base + '/api/bootstrap?pi=skip')).json();
  assert.equal(await realpath(boot.storage.path), copy, 'Server uses the disposable copy');
  const headers = {'X-Studio-Token': boot.token};
  async function api(path, method = 'GET', data, status) {
    const response = await request.fetch(base + '/api/' + path, {method, data, headers});
    if (status) assert.equal(response.status(), status, await response.text());
    else assert(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`);
    return response.json();
  }

  const plugin = async id => (await api('plugins')).plugins.find(item => item.id === id);
  const names = {}, descriptions = {};
  for (const id of [imageId, mediaId]) {
    const entry = await plugin(id);
    assert(entry, `${id} is in the bundled catalog`);
    assert.equal(entry.installed, false, 'The copy starts without either asset plugin installed');
    names[id] = entry.name;
    descriptions[id] = entry.presentation?.description || entry.description;
  }
  const fixture = await readFile(new URL('../resources/acceptance/g0-relay-project.json', import.meta.url));
  async function createProject(title) {
    let project = await api('project-import?title=' + encodeURIComponent(title), 'POST', fixture, 201);
    for (const [kind, filename, bytes] of [['cg', sourceImage + '.png', png], ['sfx', sourceAudio + '.wav', wav]]) {
      project = await api('projects/' + project.id + '/library-upload', 'POST', {
        revision: project.revision, kind, filename, base64: bytes.toString('base64')
      });
    }
    return project;
  }
  const project = await createProject('Workshop asset plugins A');
  const second = await createProject('Workshop asset plugins B');
  const projectPath = 'projects/' + project.id;
  const secondPath = 'projects/' + second.id;

  page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  const pane = name => page.locator(`.rail [data-pane="${name}"]`).click();
  const ready = () => page.waitForFunction(() => document.querySelector('#save-status')?.title.startsWith('工程目录：'));
  const screenshot = file => page.screenshot({path: join(evidence, file + '.png'), animations: 'disabled'});
  const select = page.locator('#project-select');
  async function selectProject(id) {
    if (await select.inputValue() === id) return;
    await Promise.all([page.waitForResponse(r => r.url() === base + '/api/jobs?projectId=' + id), select.selectOption(id)]);
  }
  const installed = id => page.locator(`#workshop-installed [data-installed-plugin="${id}"]`);
  const manager = page.locator('#plugin-manager');
  const managed = id => manager.locator('article').filter({has: page.getByText(names[id], {exact: true})});
  const manage = () => page.locator('#workshop-plugins').click();
  const close = () => page.locator('#modal-close').click();
  const managerAction = (id, verb) => managed(id).getByRole('button', {name: verb + names[id], exact: true});
  const managerBusy = () => page.waitForFunction(() =>
    document.querySelector('#plugin-cards')?.getAttribute('aria-busy') === 'false');
  async function change(id, action, path = '') {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url() === base + '/api/plugins/' + id + path && r.request().method() === 'PUT'),
      action.click()
    ]);
    assert(response.ok(), await response.text());
  }
  async function assertPlugin(id, enabled) {
    const entry = await plugin(id);
    assert.equal(entry.installed, true);
    assert.equal(entry.enabled, enabled);
    assert.equal(entry.status, enabled ? 'ready' : 'disabled');
  }
  async function toggle(id, enabled, action) {
    await change(id, action, '/enabled');
    await assertPlugin(id, enabled);
  }

  const card = name => page.locator('.ui-asset-card').filter({has: page.getByText(name, {exact: true})});
  const workspaceEntry = id => installed(id).locator('[data-plugin-workspace]');
  const workshopToggle = id => installed(id).locator('[data-installed-plugin-toggle]');
  const imageTool = page.locator('#refinery-tool');
  const trimStart = page.locator('#refinery-trim-start');
  const save = page.locator('#refinery-save');
  async function openAsset(name) {
    await card(name).locator('[data-ui-refine]').click();
    await page.waitForFunction(name => {
      const status = document.querySelector('#refinery-info')?.textContent;
      return status?.startsWith(name + ' · ') && !status.includes('正在载入处理器');
    }, name);
  }
  async function writeResult(endpoint, name) {
    await page.locator('#refinery-name').fill(name);
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url() === base + '/api/' + projectPath + '/' + endpoint && r.request().method() === 'POST'),
      save.click()
    ]);
    assert(response.ok(), await response.text());
    await page.waitForFunction(name => document.querySelector('#refinery-receipt')?.textContent.includes(name), name);
    return response.json();
  }
  async function enterWorkbench(id, shown, filtered) {
    await workspaceEntry(id).click();
    await card(shown).waitFor();
    assert.equal(await page.locator('#ui-asset-project').inputValue(), 'current');
    assert.equal(await card(filtered).count(), 0, 'Workshop entry filters incompatible asset types');
    await page.locator('#ui-import-processor-asset').waitFor();
  }

  await page.goto(base);
  await ready();
  await selectProject(project.id);
  await pane('workflows');
  await manage();
  for (const id of [imageId, mediaId]) {
    await change(id, managerAction(id, '安装'));
    await managerAction(id, '卸载').waitFor();
    await managerBusy();
    await assertPlugin(id, true);
    assert.equal(await managed(id).locator('details').count(), 0, 'Plugin management keeps settings in the workbench');
  }
  await managed(imageId).getByRole('button', {name: '打开素材工作台', exact: true}).click();
  await card(sourceImage).waitFor();
  await pane('workflows');
  await workspaceEntry(imageId).waitFor();
  await workspaceEntry(mediaId).waitFor();
  for (const id of [imageId, mediaId]) {
    assert(descriptions[id], 'The processor has a catalog description');
    await installed(id).getByText(descriptions[id], {exact: true}).waitFor();
    assert.equal(await installed(id).locator('details').count(), 0, 'The workshop card links to the processor controls');
  }
  await screenshot('installed-plugin-actions');

  await enterWorkbench(imageId, sourceImage, sourceAudio);
  await openAsset(sourceImage);
  await imageTool.selectOption('wand');
  const overlay = page.locator('#refinery-overlay');
  const size = await overlay.boundingBox();
  assert(size);
  await overlay.click({position: {x: size.width / 4, y: size.height / 2}});
  await page.locator('#refinery-remove').click();
  await writeResult('image-edit', editedImage);
  await screenshot('image-refinery-saved');

  await pane('workflows');
  await enterWorkbench(mediaId, sourceAudio, sourceImage);
  await openAsset(sourceAudio);
  await page.waitForFunction(() => document.querySelector('#asset-refinery audio')?.duration === 2);
  await trimStart.fill('0.25');
  await page.locator('#refinery-trim-end').fill('1.25');
  const result = await writeResult('media-trim', editedAudio);
  assert.deepEqual(result.trim, {start: 0.25, end: 1.25, duration: 1, sourceDuration: 2});
  await screenshot('audio-trim-saved');

  await pane('workflows');
  const otherTab = await context.newPage();
  otherTab.on('pageerror', error => errors.push(error.message));
  await otherTab.goto(base);
  await otherTab.locator('.rail [data-pane="workflows"]').click();
  await otherTab.locator('[data-plugin-workspace="' + mediaId + '"]').waitFor();
  for (const id of [imageId, mediaId]) {
    await toggle(id, false, workshopToggle(id));
    await installed(id).getByRole('button', {name: '启用' + names[id], exact: true}).waitFor();
    assert.equal(await workspaceEntry(id).isVisible(), false);
    await otherTab.locator('[data-installed-plugin="' + id + '"]').getByText(/已安装 · 已禁用/).waitFor();
    assert.equal(await otherTab.locator('[data-plugin-workspace="' + id + '"]').count(), 0);
  }
  await otherTab.close();
  await selectProject(second.id);
  await pane('workflows');
  for (const id of [imageId, mediaId]) {
    await installed(id).waitFor();
    assert.equal(await workspaceEntry(id).isVisible(), false, 'Disabled workspace actions stay hidden in the second project');
  }
  await screenshot('disabled-still-installed');
  await pane('ui');
  for (const [name, control] of [[sourceImage, imageTool], [sourceAudio, trimStart]]) {
    await openAsset(name);
    assert.equal(await card(name).locator('[data-edit-node-add]').isVisible(), false);
    assert.equal(await control.isVisible(), false);
  }
  await api('media-edit/capabilities', 'GET', undefined, 409);
  await api(secondPath + '/image-edit', 'POST', {
    revision: second.revision,
    sourceAssetId: 'cg:' + second.libraryAssets.find(item => item.name === sourceImage).asset.filename,
    outputKind: 'cg', name: 'Disabled operation', base64: png.toString('base64')
  }, 409);
  await api(secondPath + '/media-trim', 'POST', {
    revision: second.revision,
    sourceAssetId: 'sfx:' + second.libraryAssets.find(item => item.name === sourceAudio).asset.filename,
    name: 'Disabled operation', start: 0.25, end: 1.25
  }, 409);
  assert.equal((await api(secondPath)).revision, second.revision);
  await screenshot('disabled-preview-only');

  await pane('workflows');
  await manage();
  for (const id of [imageId, mediaId]) await managerAction(id, '启用').waitFor();
  await page.reload();
  await ready();
  await selectProject(second.id);
  await pane('workflows');
  await manage();
  for (const id of [imageId, mediaId]) {
    await managerAction(id, '卸载').waitFor();
    await managerAction(id, '启用').waitFor();
    await assertPlugin(id, false);
  }
  await screenshot('manager-shows-disabled');
  for (const id of [imageId, mediaId]) {
    await toggle(id, true, managerAction(id, '启用'));
    await managerAction(id, '禁用').waitFor();
    await managerBusy();
  }
  await close();
  await workspaceEntry(imageId).waitFor();
  await workspaceEntry(mediaId).waitFor();
  await enterWorkbench(imageId, sourceImage, sourceAudio);
  await openAsset(sourceImage);
  await imageTool.waitFor();
  await pane('workflows');
  await enterWorkbench(mediaId, sourceAudio, sourceImage);
  await openAsset(sourceAudio);
  await trimStart.waitFor();
  await screenshot('reenabled-on-second-project');

  const persisted = await api(projectPath);
  assert.equal(persisted.revision, project.revision + 2, 'Both derivative saves persist across plugin state changes');
  const image = persisted.libraryAssets.find(item => item.name === editedImage);
  const audio = persisted.libraryAssets.find(item => item.name === editedAudio);
  assert(image && audio, 'Both derived assets are registered in the first project');
  const readAsset = async entry => {
    const response = await request.get(base + entry.asset.url);
    assert(response.ok());
    return response.body();
  };
  const outputPixels = decodeRgbaPng(await readAsset(image)).pixels;
  assert.equal(outputPixels[(16 * width + 16) * 4 + 3], 0);
  assert.equal(outputPixels[(16 * width + 48) * 4 + 3], 255);
  for (const [name, original] of [[sourceImage, png], [sourceAudio, wav]]) {
    assert.deepEqual(await readAsset(persisted.libraryAssets.find(item => item.name === name)), original);
  }
  assert.deepEqual(errors, []);
  await writeFile(join(evidence, 'verification.json'), JSON.stringify({
    copy, port, browser: browser.version(), projects: [project.id, second.id],
    plugins: [imageId, mediaId], outputs: [image.asset.filename, audio.asset.filename], trim: result.trim
  }, null, 2) + '\n');
  console.log('Chrome verified workshop asset entries, output saves, and workspace-wide plugin state. ' + evidence);
} catch (error) {
  await page?.screenshot({path: join(evidence, 'failure.png'), animations: 'disabled'}).catch(() => {});
  if (errors.length) console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
}
