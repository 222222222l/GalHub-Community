// Requires a fresh scripts/preview-copy.mjs workspace, Playwright, and local FFmpeg / FFprobe.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {encodeRgbaPng} from '../server/png-alpha.mjs';

const [copyPath, evidencePath] = process.argv.slice(2);
assert(copyPath, 'Usage: node scripts/verify-asset-processors.mjs <preview-copy directory> [evidence directory]');
const copy = await realpath(copyPath);
const port = /^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert(port && dirname(copy) === await realpath('.tmp'), 'Use a preview-copy directory under this workspace .tmp');
const base = 'http://127.0.0.1:' + port;
const evidence = resolve(evidencePath || join(copy, 'asset-processor-evidence'));
await mkdir(evidence, {recursive: true});
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');

const sampleRate = 8000;
const pcm = Buffer.alloc(sampleRate * 2 * 2);
for (let index = 0; index < pcm.length / 2; index++) pcm.writeInt16LE((index * 517 % 24001) - 12000, index * 2);
const wav = Buffer.alloc(44 + pcm.length);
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
wav.writeUInt32LE(pcm.length, 40);
pcm.copy(wav, 44);

function pcmChunk(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  let format;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    assert(start + length <= bytes.length, 'WAV chunk fits inside the file');
    if (type === 'fmt ') format = bytes.subarray(start, start + length);
    if (type === 'data') {
      assert(format && format.length >= 16, 'WAV declares PCM format before sample data');
      assert.equal(format.readUInt16LE(0), 1);
      assert.equal(format.readUInt16LE(2), 1);
      assert.equal(format.readUInt32LE(4), sampleRate);
      assert.equal(format.readUInt16LE(14), 16);
      return bytes.subarray(start, start + length);
    }
    offset = start + length + (length % 2);
  }
  assert.fail('WAV data chunk was missing');
}

const imagePluginId = 'image-refinery', mediaPluginId = 'media-trim';
const imageName = 'Processor test PNG', mediaName = 'Processor test WAV', clipName = 'Verified PCM clip';
const title = 'Asset processor browser verification';
const png = encodeRgbaPng({width: 64, height: 32, pixels: Buffer.from(
  Array.from({length: 64 * 32}, (_, index) => index % 64 < 32 ? [195, 45, 80, 255] : [50, 136, 208, 255]).flat())});
