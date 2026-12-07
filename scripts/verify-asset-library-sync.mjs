import assert from 'node:assert/strict';
import {readFile, realpath} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {encodeRgbaPng} from '../server/png-alpha.mjs';

// Run against a disposable workspace created by scripts/preview-copy.mjs.
const copy = await realpath(process.argv[2]);
const port = /^preview-(\d+)-\d+$/.exec(basename(copy))?.[1];
assert(port && dirname(copy) === await realpath('.tmp'), 'Expected a preview-copy directory');
const origin = 'http://127.0.0.1:' + port;
const driver = process.env.GAL_STUDIO_PLAYWRIGHT_MODULE;
const {chromium} = await import(driver ? pathToFileURL(resolve(driver)).href : 'playwright');
const browser = await chromium.launch({executablePath: process.env.GAL_STUDIO_TEST_CHROME || undefined});
try {
  const page = await browser.newPage({viewport: {width: 1580, height: 990}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const token = (await readFile(join(copy, 'initial-admin-token.txt'), 'utf8')).trim();
  assert((await page.request.post(origin + '/api/auth/login', {data: {token}})).ok());
  const boot = await (await page.request.get(origin + '/api/bootstrap?pi=skip')).json();
  assert.equal(await realpath(boot.storage.path), copy);
  const fixture = new URL('../resources/acceptance/g0-relay-project.json', import.meta.url);
  const created = await page.request.post(origin + '/api/project-import?title=LibrarySync', {
    headers: {'X-Studio-Token': boot.token}, data: JSON.parse(await readFile(fixture, 'utf8'))
  });
  assert.equal(created.status(), 201);
  const project = await created.json();
  await page.goto(origin);
  await page.locator('#project-select').selectOption(project.id);
  const pane = name => page.locator('.rail [data-pane="' + name + '"]').click();
  const card = id => page.locator('[data-ui-asset="' + id + '"]');
  const nonce = Buffer.from(project.id.replaceAll('-', '').slice(0, 6), 'hex');
  async function importImage(number) {
    await pane('assets');
    await page.locator('[data-pill-kind="ui"]').click();
    const name = project.id + '-' + number;
    const png = encodeRgbaPng({width: 1, height: 1, pixels: Buffer.from([...nonce, number])});
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#asset-quick-upload').click()]);
    await chooser.setFiles({name: name + '.png', mimeType: 'image/png', buffer: png});
    const button = page.locator('.asset-tile').filter({hasText: name}).locator('[data-use-asset]');
    await button.waitFor();
    return {id: await button.getAttribute('data-use-asset'), button, name};
  }

  // Prime the UI editor before importing from the separate asset hub.
  await pane('ui');
  await page.locator('#ui-asset-project').selectOption('all');
  const first = await importImage(160);
  await pane('ui');
  await card(first.id).waitFor();
  await page.locator('#ui-asset-project').selectOption('current');
  await card(first.id).waitFor();
  const second = await importImage(200);
  await second.button.click();
  await card(second.id).locator('[data-ui-add]').waitFor();
  const query = page.locator('#ui-asset-query');
  await query.fill(second.name);
  await card(second.id).waitFor();
  assert.equal(await card(first.id).count(), 0);
  await query.fill('');
  await card(first.id).waitFor();
  const kind = page.locator('#ui-asset-kind');
  await kind.selectOption('bgm');
  assert.equal(await card(second.id).count(), 0);
  await kind.selectOption('ui');
  await card(second.id).waitFor();
  assert.deepEqual(errors, []);
  console.log('Import, pane switch, direct UI binding, project scope and filters passed.');
} finally {
  await browser.close();
}
