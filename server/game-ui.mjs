import {validateGallery} from './gallery-config.mjs';
import {validateImageLayout} from '../web/image-layout.mjs';
import { assert, text, clone } from './util.mjs';
import { defaultGameUI, START_ACTIONS, HUD_ACTIONS, gameUIAssets, normalizeGameUI, screenActions,UI_SCREENS,MENU_SCREENS,GAMEPLAY_PANEL_PRESETS,GAMEPLAY_PANEL_LAYOUTS,GAMEPLAY_PANEL_ORNAMENTS } from '../web/ui-config.mjs';
import { GALGAME_UI_PRESETS } from '../web/ui-design-presets.mjs';
import { fontLibrary, fontBytes } from './fonts.mjs';

export async function validateGameUI(store, input, catalog, projectId) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '游戏 UI 设置无效');
  const out = defaultGameUI();
  out.gallery=validateGallery(input.gallery,catalog,projectId);
  if(input.imageLayout!==undefined)out.imageLayout=validateImageLayout(input.imageLayout);
  const number = (v, min, max, label) => { assert(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max, label + '超出范围（允许 '+min+'–'+max+'）'); return v; };
  const bool = (v, label) => { assert(typeof v === 'boolean', label + '必须为开关'); return v; };
  const choice = (v, values, label) => { assert(values.includes(v), label + '无效；允许值：'+values.join('、')); return v; };
  const asset = value => { if (value === null || value === undefined) return null; const a = catalog.find(c => c.asset.filename === (typeof value === 'string' ? value : value.filename) && c.asset.mime.startsWith('image/')); assert(a, 'UI 图片不在本地素材库'); return clone(a.asset); };
  if (input.enabled !== undefined) out.enabled = bool(input.enabled, '游戏 UI');
  if (input.designPresetId !== undefined) out.designPresetId = input.designPresetId === null ? null : choice(input.designPresetId, GALGAME_UI_PRESETS.map(p => p.id), 'Galgame UI 设计预设');
  for (const block of ['title','hud','theme','gameplay','menus']) if (input[block] !== undefined) assert(input[block] && typeof input[block] === 'object' && !Array.isArray(input[block]), block + '设置无效');
  const title = input.title || {}, hud = input.hud || {}, theme = input.theme || {}, gameplay = input.gameplay || {}, menus = input.menus || {};
  const langMap = (raw, max, label) => {
    if (raw === undefined) return undefined;
    assert(raw && typeof raw === 'object' && !Array.isArray(raw), label + '多语言映射无效');
    const clean = {};
    for (const k of ['zh', 'ja', 'en']) if (raw[k] !== undefined && raw[k] !== '') clean[k] = text(raw[k], `${label}.${k}`, max, true);
    return Object.keys(clean).length ? clean : undefined;
  };
  for (const [k,max] of [['text',120],['subtitle',240]]) if (title[k] !== undefined) out.title[k] = text(title[k], k, max, true);
  const tv = langMap(title.titleVariants, 120, '标题'); if (tv) out.title.titleVariants = tv;
  const sv = langMap(title.subtitleVariants, 240, '副标题'); if (sv) out.title.subtitleVariants = sv;
  if (title.enabled !== undefined) out.title.enabled = bool(title.enabled,'标题界面');
  if (title.align !== undefined) out.title.align = choice(title.align,['left','center','right'],'标题对齐');
  for (const [k,min,max] of [['x',10,90],['y',8,65],['buttonWidth',120,400],['gap',0,30]]) if (title[k] !== undefined) out.title[k] = number(title[k],min,max,k);
  out.title.background = asset(title.background);
  if (hud.anchor !== undefined) out.hud.anchor = choice(hud.anchor,['top-left','top-right','bottom-left','bottom-right'],'工具栏位置');
  if (hud.direction !== undefined) out.hud.direction = choice(hud.direction,['row','column'],'工具栏方向');
  for (const [k,min,max] of [['offsetX',0,40],['offsetY',0,40],['scale',50,160],['gap',0,24],['opacity',0.15,1]]) if (hud[k] !== undefined) out.hud[k] = number(hud[k],min,max,k);
  if (hud.showLabels !== undefined) out.hud.showLabels = bool(hud.showLabels,'按钮文字');
  for (const k of ['accent','text','button','panel']) if (theme[k] !== undefined) { assert(typeof theme[k] === 'string' && /^#[a-f0-9]{6}$/i.test(theme[k]),'UI 颜色无效'); out.theme[k]=theme[k]; }
  for (const [k,min,max] of [['panelOpacity',0.1,1],['radius',0,40],['fontSize',12,32]]) if (theme[k] !== undefined) out.theme[k] = number(theme[k],min,max,k);
  if (theme.fontId !== undefined) { assert(typeof theme.fontId === 'string' && /^[a-z0-9_-]{1,80}$/.test(theme.fontId),'字体 ID 无效'); out.theme.fontId=theme.fontId; }
  if (out.theme.fontId !== 'system') { const f=(await fontLibrary(store)).find(f=>f.id===out.theme.fontId); assert(f,'UI 字体不存在'); await fontBytes(store,f); }
  for (const k of ['buttonSkin','hoverSkin','panelSkin','dialogueSkin']) out.theme[k]=asset(theme[k]);
  if (gameplay.preset !== undefined) out.gameplay.preset = choice(gameplay.preset, GAMEPLAY_PANEL_PRESETS.map(p => p.id), '玩法面板风格');
  if (gameplay.layout !== undefined) out.gameplay.layout = choice(gameplay.layout, GAMEPLAY_PANEL_LAYOUTS.map(l => l.id), '玩法面板位置');
  if (gameplay.ornament !== undefined) out.gameplay.ornament = choice(gameplay.ornament, GAMEPLAY_PANEL_ORNAMENTS.map(o => o.id), '玩法面板边框雕饰');
  if (gameplay.opacity !== undefined) out.gameplay.opacity = number(gameplay.opacity, 0.65, 1, '玩法面板不透明度');
  if (gameplay.radius !== undefined) out.gameplay.radius = gameplay.radius === null ? null : Math.round(number(gameplay.radius, 0, 28, '玩法面板圆角'));
  if (gameplay.blur !== undefined) out.gameplay.blur = Math.round(number(gameplay.blur, 0, 24, '玩法面板磨砂模糊'));
  if (gameplay.accent !== undefined) { assert(typeof gameplay.accent === 'string' && (gameplay.accent === '' || /^#[a-f0-9]{6}$/i.test(gameplay.accent)), '玩法面板强调色无效'); out.gameplay.accent = gameplay.accent; }
  for (const [k,min,max] of [['width',40,96],['height',40,96],['slots',1,12],['autoSeconds',1,15]]) if (menus[k] !== undefined) out.menus[k]=number(menus[k],min,max,k);
  assert(Number.isInteger(out.menus.slots),'存档槽数量应为整数');
  if (menus.credits !== undefined) out.menus.credits=text(menus.credits,'制作名单',6000,true);
  const cv = langMap(menus.creditsVariants, 6000, '制作名单'); if (cv) out.menus.creditsVariants = cv;
  for (const [key, allowed] of [['startButtons',START_ACTIONS],['hudButtons',HUD_ACTIONS]]) {
    if (input[key] === undefined) continue;
    assert(Array.isArray(input[key]) && input[key].length<=allowed.length,'按钮列表无效'); const seen=new Set();
    out[key]=input[key].map(b=>{assert(b && allowed.includes(b.id) && !seen.has(b.id),'按钮动作无效或重复');seen.add(b.id);return {id:b.id,label:text(b.label,'按钮文字',30),visible:bool(b.visible,'按钮可见性'),asset:asset(b.asset)};});
  }
  if (input.screens !== undefined) {
    assert(input.screens && typeof input.screens === 'object' && !Array.isArray(input.screens), 'UI 画面无效');
    assert(Object.keys(input.screens).every(id=>Object.hasOwn(UI_SCREENS,id)),'未知 UI 子界面');
    for (const screen of Object.keys(UI_SCREENS)) {
      const elements = input.screens[screen]?.elements??(MENU_SCREENS.includes(screen)?[]:undefined);
      assert(Array.isArray(elements) && elements.length <= 100, '每个 UI 画面最多 100 个元素');
      const seen = new Set();
      out.screens[screen].elements = elements.map(e => {
        assert(e && typeof e === 'object' && /^[a-zA-Z0-9_-]{1,80}$/.test(e.id) && !seen.has(e.id), 'UI 元素 ID 无效或重复'); seen.add(e.id);
        const result = { id: e.id, kind: choice(e.kind, ['image', 'text', 'button'], 'UI 元素类型'), label: text(e.label ?? '', 'UI 文字', 500, true), asset: asset(e.asset), action: e.action == null ? null : choice(e.action, screenActions(screen), '关联功能'), visible: bool(e.visible, '元素可见性') };
        for (const [key, min, max] of [['x',0,100], ['y',0,100], ['width',0.01,100], ['height',0.01,100], ['z',0,1000], ['opacity',0,1]]) result[key] = number(e[key],min,max,'UI '+key);
        if(e.lockAspect!==undefined)result.lockAspect=bool(e.lockAspect,'锁定图片比例');
        if(e.typography!==undefined){
          const t=e.typography;assert(t&&typeof t==='object'&&!Array.isArray(t),'UI 元素文字样式无效');result.typography={};
          if(t.fontSize!==undefined)result.typography.fontSize=number(t.fontSize,12,96,'UI 文字大小');
          if(t.fontWeight!==undefined)result.typography.fontWeight=number(t.fontWeight,100,900,'UI 文字粗细');
          if(t.align!==undefined)result.typography.align=choice(t.align,['left','center','right'],'UI 文字对齐');
          if(t.fontFamily!==undefined)result.typography.fontFamily=choice(t.fontFamily,['serif','sans-serif','rounded','monospace','kai'],'UI 字体类别');
          if(t.color!==undefined){assert(/^#[a-f0-9]{6}$/i.test(t.color),'UI 文字颜色无效');result.typography.color=t.color;}
        }
        if(e.componentStyle!==undefined){
          const s=e.componentStyle;assert(s&&typeof s==='object'&&!Array.isArray(s),'组件样式无效');result.componentStyle={};
          for(const key of ['background','borderColor'])if(s[key]!==undefined){assert(/^#[a-f0-9]{6}$/i.test(s[key]),'组件颜色无效');result.componentStyle[key]=s[key];}
          for(const [key,min,max]of [['padding',0,40],['radius',0,60],['borderWidth',0,10],['trackHeight',2,40],['thumbSize',8,80],['columns',1,6],['gap',0,60],['imageHeight',60,600]])if(s[key]!==undefined)result.componentStyle[key]=number(s[key],min,max,'组件 '+key);
          if(s.columns!==undefined)assert(Number.isInteger(s.columns),'鉴赏列数必须为整数');
          for(const key of ['trackAsset','thumbAsset','hoverAsset','selectedAsset'])if(s[key]!==undefined)result.componentStyle[key]=asset(s[key]);
        }
        for(const key of ['sourceWidth','sourceHeight'])if(e[key]!==undefined)result[key]=number(e[key],1,65535,'原图尺寸');
        assert(result.x + result.width <= 100.01 && result.y + result.height <= 100.01, 'UI 元素超出画布');
        assert(result.kind !== 'image' || result.asset, '图片元素需要素材');
        return result;
      });
      assert(elements.filter(e => e.action === 'dialogue').length <= 1, '游戏内只能关联一个对白显示区域');
      assert(elements.filter(e => e.action === 'speaker').length <= 1, '游戏内只能关联一个角色名字框');
      for(const role of ['menu-panel','menu-title','menu-content','menu-close'])assert(elements.filter(e=>e.action===role).length<=1,'子界面只能关联一个'+role+'区域');
      if(MENU_SCREENS.includes(screen))for(const action of screenActions(screen).filter(a=>!a.startsWith('menu-')))assert(elements.filter(e=>e.action===action).length<=1,'子界面只能关联一个'+action+'组件');
    }
    out.startButtons = []; out.hudButtons = [];
  } else {
    out.screens = normalizeGameUI({ ...out, screens: undefined }).screens;
  }
  for (const a of gameUIAssets(out)) assert(await store.hasAsset(a.filename),'UI 素材文件已丢失');
  return out;
}

