import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, hash, text } from './util.mjs';
import { DEFAULT_TYPOGRAPHY } from '../web/typography.mjs';
const bundledRoot = join(dirname(fileURLToPath(import.meta.url)), '../resources/fonts');
const mimeTypes = { '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2' };
export async function fontLibrary(store) {
  const manifest = JSON.parse(await readFile(join(bundledRoot, 'manifest.json'), 'utf8'));
  const state = await store.readJson(join(store.root, 'fonts.json'), { imported: [], overrides: {} });
  const fonts = await Promise.all(manifest.fonts.map(async f => ({ ...f, builtin: true, embed: true, licenseText: await readFile(join(bundledRoot, f.licenseFile), 'utf8') })));
  return [{ id: 'system', name: '系统默认', category: '系统', system: true, embed: false, license: '', bytes: 0 }, ...fonts, ...state.imported].map(f => ({ ...f, ...state.overrides[f.id], url: f.system ? null : '/fonts/' + f.id, mime: mimeTypes[extname(f.filename || '').toLowerCase()] }));
}
export async function fontBytes(store, font) {
  assert(font && !font.system, '字体不存在', 404);
  const bytes = await readFile(join(font.builtin ? bundledRoot : join(store.root, 'fonts'), font.filename));
  assert(hash(bytes) === font.sha256, '字体文件校验失败：' + font.name);
  return bytes;
}
export function validateFont(bytes, extension) {
  assert(bytes.length >= 12 && bytes.length <= 24 * 1024 * 1024, '字体文件应小于 24MB，且不能是空文件');
  const magic = bytes.toString('ascii', 0, 4);
  if (extension === '.ttf' || extension === '.otf') {
    assert(extension === '.ttf' ? bytes.readUInt32BE(0) === 0x00010000 : magic === 'OTTO', '字体文件格式与扩展名不符');
    const count = bytes.readUInt16BE(4); assert(count > 0 && 12 + count * 16 <= bytes.length, '字体表目录损坏');
    for (let i = 0; i < count; i++) { const offset = 12 + i * 16; assert(bytes.readUInt32BE(offset + 8) + bytes.readUInt32BE(offset + 12) <= bytes.length, '字体数据不完整'); }
  } else {
    assert((extension === '.woff' && magic === 'wOFF' && bytes.length >= 44) || (extension === '.woff2' && magic === 'wOF2' && bytes.length >= 48), '仅支持 TTF、OTF、WOFF、WOFF2');
    assert(bytes.readUInt32BE(8) === bytes.length, '字体数据不完整');
  }
}
export async function importFont(store, input) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '字体资料无效');
  if (input.embed !== undefined) assert(typeof input.embed === 'boolean', '导出嵌入设置无效');
  const extension = extname(text(input.filename, '字体文件名', 240)).toLowerCase();
  assert(mimeTypes[extension], '仅支持 TTF、OTF、WOFF、WOFF2');
  assert(typeof input.base64 === 'string' && input.base64.length <= 32 * 1024 * 1024 && /^[A-Za-z0-9+/]+={0,2}$/.test(input.base64), '字体数据无效或过大');
  const bytes = Buffer.from(input.base64, 'base64'); validateFont(bytes, extension);
  const digest = hash(bytes), id = 'font-' + digest.slice(0, 40);
  const font = { id, name: text(input.name, '字体名称', 100), category: text(input.category || '自定义', '分类', 40), filename: digest + extension, sha256: digest, bytes: bytes.length, weight: '100 900', builtin: false, embed: input.embed === true, license: text(input.license || '', '授权备注', 500, true), licenseText: text(input.licenseText || '', '授权文本', 50000, true), createdAt: new Date().toISOString() };
  assert(!font.embed || font.licenseText, '允许导出嵌入时，请填写随字体分发的授权文本');
  await store.lock('fonts', async () => {
    const state = await store.readJson(join(store.root, 'fonts.json'), { imported: [], overrides: {} });
    assert(!state.imported.some(f => f.id === id), '这个字体文件已经在库中，可在管理列表恢复或编辑');
    await mkdir(join(store.root, 'fonts'), { recursive: true }); await writeFile(join(store.root, 'fonts', font.filename), bytes);
    state.imported.push(font); await store.atomic(join(store.root, 'fonts.json'), state);
  });
  return (await fontLibrary(store)).find(f => f.id === id);
}
export async function updateFont(store, id, input) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '字体资料无效');
  await store.lock('fonts', async () => {
    const font = (await fontLibrary(store)).find(f => f.id === id); assert(font && !font.system, '字体不可编辑', 404);
    const state = await store.readJson(join(store.root, 'fonts.json'), { imported: [], overrides: {} });
    const patch = { ...state.overrides[id] };
    for (const [key, max] of [['name',100],['category',40],['license',500],['licenseText',50000]]) if (input[key] !== undefined && (!font.builtin || !key.startsWith('license'))) patch[key] = text(input[key], key, max, key.startsWith('license'));
    for (const key of ['archived','embed']) if (input[key] !== undefined && (!font.builtin || key === 'archived')) { assert(typeof input[key] === 'boolean', '字体设置无效'); patch[key] = input[key]; }
    assert(!(patch.embed ?? font.embed) || (patch.licenseText ?? font.licenseText), '导出嵌入需要授权文本');
    state.overrides[id] = patch; await store.atomic(join(store.root, 'fonts.json'), state);
  });
  return (await fontLibrary(store)).find(f => f.id === id);
}
export function validateTypography(input = {}) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '文字样式无效');
  const t = { ...DEFAULT_TYPOGRAPHY };
  for (const [key,min,max] of [['fontSize',12,64],['speakerSize',12,48],['weight',100,900],['lineHeight',1,2.6],['letterSpacing',-1,8],['strokeWidth',0,3]]) {
    if (input[key] !== undefined) { assert(typeof input[key] === 'number' && Number.isFinite(input[key]) && input[key] >= min && input[key] <= max, '文字参数超出范围：' + key); t[key] = input[key]; }
  }
  for (const key of ['color','speakerColor','strokeColor']) if (input[key] !== undefined) { assert(/^#[a-f0-9]{6}$/i.test(input[key]), '文字颜色无效'); t[key] = input[key]; }
  if (input.fontId !== undefined) { assert(typeof input.fontId === 'string' && /^[a-z0-9_-]{1,80}$/.test(input.fontId), '字体 ID 无效'); t.fontId = input.fontId; }
  if (input.fontFamily !== undefined) { assert(['sans-serif','serif','rounded','monospace','kai'].includes(input.fontFamily),'对白字体类别无效');t.fontFamily=input.fontFamily; }
  if (input.align !== undefined) { assert(['left','center','right'].includes(input.align), '文字对齐无效'); t.align = input.align; }
  if (input.italic !== undefined) { assert(typeof input.italic === 'boolean', '斜体设置无效'); t.italic = input.italic; }
  return t;
}
