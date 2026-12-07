import {emptyImageLayout,validateImageLayout} from './image-layout.mjs';
import {defaultGallery} from './gallery.mjs';
import { uuid } from './uuid.mjs';
import {MENU_COMPONENTS,menuComponentElements} from './ui-menu-components.mjs';

export const UI_ACTIONS = {
  new: '开始游戏', continue: '继续游戏', save: '存档', load: '读档', quicksave: '快速存档', quickload: '快速读档', auto: '自动', skip: '快进', history: '回想', settings: '设置', hide: '隐藏对白', title: '返回标题', fullscreen: '全屏', gallery: '鉴赏', 'gallery-portraits':'立绘与差分鉴赏', 'gallery-cg':'CG 鉴赏', 'gallery-backgrounds':'背景鉴赏', 'gallery-bgm':'音乐鉴赏', credits: '制作名单', dialogue: '对白显示区域'
};
export const START_ACTIONS = ['new', 'continue', 'load', 'settings', 'gallery', 'gallery-portraits', 'gallery-cg', 'gallery-backgrounds', 'gallery-bgm', 'credits'];
export const HUD_ACTIONS = ['quicksave', 'quickload', 'save', 'load', 'auto', 'skip', 'history', 'settings', 'hide', 'title', 'fullscreen', 'gallery', 'gallery-portraits', 'gallery-cg', 'gallery-backgrounds', 'gallery-bgm'];
export const UI_SCREENS={title:'开始界面',ingame:'游戏内',save:'存档 / 读档',settings:'设置',gallery:'鉴赏',credits:'制作名单'};
export const MENU_SCREENS=['save','settings','gallery','credits'];
Object.assign(UI_ACTIONS,{'menu-panel':'菜单面板底','menu-title':'子界面标题','menu-content':'动态内容区域','menu-close':'关闭子界面'});
for(const component of Object.values(MENU_COMPONENTS).flat())UI_ACTIONS[component.action]=component.label;
UI_ACTIONS.speaker='角色名字框';
export const screenActions = screen => screen === 'title' ? START_ACTIONS : screen==='ingame'?[...HUD_ACTIONS, 'dialogue','speaker']:MENU_SCREENS.includes(screen)?['menu-panel','menu-title','menu-content','menu-close',...MENU_COMPONENTS[screen].map(c=>c.action)]:[];

