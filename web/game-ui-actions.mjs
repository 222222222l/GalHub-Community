// DOM-only actions shared by editor replay and the self-contained HTML player.
export function createGameUIActions({ host, config, key, progressKey=key, frames=[], getFrames=()=>frames, validPosition, initialPosition={index:0,line:0}, characters = [], languages = [], voiceLanguages = [], getPosition, seek, next, canAdvance=()=>true, onScreen, onHide, onSound, onPreferences, onPlayback=()=>{}, getEnding=()=>null, gallery = [], assetUrl = a => a.url, onError = message => alert(message),renderMenu }) {
  const gpPresets=['','velvet-gilt','noir-dossier','sugar-ribbon','soda-pop','astral-tactical','ivory-editorial','glass-mist','uncanny-abyss'];
  const gpLayouts=['','center','left','right','compact'];
  const gpOrnaments=['','auto','minimal','hairline','double-frame','corner-gems','pop-offset'];
  const langCodes=['','zh','ja','en'];
  const defaults={sound:true,masterVolume:1,bgmVolume:1,sfxVolume:1,voiceVolume:1,autoSeconds:config.menus?.autoSeconds||3,textSpeed:36,textEffect:'typewriter',dialogueOpacity:1,skipMode:'read',continueSkipAfterChoice:false,continueAutoAfterChoice:false,quickTransitions:false,keepVoiceOnAdvance:false,gameplayPreset:'',gameplayLayout:'',gameplayOrnament:'',gameplayOpacity:0,language:'',voiceLanguage:'',characterVoices:{}};
  let settings={...defaults};
  function normalize(value){
    const out={...defaults,characterVoices:{}};if(!value||typeof value!=='object')return out;
    for(const k of ['sound','continueSkipAfterChoice','continueAutoAfterChoice','quickTransitions','keepVoiceOnAdvance'])if(typeof value[k]==='boolean')out[k]=value[k];
    for(const [k,min,max] of [['masterVolume',0,1],['bgmVolume',0,1],['sfxVolume',0,1],['voiceVolume',0,1],['autoSeconds',1,15],['textSpeed',0,100],['dialogueOpacity',0,1]])if(Number.isFinite(value[k])&&value[k]>=min&&value[k]<=max)out[k]=value[k];
    if(value.gameplayOpacity===0||(Number.isFinite(value.gameplayOpacity)&&value.gameplayOpacity>=0.65&&value.gameplayOpacity<=1))out.gameplayOpacity=value.gameplayOpacity;
    if(['instant','typewriter','fade','crossfade'].includes(value.textEffect))out.textEffect=value.textEffect;
    if(['read','all'].includes(value.skipMode))out.skipMode=value.skipMode;
    if(gpPresets.includes(value.gameplayPreset))out.gameplayPreset=value.gameplayPreset;
    if(gpLayouts.includes(value.gameplayLayout))out.gameplayLayout=value.gameplayLayout;
    if(gpOrnaments.includes(value.gameplayOrnament))out.gameplayOrnament=value.gameplayOrnament;
    if(langCodes.includes(value.language))out.language=value.language;
    if(langCodes.includes(value.voiceLanguage))out.voiceLanguage=value.voiceLanguage;
    for(const c of characters)if(typeof value.characterVoices?.[c.id]==='boolean')out.characterVoices[c.id]=value.characterVoices[c.id];
    return out;
  }
  try{settings=normalize(JSON.parse(localStorage.getItem(key+':settings')));}catch{}
  let unlockedCg=new Set(),endingShownFor='';
  try{const saved=JSON.parse(localStorage.getItem(progressKey+':cg'));if(Array.isArray(saved))unlockedCg=new Set(saved.filter(v=>typeof v==='string'));}catch{}
  function observeStage(background){
    if(!background?.filename)return;
    const entries=gallery.find(s=>s.id==='cg')?.entries||[];let changed=false;
    for(const entry of entries)if((entry.sourceFilename||entry.id?.slice(3))===background.filename&&!unlockedCg.has(entry.id)){unlockedCg.add(entry.id);changed=true;}
    if(changed)try{localStorage.setItem(progressKey+':cg',JSON.stringify([...unlockedCg]));}catch{}
  }
  function skinButton(b){
    const theme=config.theme||{};b.classList.toggle('ui-themed-button',true);
    for(const name of ['accent','text','button'])if(theme[name])b.style.setProperty('--ui-'+name,theme[name]);
    if(theme.buttonSkin){b.classList.toggle('ui-skinned-button',true);b.style.setProperty('--ui-button-image','url('+JSON.stringify(assetUrl(theme.buttonSkin))+')');}
    if(theme.hoverSkin)b.style.setProperty('--ui-hover-image','url('+JSON.stringify(assetUrl(theme.hoverSkin))+')');
    return b;
  }
  let readLines=new Set(),history=[],observed='',wasRead=false,pendingChoice=null;
  try{const saved=JSON.parse(localStorage.getItem(key+':read'));if(Array.isArray(saved))readLines=new Set(saved.filter(v=>typeof v==='string').slice(-10000));}catch{}
  const lineIdentity=()=>{const p=getPosition(),f=getFrames()[p.index],l=f?.scene.lines[p.line];return l?JSON.stringify([p.sessionId||'',f.id||p.index,p.line,l.speaker,l.text]):'';};
  function observeLine(complete=false){const id=lineIdentity();if(!id)return;if(id!==observed){observed=id;wasRead=readLines.has(id);endingShownFor='';}if(complete){readLines.add(id);const p=getPosition(),l=getFrames()[p.index].scene.lines[p.line];if(!history.some(h=>h.id===id))history.push({id,position:{...p},speaker:l.speaker,text:l.text});try{localStorage.setItem(key+':read',JSON.stringify([...readLines].slice(-10000)));}catch{}}}

  let timer = null, playing=null;
  const stop = () => { clearInterval(timer); timer = null; playing=null; onPlayback(null); };
  let galleryAudio=[],pausedAudio=[];
  const stopGalleryAudio=()=>{for(const a of galleryAudio){a.pause();a.removeAttribute('src');}galleryAudio=[];};
  const close = () => {stopGalleryAudio();host.querySelector('.ui-runtime-overlay')?.remove();for(const a of pausedAudio)if(settings.sound)a.play()?.catch(()=>{});pausedAudio=[];};
  const valid = validPosition || (p => p && Number.isInteger(p.index) && Number.isInteger(p.line) && getFrames()[p.index]?.scene.lines[p.line]);
  const read = slot => { try { const p = JSON.parse(localStorage.getItem(key + ':' + slot)); return valid(p) ? p : null; } catch { return null; } };
  function save(slot) { const p = getPosition(); if (!valid(p)) throw Error('没有可保存的游戏位置'); localStorage.setItem(key + ':' + slot, JSON.stringify({ ...p, savedAt:Date.now(),at: new Date().toLocaleString() })); }
  function load(slot) { const p = read(slot); if (!p) throw Error('该位置还没有有效存档'); stop(); close(); seek(p); onScreen('ingame'); }
  function button(label, fn, parent) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { try { fn(); } catch(e) { onError(e.message); } }; parent.append(b); return b; }
  function panel(title,screen,tab) {
    stop(); close(); const overlay = document.createElement('div'); overlay.className = 'ui-runtime-overlay';
    const theme=config.theme||{};
    for(const name of ['accent','text','button','panel'])if(theme[name])overlay.style.setProperty('--ui-'+name,theme[name]);
    overlay.style.setProperty('--ui-radius',(theme.radius??7)+'px');
    overlay.style.fontFamily=theme.fontId&&theme.fontId!=='system'?'gal-'+theme.fontId:'system-ui,sans-serif';
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', title);
    const box = document.createElement('section'); box.className = 'ui-runtime-panel';
    if(theme.panelSkin){box.classList.add('ui-skinned-panel');box.style.backgroundImage='url('+JSON.stringify(assetUrl(theme.panelSkin))+')';box.style.backgroundSize='100% 100%';box.style.backgroundColor='transparent';box.style.borderColor='transparent';}
    if(config.menus?.width)box.style.width=config.menus.width+'%';
    if(config.menus?.height)box.style.maxHeight=config.menus.height+'%';
    const header=document.createElement('div');header.className='ui-panel-header';
    const heading = document.createElement('h2'); heading.textContent = title;
    const controls=document.createElement('div');controls.className='ui-panel-controls';
    header.append(heading,controls);box.append(header);button('关闭', close, controls);overlay.append(box); host.append(overlay);
    overlay.onkeydown = event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
    const elements=config.screens?.[screen]?.elements||[];
    if(screen&&config.enabled!==false&&renderMenu&&elements.some(e=>e.visible&&(e.action==='menu-content'||/^(slot-|setting|gallery-|credits-body)/.test(e.action||'')))){
      const content=document.createElement('section'),layout=document.createElement('div');content.className='ui-runtime-panel ui-menu-runtime-content';
      const rendered=renderMenu(layout,{screen,title,content,close,tab});
      if(rendered!==false){overlay.classList.add('ui-custom-menu');overlay.replaceChildren(layout);controls.replaceChildren();content.append(controls);if(!elements.some(e=>e.visible&&e.action==='menu-content')){content.hidden=true;layout.append(content);}if(!elements.some(e=>e.visible&&e.action==='menu-close')){const back=button('关闭',close,overlay);back.className='ui-menu-fallback-close';}overlay.querySelector('button')?.focus();return content;}
    }
    box.querySelector('button').focus(); return box;
  }
  function component(parent,name,node){
    const target=host.querySelector('[data-ui-component="'+name+'"]');if(!target)return node;
    if(name==='setting-characterVoices'&&!characters.length)target.hidden=true;
    target.replaceChildren(node);const label=target.dataset.componentLabel;
    if(label){if(name.startsWith('slot-'))node.textContent=label+' · '+node.textContent.split(' · ').slice(1).join(' · ');else if(/^(settings-tab-|settings-reset|gallery-tab-|gallery-back)/.test(name))node.textContent=label+(name.startsWith('gallery-tab-')?' · '+(node.dataset.count||'0'):'');else if(name.startsWith('setting-')){const caption=node.querySelector('span');if(caption)caption.textContent=label;}}
    return node;
  }
  function slots(mode) { const p = panel(mode === 'save' ? '存档' : '读档','save');if(mode==='load'&&read('quick'))button('快速存档 · '+read('quick').at,()=>load('quick'),p); for(let i=1;i<=(config.menus?.slots || 6);i++){const item=read(i);const b=button('槽位 '+i+' · '+(item?item.at:'空'),()=>{if(mode==='save'){save(i);slots(mode);}else load(i);},p);b.disabled=mode==='load'&&!item;component(p,'slot-'+i,b);} }
  function completeEnding(){
    const position=getPosition(),frame=getFrames()[position.index],id=lineIdentity();
    const ending=getEnding()||frame?.scene.ending;
    if(!ending||(!getEnding()&&position.line!==frame.scene.lines.length-1)||!readLines.has(id)||endingShownFor===id)return;
    endingShownFor=id;
    const p=panel(ending+' · END 达成');p.classList.toggle('game-ending',true);
    const thanks=document.createElement('p');thanks.className='ending-thanks';thanks.textContent='感谢你读到这里。属于这条世界线的心意，已经传达。';
    const heading=document.createElement('h3');heading.textContent='制作信息';
    const credits=document.createElement('p');credits.className='ending-credits';credits.textContent=config.menus?.credits||'使用 Agentic-Galhub 制作';
    const actions=document.createElement('div');actions.className='ending-actions';
    const back=button('返回标题页',()=>action('title'),actions);skinButton(back);
    p.append(thanks,heading,credits,actions);back.focus();
  }
  function playback(mode) {
    if(playing===mode){stop();return;}stop();pendingChoice=null;playing=mode;onPlayback(playing);
    timer=setInterval(()=>{
      if(host.querySelector('.ui-runtime-overlay'))return;
      if(mode==='skip'&&settings.skipMode==='read'&&!wasRead){stop();return;}
      if(mode==='auto'&&!canAdvance())return;
      const before=JSON.stringify(getPosition());next();if(before===JSON.stringify(getPosition()))stop();
    },mode==='skip'?90:settings.autoSeconds*1000);
  }
  function pauseForChoice(){if(playing)pendingChoice=playing;stop();}
  function afterChoice(){const mode=pendingChoice;pendingChoice=null;if(mode&&(mode==='skip'?settings.continueSkipAfterChoice:settings.continueAutoAfterChoice))playback(mode);}

  function changeSettings(patch){settings=normalize({...settings,...patch});try{localStorage.setItem(key+':settings',JSON.stringify(settings));}catch{onError('浏览器未允许保存设置，本次会话仍然有效。');}onPreferences?.({...settings});}
  function showSettings(tab='阅读'){
    const p=panel('设置','settings',({'阅读':'reading','声音':'sound','显示':'display'})[tab]);p.classList.add?.('game-settings');
    const tabs=document.createElement('nav');tabs.className='settings-tabs';p.append(tabs);
    for(const name of ['阅读','声音','显示']){const b=button(name,()=>showSettings(name),tabs);b.setAttribute('aria-pressed',String(tab===name));component(p,'settings-tab-'+({'阅读':'reading','声音':'sound','显示':'display'})[name],b);}
    const body=document.createElement('div');body.className='settings-grid';p.append(body);
    function field(name,title,type,options){
      const label=document.createElement('label'),caption=document.createElement('span'),input=document.createElement(type==='select'?'select':'input');caption.textContent=title;if(type==='checkbox')label.className='settings-toggle';label.append(caption);input.dataset.setting=name;input.setAttribute('aria-label',title);
      if(type==='select'){for(const [value,text] of options){const o=document.createElement('option');o.value=value;o.textContent=text;input.append(o);}}
      else{input.type=type;if(type==='range'){[input.min,input.max,input.step]=options;}}
      input.value=settings[name];input.checked=!!settings[name];
      const output=document.createElement('output');const display=()=>{output.textContent=type==='range'?(name==='textSpeed'?(Number(input.value)===0?'即时':input.value+' 字/秒'):name==='autoSeconds'?input.value+' 秒':Math.round(input.value*100)+'%'):'';};display();
      input.oninput=input.onchange=()=>{if(type==='range'&&!input.checkValidity())return;changeSettings({[name]:type==='checkbox'?input.checked:type==='range'?Number(input.value):input.value});display();};label.append(input,output);body.append(label);component(p,'setting-'+name,label);
    }
    if(tab==='阅读'){
      const langNames={zh:'简体中文',ja:'日本語',en:'English'};
      if(languages.length>1)field('language','字幕 / 文本语言','select',[['','跟随作品默认'],...languages.map(k=>[k,langNames[k]||k])]);
      field('textEffect','文字出现效果','select',[['instant','即时显示'],['typewriter','逐字流式'],['fade','淡入'],['crossfade','淡出后淡入']]);
      field('textSpeed','文字速度（0 为即时）','range',[0,100,1]);field('autoSeconds','自动阅读等待','range',[1,15,1]);
      field('skipMode','快进范围','select',[['read','仅已读文字'],['all','全部文字']]);
      field('continueAutoAfterChoice','选择分支后继续自动','checkbox');field('continueSkipAfterChoice','选择分支后继续快进','checkbox');field('keepVoiceOnAdvance','无新配音时继续上一句语音','checkbox');
    }else if(tab==='声音'){
      const sound=button(settings.sound?'声音：开启':'声音：关闭',()=>{toggleSound();sound.textContent=settings.sound?'声音：开启':'声音：关闭';},body);
      component(p,'setting-sound',sound);
      const vNames={zh:'中文配音 (CN)',ja:'日本語 CV (JP)',en:'English Voice (EN)'};
      if(voiceLanguages.length>1)field('voiceLanguage','配音语言（声优音轨）','select',[['','跟随字幕语言'],...voiceLanguages.map(k=>[k,vNames[k]||k])]);
      for(const [name,title] of [['masterVolume','总音量'],['bgmVolume','音乐音量'],['sfxVolume','音效音量'],['voiceVolume','配音音量']])field(name,title,'range',[0,1,.05]);
      const voices=document.createElement('div');body.append(voices);for(const c of characters){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=settings.characterVoices[c.id]!==false;input.setAttribute('aria-label',c.name+'配音');input.onchange=()=>changeSettings({characterVoices:{...settings.characterVoices,[c.id]:input.checked}});label.append(input,document.createTextNode(c.name+'配音'));voices.append(label);}component(p,'setting-characterVoices',voices);
    }else{
      field('dialogueOpacity','对话框不透明度','range',[0,1,.05]);
      field('gameplayPreset','玩法面板风格','select',[['','跟随作品默认'],['velvet-gilt','丝绒鎏金（暗调奢雅）'],['noir-dossier','绯夜档案（暗调乙女）'],['sugar-ribbon','奶霜丝带（亮调甜系）'],['soda-pop','汽水波普（亮调元气）'],['astral-tactical','星轨战术（暗调科幻）'],['ivory-editorial','象牙画报（亮调文艺）'],['glass-mist','琉璃雾幕（现代磨砂）'],['uncanny-abyss','朱砂怪谈（暗调异质）']]);
      field('gameplayLayout','玩法面板位置','select',[['','跟随作品默认'],['center','居中舞台'],['left','靠左避让立绘'],['right','靠右避让立绘'],['compact','紧凑悬浮']]);
      field('gameplayOrnament','玩法面板雕饰','select',[['','跟随皮肤默认'],['minimal','极简无雕饰'],['hairline','单细线边框'],['double-frame','双层内嵌细线'],['corner-gems','四角菱徽/刻度'],['pop-offset','硬边错位投影']]);
      field('quickTransitions','关闭舞台转场动画','checkbox');
      component(p,'setting-fullscreen',button('切换全屏',()=>action('fullscreen'),body));
    }
    component(p,'settings-reset',button('恢复默认设置',()=>{changeSettings(defaults);showSettings(tab);},p));
  }
  function toggleSound(){changeSettings({sound:!settings.sound});if(!onPreferences)onSound?.();}
  function showGallery(category){
    const sections=gallery.length&&gallery[0].entries?gallery:[{id:'backgrounds',title:'图片',entries:gallery.map((asset,i)=>({id:String(i),title:'游戏图片',asset}))}];
    const p=panel('鉴赏','gallery');p.classList.toggle('game-gallery',true);pausedAudio=[...host.querySelectorAll('audio')].filter(a=>!a.paused);for(const a of pausedAudio)a.pause();
    const tabs=document.createElement('nav'),content=document.createElement('div');tabs.className='gallery-tabs';tabs.setAttribute('aria-label','鉴赏栏目');content.className='gallery-content';p.append(tabs,content);
    component(p,'gallery-items',content);
    const buttons=[],selected=new Map(),controls=p.querySelector('.ui-panel-controls');
    let back=null;
    function groups(section){
      const grouped=new Map();
      section.entries.forEach((entry,i)=>{const id=section.id==='portraits'&&entry.characterId?'character:'+entry.characterId:entry.id||String(i);
        if(!grouped.has(id))grouped.set(id,{id,title:section.id==='portraits'&&entry.characterId?(characters.find(c=>c.id===entry.characterId)?.name||entry.title.split(' · ')[0]):entry.title,entries:[]});
        grouped.get(id).entries.push(entry);
      });return [...grouped.values()];
    }
    function picture(entry,parent){
      const wrap=document.createElement('div');wrap.className='gallery-picture';const img=document.createElement('img');img.onload=()=>wrap.style.setProperty('--gallery-ratio',img.naturalWidth/img.naturalHeight);img.src=assetUrl(entry.patch?.base||entry.asset);img.alt=entry.title;wrap.append(img);
      if(entry.patch){const {rect,canvas}=entry.patch;const patch=document.createElement('img');patch.src=assetUrl(entry.asset);patch.alt='';patch.style.cssText='position:absolute;left:'+rect.x/canvas.width*100+'%;top:'+rect.y/canvas.height*100+'%;width:'+rect.width/canvas.width*100+'%;height:'+rect.height/canvas.height*100+'%;';wrap.append(patch);}
      parent.append(wrap);return wrap;
    }
    function carousel(group,parent,section,detail=false){
      const viewport=document.createElement('div');viewport.className='gallery-viewport';parent.append(viewport);
      const row=document.createElement('div');row.className='gallery-carousel';parent.append(row);
      const status=document.createElement('span');status.className='gallery-caption';status.setAttribute('aria-live','polite');
      const move=delta=>{selected.set(group.id,((selected.get(group.id)||0)+delta+group.entries.length)%group.entries.length);render();};
      if(group.entries.length>1){const prev=button('‹',()=>move(-1),row);prev.setAttribute('aria-label',group.title+' 上一个差分');}
      row.append(status);
      if(group.entries.length>1){const next=button('›',()=>move(1),row);next.setAttribute('aria-label',group.title+' 下一个差分');}
      parent.onkeydown=event=>{if(group.entries.length>1&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();event.stopPropagation();move(event.key==='ArrowLeft'?-1:1);}};
      function render(){
        const i=selected.get(group.id)||0,entry=group.entries[i];viewport.replaceChildren();
        status.textContent=(entry.characterId?entry.title.replace(group.title+' · ',''):entry.title)+(group.entries.length>1?' · '+(i+1)+' / '+group.entries.length:'');
        if(detail)picture(entry,viewport);
        else{const open=button('',()=>showDetail(group,section),viewport);open.className='gallery-open';open.setAttribute('aria-label','查看 '+entry.title);picture(entry,open);}
      }render();
    }
    function showDetail(group,section){
      content.replaceChildren();back?.remove();back=button('返回栏目',()=>draw(section),controls);back.className='gallery-back';component(p,'gallery-back',back);
      const detail=document.createElement('div');detail.className='gallery-detail';content.append(detail);carousel(group,detail,section,true);back.focus();
    }
    function draw(section){
      stopGalleryAudio();back?.remove();back=null;content.replaceChildren();for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.category===section.id));
      if(!section.entries.length){content.append(document.createTextNode('此栏目暂无素材'));return;}
      const grid=document.createElement('div');grid.className='gallery-grid'+(section.id==='portraits'?' gallery-portraits':'');content.append(grid);
      const cardTemplate=config.screens?.gallery?.elements.find(e=>e.visible&&e.action==='gallery-card'),cardStyle=cardTemplate?.componentStyle||{};
      if(cardTemplate){grid.style.gridTemplateColumns='repeat('+(cardStyle.columns||3)+',minmax(0,1fr))';grid.style.gap=(cardStyle.gap??12)+'px';}
      for(const group of groups(section)){const entry=group.entries[0],card=document.createElement('section');card.className='gallery-card';const title=document.createElement('h3');title.textContent=group.title;card.append(title);
        if(cardTemplate){card.classList.toggle('ui-custom-gallery-card',true);card.style.opacity=cardTemplate.opacity;for(const [key,value]of [['asset',cardTemplate.asset],['hoverAsset',cardStyle.hoverAsset],['selectedAsset',cardStyle.selectedAsset]])if(value)card.style.setProperty('--component-'+key,'url('+JSON.stringify(assetUrl(value))+')');}
        if(cardTemplate){if(cardTemplate.asset){card.style.backgroundImage='url('+JSON.stringify(assetUrl(cardTemplate.asset))+')';card.style.backgroundSize='100% 100%';}for(const [key,value]of Object.entries(cardStyle))if(['background','borderColor'].includes(key))card.style[key]=value;for(const [key,fallback]of [['padding',8],['radius',7],['borderWidth',1]])card.style[key==='radius'?'borderRadius':key]=(cardStyle[key]??fallback)+'px';const t=cardTemplate.typography||{};if(t.color)card.style.color=t.color;if(t.fontSize)card.style.fontSize=t.fontSize+'px';if(t.fontWeight)card.style.fontWeight=t.fontWeight;card.style.setProperty('--gallery-image-height',(cardStyle.imageHeight||220)+'px');}
        if(section.id==='cg'&&!unlockedCg.has(entry.id)){card.classList.toggle('gallery-locked',true);title.textContent='未解锁 CG';const lock=document.createElement('div');lock.className='gallery-lock';lock.textContent='◇';lock.setAttribute('aria-hidden','true');const hint=document.createElement('p');hint.textContent='推进剧情至对应画面后解锁';card.append(lock,hint);}
        else if(entry.asset.mime?.startsWith('audio/')){const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=assetUrl(entry.asset);audio.volume=settings.sound?settings.masterVolume*settings.bgmVolume:0;audio.setAttribute('aria-label',entry.title);audio.onplay=()=>{for(const a of galleryAudio)if(a!==audio)a.pause();};galleryAudio.push(audio);card.append(audio);}
        else carousel(group,card,section);
        grid.append(card);
      }
    }
    for(const section of sections){const b=button(section.title+' · '+groups(section).length,()=>draw(section),tabs);b.dataset.category=section.id;b.dataset.count=String(groups(section).length);buttons.push(b);component(p,'gallery-tab-'+section.id,b);}
    const initial=sections.find(s=>s.id===category)||sections.find(s=>s.entries.length)||sections[0];if(initial)draw(initial);else content.append(document.createTextNode('尚未启用鉴赏栏目'));
  }
  function action(name) {
    try {
      if(name==='new'){stop();close();endingShownFor='';seek(initialPosition);onScreen('ingame');}
      else if(name==='continue'){const slots=['quick',...Array.from({length:config.menus?.slots||6},(_,i)=>i+1)],latest=slots.map(slot=>({slot,value:read(slot)})).filter(s=>s.value).sort((a,b)=>(b.value.savedAt||0)-(a.value.savedAt||0))[0];if(latest)load(latest.slot);else{stop();close();onScreen('ingame');}}
      else if(name==='quicksave'){save('quick');const p=panel('快速存档');p.append(document.createTextNode('已保存当前游戏位置。'));}
      else if(name==='quickload')load('quick');
      else if(name==='save'||name==='load')slots(name);
      else if(name==='auto')playback('auto');
      else if(name==='skip')playback('skip');
      else if(name==='hide')onHide();
      else if(name==='title'){stop();close();onScreen('title');}
      else if(name==='fullscreen'){const result=document.fullscreenElement?document.exitFullscreen():host.requestFullscreen();result?.catch(e=>onError(e.message));}
      else if(name==='history'){
        const p=panel('回想');
        if(!history.length)p.append(document.createTextNode('读过的对白会显示在这里。'));
        for(const item of history){const row=document.createElement('p');row.textContent=(characters.find(c=>c.id===item.speaker)?.name||'旁白')+'：'+item.text;p.append(row);}
      } else if(name==='settings'){
        showSettings();
      } else if(name==='credits') { const p=panel('制作名单','credits'); const text=document.createElement('p');text.textContent=config.menus?.credits||'';p.append(text);component(p,'credits-body',text); }
      else if(name==='gallery'||name.startsWith('gallery-'))showGallery(name.slice(8));
    } catch(error) { onError(error.message); }
  }
  return { action, stop, toggleSound,observeLine,observeStage,completeEnding,skinButton,pauseForChoice,afterChoice,updatePreferences:changeSettings,playback:()=>playing,preferences:()=>({...settings}),dispose:()=>{stop();close();} };
}
