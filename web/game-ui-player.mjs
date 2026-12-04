// Self-contained so offline HTML uses the exact same renderer.
export function mountGameUI(root, config, { screen = 'ingame', editing = false, selectedId = '', onAction = () => {}, onSelect = () => {}, assetUrl = a => a.url, dialogue = null, dialogueStyle = null, typographyStyle = null,menu=null } = {}) {
  if (!root) return;
  const PRESET_IDS = ['sugar-ribbon','soda-pop','velvet-gilt','ivory-editorial','swiss-mist','graphite-slate','uncanny-abyss','clinical-glitch','summer-air','soft-romance','analog-mystery','ink-noir','retro-terminal'];
  const FONT_STACKS = {
    'sans-serif': '"Noto Sans SC","Source Han Sans SC","PingFang SC","Hiragino Sans","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif',
    'serif': '"Noto Serif SC","Source Han Serif SC","Songti SC","Hiragino Mincho ProN","Yu Mincho","STZhongsong","STSong",Georgia,serif',
    'rounded': '"Hiragino Maru Gothic ProN","Tsukushi A Round Gothic","M PLUS Rounded 1c","YouYuan","Yu Gothic UI","PingFang SC","Microsoft YaHei UI",sans-serif',
    'monospace': 'ui-monospace,"Cascadia Mono","JetBrains Mono",SFMono-Regular,Consolas,"Noto Sans SC","PingFang SC","Microsoft YaHei UI",monospace',
    'kai': '"Kaiti SC","STKaiti","KaiTi","BiauKai","Yu Kyokasho","Noto Serif SC",serif'
  };
  root._titleResizeObserver?.disconnect();const titleFitToken={};root._titleFitToken=titleFitToken;
  root.replaceChildren(); root.className = 'game-ui-layer' + (editing ? ' ui-canvas' : '');
  root.dataset.screen = screen;
  if (PRESET_IDS.includes(config?.designPresetId)) root.dataset.designPreset = config.designPresetId;
  else delete root.dataset.designPreset;
  if (!config?.enabled && !editing) return;
  const theme = config?.theme || {};
  for (const key of ['accent', 'text', 'button', 'panel']) root.style.setProperty('--ui-' + key, theme[key] || '#243d49');
  root.style.setProperty('--ui-radius', (theme.radius ?? 7) + 'px');
  root.style.setProperty('--ui-panel-opacity', String(theme.panelOpacity ?? 0.92));
  const embeddedFont = theme.fontId && theme.fontId !== 'system' ? '"gal-' + theme.fontId + '"' : '';
  root.style.fontFamily = embeddedFont ? embeddedFont + ',' + FONT_STACKS['sans-serif'] : FONT_STACKS['sans-serif'];
  root.style.fontSize = (theme.fontSize || 18) + 'px';
  if (screen === 'title' && config?.title?.background) {
    const cover = document.createElement('img'); cover.className = 'ui-cover'; cover.alt = '开始界面封面'; cover.src = assetUrl(config.title.background); cover.draggable = false; root.append(cover);
  }
  let presetControls;const titleLabels=[];
  const settingGroups={reading:['textEffect','textSpeed','autoSeconds','skipMode','continueAutoAfterChoice','continueSkipAfterChoice','keepVoiceOnAdvance'],sound:['sound','masterVolume','bgmVolume','sfxVolume','voiceVolume','characterVoices'],display:['dialogueOpacity','quickTransitions','fullscreen']};
  const activeTab=menu?.tab||'reading';
  for (const element of config?.screens?.[screen]?.elements || []) {
    if (!element.visible) continue;
    const component=['save','settings','gallery','credits'].includes(screen)&&/^(slot-\d+|settings-tab-\w+|setting-\w+|settings-reset|gallery-tab-\w+|gallery-items|gallery-card|gallery-back|credits-body)$/.test(element.action||'');
    if(component&&element.action.startsWith('setting-')&&!settingGroups[activeTab]?.includes(element.action.slice(8)))continue;
    if(component&&element.action.startsWith('slot-')&&Number(element.action.slice(5))>(config.menus?.slots||6))continue;
    if(component&&element.action==='gallery-card'&&!editing)continue;
    const isDialogue = element.action === 'dialogue',isSpeaker=element.action==='speaker';
    const menuRole=['menu-panel','menu-title','menu-content'].includes(element.action)?element.action:null;
    const node = document.createElement(element.action && !isDialogue && !isSpeaker && !menuRole && !component && !editing ? 'button' : 'div');
    node.className = 'ui-element ui-element-' + element.kind + (element.asset ? ' has-image' : '') + (element.id === selectedId && editing ? ' selected' : '') + (isDialogue ? ' ui-dialogue-region' : '');
    node.dataset.uiElement = element.id;
    if(isSpeaker)node.classList.add('ui-speaker-region');
    if(screen==='title'&&element.kind==='image'&&element.asset&&element.label===config.title?.text)node.classList.add('ui-title-art');
    if (element.action) node.dataset.action = element.action;
    if(menuRole)node.classList.add('ui-'+menuRole);
    if(component){node.classList.add('ui-menu-component');node.dataset.uiComponent=element.action;node.dataset.componentLabel=element.label;}
    Object.assign(node.style, { left: element.x + '%', top: element.y + '%', width: element.width + '%', height: element.height + '%', zIndex: element.z, opacity: element.opacity });
    if(element.typography){const t=element.typography;
      if(t.fontSize)node.style.fontSize='clamp(12px,'+(t.fontSize/12.8)+'cqw,'+t.fontSize+'px)';
      if(t.fontWeight)node.style.fontWeight=t.fontWeight;
      if(t.color)node.style.setProperty('color',t.color,'important');
      if(t.fontFamily){const stack=FONT_STACKS[t.fontFamily]||t.fontFamily;node.style.fontFamily=embeddedFont?embeddedFont+','+stack:stack;}
      if(t.align){node.style.textAlign=t.align;node.style.justifyContent={left:'flex-start',center:'center',right:'flex-end'}[t.align];}
    }
    if(isDialogue&&!editing&&dialogueStyle?.panel){const p=dialogueStyle.panel;Object.assign(node.style,{left:p.x+'%',top:p.y+'%',width:p.width+'%',height:p.height+'%',overflow:'visible'});}
    const imageAsset = element.asset || (isDialogue ? theme.dialogueSkin : element.action==='menu-panel'?theme.panelSkin:element.kind === 'button' ? theme.buttonSkin : null);
    if(imageAsset)node.classList.add('has-image');
    if(component){
      const s=element.componentStyle||{};node.style.setProperty('--component-padding',(s.padding??8)+'px');node.style.setProperty('--component-radius',(s.radius??7)+'px');
      for(const [key,css]of [['background','background-color'],['borderColor','border-color']])if(s[key])node.style.setProperty(css,s[key]);
      if(s.borderWidth!==undefined){node.style.borderWidth=s.borderWidth+'px';node.style.borderStyle='solid';}
      if(imageAsset){node.style.backgroundImage='url('+JSON.stringify(assetUrl(imageAsset))+')';node.style.backgroundSize='100% 100%';}
      for(const key of ['trackAsset','thumbAsset','hoverAsset','selectedAsset'])if(s[key])node.style.setProperty('--component-'+key,'url('+JSON.stringify(assetUrl(s[key]))+')');
      if(imageAsset)node.style.setProperty('--component-asset','url('+JSON.stringify(assetUrl(imageAsset))+')');
      node.style.setProperty('--component-track-height',(s.trackHeight??8)+'px');node.style.setProperty('--component-thumb-size',(s.thumbSize??20)+'px');
      if(editing){const sample=document.createElement('div');sample.className='ui-component-sample';
        if(element.action.startsWith('setting-')){const name=element.action.slice(8),caption=document.createElement('span');caption.textContent=element.label;sample.append(caption);let input;
          if(['textEffect','skipMode'].includes(name)){input=document.createElement('select');const option=document.createElement('option');option.textContent=name==='textEffect'?'逐字流式':'仅已读文字';input.append(option);}
          else if(/Volume$/.test(name)||['textSpeed','autoSeconds','dialogueOpacity'].includes(name)){input=document.createElement('input');input.type='range';input.value=65;}
          else if(['continueAutoAfterChoice','continueSkipAfterChoice','keepVoiceOnAdvance','quickTransitions'].includes(name)){input=document.createElement('input');input.type='checkbox';input.checked=true;}
          if(input)sample.append(input);
        }else if(element.action==='credits-body'){sample.textContent=config.menus?.credits||'制作名单';sample.style.whiteSpace='pre-wrap';}
        else if(element.action==='gallery-items'){sample.textContent='鉴赏列表区域 · 卡片按所选素材重复排列';}
        else if(element.action==='gallery-card'){const entry=(menu?.gallery||[]).flatMap(s=>s.entries).find(e=>e.asset.mime.startsWith('image/'));if(entry){const img=document.createElement('img');img.src=assetUrl(entry.asset);img.alt=entry.title;sample.append(img);}const label=document.createElement('span');label.textContent='卡片样式 · 应用于全部';sample.append(label);}
        else sample.textContent=element.label+(element.action.startsWith('slot-')?' · 空 / 保存时间':'');
        node.append(sample);
      }
    }else if (element.kind==='button'||element.action&&!isDialogue&&!isSpeaker&&!menuRole&&(element.componentStyle?.hoverAsset||element.componentStyle?.selectedAsset)) {
      node.classList.toggle('ui-themed-button',true);
      if(imageAsset){node.classList.toggle('ui-skinned-button',true);node.classList.toggle('has-image',true);node.style.setProperty('--ui-button-image','url('+JSON.stringify(assetUrl(imageAsset))+')');}
      if(theme.hoverSkin)node.style.setProperty('--ui-hover-image','url('+JSON.stringify(assetUrl(theme.hoverSkin))+')');
    } else if (imageAsset) { const img = document.createElement('img'); img.src = assetUrl(imageAsset); img.alt = element.kind==='image'?element.label||'':''; img.draggable = false; img.style.objectFit=isDialogue?'fill':'contain';if(isDialogue&&dialogueStyle)img.style.opacity=dialogueStyle.dialogueOpacity;node.append(img); }
    if(!component&&element.action&&element.componentStyle?.hoverAsset)node.style.setProperty('--ui-hover-image','url('+JSON.stringify(assetUrl(element.componentStyle.hoverAsset))+')');
    if(!component&&element.action&&element.componentStyle?.selectedAsset){node.classList.add('ui-state-skinned');node.style.setProperty('--ui-selected-image','url('+JSON.stringify(assetUrl(element.componentStyle.selectedAsset))+')');}
    if(component){}else if(element.action==='menu-content'){
      if(menu?.content&&!editing)node.append(menu.content);
      else{
        const sample=document.createElement('div');sample.className='ui-menu-preview';
        if(screen==='gallery'){
          const entries=(menu?.gallery||[]).flatMap(s=>s.entries);for(const entry of entries.slice(0,12)){const card=document.createElement('div'),label=document.createElement('span');card.className='ui-menu-preview-card';label.textContent=entry.title;if(entry.asset.mime.startsWith('image/')){const img=document.createElement('img');img.src=assetUrl(entry.asset);img.alt=entry.title;card.append(img);}card.append(label);sample.append(card);}if(!entries.length)sample.textContent='尚未选择鉴赏素材 · 在右侧选择展示内容';
        }else if(screen==='credits')sample.textContent=config.menus?.credits||'制作名单';
        else for(const text of screen==='save'?Array.from({length:config.menus?.slots||6},(_,i)=>'槽位 '+(i+1)+' · 玩家存档'):['阅读设置 · 文字效果 / 速度','声音设置 · 配音 / 音乐 / 音效','显示设置 · 透明度 / 全屏']){const row=document.createElement('div');row.textContent=text;sample.append(row);}
        node.append(sample);
      }
     }else if(isSpeaker){
      const label=document.createElement('span');label.className='ui-speaker-text';label.textContent=dialogue?.speaker||(editing?'角色名':'');
      if(!editing&&!dialogue?.speaker)node.hidden=true;
      if(typographyStyle){label.style.cssText=typographyStyle(dialogueStyle?.typography||{fontId:theme.fontId,speakerColor:theme.text},true,dialogueStyle?.uiScale||1);if(element.typography){label.style.fontSize='inherit';label.style.fontWeight='inherit';label.style.color='inherit';label.style.fontFamily='inherit';}}
      node.append(label);
    }else if (isDialogue) {
      const speaker = document.createElement('strong'), line = document.createElement('p');
      node.style.setProperty('--dialogue-ui-scale',dialogueStyle?.uiScale||1);
      const explicitBg = /^#[0-9a-f]{6}$/i.test(dialogueStyle?.backgroundColor||'') ? dialogueStyle.backgroundColor : null;
      const panelColor = explicitBg || (/^#[0-9a-f]{6}$/i.test(theme.panel||'') ? theme.panel : '#ffffff');
      const panelAlpha = dialogueStyle?.dialogueOpacity ?? theme.panelOpacity ?? 0.92;
      node.style.background = imageAsset ? 'transparent' : 'rgba('+[1,3,5].map(i=>parseInt(panelColor.slice(i,i+2),16)).join(',')+','+panelAlpha+')';
      if (typographyStyle) {
        const presetFamily=root.dataset.designPreset?(element.typography?.fontFamily||config.screens?.ingame?.elements.find(e=>e.kind==='button'&&e.typography?.fontFamily)?.typography.fontFamily):null;
        const effectiveType = { ...(presetFamily?{fontFamily:presetFamily}:{}),...(dialogueStyle?.typography || { fontId: theme.fontId || 'system', color: theme.text || '#405048', speakerColor: theme.text || '#5a8965' }) };
        speaker.style.cssText = typographyStyle(effectiveType, true, dialogueStyle?.uiScale || 1);
        line.style.cssText = typographyStyle(effectiveType, false, dialogueStyle?.uiScale || 1);
      }
      speaker.className='dialogue-nameplate'; speaker.textContent = dialogue?.speaker || (editing ? '角色名' : ''); line.textContent = dialogue?.text || (editing ? '这里预览游戏对白，拖动右下角可以调整显示区域。' : ''); if(!config.screens[screen].elements.some(e=>e.action==='speaker'))node.append(speaker);node.append(line);
    } else if ((element.label||element.action==='menu-title') && element.kind!=='image') { const label = document.createElement('span'); label.textContent = element.action==='menu-title'&&menu?.title&&(!element.label||element.label==='存档 / 读档')?menu.title:element.action==='history'&&['历史','记录'].includes(element.label)?'回想':element.label; node.append(label);if(root.dataset.designPreset&&screen==='title'&&element.id==='design-title')titleLabels.push({node,label,fontSize:node.style.fontSize}); }
    if (editing) {
      node.tabIndex = 0; node.setAttribute('role', 'button'); node.setAttribute('aria-label', '编辑 ' + (element.label || 'UI 素材'));
      node.onclick = event => { event.stopPropagation(); onSelect(element.id,event); };
      node.onkeydown = event => { if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();onSelect(element.id,event);} };
      if (element.id === selectedId) { const handle = document.createElement('button'); handle.className = 'ui-resize'; handle.dataset.uiResize = 'true'; handle.setAttribute('aria-label', '缩放 UI 元素'); node.append(handle); }
    } else if (element.action && !isDialogue&&!isSpeaker&&!menuRole&&!component) {
      node.setAttribute('aria-label', element.label || element.action); node.onclick = event => { event.stopPropagation(); onAction(element.action); };
    } else if(element.action!=='menu-content'&&!component)node.style.pointerEvents = 'none';
    // A preset opts into responsive controls by semantics, not generated IDs.
    // Desktop coordinates and projects without a design preset are preserved.
      const groupPresetControl=['title','ingame'].includes(screen)&&root.dataset.designPreset&&!editing&&element.kind==='button'&&element.action&&!isDialogue&&!isSpeaker;
    if(groupPresetControl){
      if(screen==='ingame'&&!element.typography?.fontSize)node.style.fontSize='clamp(10px,1.1cqw,16px)';
      if(!presetControls){presetControls=document.createElement('div');presetControls.className=screen==='title'?'preset-title-menu':'preset-hud-bar';presetControls.setAttribute('role','group');presetControls.setAttribute('aria-label',screen==='title'?'开始菜单':'游戏操作，可横向滚动');root.append(presetControls);}
      presetControls.append(node);
    }else root.append(node);
  }
  // Measure the real font, spacing and wrapped lines in the authored title box.
  // Refit on resize/font load without changing stored typography or clipping text.
  if(titleLabels.length&&typeof getComputedStyle==='function'){
    const fit=()=>{
      if(root._titleFitToken!==titleFitToken)return;
      for(const {node,label,fontSize} of titleLabels){
        node.style.setProperty('font-size',fontSize||'');label.style.maxWidth='100%';label.style.boxSizing='border-box';
        const width=node.clientWidth,height=node.clientHeight;if(!width||!height)continue;
        let upper=parseFloat(getComputedStyle(node).fontSize)||36,lower=Math.min(8,upper),best=lower;
        for(let n=0;n<12;n++){
          const font=(lower+upper)/2;node.style.setProperty('font-size',font+'px','important');
          const rect=label.getBoundingClientRect(),fits=rect.width<=width+.5&&rect.height<=height+.5&&label.scrollWidth<=label.clientWidth+.5;
          if(fits){best=font;lower=font;}else upper=font;
        }
        node.style.setProperty('font-size',best+'px','important');
      }
    };
    fit();if(typeof ResizeObserver==='function'){root._titleResizeObserver=new ResizeObserver(fit);root._titleResizeObserver.observe(root);}
    document.fonts?.ready.then(fit);
  }
  return { sync: () => mountGameUI(root, config, { screen, editing, selectedId, onAction, onSelect, assetUrl, dialogue, dialogueStyle, typographyStyle,menu }) };
}
