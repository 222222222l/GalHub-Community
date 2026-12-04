// Editor skins: validated design tokens only. Skins style the studio chrome,
// never the game stage or exported HTML, and never carry raw CSS.
export const SKIN_FORMAT = 'gal-studio-theme';
export const COLOR_KEYS = ['bg', 'bg2', 'panel', 'card', 'line', 'text', 'muted', 'accent', 'accent2', 'accentInk', 'danger', 'success'];
export const COLOR_LABELS = { bg: '工作区底色', bg2: '底色渐变', panel: '面板', card: '卡片 / 输入框', line: '分割线', text: '正文', muted: '次要文字', accent: '主题强调色', accent2: '辅助强调色', accentInk: '强调色上的文字', danger: '错误 / 危险', success: '成功 / 在线' };
export const FONT_STACKS = {
  system: { label: '系统无衬线', stack: "-apple-system,BlinkMacSystemFont,'Segoe UI Variable','Segoe UI','PingFang SC','Hiragino Sans GB','HarmonyOS Sans SC','Noto Sans CJK SC','Microsoft YaHei UI','Microsoft YaHei',system-ui,sans-serif" },
  rounded: { label: '圆润黑体', stack: "'HarmonyOS Sans SC','MiSans','PingFang SC','Hiragino Maru Gothic ProN','YouYuan','Microsoft YaHei UI',system-ui,sans-serif" },
  serif: { label: '书卷宋体', stack: "'Noto Serif SC','Source Han Serif SC','Songti SC','Hiragino Mincho ProN','Yu Mincho','STZhongsong',Georgia,serif" },
  kai: { label: '手写楷体', stack: "'LXGW WenKai','Kaiti SC','STKaiti','KaiTi','Yu Kyokasho',serif" }
};
export const MAX_CUSTOM_SKINS = 30;
export const MAX_BACKDROP_CHARS = 2_000_000;
const HEX = /^#[0-9a-f]{6}$/i, ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const DATA_IMAGE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

// WCAG 相对亮度与对比度，用来给「拿强调色当文字颜色」的界面算一个仍然读得清的同色相变体。
const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const luminance = hex => toRgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + [0.2126, 0.7152, 0.0722][i] * v, 0);
const contrastRatio = (a, b) => { const [high, low] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (high + 0.05) / (low + 0.05); };

// 界面里的半透明底色和主按钮渐变都是 color-mix(in oklab, …)，这里用同一套换算，
// 否则用 sRGB 近似会把「刚好卡在读得清线上」的配色误判成合格。
const toLinear = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toChannel = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055);
const toOklab = hex => {
  const [r, g, b] = toRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromOklab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return toHex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(toChannel));
};

// CSS 的 color-mix(in oklab, top share%, under) 等价物。
export const mixHex = (top, under, share) => fromOklab(toOklab(top).map((v, i) => v * share + toOklab(under)[i] * (1 - share)));

// 从纯强调色开始，按 4% 一档压向正文色，取在所有表面上都仍达到 target 的最大强调色比例。
// 目标定在 5:1 而不是 4.5:1：界面上还有更深的叠加底色（强调色半透明叠在已着色的祖先上），
// 留一点余量才不会刚好卡在验收线上。
const SAFE_CONTRAST = 5;
export function readableAccent(accent, text, surfaces, target = SAFE_CONTRAST) {
  for (let share = 100; share > 0; share -= 4) {
    const mixed = mixHex(accent, text, share / 100);
    if (surfaces.every(surface => contrastRatio(mixed, surface) >= target)) return mixed;
  }
  return text;
}

// 强调色会压出选中 / 悬停 / 徽章底色，文字要在这一整套表面上都站得住。
const accentSurfaces = c => [c.panel, c.card, mixHex(c.accent, c.panel, 0.2), mixHex(c.accent, c.panel, 0.12), mixHex(c.accent, c.card, 0.2), mixHex(c.accent, c.card, 0.12), mixHex(c.accent2, c.card, 0.2), mixHex(c.accent2, c.card, 0.12)];