// Exercise playback timing with Chrome's audio output disabled for headless environments.
const browser = await chromium.launch({executablePath: process.env.GAL_STUDIO_TEST_CHROME || undefined,
  args: ['--disable-audio-output']});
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
  const installed = async () => (await api('plugins')).plugins.filter(plugin => plugin.status === 'ready').map(plugin => plugin.id).sort();
  // A seed with existing projects can activate the legacy crop plugin on first boot.
  if ((await installed()).includes('native-portrait-crop')) await api('plugins/native-portrait-crop', 'DELETE', {});
  assert.deepEqual(await installed(), [], 'Begin with no installed plugins');
  const names = Object.fromEntries((await api('plugins')).plugins.map(plugin => [plugin.id, plugin.name]));
  assert(names[imagePluginId] && names[mediaPluginId], 'Both processors are in the bundled catalog');

  let project = await api('project-import?title=' + encodeURIComponent(title), 'POST',
    await readFile(new URL('../resources/acceptance/g0-relay-project.json', import.meta.url)), 201);
  const path = 'projects/' + project.id;
  const otherProjectId = boot.projects.find(item => item.id !== project.id)?.id;
  assert(otherProjectId, 'Seed the preview copy with another project to verify workspace-wide uninstall guards');
  for (const [kind, name, extension, bytes] of [['cg', imageName, 'png', png], ['sfx', mediaName, 'wav', wav]]) {
    project = await api(path + '/library-upload', 'POST', {
      revision: project.revision, kind, filename: name + '.' + extension, base64: bytes.toString('base64')
    });
  }
  const source = project.libraryAssets.find(item => item.name === mediaName);
  assert(source, 'Original WAV is registered in the library');
  await writeFile(join(evidence, 'original.wav'), wav);

  page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  const ready = () => page.waitForFunction(() => document.querySelector('#save-status')?.title.startsWith('工程目录：'));
  const click = name => page.getByRole('button', {name, exact: true}).click();
  const pane = name => page.locator(`.rail [data-pane="${name}"]`).click();
  const select = page.locator('#project-select');
  async function selectProject(id) {
    if (await select.inputValue() === id) return;
    await Promise.all([page.waitForResponse(r => r.url() === base + '/api/jobs?projectId=' + id), select.selectOption(id)]);
  }
  await page.goto(base);
  await ready();
  await selectProject(project.id);

  const card = name => page.locator('.ui-asset-card').filter({has: page.getByText(name, {exact: true})});
  const imageTool = page.locator('#refinery-tool');
  const audioElement = page.locator('#asset-refinery audio');
  const trimStart = page.locator('#refinery-trim-start');
  const trimEnd = page.locator('#refinery-trim-end');
  const save = page.locator('#refinery-save');
  const canvas = page.locator('#asset-edit-nodes');
  async function openAsset(name) {
    await card(name).locator('[data-ui-refine]').click();
    await page.waitForFunction(name => {
      const status = document.querySelector('#refinery-info')?.textContent;
      return status?.startsWith(name + ' · ') && !status.includes('正在载入处理器');
    }, name);
  }
  async function audioDuration(expected) {
    await audioElement.waitFor();
    await page.waitForFunction(duration => document.querySelector('#asset-refinery audio')?.duration === duration, expected);
  }
  async function assertWorkbench(state, image, audio) {
    await pane('ui');
    await openAsset(imageName);
    assert(await card(imageName).locator('[data-ui-add]').isVisible(), 'Image composition stays available in every plugin state');
    assert.equal(await card(imageName).locator('[data-edit-node-add]').isVisible(), image);
    if (image) await imageTool.waitFor();
    else {
      assert.equal(await imageTool.isVisible(), false);
      await page.waitForFunction(() => document.querySelector('#refinery-preview img')?.naturalWidth === 64);
    }
    await openAsset(mediaName);
    await audioDuration(2);
    assert.equal(await card(mediaName).locator('[data-edit-node-add]').isVisible(), audio);
    if (audio) await trimStart.waitFor();
    else assert.equal(await trimStart.isVisible(), false);
    await page.screenshot({path: join(evidence, state + '.png'), animations: 'disabled'});
  }
  async function pluginChange(id, enable, leaveOpen = false) {
    await pane('workflows');
    await page.locator('#workshop-plugins').click();
    const method = enable ? 'PUT' : 'DELETE';
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url() === base + '/api/plugins/' + id && r.request().method() === method),
      click((enable ? '安装' : '卸载') + names[id])
    ]);
    if (!leaveOpen) {
      assert(response.ok(), `${method} ${id}: ${response.status()} ${await response.text()}`);
      await page.getByRole('button', {name: (enable ? '卸载' : '安装') + names[id], exact: true}).waitFor();
      await page.locator('#modal-close').click();
    }
    return response;
  }

  await assertWorkbench('zero-plugins', false, false);
  assert.equal(await canvas.isVisible(), false);
  await click('素材节点');
  await canvas.waitFor();
  await click('返回界面编排');
  await canvas.waitFor({state: 'hidden'});
  await pluginChange(imagePluginId, true);
  assert.deepEqual(await installed(), [imagePluginId]);
  await assertWorkbench('image-only', true, false);
  await pluginChange(imagePluginId, false);
  await pluginChange(mediaPluginId, true);
  assert.deepEqual(await installed(), [mediaPluginId]);
  await assertWorkbench('media-only', false, true);
  assert.equal((await api('media-edit/capabilities')).audio, true, 'The isolated server detected FFmpeg and FFprobe WAV support');

  const nodeRoute = base + '/api/' + path + '/asset-edit-nodes';
  const node = id => page.locator('#asset-edit-nodes [data-edit-node-id=' + JSON.stringify(id) + ']');
  async function addNode(name) {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url() === nodeRoute && r.request().postDataJSON()?.action === 'add'),
      card(name).locator('[data-edit-node-add]').click()
    ]);
    assert(response.ok(), await response.text());
    const editNode = (await api(path)).assetEditNodes.find(item => item.sourceAssetId === response.request().postDataJSON().sourceAssetId);
    assert(editNode, 'Browser-created node is durable in the project');
    await node(editNode.id).waitFor();
    return editNode.id;
  }
  const mediaNodeId = await addNode(mediaName);
  await node(mediaNodeId).locator('[data-edit-node-open]').click();
  await audioDuration(2);
  const start = .25, end = 1.25;
  await trimStart.fill(String(start));
  await trimEnd.fill(String(end));
  await click('试听所选区间');
  await page.waitForFunction(end => {
    const audio = document.querySelector('#asset-refinery audio');
    return audio?.paused && Math.abs(audio.currentTime - end) < .01;
  }, end);
  await page.locator('#refinery-name').fill(clipName);
  const [saved] = await Promise.all([
    page.waitForResponse(r => r.url() === base + '/api/' + path + '/media-trim' && r.request().method() === 'POST'),
    save.click()
  ]);
  assert(saved.ok(), await saved.text());
  assert.equal(saved.request().postDataJSON().nodeId, mediaNodeId, 'Trim is run for the selected node');
  const result = await saved.json();
  assert.deepEqual(result.trim, {start, end, duration: end - start, sourceDuration: 2});
  await page.waitForFunction(name => document.querySelector('#refinery-receipt')?.textContent.includes(name), clipName);
  await page.screenshot({path: join(evidence, 'wav-trim-saved.png'), animations: 'disabled'});
  await pluginChange(imagePluginId, true);
  assert.deepEqual(await installed(), [imagePluginId, mediaPluginId]);
  await assertWorkbench('both-processors', true, true);

  await page.reload();
  await ready();
  await selectProject(project.id);
  await pane('ui');
  await click('素材节点');
  await node(mediaNodeId).locator('[data-edit-node-open]').click();
  await node(mediaNodeId).locator('[data-edit-node-chain]').waitFor();
  await audioDuration(2);
  await page.locator('#refinery-trim-start:enabled').waitFor();
  assert.equal(Number(await trimStart.inputValue()), start);
  assert.equal(Number(await trimEnd.inputValue()), end);
  assert.equal(await save.isEnabled(), false, 'Reopened saved range is clean');
  assert.equal(await page.locator('#refinery-drafts').isVisible(), false);
  await openAsset(clipName);
  await audioDuration(end - start);
  const persisted = await api(path);
  assert.equal(persisted.revision, project.revision + 2);
  const clip = persisted.libraryAssets.find(item => item.name === clipName);
  assert(clip, 'WAV clip is durable in the project library');
  assert.equal(clip.asset.mime, 'audio/wav');
  assert.equal(clip.asset.derivedFrom.filename, source.asset.filename);
  assert.equal(persisted.assetEditNodes.find(item => item.id === mediaNodeId)?.resultAssetId, clip.kind + ':' + clip.asset.filename);
  assert(persisted.projectEvents.some(event => event.type === 'asset.media.trimmed' && event.data.libraryId === clip.id));
  const original = await request.get(base + source.asset.url);
  const output = await request.get(base + clip.asset.url);
  assert(original.ok() && output.ok(), 'Source and clip files are readable');
  assert.deepEqual(await original.body(), wav, 'Original WAV is byte-for-byte unchanged');
  const outputBytes = await output.body();
  assert.equal(createHash('sha256').update(outputBytes).digest('hex'), clip.asset.hash);
  assert.deepEqual(pcmChunk(outputBytes), pcm.subarray(start * sampleRate * 2, end * sampleRate * 2));
  await writeFile(join(evidence, 'trimmed.wav'), outputBytes);
  await page.screenshot({path: join(evidence, 'wav-trim-reopened.png'), animations: 'disabled'});

  const [chained] = await Promise.all([
    page.waitForResponse(r => r.url() === nodeRoute && r.request().postDataJSON()?.action === 'add'),
    node(mediaNodeId).locator('[data-edit-node-chain]').click()
  ]);
  assert(chained.ok(), await chained.text());
  const child = (await chained.json()).assetEditNodes.find(item => item.parentNodeId === mediaNodeId);
  assert(child, 'Chaining records the upstream node');
  assert.equal(child.sourceAssetId, clip.kind + ':' + clip.asset.filename, 'Candidate becomes the child source');
  await canvas.locator('svg line').waitFor({state: 'attached'});
  await node(child.id).locator('[data-edit-node-open]').click();
  await audioDuration(end - start);
  await page.screenshot({path: join(evidence, 'wav-candidate-chain.png'), animations: 'disabled'});

  const imageNodeId = await addNode(imageName);
  await node(imageNodeId).locator('[data-edit-node-open]').click();
  await imageTool.selectOption('wand');
  const overlay = page.locator('#refinery-overlay');
  const size = await overlay.boundingBox();
  await overlay.click({position: {x: size.width / 4, y: size.height / 2}});
  await page.locator('#refinery-remove').click();
  await page.locator('#refinery-name').fill('Verified transparent PNG');
  const [imageSave] = await Promise.all([
    page.waitForResponse(r => r.url() === base + '/api/' + path + '/image-edit' && r.request().method() === 'POST'),
    save.click()
  ]);
  assert(imageSave.ok(), await imageSave.text());
  assert.equal(imageSave.request().postDataJSON().nodeId, imageNodeId);
  await page.waitForFunction(() => document.querySelector('#refinery-receipt')?.textContent.includes('Verified transparent PNG'));
  await page.reload();
  await ready();
  await selectProject(project.id);
  await pane('ui');
  await click('素材节点');
  await node(imageNodeId).locator('[data-edit-node-open]').click();
  await overlay.waitFor();
  const pixels = () => page.locator('#refinery-image').evaluate(canvas => {
    const image = canvas.getContext('2d');
    return [16, 48].map(x => image.getImageData(x, 16, 1, 1).data[3]);
  });
  assert.deepEqual(await pixels(), [0, 255], 'Reopened PNG node restores edited pixels');
  assert.equal(await page.locator('#refinery-drafts').isVisible(), false, 'Reopened PNG has no unsaved edits');
  await page.screenshot({path: join(evidence, 'png-candidate-reopened.png'), animations: 'disabled'});
  await page.locator('#refinery-compare').hover();
  await page.mouse.down();
  assert.deepEqual(await pixels(), [255, 255], 'Hold to compare original pixels');
  await page.mouse.up();
  assert.deepEqual(await pixels(), [0, 255]);
  await selectProject(otherProjectId);
  for (const [pluginId, nodeIds] of [[imagePluginId, [imageNodeId]], [mediaPluginId, [mediaNodeId, child.id]]]) {
    const blocked = await pluginChange(pluginId, false, true);
    assert.equal(blocked.status(), 409, await blocked.text());
    const conflict = (await blocked.json()).pluginConflict;
    assert.equal(conflict.pluginId, pluginId);
    assert.deepEqual(conflict.projects.find(item => item.id === project.id)?.nodeIds, nodeIds);
    const dialog = page.getByRole('dialog', {name: '插件占用'});
    await dialog.getByText(title + ' · ' + project.id, {exact: true}).waitFor();
    await page.screenshot({path: join(evidence, pluginId + '-uninstall-blocked.png'), animations: 'disabled'});
    await click('知道了');
    await page.locator('#modal-close').click();
    assert.deepEqual(await installed(), [imagePluginId, mediaPluginId]);
  }
  await selectProject(project.id);
  await pane('ui');
  await canvas.getByRole('button', {name: '回到首个节点', exact: true}).click();
  for (let step = 0; step < 4; step++) await canvas.getByRole('button', {name: '缩小', exact: true}).click();
  for (const nodeId of [imageNodeId, child.id, mediaNodeId]) {
    const [removed] = await Promise.all([
      page.waitForResponse(r => r.url() === nodeRoute && r.request().postDataJSON()?.action === 'remove'),
      node(nodeId).locator('[data-edit-node-remove]').click()
    ]);
    assert(removed.ok(), await removed.text());
    await node(nodeId).waitFor({state: 'detached'});
  }
  await pluginChange(imagePluginId, false);
  await pluginChange(mediaPluginId, false);
  assert.deepEqual(await installed(), []);
  await pane('ui');
  await openAsset(clipName);
  await audioDuration(end - start);
  assert.equal(await trimStart.isVisible(), false);
  assert.deepEqual(await (await request.get(base + clip.asset.url)).body(), outputBytes);
  await page.screenshot({path: join(evidence, 'wav-trim-after-uninstall.png'), animations: 'disabled'});

  assert.deepEqual(errors, []);
  await writeFile(join(evidence, 'verification.json'), JSON.stringify({copy, port, projectId: project.id,
    browser: browser.version(), plugins: ['none', 'image only', 'media only', 'both'], trim: result.trim,
    blockedUninstall: {imageNodeId, mediaNodeId, childNodeId: child.id, verifiedFromProjectId: otherProjectId},
    source: source.asset.filename, output: clip.asset.filename, pcmBytes: (end - start) * sampleRate * 2}, null, 2) + '\n');
  console.log('Chrome verified independent asset processors and persisted FFmpeg WAV output. ' + evidence);
} catch (error) {
  await page?.screenshot({path: join(evidence, 'failure.png'), animations: 'disabled'}).catch(() => {});
  if (errors.length) console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
}