export function makeSpeakerElement(config,rect){
  const dialogue=config.screens.ingame.elements.find(e=>e.action==='dialogue');
  if(!dialogue)return null;
  const round=n=>Math.round(n*100)/100,width=round(Math.min(100,Math.max(1,rect?.width||12))),height=round(Math.min(100,Math.max(1,rect?.height||5)));
  let id='speaker-nameplate';while(config.screens.ingame.elements.some(e=>e.id===id))id+='-name';
  return {id,kind:'text',label:'角色名字框',action:'speaker',asset:null,visible:true,opacity:1,z:Math.min(1000,dialogue.z+1),x:round(Math.max(0,Math.min(100-width,rect?.x??dialogue.x+dialogue.width*.02))),y:round(Math.max(0,Math.min(100-height,rect?.y??dialogue.y-height-1))),width,height};
}
export function menuUITemplate(screen,options){
  if(!MENU_SCREENS.includes(screen))return [];
  const element=(id,kind,label,action,x,y,width,height,z)=>({id,kind,label,action,x,y,width,height,z,asset:null,visible:true,opacity:1});
  return [element('menu-panel','text','','menu-panel',6,5,88,90,0),element('menu-heading','text',UI_SCREENS[screen],'menu-title',10,8,65,9,2),element('menu-back','button','返回','menu-close',79,8,11,8,3),...menuComponentElements(screen,options)];
}
export const UI_SLOTS = { atlas: '整套透明 UI 图集', titleBackground: '开始界面背景', dialogueSkin: '对白框', panelSkin: '菜单面板', buttonSkin: '普通按钮', hoverSkin: '悬停按钮', quicksave: '快速存档图标', quickload: '快速读档图标', auto: '自动播放图标', skip: '快进图标', history: '历史图标', settings: '设置图标', hide: '隐藏对白图标', title: '返回标题图标', fullscreen: '全屏图标' };
export const GAMEPLAY_PANEL_PRESETS = [
  { id: 'auto', name: '跟随作品预设', polarity: 'auto', desc: '自动匹配当前作品的 Galgame UI 质感预设' },
  { id: 'velvet-gilt', name: '丝绒鎏金', polarity: 'dark', desc: '黑曜紫檀 + 1px 香槟古金嵌线，适合酒馆/歌剧/复古' },
  { id: 'noir-dossier', name: '绯夜档案', polarity: 'dark', desc: '深酒黑 + 绯红玫瑰书签，适合乙女/悬疑/搜证' },
  { id: 'sugar-ribbon', name: '奶霜丝带', polarity: 'light', desc: '草莓奶霜亮底 + 虚线内缝线，适合甜酷/日常/萌系' },
  { id: 'soda-pop', name: '汽水波普', polarity: 'light', desc: '冰汽水白 + 硬边波普错位投影，适合元气/偶像/喜剧' },
  { id: 'astral-tactical', name: '星轨战术', polarity: 'dark', desc: '深空舰桥蓝 + 冰蓝遥测刻度，适合科幻/回合对抗' },
  { id: 'ivory-editorial', name: '象牙画报', polarity: 'light', desc: '棉麻象牙纸 + 古铜藏书票双线，适合文艺/书信/治愈' },
  { id: 'glass-mist', name: '琉璃雾幕', polarity: 'dark', desc: '高透冷夜磨砂玻璃 + 柔光高光边，百搭现代都市' },
  { id: 'uncanny-abyss', name: '朱砂怪谈', polarity: 'dark', desc: '冥墨焦黑 + 0px 辰砂错位双框，适合民俗/怪谈/暗黑' }
];
export const GAMEPLAY_PANEL_LAYOUTS = [
  { id: 'center', name: '居中舞台' },
  { id: 'left', name: '靠左避让立绘' },
  { id: 'right', name: '靠右避让立绘' },
  { id: 'compact', name: '紧凑悬浮' }
];
export const GAMEPLAY_PANEL_ORNAMENTS = [
  { id: 'auto', name: '跟随皮肤默认' },
  { id: 'minimal', name: '极简无雕饰' },
  { id: 'hairline', name: '单细线边框' },
  { id: 'double-frame', name: '双层内嵌细线' },
  { id: 'corner-gems', name: '四角菱徽/刻度' },
  { id: 'pop-offset', name: '硬边错位投影' }
];
export function resolveGameplayPreset(preset, designPresetId) {
  if (preset && preset !== 'auto' && GAMEPLAY_PANEL_PRESETS.some(p => p.id === preset)) return preset;
  const map = {
    'velvet-gilt': 'velvet-gilt', 'analog-mystery': 'velvet-gilt', 'soft-romance': 'noir-dossier',
    'ink-noir': 'noir-dossier', 'sugar-ribbon': 'sugar-ribbon', 'soda-pop': 'soda-pop',
    'graphite-slate': 'astral-tactical', 'summer-air': 'astral-tactical', 'retro-terminal': 'astral-tactical',
    'ivory-editorial': 'ivory-editorial', 'swiss-mist': 'ivory-editorial',
    'uncanny-abyss': 'uncanny-abyss', 'clinical-glitch': 'ivory-editorial'
  };
  return map[designPresetId] || 'velvet-gilt';
}
export function defaultGameplayStyle() {
  return { preset: 'auto', layout: 'center', ornament: 'auto', opacity: 0.94, radius: null, blur: 14, accent: '' };
}
export function defaultGameUI() {
  return { version: 2, enabled: true, designPresetId: null, gallery:defaultGallery(), imageLayout:emptyImageLayout(),
    title: { enabled: true, text: '', subtitle: 'A story waiting to happen', x: 50, y: 30, align: 'center', buttonWidth: 250, gap: 10, background: null },
    hud: { anchor: 'bottom-right', direction: 'row', offsetX: 2, offsetY: 2, scale: 100, gap: 5, opacity: 1, showLabels: true },
    theme: { accent: '#83b9ab', text: '#f3f4ed', button: '#243d49', panel: '#142e3a', panelOpacity: 0.94, radius: 7, fontId: 'system', fontSize: 18, buttonSkin: null, hoverSkin: null, panelSkin: null, dialogueSkin: null },
    gameplay: defaultGameplayStyle(),
    menus: { width: 82, height: 86, slots: 6, credits: '使用Agentic-Galhub 制作', autoSeconds: 3 },
    startButtons: [], hudButtons: [], screens: Object.fromEntries(Object.keys(UI_SCREENS).map(id=>[id,{elements:[]}]))
  };
}
UI_SLOTS.titleArt = '艺术字标题';
UI_SLOTS.titleDecoration = '标题底饰';
UI_SLOTS.history = '回想图标';
// Explicitly applied in the editor; existing authored layouts remain intact.
export function traditionalUITemplate(screen){
  if(MENU_SCREENS.includes(screen))return menuUITemplate(screen);
  const actions=screen==='title'?['new','continue','load','settings','gallery','credits']:['quicksave','quickload','save','load','auto','skip','history','settings','hide','title','fullscreen'];
  const buttons=actions.map((action,i)=>({id:'classic-'+action,kind:'button',label:UI_ACTIONS[action],action,asset:null,x:screen==='title'?68:4+i*8.36,y:screen==='title'?25+i*10:92,width:screen==='title'?25:7.8,height:screen==='title'?8:5.5,z:2,opacity:1,visible:true}));
  if(screen==='ingame')buttons.unshift({id:'classic-dialogue',kind:'text',label:'对白',action:'dialogue',asset:null,x:4,y:70,width:92,height:20,z:1,opacity:1,visible:true});
  return buttons;
}
export function gameUIAssetKind(config,asset){
  const custom=config?.gallery?.items?.find(e=>e.asset.filename===asset?.filename);if(custom)return custom.kind||{portraits:'portrait',cg:'cg',backgrounds:'background',bgm:'bgm'}[custom.category];
  const id=Object.entries(config?.gallery?.entries||{}).find(([,e])=>e.asset?.filename===asset?.filename)?.[0];
  return {portrait:'portrait',cg:'cg',backgrounds:'background',bgm:'bgm'}[id?.split(':')[0]]||'ui';
}
export function gameUIAssets(config) {
  if (!config) return [];
  return [...Object.values(config.gallery?.entries||{}).map(e=>e.asset),...(config.gallery?.items||[]).map(e=>e.asset),config.title?.background, ...['buttonSkin','hoverSkin','panelSkin','dialogueSkin'].map(k => config.theme?.[k]), ...(config.startButtons || []).map(b => b.asset), ...(config.hudButtons || []).map(b => b.asset), ...Object.values(config.screens || {}).flatMap(s => (s.elements || []).flatMap(e => [e.asset,...['trackAsset','thumbAsset','hoverAsset','selectedAsset'].map(k=>e.componentStyle?.[k])]))].filter(Boolean);
}