// 文字色在表面上的对比度：低于 target 就换成白 / 近黑里更清楚的那个（主按钮是强调色渐变，底色由用户决定）。
export function readableInk(ink, ...surfaces) {
  const worst = value => Math.min(...surfaces.map(surface => contrastRatio(value, surface)));
  if (worst(ink) >= 4.5) return ink;
  const fallback = ['#ffffff', '#141414'].map(c => ({ c, score: worst(c) })).sort((a, b) => b.score - a.score)[0];
  return fallback.score > worst(ink) ? fallback.c : ink;
}

const skin = (id, name, scheme, colors, more = {}) => ({ id, name, author: 'Agentic-Galhub', scheme, colors, radius: 10, fontUi: 'system', fontDisplay: 'serif', glass: 14, backdrop: null, builtin: true, ...more });
export const BUILTIN_SKINS = Object.freeze([
  skin('atelier-obsidian', '黑曜导演台', 'dark', { bg: '#0c0e14', bg2: '#131722', panel: '#151923', card: '#1c2230', line: '#2b3346', text: '#f0ede6', muted: '#9da6ba', accent: '#e2c18a', accent2: '#82b4f2', accentInk: '#1f1608', danger: '#ff8f8f', success: '#86deb0' }, { fontDisplay: 'serif' }),
  skin('atelier-porcelain', '白瓷画室', 'light', { bg: '#f4f2ed', bg2: '#ebe7df', panel: '#fcfbf8', card: '#f4f1ea', line: '#dcd6cc', text: '#1f242d', muted: '#596270', accent: '#265878', accent2: '#9e6336', accentInk: '#f7fafc', danger: '#ab3630', success: '#28754c' }, { fontDisplay: 'serif' }),
  skin('sakura-night', '夜樱', 'dark', { bg: '#13111b', bg2: '#21192f', panel: '#1a1724', card: '#231f31', line: '#363049', text: '#efe8f4', muted: '#a69db8', accent: '#f39bc2', accent2: '#a5b8ff', accentInk: '#2b0f1f', danger: '#ff8f8f', success: '#8fe0b3' }),
  skin('morning-paper', '晨光纸页', 'light', { bg: '#f6f1ea', bg2: '#eee6f4', panel: '#fffdf9', card: '#f9f4ee', line: '#e5dbd0', text: '#3a3140', muted: '#6f6474', accent: '#b04472', accent2: '#5a6fc4', accentInk: '#fff7fa', danger: '#ab3832', success: '#2e7a52' }),
  skin('starlit-violet', '星穹', 'dark', { bg: '#0e0f1f', bg2: '#1b1840', panel: '#15172f', card: '#1e2042', line: '#30335e', text: '#e9eaff', muted: '#9c9fcb', accent: '#b7a3ff', accent2: '#ffd37b', accentInk: '#1b1240', danger: '#ff9b9b', success: '#8be3c0' }, { fontDisplay: 'serif' }),
  skin('twilight-ember', '黄昏', 'dark', { bg: '#191312', bg2: '#2b1c1a', panel: '#211918', card: '#2b2120', line: '#45332f', text: '#f4e8e0', muted: '#b5a096', accent: '#ff9d6c', accent2: '#f2ca6c', accentInk: '#2d140a', danger: '#ff8b80', success: '#9bd8a4' }),
  skin('sage-tide', '鼠尾草', 'light', { bg: '#f6f8f3', bg2: '#fff8f2', panel: '#fffefa', card: '#f8fbf5', line: '#e1e8df', text: '#33443c', muted: '#5c6f64', accent: '#3d6f53', accent2: '#b3673c', accentInk: '#f6fbf7', danger: '#a34a33', success: '#3d7f56' }, { fontDisplay: 'system' }),
  skin('deep-tide', '深海', 'dark', { bg: '#101914', bg2: '#201e18', panel: '#17231c', card: '#1d2b22', line: '#35483b', text: '#e1eade', muted: '#a1b5a6', accent: '#91be9c', accent2: '#e1b58b', accentInk: '#102319', danger: '#ffb39a', success: '#91be9c' }, { fontDisplay: 'system' })
]);
export const DEFAULT_SKIN = { dark: 'atelier-obsidian', light: 'atelier-porcelain' };

