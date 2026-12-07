// DOM-only actions shared by editor replay and the self-contained HTML player.
export function createGameUIActions({ host, config, key, progressKey=key, frames=[], getFrames=()=>frames, validPosition, initialPosition={index:0,line:0}, characters = [], languages = [], voiceLanguages = [], primaryLanguage = 'zh', formatHistory, formatCharacter, formatEnding, getPosition, seek, next, canAdvance=()=>true, onScreen, onHide, onSound, onPreferences, onPlayback=()=>{}, getEnding=()=>null, gallery = [], assetUrl = a => a.url, onError = message => alert(message),renderMenu }) {
  const gpPresets=['','velvet-gilt','noir-dossier','sugar-ribbon','soda-pop','astral-tactical','ivory-editorial','glass-mist','uncanny-abyss'];
  const gpLayouts=['','center','left','right','compact'];
  const gpOrnaments=['','auto','minimal','hairline','double-frame','corner-gems','pop-offset'];
  const langCodes=['','zh','ja','en'];
  const MENU_I18N={
    zh:{
      close:'关闭',save:'存档',load:'读档',quicksave:'快速存档',quicksaveSaved:'已保存当前游戏位置。',
      slot:'槽位 ',empty:'空',noSavePos:'没有可保存的游戏位置',noSlotData:'该位置还没有有效存档',
      storageDenied:'浏览器未允许保存设置，本次会话仍然有效。',
      endSuffix:' · END 达成',endThanks:'感谢你读到这里。属于这条世界线的心意，已经传达。',
      creditsInfo:'制作信息',defaultCredits:'使用 Agentic-Galhub 制作',backTitle:'返回标题页',
      settings:'设置',tabs:{reading:'阅读',sound:'声音',display:'显示'},
      langLabel:'字幕 / 文本语言',followDefault:'跟随作品默认',followSub:'跟随字幕语言',
      textEffect:'文字出现效果',effects:[['instant','即时显示'],['typewriter','逐字流式'],['fade','淡入'],['crossfade','淡出后淡入']],
      textSpeed:'文字速度（0 为即时）',instant:'即时',chPerSec:' 字/秒',autoSeconds:'自动阅读等待',sec:' 秒',
      skipMode:'快进范围',skipOpts:[['read','仅已读文字'],['all','全部文字']],
      contAuto:'选择分支后继续自动',contSkip:'选择分支后继续快进',keepVoice:'无新配音时继续上一句语音',
      soundOn:'声音：开启',soundOff:'声音：关闭',voiceLangLabel:'配音语言（声优音轨）',
      volumes:[['masterVolume','总音量'],['bgmVolume','音乐音量'],['sfxVolume','音效音量'],['voiceVolume','配音音量']],
      charVoice:name=>name+'配音',
      dialogueOpacity:'对话框不透明度',gpPreset:'玩法面板风格',
      gpPresetOpts:[['','跟随作品默认'],['velvet-gilt','丝绒鎏金（暗调奢雅）'],['noir-dossier','绯夜档案（暗调乙女）'],['sugar-ribbon','奶霜丝带（亮调甜系）'],['soda-pop','汽水波普（亮调元气）'],['astral-tactical','星轨战术（暗调科幻）'],['ivory-editorial','象牙画报（亮调文艺）'],['glass-mist','琉璃雾幕（现代磨砂）'],['uncanny-abyss','朱砂怪谈（暗调异质）']],
      gpLayout:'玩法面板位置',gpLayoutOpts:[['','跟随作品默认'],['center','居中舞台'],['left','靠左避让立绘'],['right','靠右避让立绘'],['compact','紧凑悬浮']],
      gpOrnament:'玩法面板雕饰',gpOrnamentOpts:[['','跟随皮肤默认'],['minimal','极简无雕饰'],['hairline','单细线边框'],['double-frame','双层内嵌细线'],['corner-gems','四角菱徽/刻度'],['pop-offset','硬边错位投影']],
      quickTrans:'关闭舞台转场动画',fullscreen:'切换全屏',reset:'恢复默认设置',
      gallery:'鉴赏',galleryNav:'鉴赏栏目',gallerySections:{backgrounds:'背景',cg:'特殊 CG',portraits:'立绘与差分',bgm:'音乐'},
      image:'图片',gameImage:'游戏图片',backCat:'返回栏目',emptyCat:'此栏目暂无素材',noGallery:'尚未启用鉴赏栏目',
      lockedCg:'未解锁 CG',lockedHint:'推进剧情至对应画面后解锁',
      prevDiff:t=>t+' 上一个差分',nextDiff:t=>t+' 下一个差分',viewItem:t=>'查看 '+t,
      history:'回想',historyEmpty:'读过的对白会显示在这里。',narrator:'旁白',colon:'：',credits:'制作名单',
      langNames:{zh:'简体中文',ja:'日本語',en:'English'},
      voiceNames:{zh:'中文配音 (CN)',ja:'日本語 CV (JP)',en:'English Voice (EN)'}
    },
    ja:{
      close:'閉じる',save:'セーブ',load:'ロード',quicksave:'クイックセーブ',quicksaveSaved:'現在の位置を保存しました。',
      slot:'スロット ',empty:'空き',noSavePos:'保存できるゲーム位置がありません',noSlotData:'このスロットには有効なデータがありません',
      storageDenied:'ブラウザが設定の保存を拒否しました（今回のセッション中は有効です）。',
      endSuffix:' · END 到達',endThanks:'ここまで読んでくれてありがとう。この世界線の想いは、きっと届いています。',
      creditsInfo:'クレジット情報',defaultCredits:'Agentic-Galhub で制作',backTitle:'タイトルへ戻る',
      settings:'設定',tabs:{reading:'テキスト',sound:'サウンド',display:'表示'},
      langLabel:'字幕・UI 言語',followDefault:'作品の既定に従う',followSub:'字幕言語に合わせる',
      textEffect:'テキスト演出',effects:[['instant','一括表示'],['typewriter','タイプライター'],['fade','フェードイン'],['crossfade','クロスフェード']],
      textSpeed:'文字送り速度（0＝一括）',instant:'一括',chPerSec:' 文字/秒',autoSeconds:'オート待機時間',sec:' 秒',
      skipMode:'スキップ対象',skipOpts:[['read','既読のみ'],['all','すべて']],
      contAuto:'選択肢後もオートを継続',contSkip:'選択肢後もスキップを継続',keepVoice:'次行にボイスが無い時は再生継続',
      soundOn:'音声：ON',soundOff:'音声：OFF',voiceLangLabel:'ボイス言語（音声トラック）',
      volumes:[['masterVolume','マスター音量'],['bgmVolume','BGM 音量'],['sfxVolume','効果音音量'],['voiceVolume','ボイス音量']],
      charVoice:name=>name+' ボイス',
      dialogueOpacity:'メッセージ枠の不透明度',gpPreset:'ミニゲーム枠スキン',
      gpPresetOpts:[['','作品の既定に従う'],['velvet-gilt','ベルベット金装（暗）'],['noir-dossier','緋夜ファイル（暗）'],['sugar-ribbon','シュガーリボン（明）'],['soda-pop','ソーダポップ（明）'],['astral-tactical','星軌タクティカル（暗）'],['ivory-editorial','アイボリー画報（明）'],['glass-mist','ガラスミスト（暗）'],['uncanny-abyss','朱砂怪談（暗）']],
      gpLayout:'ミニゲーム枠の位置',gpLayoutOpts:[['','作品の既定に従う'],['center','中央'],['left','左寄せ（立ち絵回避）'],['right','右寄せ（立ち絵回避）'],['compact','コンパクト']],
      gpOrnament:'枠の装飾',gpOrnamentOpts:[['','スキン既定'],['minimal','ミニマル'],['hairline','細線'],['double-frame','二重細線'],['corner-gems','四隅オーナメント'],['pop-offset','ポップ影']],
      quickTrans:'画面トランジションを無効化',fullscreen:'全画面切替',reset:'初期設定に戻す',
      gallery:'ギャラリー',galleryNav:'ギャラリー項目',gallerySections:{backgrounds:'背景',cg:'イベント CG',portraits:'立ち絵・差分',bgm:'BGM'},
      image:'画像',gameImage:'ゲーム画像',backCat:'一覧へ戻る',emptyCat:'この項目に素材がありません',noGallery:'ギャラリーは有効になっていません',
      lockedCg:'未解放 CG',lockedHint:'ストーリーを進めて解放',
      prevDiff:t=>t+' 前の差分',nextDiff:t=>t+' 次の差分',viewItem:t=>t+' を表示',
      history:'履歴',historyEmpty:'読んだセリフがここに表示されます。',narrator:'ナレーション',colon:'：',credits:'クレジット',
      langNames:{zh:'简体中文',ja:'日本語',en:'English'},
      voiceNames:{zh:'中国語 CV (CN)',ja:'日本語 CV (JP)',en:'英語 CV (EN)'}
    },
    en:{
      close:'Close',save:'Save',load:'Load',quicksave:'Quick Save',quicksaveSaved:'Current progress saved.',
      slot:'Slot ',empty:'Empty',noSavePos:'No valid position to save.',noSlotData:'No saved data in this slot.',
      storageDenied:'Storage blocked by browser; changes apply for this session only.',
      endSuffix:' · Ending Reached',endThanks:'Thank you for playing. The feelings of this worldline have reached their destination.',
      creditsInfo:'Credits',defaultCredits:'Made with Agentic-Galhub',backTitle:'Back to Title',
      settings:'Settings',tabs:{reading:'Reading',sound:'Audio',display:'Display'},
      langLabel:'Text & UI Language',followDefault:'Follow Project Default',followSub:'Match Subtitle Language',
      textEffect:'Text Reveal Effect',effects:[['instant','Instant'],['typewriter','Typewriter'],['fade','Fade In'],['crossfade','Crossfade']],
      textSpeed:'Text Speed (0 = Instant)',instant:'Instant',chPerSec:' ch/s',autoSeconds:'Auto-Advance Delay',sec:' s',
      skipMode:'Skip Mode',skipOpts:[['read','Read Text Only'],['all','All Text']],
      contAuto:'Keep Auto-Play After Choices',contSkip:'Keep Skip After Choices',keepVoice:'Keep Previous Voice on Unvoiced Lines',
      soundOn:'Sound: ON',soundOff:'Sound: OFF',voiceLangLabel:'Voice Track Language',
      volumes:[['masterVolume','Master Volume'],['bgmVolume','BGM Volume'],['sfxVolume','SFX Volume'],['voiceVolume','Voice Volume']],
      charVoice:name=>name+' Voice',
      dialogueOpacity:'Dialogue Box Opacity',gpPreset:'Gameplay Panel Skin',
      gpPresetOpts:[['','Project Default'],['velvet-gilt','Velvet Gilt (Dark)'],['noir-dossier','Noir Dossier (Dark)'],['sugar-ribbon','Sugar Ribbon (Light)'],['soda-pop','Soda Pop (Light)'],['astral-tactical','Astral Tactical (Dark)'],['ivory-editorial','Ivory Editorial (Light)'],['glass-mist','Glass Mist (Dark)'],['uncanny-abyss','Uncanny Abyss (Dark)']],
      gpLayout:'Gameplay Panel Layout',gpLayoutOpts:[['','Project Default'],['center','Center Stage'],['left','Left (Avoid Sprite)'],['right','Right (Avoid Sprite)'],['compact','Compact Float']],
      gpOrnament:'Panel Ornament',gpOrnamentOpts:[['','Skin Default'],['minimal','Minimal'],['hairline','Hairline'],['double-frame','Double Frame'],['corner-gems','Corner Gems'],['pop-offset','Pop Offset']],
      quickTrans:'Disable Stage Transitions',fullscreen:'Toggle Fullscreen',reset:'Reset to Defaults',
      gallery:'Gallery',galleryNav:'Gallery Sections',gallerySections:{backgrounds:'Backgrounds',cg:'Event CGs',portraits:'Portraits',bgm:'Music'},
      image:'Images',gameImage:'Artwork',backCat:'Back to List',emptyCat:'No assets in this section yet.',noGallery:'Gallery is not enabled.',
      lockedCg:'Locked CG',lockedHint:'Progress through the story to unlock.',
      prevDiff:t=>'Previous variant of '+t,nextDiff:t=>'Next variant of '+t,viewItem:t=>'View '+t,
      history:'Log',historyEmpty:'Dialogue you have read will appear here.',narrator:'Narrator',colon:': ',credits:'Credits',
      langNames:{zh:'简体中文',ja:'日本語',en:'English'},
      voiceNames:{zh:'Chinese CV (CN)',ja:'Japanese CV (JP)',en:'English Voice (EN)'}
    }
  };
  const defaults={sound:true,masterVolume:1,bgmVolume:1,sfxVolume:1,voiceVolume:1,autoSeconds:config.menus?.autoSeconds||3,textSpeed:36,textEffect:'typewriter',dialogueOpacity:1,skipMode:'read',continueSkipAfterChoice:false,continueAutoAfterChoice:false,quickTransitions:false,keepVoiceOnAdvance:false,gameplayPreset:'',gameplayLayout:'',gameplayOrnament:'',gameplayOpacity:0,language:'',voiceLanguage:'',characterVoices:{}};
  let settings={...defaults};
  const uiLang=()=>(settings.language&&MENU_I18N[settings.language]?settings.language:MENU_I18N[primaryLanguage]?primaryLanguage:'zh');
  const T=()=>MENU_I18N[uiLang()]||MENU_I18N.zh;
  const charLabel=c=>formatCharacter?formatCharacter(c,uiLang()):c.name;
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
  function observeLine(complete=false){const id=lineIdentity();if(!id)return;if(id!==observed){observed=id;wasRead=readLines.has(id);endingShownFor='';}if(complete){readLines.add(id);const p=getPosition(),f=getFrames()[p.index],l=f.scene.lines[p.line];if(!history.some(h=>h.id===id))history.push({id,position:{...p},frameId:f.id,lineIndex:p.line,speaker:l.speaker,text:l.text});try{localStorage.setItem(key+':read',JSON.stringify([...readLines].slice(-10000)));}catch{}}}

  let timer = null, playing=null;
  const stop = () => { clearInterval(timer); timer = null; playing=null; onPlayback(null); };
  let galleryAudio=[],pausedAudio=[];
  const stopGalleryAudio=()=>{for(const a of galleryAudio){a.pause();a.removeAttribute('src');}galleryAudio=[];};
  const close = () => {stopGalleryAudio();host.querySelector('.ui-runtime-overlay')?.remove();for(const a of pausedAudio)if(settings.sound)a.play()?.catch(()=>{});pausedAudio=[];};
  const valid = validPosition || (p => p && Number.isInteger(p.index) && Number.isInteger(p.line) && getFrames()[p.index]?.scene.lines[p.line]);
  const read = slot => { try { const p = JSON.parse(localStorage.getItem(key + ':' + slot)); return valid(p) ? p : null; } catch { return null; } };
  function save(slot) { const p = getPosition(); if (!valid(p)) throw Error(T().noSavePos); localStorage.setItem(key + ':' + slot, JSON.stringify({ ...p, savedAt:Date.now(),at: new Date().toLocaleString() })); }
  function load(slot) { const p = read(slot); if (!p) throw Error(T().noSlotData); stop(); close(); seek(p); onScreen('ingame'); }
  function button(label, fn, parent) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { try { fn(); } catch(e) { onError(e.message); } }; parent.append(b); return b; }
  function panel(title,screen,tab) {
    const tr=T();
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
    header.append(heading,controls);box.append(header);button(tr.close, close, controls);overlay.append(box); host.append(overlay);
    overlay.onkeydown = event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
    const elements=config.screens?.[screen]?.elements||[];
    if(screen&&config.enabled!==false&&renderMenu&&elements.some(e=>e.visible&&(e.action==='menu-content'||/^(slot-|setting|gallery-|credits-body)/.test(e.action||'')))){
      const content=document.createElement('section'),layout=document.createElement('div');content.className='ui-runtime-panel ui-menu-runtime-content';
      const rendered=renderMenu(layout,{screen,title,content,close,tab});
      if(rendered!==false){
        overlay.classList.add('ui-custom-menu');overlay.replaceChildren(layout);controls.replaceChildren();content.append(controls);
        if(uiLang()!==primaryLanguage){
          const mt=layout.querySelector('[data-action="menu-title"] span');if(mt)mt.textContent=title;
          const mc=layout.querySelector('[data-action="menu-close"] span');if(mc)mc.textContent=tr.close;
        }
        if(!elements.some(e=>e.visible&&e.action==='menu-content')){content.hidden=true;layout.append(content);}
        if(!elements.some(e=>e.visible&&e.action==='menu-close')){const back=button(tr.close,close,overlay);back.className='ui-menu-fallback-close';}
        overlay.querySelector('button')?.focus();return content;
      }
    }
    box.querySelector('button').focus(); return box;
  }
  function component(parent,name,node){
    const target=host.querySelector('[data-ui-component="'+name+'"]');if(!target)return node;
    if(name==='setting-characterVoices'&&!characters.length)target.hidden=true;
    target.replaceChildren(node);const label=uiLang()===primaryLanguage?target.dataset.componentLabel:'';
    if(label){if(name.startsWith('slot-'))node.textContent=label+' · '+node.textContent.split(' · ').slice(1).join(' · ');else if(/^(settings-tab-|settings-reset|gallery-tab-|gallery-back)/.test(name))node.textContent=label+(name.startsWith('gallery-tab-')?' · '+(node.dataset.count||'0'):'');else if(name.startsWith('setting-')){const caption=node.querySelector('span');if(caption)caption.textContent=label;}}
    return node;
  }
  function slots(mode) {
    const tr=T(), p = panel(mode === 'save' ? tr.save : tr.load,'save');
    if(mode==='load'&&read('quick'))button(tr.quicksave+' · '+read('quick').at,()=>load('quick'),p);
    for(let i=1;i<=(config.menus?.slots || 6);i++){
      const item=read(i);
      const b=button(tr.slot+i+' · '+(item?item.at:tr.empty),()=>{if(mode==='save'){save(i);slots(mode);}else load(i);},p);
      b.disabled=mode==='load'&&!item;component(p,'slot-'+i,b);
    }
  }
  function creditsText(){
    const lang=uiLang();
    return config.menus?.creditsVariants?.[lang]||config.menus?.credits||'';
  }
  function completeEnding(){
    const position=getPosition(),frame=getFrames()[position.index],id=lineIdentity();
    const rawEnding=getEnding()||frame?.scene.ending;
    if(!rawEnding||(!getEnding()&&position.line!==frame.scene.lines.length-1)||!readLines.has(id)||endingShownFor===id)return;
    endingShownFor=id;
    const tr=T(), ending=formatEnding?formatEnding(rawEnding,frame,position.line,uiLang()):rawEnding;
    const p=panel(ending+tr.endSuffix);p.classList.toggle('game-ending',true);
    const thanks=document.createElement('p');thanks.className='ending-thanks';thanks.textContent=tr.endThanks;
    const heading=document.createElement('h3');heading.textContent=tr.creditsInfo;
    const credits=document.createElement('p');credits.className='ending-credits';credits.textContent=creditsText()||tr.defaultCredits;
    const actions=document.createElement('div');actions.className='ending-actions';
    const back=button(tr.backTitle,()=>action('title'),actions);skinButton(back);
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

  function changeSettings(patch){settings=normalize({...settings,...patch});try{localStorage.setItem(key+':settings',JSON.stringify(settings));}catch{onError(T().storageDenied);}onPreferences?.({...settings});}
  function showSettings(tab='reading'){
    const tabKey=({'阅读':'reading','声音':'sound','显示':'display'})[tab]||tab;
    const tr=T();
    const p=panel(tr.settings,'settings',tabKey);p.classList.add?.('game-settings');
    const tabs=document.createElement('nav');tabs.className='settings-tabs';p.append(tabs);
    for(const id of ['reading','sound','display']){
      const b=button(tr.tabs[id],()=>showSettings(id),tabs);
      b.setAttribute('aria-pressed',String(tabKey===id));
      component(p,'settings-tab-'+id,b);
    }
    const body=document.createElement('div');body.className='settings-grid';p.append(body);
    function field(name,title,type,options){
      const label=document.createElement('label'),caption=document.createElement('span'),input=document.createElement(type==='select'?'select':'input');caption.textContent=title;if(type==='checkbox')label.className='settings-toggle';label.append(caption);input.dataset.setting=name;input.setAttribute('aria-label',title);
      if(type==='select'){for(const [value,text] of options){const o=document.createElement('option');o.value=value;o.textContent=text;input.append(o);}}
      else{input.type=type;if(type==='range'){[input.min,input.max,input.step]=options;}}
      input.value=settings[name];input.checked=!!settings[name];
      const output=document.createElement('output');const display=()=>{output.textContent=type==='range'?(name==='textSpeed'?(Number(input.value)===0?tr.instant:input.value+tr.chPerSec):name==='autoSeconds'?input.value+tr.sec:Math.round(input.value*100)+'%'):'';};display();
      input.oninput=input.onchange=()=>{
        if(type==='range'&&!input.checkValidity())return;
        const nextVal=type==='checkbox'?input.checked:type==='range'?Number(input.value):input.value;
        changeSettings({[name]:nextVal});display();
        if(name==='language'){showSettings(tabKey);host.querySelector('[data-setting="language"]')?.focus();}
      };
      label.append(input,output);body.append(label);component(p,'setting-'+name,label);
    }
    if(tabKey==='reading'){
      if(languages.length>1)field('language',tr.langLabel,'select',[['',tr.followDefault],...languages.map(k=>[k,tr.langNames[k]||k])]);
      field('textEffect',tr.textEffect,'select',tr.effects);
      field('textSpeed',tr.textSpeed,'range',[0,100,1]);field('autoSeconds',tr.autoSeconds,'range',[1,15,1]);
      field('skipMode',tr.skipMode,'select',tr.skipOpts);
      field('continueAutoAfterChoice',tr.contAuto,'checkbox');field('continueSkipAfterChoice',tr.contSkip,'checkbox');field('keepVoiceOnAdvance',tr.keepVoice,'checkbox');
    }else if(tabKey==='sound'){
      const sound=button(settings.sound?tr.soundOn:tr.soundOff,()=>{toggleSound();sound.textContent=settings.sound?tr.soundOn:tr.soundOff;},body);
      component(p,'setting-sound',sound);
      if(voiceLanguages.length>1)field('voiceLanguage',tr.voiceLangLabel,'select',[['',tr.followSub],...voiceLanguages.map(k=>[k,tr.voiceNames[k]||k])]);
      for(const [name,title] of tr.volumes)field(name,title,'range',[0,1,.05]);
      const voices=document.createElement('div');body.append(voices);
      for(const c of characters){
        const cname=charLabel(c),label=document.createElement('label'),input=document.createElement('input');
        input.type='checkbox';input.checked=settings.characterVoices[c.id]!==false;input.setAttribute('aria-label',tr.charVoice(cname));
        input.onchange=()=>changeSettings({characterVoices:{...settings.characterVoices,[c.id]:input.checked}});
        label.append(input,document.createTextNode(tr.charVoice(cname)));voices.append(label);
      }
      component(p,'setting-characterVoices',voices);
    }else{
      field('dialogueOpacity',tr.dialogueOpacity,'range',[0,1,.05]);
      field('gameplayPreset',tr.gpPreset,'select',tr.gpPresetOpts);
      field('gameplayLayout',tr.gpLayout,'select',tr.gpLayoutOpts);
      field('gameplayOrnament',tr.gpOrnament,'select',tr.gpOrnamentOpts);
      field('quickTransitions',tr.quickTrans,'checkbox');
      component(p,'setting-fullscreen',button(tr.fullscreen,()=>action('fullscreen'),body));
    }
    component(p,'settings-reset',button(tr.reset,()=>{changeSettings(defaults);showSettings(tabKey);},p));
  }
  function toggleSound(){changeSettings({sound:!settings.sound});if(!onPreferences)onSound?.();}
  function showGallery(category){
    const tr=T();
    const sections=gallery.length&&gallery[0].entries?gallery:[{id:'backgrounds',title:tr.image,entries:gallery.map((asset,i)=>({id:String(i),title:tr.gameImage,asset}))}];
    const sectionTitle=s=>(uiLang()!==primaryLanguage&&tr.gallerySections[s.id])||s.title;
    const p=panel(tr.gallery,'gallery');p.classList.toggle('game-gallery',true);pausedAudio=[...host.querySelectorAll('audio')].filter(a=>!a.paused);for(const a of pausedAudio)a.pause();
    const tabs=document.createElement('nav'),content=document.createElement('div');tabs.className='gallery-tabs';tabs.setAttribute('aria-label',tr.galleryNav);content.className='gallery-content';p.append(tabs,content);
    component(p,'gallery-items',content);
    const buttons=[],selected=new Map(),controls=p.querySelector('.ui-panel-controls');
    let back=null;
    function groups(section){
      const grouped=new Map();
      section.entries.forEach((entry,i)=>{const id=section.id==='portraits'&&entry.characterId?'character:'+entry.characterId:entry.id||String(i);
        const foundChar=section.id==='portraits'&&entry.characterId?characters.find(c=>c.id===entry.characterId):null;
        if(!grouped.has(id))grouped.set(id,{id,title:foundChar?charLabel(foundChar):(section.id==='portraits'&&entry.characterId?entry.title.split(' · ')[0]:entry.title),entries:[]});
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
      if(group.entries.length>1){const prev=button('‹',()=>move(-1),row);prev.setAttribute('aria-label',tr.prevDiff(group.title));}
      row.append(status);
      if(group.entries.length>1){const next=button('›',()=>move(1),row);next.setAttribute('aria-label',tr.nextDiff(group.title));}
      parent.onkeydown=event=>{if(group.entries.length>1&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();event.stopPropagation();move(event.key==='ArrowLeft'?-1:1);}};
      function render(){
        const i=selected.get(group.id)||0,entry=group.entries[i];viewport.replaceChildren();
        status.textContent=(entry.characterId?entry.title.replace(group.title+' · ',''):entry.title)+(group.entries.length>1?' · '+(i+1)+' / '+group.entries.length:'');
        if(detail)picture(entry,viewport);
        else{const open=button('',()=>showDetail(group,section),viewport);open.className='gallery-open';open.setAttribute('aria-label',tr.viewItem(entry.title));picture(entry,open);}
      }render();
    }
    function showDetail(group,section){
      content.replaceChildren();back?.remove();back=button(tr.backCat,()=>draw(section),controls);back.className='gallery-back';component(p,'gallery-back',back);
      const detail=document.createElement('div');detail.className='gallery-detail';content.append(detail);carousel(group,detail,section,true);back.focus();
    }
    function draw(section){
      stopGalleryAudio();back?.remove();back=null;content.replaceChildren();for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.category===section.id));
      if(!section.entries.length){content.append(document.createTextNode(tr.emptyCat));return;}
      const grid=document.createElement('div');grid.className='gallery-grid'+(section.id==='portraits'?' gallery-portraits':'');content.append(grid);
      const cardTemplate=config.screens?.gallery?.elements.find(e=>e.visible&&e.action==='gallery-card'),cardStyle=cardTemplate?.componentStyle||{};
      if(cardTemplate){grid.style.gridTemplateColumns='repeat('+(cardStyle.columns||3)+',minmax(0,1fr))';grid.style.gap=(cardStyle.gap??12)+'px';}
      for(const group of groups(section)){const entry=group.entries[0],card=document.createElement('section');card.className='gallery-card';const title=document.createElement('h3');title.textContent=group.title;card.append(title);
        if(cardTemplate){card.classList.toggle('ui-custom-gallery-card',true);card.style.opacity=cardTemplate.opacity;for(const [key,value]of [['asset',cardTemplate.asset],['hoverAsset',cardStyle.hoverAsset],['selectedAsset',cardStyle.selectedAsset]])if(value)card.style.setProperty('--component-'+key,'url('+JSON.stringify(assetUrl(value))+')');}
        if(cardTemplate){if(cardTemplate.asset){card.style.backgroundImage='url('+JSON.stringify(assetUrl(cardTemplate.asset))+')';card.style.backgroundSize='100% 100%';}for(const [key,value]of Object.entries(cardStyle))if(['background','borderColor'].includes(key))card.style[key]=value;for(const [key,fallback]of [['padding',8],['radius',7],['borderWidth',1]])card.style[key==='radius'?'borderRadius':key]=(cardStyle[key]??fallback)+'px';const t=cardTemplate.typography||{};if(t.color)card.style.color=t.color;if(t.fontSize)card.style.fontSize=t.fontSize+'px';if(t.fontWeight)card.style.fontWeight=t.fontWeight;card.style.setProperty('--gallery-image-height',(cardStyle.imageHeight||220)+'px');}
        if(section.id==='cg'&&!unlockedCg.has(entry.id)){card.classList.toggle('gallery-locked',true);title.textContent=tr.lockedCg;const lock=document.createElement('div');lock.className='gallery-lock';lock.textContent='◇';lock.setAttribute('aria-hidden','true');const hint=document.createElement('p');hint.textContent=tr.lockedHint;card.append(lock,hint);}
        else if(entry.asset.mime?.startsWith('audio/')){const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=assetUrl(entry.asset);audio.volume=settings.sound?settings.masterVolume*settings.bgmVolume:0;audio.setAttribute('aria-label',entry.title);audio.onplay=()=>{for(const a of galleryAudio)if(a!==audio)a.pause();};galleryAudio.push(audio);card.append(audio);}
        else carousel(group,card,section);
        grid.append(card);
      }
    }
    for(const section of sections){const b=button(sectionTitle(section)+' · '+groups(section).length,()=>draw(section),tabs);b.dataset.category=section.id;b.dataset.count=String(groups(section).length);buttons.push(b);component(p,'gallery-tab-'+section.id,b);}
    const initial=sections.find(s=>s.id===category)||sections.find(s=>s.entries.length)||sections[0];if(initial)draw(initial);else content.append(document.createTextNode(tr.noGallery));
  }
  function action(name) {
    try {
      const tr=T();
      if(name==='new'){stop();close();endingShownFor='';seek(initialPosition);onScreen('ingame');}
      else if(name==='continue'){const slots=['quick',...Array.from({length:config.menus?.slots||6},(_,i)=>i+1)],latest=slots.map(slot=>({slot,value:read(slot)})).filter(s=>s.value).sort((a,b)=>(b.value.savedAt||0)-(a.value.savedAt||0))[0];if(latest)load(latest.slot);else{stop();close();onScreen('ingame');}}
      else if(name==='quicksave'){save('quick');const p=panel(tr.quicksave);p.append(document.createTextNode(tr.quicksaveSaved));}
      else if(name==='quickload')load('quick');
      else if(name==='save'||name==='load')slots(name);
      else if(name==='auto')playback('auto');
      else if(name==='skip')playback('skip');
      else if(name==='hide')onHide();
      else if(name==='title'){stop();close();onScreen('title');}
      else if(name==='fullscreen'){const result=document.fullscreenElement?document.exitFullscreen():host.requestFullscreen();result?.catch(e=>onError(e.message));}
      else if(name==='history'){
        const p=panel(tr.history);
        if(!history.length)p.append(document.createTextNode(tr.historyEmpty));
        for(const item of history){
          const row=document.createElement('p');
          const formatted=formatHistory?.(item,uiLang());
          if(formatted)row.textContent=formatted.speaker+tr.colon+formatted.text;
          else {const c=characters.find(x=>x.id===item.speaker);row.textContent=(c?charLabel(c):tr.narrator)+tr.colon+item.text;}
          p.append(row);
        }
      } else if(name==='settings'){
        showSettings();
      } else if(name==='credits') { const p=panel(tr.credits,'credits'); const text=document.createElement('p');text.textContent=creditsText();p.append(text);component(p,'credits-body',text); }
      else if(name==='gallery'||name.startsWith('gallery-'))showGallery(name.slice(8));
    } catch(error) { onError(error.message); }
  }
  return { action, stop, toggleSound,observeLine,observeStage,completeEnding,skinButton,pauseForChoice,afterChoice,updatePreferences:changeSettings,playback:()=>playing,preferences:()=>({...settings}),dispose:()=>{stop();close();} };
}
