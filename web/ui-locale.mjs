import {setUiMessages, uiText} from './ui-text.mjs';

const picker = document.querySelector('#ui-language');
const scope = picker.dataset.surface;
const community = scope === 'community';
const storageKey = 'galhub.ui.language.' + (community ? 'community' : 'studio');
const locales = {'zh-CN':'简体中文', en:'English', ja:'日本語', 'zh-TW':'繁體中文', ko:'한국어'};
const packs = {ja:'locale-ja', 'zh-TW':'locale-zh-tw', ko:'locale-ko'};
const installQuestion = {ja:'日本語の言語パックをインストールして切り替えますか？', 'zh-TW':'要安裝繁體中文語言套件並切換嗎？', ko:'한국어 언어 팩을 설치하고 전환할까요?'};
let available = new Set(['zh-CN','en']);
let current = 'zh-CN';

function readPreference() {
  const query = community && new URL(location.href).searchParams.get('lang');
  if (query && Object.hasOwn(locales, query)) return query;
  try {return localStorage.getItem(storageKey);} catch {return null;}
}
function prefer(code) {
  try {localStorage.setItem(storageKey,code);} catch {}
  if (community && new URL(location.href).searchParams.has('lang')) {
    const url = new URL(location.href);
    url.searchParams.set('lang',code);
    history.replaceState(history.state,'',url);
  }
}
async function readJson(path) {
  const response = await fetch(path,{cache:'no-store'});
  if (!response.ok) throw Error(await response.text());
  return response.json();
}
function populate() {
  picker.replaceChildren();
  const codes = community ? ['zh-CN','en','ja'] : Object.keys(locales);
  for (const code of codes) {
    const installed = available.has(code);
    if (!installed && scope === 'login') continue;
    picker.add(new Option(locales[code] + (installed ? '' : ' ↓'),code));
  }
  picker.value = current;
}
function initialChrome() {
  const walk = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode;
    if (!text.parentElement.closest('script,style,textarea,#ui-language')) text.data = uiText(text.data);
  }
  for (const el of document.querySelectorAll('[placeholder],[aria-label],[title],[alt]')) {
    for (const attr of ['placeholder','aria-label','title','alt']) {
      if (el.hasAttribute(attr)) el.setAttribute(attr,uiText(el.getAttribute(attr)));
    }
  }
  document.title = uiText(document.title);
}
async function initialize() {
  if (community) available.add('ja');
  else for (const code of await readJson('/ui-languages')) if (Object.hasOwn(packs,code)) available.add(code);
  const requested = readPreference();
  if (requested && !available.has(requested)) prefer('zh-CN');
  if (available.has(requested) && requested !== 'zh-CN') {
    const file = community ? '/community-' + requested + '.json'
      : requested === 'en' ? '/studio-en.json' : '/ui-languages/' + requested + '.json';
    setUiMessages(await readJson(file));
    current = requested;
  }
}
async function choose(code) {
  if (!available.has(code)) {
    if (!Object.hasOwn(packs,code) || !window.confirm(installQuestion[code])) return;
    const {installLanguagePack} = await import('./app.mjs');
    await installLanguagePack(packs[code]);
  }
  prefer(code);
  location.reload();
}
try {await initialize();} catch (error) {console.warn('Language resources unavailable',error.message);}
document.documentElement.lang = current;
initialChrome();
populate();
picker.onchange = async () => {
  const choice = picker.value;
  picker.value = current;
  picker.disabled = true;
  try {await choose(choice);} catch (error) {alert(uiText('语言包安装失败') + ' · ' + error.message);}
  finally {picker.disabled = false;}
};
window.addEventListener('workshop-plugins-changed',({detail}) => {
  if (community || !Array.isArray(detail?.plugins)) return;
  available = new Set(['zh-CN','en',...Object.keys(packs).filter(code =>
    detail.plugins.some(plugin => plugin.id === packs[code] && plugin.status === 'ready'))]);
  if (!available.has(current)) {prefer('zh-CN');location.reload();}
  else populate();
});
const entry = {community:'./community.mjs', studio:'./app.mjs', login:'./login.mjs'}[scope];
await import(entry);