function text(value, label, max, optional = false) {
  if (value === undefined || value === null || value === '') { if (optional) return ''; throw new Error(label + '不能为空'); }
  if (typeof value !== 'string') throw new Error(label + '必须是文字');
  const clean = value.replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
  if (!clean && !optional) throw new Error(label + '不能为空');
  if (clean.length > max) throw new Error(label + '最多 ' + max + ' 个字符');
  return clean;
}
function number(value, fallback, min, max, label) {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(label + '应在 ' + min + '–' + max + ' 之间');
  return value;
}

// Accepts an imported theme pack or editor output and returns a clean skin.
export function normalizeSkin(input, { allowBuiltinId = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('主题文件格式无效');
  if (input.format !== undefined && input.format !== SKIN_FORMAT) throw new Error('不是Agentic-Galhub 主题文件');
  if (input.version !== undefined && input.version !== 1) throw new Error('不支持的主题版本');
  const id = text(input.id, '主题 ID', 41);
  if (!ID.test(id)) throw new Error('主题 ID 只能使用小写字母、数字和连字符');
  if (!allowBuiltinId && BUILTIN_SKINS.some(s => s.id === id)) throw new Error('主题 ID 与内置主题重复，请更换 ID');
  if (!['light', 'dark'].includes(input.scheme)) throw new Error('主题明暗类型必须是 light 或 dark');
  const colors = {};
  if (!input.colors || typeof input.colors !== 'object') throw new Error('缺少主题颜色');
  for (const key of COLOR_KEYS) {
    const value = input.colors[key];
    if (typeof value !== 'string' || !HEX.test(value)) throw new Error((COLOR_LABELS[key] || key) + '颜色必须是 #RRGGBB');
    colors[key] = value.toLowerCase();
  }
  const fontUi = input.fontUi ?? 'system', fontDisplay = input.fontDisplay ?? 'serif';
  if (!FONT_STACKS[fontUi] || !FONT_STACKS[fontDisplay]) throw new Error('主题字体不在可选列表中');
  let backdrop = null;
  if (input.backdrop) {
    const image = input.backdrop.image;
    if (typeof image !== 'string' || image.length > MAX_BACKDROP_CHARS || !DATA_IMAGE.test(image)) throw new Error('背景图片必须是 2 MB 以内的 PNG / JPEG / WebP');
    backdrop = { image, dim: number(input.backdrop.dim, 0.7, 0, 0.95, '背景遮罩') };
  }
  return { id, name: text(input.name, '主题名称', 40), author: text(input.author, '作者', 40, true), scheme: input.scheme, colors, radius: number(input.radius, 10, 0, 20, '圆角'), fontUi, fontDisplay, glass: number(input.glass, 14, 0, 24, '毛玻璃强度'), backdrop };
}

export function exportSkin(value) {
  const { builtin, ...rest } = value;
  return { format: SKIN_FORMAT, version: 1, ...rest };
}

export function skinVariables(value) {
  const c = value.colors;
  // 强调色被当作文字或图标颜色用时，亮色方案里它常常太浅；压向正文色，直到在面板、卡片以及
  // 强调色压出来的选中 / 悬停 / 徽章底色上都仍然读得清。
  const surfaces = accentSurfaces(c);
  const accentSafe = readableAccent(c.accent, c.text, surfaces);
  const accent2Safe = readableAccent(c.accent2, c.text, surfaces);
  // 主按钮是强调色渐变填充，用户给的墨色压不住时退回白 / 近黑。
  const accentInk = readableInk(c.accentInk, c.accent, mixHex(c.accent, c.accent2, 0.7));
  return {
    '--bg': c.bg, '--bg-2': c.bg2, '--panel': c.panel, '--card': c.card, '--line': c.line, '--text': c.text, '--muted': c.muted,
    '--accent': c.accent, '--accent-2': c.accent2, '--gold': c.accent2, '--accent-ink': accentInk, '--accent-safe': accentSafe, '--accent-2-safe': accent2Safe, '--danger': c.danger, '--success': c.success,
    '--radius': value.radius + 'px', '--font-ui': FONT_STACKS[value.fontUi].stack, '--font-display': FONT_STACKS[value.fontDisplay].stack,
    '--glass': value.glass + 'px', '--backdrop': value.backdrop ? 'url("' + value.backdrop.image + '")' : 'none', '--backdrop-dim': String(value.backdrop ? value.backdrop.dim : 1),
    // Variables used by the login, access and viewer pages.
    '--page': c.bg, '--surface': c.panel, '--border': c.line, '--error': c.danger
  };
}

export function applySkin(root, value, storage) {
  const vars = skinVariables(value);
  for (const [key, v] of Object.entries(vars)) root.style.setProperty(key, v);
  root.dataset.skin = value.id;
  root.dataset.backdrop = value.backdrop ? 'true' : 'false';
  root.dataset.theme = value.scheme;
  // skin-boot.js replays this before first paint; the backdrop image stays out of the cache.
  if (storage) { const { '--backdrop': _image, ...rest } = vars; try { storage.setItem('gal-studio-skin-vars', JSON.stringify({ scheme: value.scheme, id: value.id, vars: rest })); } catch { /* cache is optional */ } }
}

// Browser preference storage. Corrupt entries fall back to built-in skins.
export function readSkinState(storage) {
  const read = key => { try { return storage.getItem(key); } catch { return null; } };
  let custom = [];
  try {
    const list = JSON.parse(read('gal-studio-skins') || '[]');
    if (Array.isArray(list)) for (const item of list.slice(0, MAX_CUSTOM_SKINS)) { try { custom.push(normalizeSkin(item)); } catch { /* skip invalid entry */ } }
  } catch { custom = []; }
  let pair = { ...DEFAULT_SKIN };
  try { const saved = JSON.parse(read('gal-studio-skin-pair') || 'null'); if (saved && typeof saved === 'object') pair = { dark: String(saved.dark || pair.dark), light: String(saved.light || pair.light) }; } catch { /* default pair */ }
  const legacy = read('gal-studio-theme');
  const activeId = read('gal-studio-skin') || (legacy === 'light' ? pair.light : pair.dark);
  return { custom, pair, activeId };
}
export function allSkins(state) { return [...BUILTIN_SKINS, ...state.custom]; }
export function findSkin(state, id) { return allSkins(state).find(s => s.id === id) || BUILTIN_SKINS[0]; }

export function writeSkinState(storage, state) {
  try {
    storage.setItem('gal-studio-skins', JSON.stringify(state.custom.map(exportSkin)));
    storage.setItem('gal-studio-skin-pair', JSON.stringify(state.pair));
    storage.setItem('gal-studio-skin', state.activeId);
    storage.setItem('gal-studio-theme', findSkin(state, state.activeId).scheme);
    return true;
  } catch { return false; }
}

// Activates a skin and remembers it as the preferred skin for its scheme.
export function activate(state, id) {
  const value = findSkin(state, id);
  return { ...state, activeId: value.id, pair: { ...state.pair, [value.scheme]: value.id } };
}
export function toggleScheme(state) {
  const current = findSkin(state, state.activeId), target = current.scheme === 'dark' ? 'light' : 'dark';
  const id = allSkins(state).some(s => s.id === state.pair[target] && s.scheme === target) ? state.pair[target] : DEFAULT_SKIN[target];
  return activate(state, id);
}
export function installSkin(state, value) {
  const custom = state.custom.filter(s => s.id !== value.id);
  if (custom.length >= MAX_CUSTOM_SKINS) throw new Error('最多安装 ' + MAX_CUSTOM_SKINS + ' 个自定义主题');
  return { ...state, custom: [...custom, value] };
}
export function removeSkin(state, id) {
  const next = { ...state, custom: state.custom.filter(s => s.id !== id) };
  return state.activeId === id ? activate(next, DEFAULT_SKIN[findSkin(state, id).scheme]) : next;
}

// Used by the login, access and viewer pages before any editor code loads.
export function bootSkin(root = document.documentElement, storage = globalThis.localStorage) {
  let state;
  try { state = readSkinState(storage); } catch { state = { custom: [], pair: { ...DEFAULT_SKIN }, activeId: DEFAULT_SKIN.dark }; }
  applySkin(root, findSkin(state, state.activeId), storage);
  return state;
}
