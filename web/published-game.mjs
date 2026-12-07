// Kept self-contained: this exact player is embedded in preview and HTML export.
export function runPublishedGame(resolveStage,actorStyle,dialogueStyle,typographyStyle,mountGameUI,createGameUIActions,createDialogueAudio,createAudioLayers,createPortraitStage,dynamicModelForActor,createStageEffects,sampleSceneEffects,audioAssetVolume,voicePlaybackVolume,mountPlaybackControlsLayout=()=>({update(){}}),createTextReveal,createMechanicsRuntime,createGameplayRuntime,gameplayPlayers){
  const data=JSON.parse(document.getElementById('story-data').textContent),$=id=>document.getElementById(id),host=document.querySelector('main');
  const voicePlayer=createDialogueAudio($('voice')),audioLayers=createAudioLayers();
  let sessionId=data.sessionId,index=0,line=0,uiScreen='title',hideDialogue=false,lastEffect='',preferences={sound:true,bgmVolume:1,sfxVolume:1};
  const initialSession=sessionId,config=data.gameUI,ui=document.createElement('div'),fallback=document.createElement('button'),choices=document.createElement('div');
  for(const name of ['accent','text','button','panel'])if(config.theme?.[name])host.style.setProperty('--ui-'+name,config.theme[name]);
  host.style.setProperty('--ui-radius',(config.theme?.radius??7)+'px');
  ui.id='game-ui-layer';fallback.id='ui-fallback';fallback.textContent='开始游戏';choices.id='published-choices';host.append(ui,fallback,choices);
  const portraitStage=createPortraitStage({host:$('actors'),actorStyle,resolveModel:dynamicModelForActor,assetUrl:a=>data.assets[a.filename],playerDocument:data.live2dPlayer});
  const stageEffects=createStageEffects?.({host,actorHost:$('actors'),background:$('bg'),sample:sampleSceneEffects});
  const dynamicButton=document.createElement('button');dynamicButton.id='dynamic-portraits';dynamicButton.title='切换当前舞台的动态模型与静态立绘';(document.querySelector('footer nav .game-options')||document.querySelector('footer nav')).append(dynamicButton);
  const controls=document.querySelector('footer nav'),controlsLayout=mountPlaybackControlsLayout(host,controls);
  const detectLang=s=>/[\u3040-\u30ff]/u.test(s||'')?'ja':/[\u3400-\u9fff]/u.test(s||'')?'zh':'en';
  const textLangSet=new Set(),voiceLangSet=new Set();let explicitPrimary='',hasHan=false,hasKana=false;
  const scanScript=s=>{if(/[\u3040-\u30ff]/u.test(s||''))hasKana=true;if(/[\u3400-\u9fff]/u.test(s||''))hasHan=true;};
  scanScript(data.title);
  for(const s of data.sessions||[])for(const f of s.frames||[]){
    scanScript(f.scene?.location);scanScript(f.scene?.ending);
    for(const ch of f.scene?.choices||[])scanScript(typeof ch==='string'?ch:ch?.label);
    for(const [idx,l] of (f.scene?.lines||[]).entries()){
      const td=f.texts?.[idx];
      if(td?.sourceLanguage&&!explicitPrimary)explicitPrimary=td.sourceLanguage;
      scanScript(l.text);
      const sl=td?.sourceLanguage||detectLang(l.text);
      textLangSet.add(sl);
      for(const [k,val] of Object.entries(td?.variants||{}))if(val&&String(val).trim())textLangSet.add(k);
    }
    for(const v of Object.values(f.voices||{})){
      if(v?.language)voiceLangSet.add(v.language);
      else if(v?.asset)voiceLangSet.add(detectLang(v.text||v.lineText));
      for(const [k,ve] of Object.entries(v?.variants||{}))if(ve?.asset&&data.assets[ve.asset.filename])voiceLangSet.add(k);
    }
  }
  const primaryLang=explicitPrimary||(hasKana?'ja':hasHan?'zh':(textLangSet.size>1&&textLangSet.has('en')?'en':'zh'));
  const langOrder=['zh','ja','en'];
  const availTextLangs=langOrder.filter(k=>textLangSet.has(k));
  const availVoiceLangs=langOrder.filter(k=>voiceLangSet.has(k));
  const hasMultiLang=availTextLangs.length>1||availVoiceLangs.length>1;
  const UI_I18N={
    zh:{prev:'← 上一句',next:'下一句 →',autoOn:'自动：开',autoOff:'自动：关',skipOn:'快进：开',skipOff:'快进',history:'回想',save:'快存',quickload:'快读',slotsSave:'存档',load:'读档',settings:'设置',soundOn:'声音：开',soundOff:'声音：关',hide:'隐藏',fullOn:'退出全屏',fullOff:'全屏',title:'标题',dynOn:'动态：开',dynOff:'动态：关',dynTitle:'切换当前舞台的动态模型与静态立绘',tNew:'开始游戏',tCont:'继续游戏',tLoad:'读取存档',tSet:'设置',tGal:'鉴赏',tCred:'制作名单',backTitle:'返回标题',narrator:'旁白',player:'你',ending:'结局 · ',choose:'请选择后续路线；未编排的分支会标明。',endLine:'已到当前编排末尾',unauthored:' · 尚未编排',cont:'继续当前已编排路线',langShort:'中',voiceShort:'中配',langTitle:'切换界面、字幕与配音语言（支持自由混搭）',popTitle:'多语言 · 界面与声优',subLabel:'界面与字幕语言',voiceLabel:'配音音轨（可自由混搭）',presetLabel:'一键预设',close:'关闭',saveTip:'覆盖同一个快速存档槽',shotTip:(a,b)=>`镜头 ${a} / ${b} · 对白进度`,gpToggle:'✦ 风格',gpTip:'自定义玩法面板风格与位置',gpTitle:'自定义界面风格',gpClose:'收起',gpSkinLabel:'Galgame 质感皮肤（亮 / 暗）',gpLayoutLabel:'面板位置（避让立绘）',gpLayouts:[['left','靠左'],['center','居中'],['right','靠右'],['compact','紧凑']],gpOrnLabel:'边框雕饰',gpOrns:[['auto','默认'],['double-frame','双线'],['corner-gems','菱徽'],['pop-offset','波普']],gpOpacity:'不透明度 · ',gpReset:'恢复作者默认风格',gpSkins:{'velvet-gilt':'丝绒鎏金','noir-dossier':'绯夜档案','sugar-ribbon':'奶霜丝带','soda-pop':'汽水波普','astral-tactical':'星轨战术','ivory-editorial':'象牙画报','glass-mist':'琉璃雾幕','uncanny-abyss':'朱砂怪谈'}},
    ja:{prev:'← 前へ',next:'次へ →',autoOn:'オート：ON',autoOff:'オート：OFF',skipOn:'スキップ：ON',skipOff:'スキップ',history:'履歴',save:'Q.セーブ',quickload:'Q.ロード',slotsSave:'セーブ',load:'ロード',settings:'設定',soundOn:'音声：ON',soundOff:'音声：OFF',hide:'非表示',fullOn:'解除',fullOff:'全画面',title:'タイトル',dynOn:'動的：ON',dynOff:'動的：OFF',dynTitle:'動的モデルと静止立ち絵を切替',tNew:'はじめから',tCont:'つづきから',tLoad:'ロード',tSet:'設定',tGal:'ギャラリー',tCred:'クレジット',backTitle:'タイトルへ',narrator:'ナレーション',player:'あなた',ending:'END · ',choose:'ルートを選択してください。',endLine:'現在のルートの末尾です',unauthored:' · 未実装',cont:'現在のルートを続ける',langShort:'日',voiceShort:'日配',langTitle:'UI・字幕・ボイス言語を切替',popTitle:'言語・UI・音声切替',subLabel:'UI・字幕テキスト',voiceLabel:'ボイス音声（組み合わせ自由）',presetLabel:'クイック切替',close:'閉じる',saveTip:'同じクイックセーブ枠に上書き保存',shotTip:(a,b)=>`シーン ${a} / ${b} · セリフ進行`,gpToggle:'✦ スタイル',gpTip:'ミニゲーム枠のスタイルと位置を変更',gpTitle:'UI スタイル設定',gpClose:'閉じる',gpSkinLabel:'ギャルゲー質感スキン（明 / 暗）',gpLayoutLabel:'パネル位置（立ち絵回避）',gpLayouts:[['left','左'],['center','中央'],['right','右'],['compact','小型']],gpOrnLabel:'枠の装飾',gpOrns:[['auto','既定'],['double-frame','二重線'],['corner-gems','菱飾'],['pop-offset','ポップ']],gpOpacity:'不透明度 · ',gpReset:'作者の既定に戻す',gpSkins:{'velvet-gilt':'ベルベット金装','noir-dossier':'緋夜ファイル','sugar-ribbon':'シュガーリボン','soda-pop':'ソーダポップ','astral-tactical':'星軌タクティカル','ivory-editorial':'アイボリー画報','glass-mist':'ガラスミスト','uncanny-abyss':'朱砂怪談'}},
    en:{prev:'← Prev',next:'Next →',autoOn:'Auto: ON',autoOff:'Auto: OFF',skipOn:'Skip: ON',skipOff:'Skip',history:'Log',save:'Q.Save',quickload:'Q.Load',slotsSave:'Save',load:'Load',settings:'Config',soundOn:'Sound: ON',soundOff:'Sound: OFF',hide:'Hide',fullOn:'Exit Full',fullOff:'Full',title:'Title',dynOn:'Live: ON',dynOff:'Live: OFF',dynTitle:'Toggle dynamic portrait vs static sprite',tNew:'New Game',tCont:'Continue',tLoad:'Load',tSet:'Settings',tGal:'Gallery',tCred:'Credits',backTitle:'Back to Title',narrator:'Narrator',player:'You',ending:'END · ',choose:'Choose a branch to continue.',endLine:'End of authored route',unauthored:' · Unauthored',cont:'Continue route',langShort:'EN',voiceShort:'EN',langTitle:'Switch UI, subtitle & voice language (mix & match)',popTitle:'Language · UI & Voice',subLabel:'UI & Subtitles',voiceLabel:'Voice Track (Mix & Match)',presetLabel:'Quick Presets',close:'Close',saveTip:'Overwrite the single quick-save slot',shotTip:(a,b)=>`Shot ${a} / ${b} · Line progress`,gpToggle:'✦ Style',gpTip:'Customize gameplay panel skin & placement',gpTitle:'Panel Style',gpClose:'Done',gpSkinLabel:'Visual Novel Skins (Light / Dark)',gpLayoutLabel:'Placement (Avoid Sprites)',gpLayouts:[['left','Left'],['center','Center'],['right','Right'],['compact','Compact']],gpOrnLabel:'Frame Ornament',gpOrns:[['auto','Auto'],['double-frame','Double'],['corner-gems','Gems'],['pop-offset','Pop']],gpOpacity:'Opacity · ',gpReset:'Reset Author Default',gpSkins:{'velvet-gilt':'Velvet Gilt','noir-dossier':'Noir Dossier','sugar-ribbon':'Sugar Ribbon','soda-pop':'Soda Pop','astral-tactical':'Astral Tactical','ivory-editorial':'Ivory Editorial','glass-mist':'Glass Mist','uncanny-abyss':'Uncanny Abyss'}}
  };
  const activeTextLang=()=>preferences.language&&availTextLangs.includes(preferences.language)?preferences.language:primaryLang;
  const activeVoiceLang=()=>{
    const pref=preferences.voiceLanguage;
    if(pref&&availVoiceLangs.includes(pref))return pref;
    const tl=activeTextLang();
    if(availVoiceLangs.includes(tl))return tl;
    return availVoiceLangs[0]||primaryLang;
  };
  const localizedLineText=(f,idx)=>{const l=f.scene.lines[idx],tl=activeTextLang();const v=f.texts?.[idx]?.variants?.[tl];return v&&v.trim()?v:l.text;};
  const localizedSpeaker=(f,idx)=>{const l=f.scene.lines[idx],tl=activeTextLang(),tr=UI_I18N[tl]||UI_I18N.zh;const sv=f.texts?.[idx]?.speakerVariants?.[tl];if(sv&&sv.trim())return sv;return l.speaker==='player'?(data.sessions.find(s=>s.id===sessionId)?.player?.name||tr.player):data.characters.find(c=>c.id===l.speaker)?.name||tr.narrator;};
  const localizedTitle=(f,idx)=>{const tl=activeTextLang();const tv=f.texts?.[idx]?.titleVariants?.[tl]||f.texts?.[0]?.titleVariants?.[tl];return tv&&tv.trim()?tv:data.title;};
  const localizedLocation=(f,idx)=>{const tl=activeTextLang();const lv=f.texts?.[idx]?.locationVariants?.[tl]||f.texts?.[0]?.locationVariants?.[tl];return lv&&lv.trim()?lv:f.scene.location;};
  const localizedEnding=(f,idx,raw)=>{const tl=activeTextLang();const ev=f.texts?.[idx]?.endingVariants?.[tl];return ev&&ev.trim()?ev:raw;};
  const localizedVoice=(f,idx)=>{const v=f.voices?.[idx];if(!v)return null;const vl=activeVoiceLang();if(v.variants?.[vl]?.asset&&data.assets[v.variants[vl].asset.filename])return {...v,...v.variants[vl],language:vl};return v;};
  let langPopOpen=false;
  const langButton=document.createElement('button');langButton.id='lang-toggle';langButton.type='button';langButton.hidden=!hasMultiLang;langButton.title='切换字幕与配音语言（支持中字日配）';
  const langPopover=document.createElement('div');langPopover.id='lang-popover';langPopover.className='gal-lang-popover';langPopover.hidden=true;langPopover.setAttribute('role','region');langPopover.setAttribute('aria-label','字幕与配音语言切换');
  langPopover.addEventListener?.('click',e=>e.stopPropagation());
  function syncLangPopover(){
    if(!hasMultiLang)return;
    const tl=activeTextLang(),vl=activeVoiceLang(),tr=UI_I18N[tl]||UI_I18N.zh,vr=UI_I18N[vl]||UI_I18N.zh;
    langButton.textContent=availVoiceLangs.length>1?(tr.langShort+' / '+vr.voiceShort):(tl==='ja'?'日本語':tl==='en'?'EN':'中文');
    langButton.title=tr.langTitle;
    langButton.setAttribute('aria-expanded',String(langPopOpen));
    langPopover.hidden=!langPopOpen||(uiScreen!=='ingame'&&uiScreen!=='title');
    if(langPopover.hidden)return;
    applyGameplayTheme(langPopover);
    langPopover.replaceChildren();
    const head=document.createElement('div');head.className='gp-pop-head';
    const ht=document.createElement('span');ht.textContent=tr.popTitle;
    const x=document.createElement('button');x.type='button';x.className='gp-pop-close';x.textContent='×';x.setAttribute('aria-label',tr.close);
    x.onclick=e=>{e?.stopPropagation?.();langPopOpen=false;syncLangPopover();};
    head.append(ht,x);langPopover.append(head);
    const LNAMES={zh:'简体中文',ja:'日本語',en:'English'};
    const VNAMES={zh:'中文 CV',ja:'日本語 CV',en:'EN Voice'};
    if(availTextLangs.length>1){
      const lb=document.createElement('span');lb.className='gp-pop-label';lb.textContent=tr.subLabel;
      const row=document.createElement('div');row.className='gal-lang-row';
      for(const k of availTextLangs){
        const b=document.createElement('button');b.type='button';b.dataset.pickTextLang=k;b.textContent=LNAMES[k]||k;b.setAttribute('aria-pressed',String(tl===k));
        b.onclick=e=>{e?.stopPropagation?.();actions.updatePreferences?.({language:k});};
        row.append(b);
      }
      langPopover.append(lb,row);
    }
    if(availVoiceLangs.length>1){
      const lb=document.createElement('span');lb.className='gp-pop-label';lb.textContent=tr.voiceLabel;
      const row=document.createElement('div');row.className='gal-lang-row';
      for(const k of availVoiceLangs){
        const b=document.createElement('button');b.type='button';b.dataset.pickVoiceLang=k;b.textContent=VNAMES[k]||k;b.setAttribute('aria-pressed',String(vl===k));
        b.onclick=e=>{e?.stopPropagation?.();actions.updatePreferences?.({voiceLanguage:k});};
        row.append(b);
      }
      langPopover.append(lb,row);
    }
    const pairs=[];
    if(availTextLangs.includes('zh')&&availVoiceLangs.includes('zh'))pairs.push(['zh','zh','中字中配']);
    if(availTextLangs.includes('zh')&&availVoiceLangs.includes('ja'))pairs.push(['zh','ja','中字日配']);
    if(availTextLangs.includes('zh')&&availVoiceLangs.includes('en'))pairs.push(['zh','en','中字英配']);
    if(availTextLangs.includes('ja')&&availVoiceLangs.includes('ja'))pairs.push(['ja','ja','日字日配']);
    if(availTextLangs.includes('en')&&availVoiceLangs.includes('en'))pairs.push(['en','en','EN / EN']);
    if(availTextLangs.includes('en')&&availVoiceLangs.includes('ja'))pairs.push(['en','ja','EN / JP']);
    if(pairs.length>=2){
      const lb=document.createElement('span');lb.className='gp-pop-label';lb.textContent=tr.presetLabel;
      const row=document.createElement('div');row.className='gal-lang-row gal-lang-presets';
      for(const [t,v,label] of pairs){
        const b=document.createElement('button');b.type='button';b.dataset.pickLangPair=t+'-'+v;b.textContent=label;b.setAttribute('aria-pressed',String(tl===t&&vl===v));
        b.onclick=e=>{e?.stopPropagation?.();actions.updatePreferences?.({language:t,voiceLanguage:v});};
        row.append(b);
      }
      langPopover.append(lb,row);
    }
  }
  langButton.onclick=e=>{e.stopPropagation();langPopOpen=!langPopOpen;syncLangPopover();};
  host.append(langPopover);
  for(const [id,label] of [['quickload','快读'],['slots-save','存档'],['skip','快进'],['history','回想'],['settings','设置'],['hide','隐藏'],['title-screen','标题']]){const b=document.createElement('button');b.id=id;b.textContent=label;(document.querySelector('footer nav .game-options')||controls).append(b);}
  const optionBar=document.querySelector('footer nav .game-options')||controls;
  optionBar.append(langButton);
  for(const id of ['auto','skip','history','save','quickload','slots-save','load','settings','sound','lang-toggle','hide','fullscreen','title-screen','dynamic-portraits'])optionBar.append($(id));
  $('save').textContent='快存';$('save').title='覆盖同一个快速存档槽';
  const reveal=createTextReveal?.({onComplete:()=>{if(uiScreen==='ingame'){actions.observeLine(true);showChoices();if(!moduleView())actions.completeEnding();finishEpisode();}}});
  let dynamicEnabled=true;try{dynamicEnabled=localStorage.getItem('gal-dynamic-portraits')!=='false';}catch{}
  dynamicButton.onclick=()=>{dynamicEnabled=!dynamicEnabled;try{localStorage.setItem('gal-dynamic-portraits',String(dynamicEnabled));}catch{}render();};
  const frames=()=>data.sessions.find(s=>s.id===sessionId).frames;
  const chapterEnd=()=>!!data.episode&&index===frames().length-1&&line===frames()[index].scene.lines.length-1;
  function finishEpisode(){
    if(!chapterEnd()||uiScreen!=='ingame'||reveal?.busy()||host.querySelector('#episode-exit'))return;
    actions.stop();audioLayers.stop();voicePlayer.stop();$('music').pause();$('effect').pause();
    const panel=document.createElement('div');panel.id='episode-exit';panel.className='ui-runtime-overlay';panel.style.cssText='position:absolute;inset:20%;z-index:99;background:var(--ui-panel,#fffdf3);color:var(--ui-text,#43584b);padding:5%;text-align:center;display:grid;place-content:center;gap:20px';
    const label=document.createElement('h2');label.textContent=data.episode.exit.label;
    const back=document.createElement('button');back.textContent=(UI_I18N[activeTextLang()]||UI_I18N.zh).backTitle;back.onclick=()=>{panel.remove();actions.action('title');};panel.append(label,back);host.append(panel);
  }
  const validPosition=p=>p&&Number.isInteger(p.index)&&Number.isInteger(p.line)&&!!data.sessions.find(s=>s.id===(p.sessionId||sessionId))?.frames[p.index]?.scene.lines[p.line];
  const gameplay=createGameplayRuntime?.(data.mechanics.modules,data.gameplayDefinitions,gameplayPlayers);
  const mechanics=createMechanicsRuntime?.(data.mechanics,undefined,gameplay)||{save:()=>undefined,restore(){},reset(){},step:()=>null,values:()=>({}),ending:()=>null};
  const hud=document.createElement('div');hud.id='mechanics-hud';hud.style.cssText='position:absolute;top:10%;right:4%;z-index:44;display:grid;gap:6px;pointer-events:none;color:white;text-shadow:0 1px 4px #000;background:#18202caa;border-radius:10px;padding:10px 14px;font:14px system-ui';host.append(hud);
  const routeTrail=[];
  const position=()=>({sessionId,index,line,mechanicsState:mechanics.save()});
  const event=type=>({sessionId,turnId:frames()[index].authorShot?.id||frames()[index].id,event:type});
  function routeTarget(target){const s=data.sessions.find(s=>s.id===target?.sessionId),i=s?.frames.findIndex(f=>f.id===target.turnId||f.authorShot?.id===target.turnId);return i>=0?{sessionId:s.id,index:i,line:0}:null;}
  // A scene may be split into playback frames for shot cues. Show actions after its final line.
  function moduleView(){
    const f=frames()[index], shot=f.authorShot;
    if(line!==f.scene.lines.length-1 || (shot && shot.offset+f.scene.lines.length<shot.length))return null;
    return gameplay?.view(event('action'));
  }
  function enter(){
    if(data.episode){mechanics.restore(data.episode.playback.states[frames()[index].id]);return;}
    for(let n=0;n<=(data.mechanics?.triggers?.length||0);n++){
      const result=mechanics.step(event('enter'));
      if(!result?.target)break;
      const p=routeTarget(result.target);if(!p)break;sessionId=p.sessionId;index=p.index;line=0;
    }
  }
  const canRewind=()=>{const to=routeTrail.at(-1)?.to;return to?.sessionId===sessionId&&to.index===index;};
  function jump(target,from,remember=false){
    ({sessionId,index,line=0}=target);enter();
    if(remember||from.sessionId!==sessionId||from.index+1!==index){
      routeTrail.push({from,to:position()});
      if(routeTrail.length>128)routeTrail.shift();
    }
  }
  function choose(choice,choiceIndex){
    const from=position();
    const result=mechanics.step({...event('choice'),choiceId:frames()[index].scene.choices?.[choiceIndex]?.id||String(choiceIndex+1)});
    const p=result?.target?routeTarget(result.target):choice.target;
    if(!result?.ending&&p)jump(p,from);
    reveal?.dispose();render();actions.afterChoice();
  }
  function seek(p){if(!validPosition(p))return;routeTrail.length=0;reveal?.dispose();sessionId=p.sessionId||sessionId;index=p.index;line=p.line;hideDialogue=false;lastEffect='';if(p.mechanicsState)mechanics.restore(p.mechanicsState);else{mechanics.reset();enter();}render();}
  function options(){return data.branches[sessionId]?.[index]||[];}
  function sequential(){
    const override=data.continuations?.[sessionId]?.[index];
    if(override)return override.target;
    return frames()[index+1]&&!options().some(c=>c.target?.sessionId===sessionId&&c.target.index===index+1)?{sessionId,index:index+1,line:0}:null;
  }
  function next(){
    if(uiScreen!=='ingame'||host.querySelector('.ui-runtime-overlay')||mechanics.ending())return;
    if(hideDialogue){hideDialogue=false;render();return;}
    if(reveal?.finish()&&actions.playback()!=='skip')return;
    if(moduleView()){actions.stop();return;}
    const f=frames()[index];if(line<f.scene.lines.length-1)line++;
    else if(!f.scene.ending&&sequential())jump(sequential(),position());else {actions.stop();if(data.episode){finishEpisode();return;}}
    render();
  }
  function render(){
    if(!chapterEnd()||uiScreen!=='ingame')host.querySelector('#episode-exit')?.remove();
    if(data.episode)mechanics.restore(data.episode.playback.states[frames()[index].id]);
    const list=frames(),f=list[index],l=f.scene.lines[line],active=resolveStage(list,index,line,data.dialogueStyle,data.characters),atEnd=line===f.scene.lines.length-1;
    if(preferences.dialogueOpacity!==undefined)active.dialogueOpacity*=preferences.dialogueOpacity;
    const effectSceneKey=sessionId+'/'+f.id;stageEffects?.prepare(effectSceneKey);
    const tl=activeTextLang(),vl=activeVoiceLang(),tr=UI_I18N[tl]||UI_I18N.zh,displayText=localizedLineText(f,line),displaySpeaker=localizedSpeaker(f,line);
    if(typeof document!=='undefined'&&document.documentElement)document.documentElement.lang=tl==='ja'?'ja':tl==='en'?'en':'zh-CN';
    if(host.dataset)host.dataset.gameLang=tl;
    $('title').textContent=localizedTitle(f,line);$('location').textContent=localizedLocation(f,line);$('speaker').textContent=displaySpeaker;$('text').textContent=displayText;
    fallback.textContent=tr.tNew;
    if(hasMultiLang){$('prev').textContent=tr.prev;$('next').textContent=tr.next;$('history').textContent=tr.history;$('save').textContent=tr.save;$('save').title=tr.saveTip;$('quickload').textContent=tr.quickload;$('slots-save').textContent=tr.slotsSave;$('load').textContent=tr.load;$('settings').textContent=tr.settings;$('hide').textContent=tr.hide;$('title-screen').textContent=tr.title;}
    document.querySelector('article').style.cssText=dialogueStyle(active.dialogueOpacity,active.backgroundColor,active.panel,active.uiScale);$('text').style.cssText=active.typography?typographyStyle(active.typography,false,active.uiScale):'';$('speaker').style.cssText=active.typography?typographyStyle(active.typography,true,active.uiScale):'';

    const background=active.background&&data.assets[active.background.filename];$('bg').hidden=!background;if(background&&$('bg').getAttribute('src')!==background)$('bg').src=background;
    dynamicButton.hidden=uiScreen!=='ingame'||!active.actors.some(a=>dynamicModelForActor(data.live2dModels,a));dynamicButton.textContent=dynamicEnabled?tr.dynOn:tr.dynOff;dynamicButton.title=tr.dynTitle;dynamicButton.setAttribute('aria-pressed',String(dynamicEnabled));
    portraitStage.render(active.actors,{models:data.live2dModels,enabled:dynamicEnabled&&uiScreen==='ingame',speaker:l.speaker});
    stageEffects?.sync({key:effectSceneKey,effects:(f.effects||[]).filter(e=>!preferences.quickTransitions||e.kind!=='transition'),actors:active.actors,enabled:uiScreen==='ingame'});
    const master=preferences.masterVolume??1;
    $('music').volume=master*active.bgmVolume*preferences.bgmVolume*audioAssetVolume(data.audioVolumes,active.bgm);$('effect').volume=master*active.sfxVolume*preferences.sfxVolume*audioAssetVolume(data.audioVolumes,active.sfx);
    const audible=preferences.sound&&uiScreen==='ingame';
    if(!audible||!active.bgm){$('music').pause();if(!active.bgm)$('music').removeAttribute('src');}
    else{const src=data.assets[active.bgm.filename];if($('music').getAttribute('src')!==src)$('music').src=src;if($('music').paused)$('music').play().catch(()=>{});}
    audioLayers.sync((active.audioEffects||[]).map(e=>({...e,src:data.assets[e.asset.filename],volume:master*e.volume*preferences.sfxVolume*audioAssetVolume(data.audioVolumes,e.asset)})),audible,sessionId);
    const voice=localizedVoice(f,line);voicePlayer.sync({id:[sessionId,f.id,line,voice?.language||vl,voice?.asset.filename].join('/'),src:voice&&data.assets[voice.asset.filename],enabled:audible&&preferences.characterVoices?.[l.speaker]!==false,volume:master*(preferences.voiceVolume??1)*voicePlaybackVolume(voice,data.audioVolumes),keepOnAdvance:preferences.keepVoiceOnAdvance});
    const effectKey=sessionId+f.id+(active.sfxCueKey||'')+(active.sfx?.filename||'');
    if(!audible||!active.sfx){$('effect').pause();lastEffect='';}
    else if(lastEffect!==effectKey){lastEffect=effectKey;$('effect').src=data.assets[active.sfx.filename];$('effect').play().catch(()=>{});}
    $('sound').textContent=preferences.sound?tr.soundOn:tr.soundOff;$('sound').setAttribute('aria-pressed',String(preferences.sound));
    langButton.hidden=!hasMultiLang||uiScreen!=='ingame';syncLangPopover();
    hud.hidden=uiScreen!=='ingame'||data.mechanics?.enabled===false||!(data.mechanics?.stats||[]).some(s=>s.visible!==false);hud.style.display=hud.hidden?'none':'grid';hud.replaceChildren();for(const stat of data.mechanics?.stats||[])if(stat.visible!==false){const item=document.createElement('span');item.textContent=stat.name+' · '+mechanics.values()[stat.key];hud.append(item);}
    const endLabel=mechanics.ending()||f.scene.ending;
    $('route').textContent=mechanics.ending()?tr.ending+localizedEnding(f,line,mechanics.ending()):moduleView()?moduleView().name:atEnd?(f.scene.ending?tr.ending+localizedEnding(f,line,endLabel):options().length?tr.choose:sequential()?'':f.placeholder?'':data.episode?data.episode.exit.label:tr.endLine):'';
    $('progress').textContent=((f.authorShot?.offset||0)+line+1)+' / '+(f.authorShot?.length||f.scene.lines.length);$('progress').title=tr.shotTip((f.authorShot?.index??index)+1,f.authorShot?.count||list.length);
    $('prev').disabled=index===0&&line===0&&!canRewind();$('next').disabled=!!mechanics.ending()||!!moduleView()||(atEnd&&(!sequential()||!!f.scene.ending));
    $('auto').disabled=$('next').disabled;if($('next').disabled&&!options().length)actions.stop();
    host.classList.toggle('ui-title-screen',uiScreen==='title');host.classList.toggle('ui-dialogue-hidden',hideDialogue);
    document.querySelector('article').hidden=hideDialogue||(config.enabled&&config.screens.ingame.elements.some(e=>e.visible&&e.action==='dialogue'));
    // A single custom HUD button must not remove every fallback control.
    const customActions=new Set(config.enabled?config.screens.ingame.elements.filter(e=>e.visible&&e.action&&e.action!=='dialogue').map(e=>e.action):[]);
    for(const [id,action] of [['auto','auto'],['save','quicksave'],['quickload','quickload'],['slots-save','save'],['load','load'],['skip','skip'],['history','history'],['settings','settings'],['hide','hide'],['title-screen','title'],['fullscreen','fullscreen']])if($(id))$(id).hidden=customActions.has(action);
    controls.hidden=uiScreen!=='ingame'||['quicksave','quickload','save','load','auto','skip','history','settings','hide','title','fullscreen'].every(a=>customActions.has(a));
    let uiConfig=config;
    const hudLabels=hasMultiLang?(uiScreen==='title'
      ?{new:tr.tNew,continue:tr.tCont,load:tr.tLoad,settings:tr.tSet,gallery:tr.tGal,credits:tr.tCred}
      :{quicksave:tr.save,quickload:tr.quickload,save:tr.slotsSave,load:tr.load,auto:tr.autoOff.replace(/[:：].*/,''),skip:tr.skipOff,history:tr.history,settings:tr.settings,hide:tr.hide,title:tr.title,fullscreen:document.fullscreenElement?tr.fullOn:tr.fullOff}):null;
    if(hasMultiLang&&config?.screens?.[uiScreen]?.elements){
      const tv=uiScreen==='title'&&tl!==primaryLang?(config.title?.titleVariants?.[tl]||frames()[0]?.texts?.[0]?.titleVariants?.[tl]):'';
      const sv=uiScreen==='title'&&tl!==primaryLang?(config.title?.subtitleVariants?.[tl]||''):'';
      const mapped=config.screens[uiScreen].elements.map(el=>{
        if(uiScreen==='title'&&el.id==='design-title'&&tv&&tv.trim())return {...el,label:tv};
        if(uiScreen==='title'&&el.id==='design-subtitle'&&sv&&sv.trim())return {...el,label:sv};
        if(el.kind==='button'&&el.action&&hudLabels?.[el.action])return {...el,label:hudLabels[el.action]};
        return el;
      });
      uiConfig={...config,title:uiScreen==='title'?{...config.title,...(tv&&tv.trim()?{text:tv}:{}),...(sv&&sv.trim()?{subtitle:sv}:{})}:config.title,screens:{...config.screens,[uiScreen]:{...config.screens[uiScreen],elements:mapped}}};
    }
    mountGameUI(ui,uiConfig,{screen:uiScreen,onAction:actions.action,assetUrl:a=>data.assets[a.filename],dialogue:{speaker:displaySpeaker,text:displayText},dialogueStyle:active,typographyStyle});
    if(hudLabels){
      for(const btn of ui.querySelectorAll('button')){
        const lbl=hudLabels[btn.dataset?.action];
        if(lbl)btn.setAttribute('aria-label',lbl);
      }
    }
    const titleLang=hasMultiLang&&uiScreen==='title';
    const floatingLang=hasMultiLang&&((uiScreen==='ingame'&&controls.hidden)||titleLang);
    if(floatingLang&&langButton.parentNode!==host){langButton.className='gal-lang-floating ui-themed-button';host.append(langButton);}
    else if(!floatingLang&&langButton.parentNode!==optionBar){langButton.className='';optionBar.append(langButton);}
    langButton.classList?.toggle('is-title-corner',titleLang);
    langPopover.classList.toggle('is-floating',floatingLang&&!titleLang);
    langPopover.classList.toggle('is-title-corner',titleLang);
    langButton.hidden=!hasMultiLang||(uiScreen!=='ingame'&&uiScreen!=='title')||(uiScreen==='ingame'&&floatingLang&&hideDialogue);
    syncLangPopover();
    syncPlayback(actions.playback());
    controlsLayout.update(active);
    fallback.hidden=uiScreen!=='title'||(config.enabled&&config.screens.title.elements.some(e=>e.visible&&['new','continue'].includes(e.action)));
    actions.observeLine();
    if(uiScreen==='ingame'){
      actions.observeStage(active.background);
      if(reveal)reveal.show({id:sessionId+'/'+f.id+'/'+line+(hasMultiLang?'/'+tl:''),value:displayText,targets:[$('text'),...ui.querySelectorAll('.ui-dialogue-region p')],effect:preferences.textEffect,charactersPerSecond:preferences.textSpeed,instant:actions.playback()==='skip'});
      else {actions.observeLine(true);if(!moduleView())actions.completeEnding();finishEpisode();}
    }else reveal?.dispose();
    showChoices();
  }
  const GP_THEMES=[
    ['velvet-gilt','丝绒鎏金','#120e17','#d8b67b'],
    ['noir-dossier','绯夜档案','#110b12','#e6557b'],
    ['sugar-ribbon','奶霜丝带','#fff6f9','#d6336c'],
    ['soda-pop','汽水波普','#f5faff','#0d74b8'],
    ['astral-tactical','星轨战术','#0b1221','#68c8ff'],
    ['ivory-editorial','象牙画报','#faf6ee','#805932'],
    ['glass-mist','琉璃雾幕','#0e1322','#ff6b96'],
    ['uncanny-abyss','朱砂怪谈','#0f0a0c','#ce3b4b']
  ];
  const GP_MAP={'velvet-gilt':'velvet-gilt','analog-mystery':'velvet-gilt','soft-romance':'noir-dossier','ink-noir':'noir-dossier','sugar-ribbon':'sugar-ribbon','soda-pop':'soda-pop','graphite-slate':'astral-tactical','summer-air':'astral-tactical','retro-terminal':'astral-tactical','ivory-editorial':'ivory-editorial','swiss-mist':'ivory-editorial','uncanny-abyss':'uncanny-abyss','clinical-glitch':'ivory-editorial'};
  let gpPopoverOpen=false;
  function effectiveGameplay(){
    const g=config.gameplay||{};
    const preset=preferences.gameplayPreset||(g.preset&&g.preset!=='auto'?g.preset:GP_MAP[config.designPresetId]||'velvet-gilt');
    const layout=preferences.gameplayLayout||g.layout||'center';
    const ornament=preferences.gameplayOrnament||g.ornament||'auto';
    const opacity=preferences.gameplayOpacity>=0.65?preferences.gameplayOpacity:(Number.isFinite(g.opacity)?g.opacity:0.94);
    const radius=Number.isFinite(g.radius)?g.radius:null;
    const blur=Number.isFinite(g.blur)?g.blur:14;
    const accent=/^#[a-f0-9]{6}$/i.test(g.accent||'')?g.accent:'';
    return {preset,layout,ornament,opacity,radius,blur,accent};
  }
  function applyGameplayTheme(el){
    const s=effectiveGameplay();
    if(!el)return s;
    el.dataset.gpTheme=s.preset;
    el.dataset.gpLayout=s.layout;
    el.dataset.gpOrnament=s.ornament;
    el.style.setProperty('--gp-opacity',String(s.opacity));
    el.style.setProperty('--gp-blur',s.blur+'px');
    if(s.radius!==null)el.style.setProperty('--gp-custom-radius',s.radius+'px');
    else el.style.removeProperty?.('--gp-custom-radius');
    if(s.accent)el.style.setProperty('--gp-custom-accent',s.accent);
    else el.style.removeProperty?.('--gp-custom-accent');
    return s;
  }
  function mountStyleSwitcher(wrap){
    if(typeof document.createElement!=='function')return;
    const s=effectiveGameplay(),tr=UI_I18N[activeTextLang()]||UI_I18N.zh;
    const toggle=document.createElement('button');
    toggle.type='button';toggle.className='gp-style-toggle';toggle.dataset.gpStyleToggle='';
    toggle.textContent=tr.gpToggle;toggle.title=tr.gpTip;
    toggle.setAttribute('aria-expanded',String(gpPopoverOpen));
    const pop=document.createElement('div');
    pop.className='gp-style-popover';pop.dataset.gpStylePopover='';pop.hidden=!gpPopoverOpen;
    pop.addEventListener?.('click',e=>e.stopPropagation());
    pop.setAttribute('role','region');pop.setAttribute('aria-label',tr.gpTitle);
    const head=document.createElement('div');head.className='gp-pop-head';
    const ht=document.createElement('span');ht.textContent=tr.gpTitle;
    const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.className='gp-pop-reset';closeBtn.style.flex='none';closeBtn.textContent=tr.gpClose;
    closeBtn.onclick=()=>{gpPopoverOpen=false;pop.hidden=true;toggle.setAttribute('aria-expanded','false');};
    head.append(ht,closeBtn);pop.append(head);
    const l1=document.createElement('span');l1.className='gp-pop-label';l1.textContent=tr.gpSkinLabel;
    const sw=document.createElement('div');sw.className='gp-swatches';
    for(const [id,label,bg,ac] of GP_THEMES){
      const b=document.createElement('button');b.type='button';b.className='gp-swatch';b.dataset.gpPickPreset=id;
      b.setAttribute('aria-pressed',String(s.preset===id));
      const dot=document.createElement('i');dot.style.background='linear-gradient(135deg,'+bg+' 50%,'+ac+' 50%)';
      const txt=document.createElement('span');txt.textContent=tr.gpSkins?.[id]||label;
      b.append(dot,txt);
      b.onclick=()=>actions.updatePreferences?.({gameplayPreset:id});
      sw.append(b);
    }
    const g1=document.createElement('div');g1.append(l1,sw);pop.append(g1);
    const l2=document.createElement('span');l2.className='gp-pop-label';l2.textContent=tr.gpLayoutLabel;
    const seg=document.createElement('div');seg.className='gp-seg';
    for(const [id,label] of tr.gpLayouts){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.gpPickLayout=id;
      b.setAttribute('aria-pressed',String(s.layout===id));
      b.onclick=()=>actions.updatePreferences?.({gameplayLayout:id});
      seg.append(b);
    }
    const g2=document.createElement('div');g2.append(l2,seg);pop.append(g2);
    const l3=document.createElement('span');l3.className='gp-pop-label';l3.textContent=tr.gpOrnLabel;
    const oseg=document.createElement('div');oseg.className='gp-seg';
    for(const [id,label] of tr.gpOrns){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.gpPickOrnament=id;
      b.setAttribute('aria-pressed',String(s.ornament===id));
      b.onclick=()=>actions.updatePreferences?.({gameplayOrnament:id});
      oseg.append(b);
    }
    const g3=document.createElement('div');g3.append(l3,oseg);pop.append(g3);
    const l4=document.createElement('span');l4.className='gp-pop-label';l4.textContent=tr.gpOpacity+Math.round(s.opacity*100)+'%';
    const rngWrap=document.createElement('div');rngWrap.className='gp-range';
    const rng=document.createElement('input');rng.type='range';rng.min='0.65';rng.max='1';rng.step='0.01';rng.value=String(s.opacity);rng.setAttribute('aria-label',tr.gpOpacity);
    rng.oninput=()=>{const v=Number(rng.value);l4.textContent=tr.gpOpacity+Math.round(v*100)+'%';choices.style.setProperty('--gp-opacity',String(v));};
    rng.onchange=()=>actions.updatePreferences?.({gameplayOpacity:Number(rng.value)});
    rngWrap.append(rng);
    const g4=document.createElement('div');g4.append(l4,rngWrap);pop.append(g4);
    const foot=document.createElement('div');foot.className='gp-pop-foot';
    const reset=document.createElement('button');reset.type='button';reset.className='gp-pop-reset';reset.textContent=tr.gpReset;
    reset.onclick=()=>actions.updatePreferences?.({gameplayPreset:'',gameplayLayout:'',gameplayOrnament:'',gameplayOpacity:0});
    foot.append(reset);pop.append(foot);
    toggle.onclick=e=>{e.stopPropagation();gpPopoverOpen=!gpPopoverOpen;pop.hidden=!gpPopoverOpen;toggle.setAttribute('aria-expanded',String(gpPopoverOpen));};
    wrap.append(toggle,pop);
  }
  function showChoices(){
    const f=frames()[index], module=moduleView();choices.replaceChildren();
    choices.classList?.toggle('has-gp-module',false);
    applyGameplayTheme(hud);
    if(module && uiScreen==='ingame' && !hideDialogue && !mechanics.ending() && !reveal?.busy()){
      choices.hidden=false;actions.pauseForChoice();
      const submit=command=>{
        const from=position(), result=mechanics.act(event('action'),module.id,command,module.sequence);
        if(!result)return;
        if(result.target)jump(routeTarget(result.target),from,true);
        render();
        if(result.ending)actions.completeEnding();
        if(result.target)actions.afterChoice();
      };
      if(module.draw){
        choices.classList?.toggle('has-gp-module',true);
        applyGameplayTheme(choices);
        const wrap=document.createElement('div');wrap.className='gp-style-host';
        module.draw(wrap,submit);
        mountStyleSwitcher(wrap);
        choices.append(wrap);
        return;
      }
      const status=document.createElement('span');
      status.textContent=module.fields.map(f=>f.name+' · '+f.value+' / '+f.max).join('　');
      status.style.cssText='background:#18202c;color:white;border-radius:6px;padding:6px 12px';
      choices.append(status);
      for(const action of module.actions){
        const button=actions.skinButton(document.createElement('button'));button.textContent=action.name;
        button.onclick=()=>submit(action.id);
        choices.append(button);
      }
      return;
    }
    choices.hidden=uiScreen!=='ingame'||line!==f.scene.lines.length-1||hideDialogue||!!mechanics.ending()||!!f.scene.ending||!!module||!!reveal?.busy();
    if(!choices.hidden){const ctl=activeTextLang(),ctr=UI_I18N[ctl]||UI_I18N.zh,cv=f.texts?.[line]?.choiceVariants?.[ctl]||[];if(options().length)actions.pauseForChoice();for(const [choiceIndex,choice] of options().entries()){const b=actions.skinButton(document.createElement('button'));const outcome=createMechanicsRuntime?.(data.mechanics,mechanics.save()).step({...event('choice'),choiceId:f.scene.choices?.[choiceIndex]?.id||String(choiceIndex+1)}),available=choice.target||outcome?.ending||(outcome?.target&&routeTarget(outcome.target));const cl=cv[choiceIndex]&&cv[choiceIndex].trim()?cv[choiceIndex]:choice.label;b.textContent=cl+(available?'':ctr.unauthored);b.disabled=!available;b.onclick=()=>choose(choice,choiceIndex);choices.append(b);}if(options().length&&sequential()){const b=actions.skinButton(document.createElement('button'));b.textContent=ctr.cont;b.onclick=()=>{next();actions.afterChoice();};choices.append(b);}}
  }
  const gallery=data.gallery||[];
  const storageId=data.projectId+(data.episode?'-'+data.episode.versionId:'');
  const charNameInLang=(c,lang)=>{
    for(const s of data.sessions||[])for(const f of s.frames||[])for(const [i,ln] of (f.scene?.lines||[]).entries()){
      if(ln.speaker===c.id&&f.texts?.[i]?.speakerVariants?.[lang]?.trim())return f.texts[i].speakerVariants[lang];
    }
    return c.name;
  };
  const formatHistory=(item)=>{
    const s=data.sessions.find(x=>x.id===(item.position?.sessionId||sessionId));
    const f=s?.frames.find(x=>x.id===item.frameId)||s?.frames[item.position?.index];
    const idx=item.lineIndex??item.position?.line;
    if(f&&Number.isInteger(idx)&&f.scene?.lines?.[idx])return {speaker:localizedSpeaker(f,idx),text:localizedLineText(f,idx)};
    return null;
  };
  const actions=createGameUIActions({host,config,key:'gal-'+(data.preview?'preview':'published')+'-'+storageId+'-'+initialSession,progressKey:'gal-'+(data.preview?'preview':'published')+'-'+storageId,getFrames:frames,validPosition,characters:data.characters,languages:availTextLangs,voiceLanguages:availVoiceLangs,primaryLanguage:primaryLang,formatHistory,formatCharacter:charNameInLang,formatEnding:(raw,f,idx)=>localizedEnding(f,idx,raw),getPosition:position,initialPosition:{sessionId:initialSession,index:0,line:0},seek,next,canAdvance:()=>!voicePlayer.busy()&&!reveal?.busy(),onScreen:screen=>{host.querySelector('#episode-exit')?.remove();uiScreen=screen;hideDialogue=false;langPopOpen=false;render();},onHide:()=>{hideDialogue=!hideDialogue;render();},onPreferences:p=>{preferences=p;render();},onPlayback:syncPlayback,getEnding:()=>mechanics.ending(),gallery,renderMenu:(root,menu)=>mountGameUI(root,config,{screen:menu.screen,menu,onAction:()=>menu.close(),assetUrl:a=>data.assets[a.filename],typographyStyle}),assetUrl:a=>data.assets[a.filename]});
  if(data.episode?.status==='draft'){const note=document.createElement('small');note.id='episode-draft';note.textContent='测试冻结 · '+data.episode.warnings.map(w=>w.message).join('；');note.style.cssText='position:absolute;top:0;left:0;right:0;z-index:98;background:#382d13e6;color:#fff;padding:8px;pointer-events:none';host.append(note);}
  function syncPlayback(mode){
    const tr=UI_I18N[activeTextLang()]||UI_I18N.zh;
    $('auto').textContent=mode==='auto'?tr.autoOn:tr.autoOff;$('auto').setAttribute('aria-pressed',String(mode==='auto'));
    $('skip').textContent=mode==='skip'?tr.skipOn:tr.skipOff;$('skip').setAttribute('aria-pressed',String(mode==='skip'));
    for(const button of ui.querySelectorAll('button'))if(['auto','skip'].includes(button.dataset.action))button.setAttribute('aria-pressed',String(mode===button.dataset.action));
    if($('fullscreen')){$('fullscreen').textContent=document.fullscreenElement?tr.fullOn:tr.fullOff;$('fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement));}
  }
  document.addEventListener('fullscreenchange',()=>syncPlayback(actions.playback()));
  preferences=actions.preferences();
  try{const ql=typeof location!=='undefined'?new URLSearchParams(location.search).get('lang'):'';if(ql&&availTextLangs.includes(ql)&&!preferences.language)actions.updatePreferences?.({language:ql,...(availVoiceLangs.includes(ql)?{voiceLanguage:ql}:{})});}catch{}
  fallback.onclick=()=>actions.action('new');$('next').onclick=()=>{actions.stop();next();};
  $('prev').onclick=()=>{actions.stop();if(line>0)line--;
    else if(canRewind()){const {from}=routeTrail.pop();({sessionId,index,line}=from);mechanics.restore(from.mechanicsState);}
    else if(index>0){index--;line=frames()[index].scene.lines.length-1;}render();};
  $('auto').onclick=()=>actions.action('auto');$('save').onclick=()=>actions.action('quicksave');$('load').onclick=()=>actions.action('load');$('sound').onclick=()=>actions.toggleSound();if($('fullscreen'))$('fullscreen').onclick=()=>actions.action('fullscreen');
  for(const [id,action] of [['quickload','quickload'],['slots-save','save'],['skip','skip'],['history','history'],['settings','settings'],['hide','hide'],['title-screen','title']])$(id).onclick=()=>actions.action(action);
  host.addEventListener('click',e=>{if(langPopOpen&&!e.target.closest('#lang-popover,#lang-toggle')){langPopOpen=false;syncLangPopover();return;}if(e.target.closest('button,.ui-runtime-overlay,nav,select,input,a,summary,#lang-popover'))return;actions.stop();next();});
  document.addEventListener('keydown',e=>{if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||host.querySelector('.ui-runtime-overlay')||e.target.closest('input,textarea,select,button,[contenteditable=true]')||uiScreen==='title')return;if(e.code==='Space'||e.code==='ArrowRight'){e.preventDefault();actions.stop();next();}if(e.code==='ArrowLeft'){e.preventDefault();$('prev').click();}});
  window.addEventListener('pagehide',()=>{reveal?.dispose();controlsLayout.dispose?.();actions.dispose();audioLayers.stop();voicePlayer.stop();portraitStage.dispose();stageEffects?.dispose();});render();
}