export function normalizeGameUI(config, { migrateLegacy = true } = {}) {
  const out = defaultGameUI();
  if (!config) return out;
  for (const key of ['title', 'hud', 'theme', 'gameplay', 'menus', 'gallery']) Object.assign(out[key], structuredClone(config[key] || {}));
  if(config.gallery&&config.gallery.mode===undefined)out.gallery.mode='automatic';
  out.enabled = config.enabled !== false;
  out.designPresetId = config.designPresetId ?? null;
  out.imageLayout = config.imageLayout ? validateImageLayout(config.imageLayout) : emptyImageLayout();
  if (config.screens) { for(const id of Object.keys(UI_SCREENS))if(config.screens[id])out.screens[id]=structuredClone(config.screens[id]);return out; }
  if (!migrateLegacy) return out;
  for (const [screen, key] of [['title', 'startButtons'], ['ingame', 'hudButtons']]) {
    const list = (config[key] || []).filter(b => b.visible);
    out.screens[screen].elements = list.map((b, i) => ({ id: screen + '-' + b.id, kind: 'button', label: b.label, action: b.id, asset: b.asset || null, x: screen === 'title' ? 38 : 2 + i * 8.6, y: screen === 'title' ? 38 + i * 8 : 90, width: screen === 'title' ? 24 : 8, height: 7, z: i + 1, opacity: 1, visible: true }));
  }
  for (const [key, y, height] of [['text', 15, 12], ['subtitle', 28, 6]]) if (out.title[key]) out.screens.title.elements.unshift({ id: 'title-' + key, kind: 'text', label: out.title[key], action: null, asset: null, x: 15, y, width: 70, height, z: 0, opacity: 1, visible: true });
  return out;
}

export function placeUIElement(item = {}, x = 40, y = 40) {
  const position = (value, max) => Math.round(Math.max(0, Math.min(max, value)) * 100) / 100;
  const w=item.width||item.asset?.alpha?.width,h=item.height||item.asset?.alpha?.height,known=Number.isFinite(w)&&w>0&&Number.isFinite(h)&&h>0;
  const scale=known?Math.min(1,1280/w,720/h):1,width=known?w*scale/12.8:20,height=known?h*scale/7.2:10;
  return { id: 'ui-' + uuid(), kind: item.asset ? 'image' : (item.kind || 'button'), label: item.label ?? (item.asset ? '' : '按钮'), asset: item.asset ? structuredClone(item.asset) : null, action: null, x: position(x, 100-width), y: position(y, 100-height), width, height, ...(known?{sourceWidth:w,sourceHeight:h,lockAspect:true}:{}), z: 1, opacity: 1, visible: true };
}

export function transformUIElement(element, mode, start, point, rect) {
  const dx = (point.x - start.x) / rect.width * 100, dy = (point.y - start.y) / rect.height * 100;
  const bound = (n, min, max) => Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
  if(mode==='resize'&&element.lockAspect){
    const delta=Math.abs(dx/element.width)>=Math.abs(dy/element.height)?dx/element.width:dy/element.height;
    const scale=Math.max(Math.max(.01/element.width,.01/element.height),Math.min(1+delta,(100-element.x)/element.width,(100-element.y)/element.height));
    return {...element,width:element.width*scale,height:element.height*scale};
  }
  return mode === 'resize' ? { ...element, width: bound(element.width + dx, 1, 100 - element.x), height: bound(element.height + dy, 1, 100 - element.y) } : { ...element, x: bound(element.x + dx, 0, 100 - element.width), y: bound(element.y + dy, 0, 100 - element.height) };
}


