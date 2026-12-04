import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Authoring chrome must stay on skin tokens so every skin restyles it. Two things are
// deliberately excluded: the game stage, which is the picture being authored rather than
// editor decoration, and pure black/white literals, which are used for drop shadows and
// for strokes on top of accent fills or imagery — both must survive any skin.
const ARTWORK_KEEP = /#stage-empty|\.stage-top|\.stage-shade|#dialogue|#speaker-name|#dialogue-text|\.dialogue-footer|\.chapter-label|#scene-location|#asset-status|\.ui-title|\.ui-runtime|\.preview-body|#effect-preview|\.stage-actor\.speaking|#stage:fullscreen|\.pm-asset img/;
const WHITE_ON_FILL = /^(color|border|border-color|outline|outline-color|-webkit-text-stroke)$/;
const SHADOW_LIKE = /^(box-shadow|text-shadow|filter)$/;
const PURE_WHITE = /^#fff(?:fff)?$/i, PURE_BLACK = /^#000(?:000)?$/i;
const CHROME_SHEETS = ['style.css', 'theme.css', 'assets.css', 'text-workspace.css', 'projects.css', '../extensions/live2d-studio/live2d.css', 'dialogue-tools.css', 'effects.css'];
const HEX = /^#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/;

// Walks declarations and reports literal colours a skin cannot restyle.
function hardCodedColours(css) {
  const offenders = [];
  let i = 0, prelude = '', decl = '', stack = [];
  const property = () => decl.split(':')[0].trim();
  while (i < css.length) {
    if (css.startsWith('/*', i)) { const end = css.indexOf('*/', i + 2); i = end < 0 ? css.length : end; continue; }
    const ch = css[i];
    if (ch === '{') { stack.push(prelude.replace(/\/\*[\s\S]*?\*\//g, '').trim()); prelude = ''; decl = ''; i++; continue; }
    if (ch === '}') { stack.pop(); prelude = ''; decl = ''; i++; continue; }
    const insideRule = stack.length && !stack.at(-1).startsWith('@');
    if (insideRule && ch === '#') {
      const found = HEX.exec(css.slice(i));
      const onArtwork = () => stack.some(s => s.startsWith(':root') || ARTWORK_KEEP.test(s));
      // `#000 72%,transparent)` is the idiom for a pure-opacity tint: scrims and shadows,
      // which must stay dark (or bright) whatever the skin paints around them.
      const opacityMix = found && /^\s*[\d.]+%\s*,\s*transparent\s*\)/.test(css.slice(i + found[0].length, i + found[0].length + 40));
      const allowed = !!found && ((PURE_WHITE.test(found[0]) && (WHITE_ON_FILL.test(property()) || opacityMix)) || (PURE_BLACK.test(found[0]) && (SHADOW_LIKE.test(property()) || opacityMix)) || onArtwork());
      if (found && !allowed) offenders.push(stack.at(-1) + ' [' + property() + '] ' + found[0]);
      if (found) { i += found[0].length; continue; }
    }
    if (insideRule) decl = ch === ';' ? '' : decl + ch;
    else prelude += ch;
    i++;
  }
  return offenders;
}

const load = name => readFile(new URL('../web/' + name, import.meta.url), 'utf8');

test('authoring sheets keep chrome colours on skin tokens', async () => {
  for (const name of CHROME_SHEETS) assert.deepEqual(hardCodedColours(await load(name)), [], name + ' hard-codes editor chrome colours; use skin tokens');
});

test('shadows and artwork mattes stay skin-independent', async () => {
  const [style, projects] = await Promise.all([load('style.css'), load('projects.css')]);
  // A drop shadow is black in every skin; a panel-coloured one turns into a white halo in light skins.
  assert.doesNotMatch(style, /box-shadow:[^;}]*var\(--panel\)/, 'drop shadows must not follow the panel colour');
  // Thumbnails need a fixed dark matte so transparent artwork stays visible.
  assert.match(projects, /\.pm-asset img\{[^}]*background:#17201d/, 'project thumbnails keep their dark artwork matte');
});

test('every token used by authoring sheets is declared by a skin', async () => {
  const [studio, skins] = await Promise.all([load('studio.css'), load('skins.mjs')]);
  const declared = new Set([...studio.matchAll(/(--[a-z][a-z0-9-]*)\s*:/g), ...skins.matchAll(/'(--[a-z][a-z0-9-]*)'/g)].map(m => m[1]));
  for (const key of ['--panel', '--text', '--accent', '--accent-2', '--accent-ink', '--accent-safe', '--accent-2-safe', '--danger']) assert.ok(declared.has(key), 'missing shared token ' + key);
  for (const name of CHROME_SHEETS)
    // --ui-* tokens belong to the authored game UI and are set from project data at runtime.
    for (const used of new Set([...(await load(name)).matchAll(/var\(\s*(--[a-z][a-z0-9-]*)/g)].map(m => m[1])))
      assert.ok(declared.has(used) || used.startsWith('--ui-'), name + ' uses undeclared token ' + used);
});

// The raw accent is a *fill* token: on light skins it is too pale to write text with, so the
// sheets mix text from --accent-safe / --accent-2-safe instead, which skins.mjs darkens until it
// clears the contrast margin on every surface the chrome paints (panel, card, and the accent-tinted
// selected / hover / badge backgrounds). Stage artwork keeps its own colours.
const STAGE_LIKE = /#stage|\.stage\b|\.stage-[a-z-]+|#dialogue|#speaker-name|\.dialogue-footer|\.chapter-label|#scene-|\.stage-actor|\.ui-title|\.ui-runtime|\.ui-node|\.preview-body|#effect-preview|\.pm-asset|\.player-|\.hud|\.live2d-|game-ui|:exported/;

test('chrome text mixes from the readable accent tokens, not the raw accent', async () => {
  for (const name of CHROME_SHEETS) {
    for (const rule of (await load(name)).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = rule[1].trim().replace(/\s+/g, ' ');
      if (ARTWORK_KEEP.test(selector) || STAGE_LIKE.test(selector)) continue;
      const colour = (rule[2].match(/(?:^|[;{])\s*color\s*:([^;{}]+)/) || [])[1] || '';
      assert.ok(!/var\(--accent(-2)?\)|var\(--gold\)/.test(colour),
        name + ' 的「' + selector + '」直接拿强调色当文字颜色，应改用 --accent-safe / --accent-2-safe');
    }
  }
});
