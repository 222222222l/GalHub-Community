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
  for(const [id,label] of [['quickload','快读'],['slots-save','存档'],['skip','快进'],['history','回想'],['settings','设置'],['hide','隐藏'],['title-screen','标题']]){const b=document.createElement('button');b.id=id;b.textContent=label;(document.querySelector('footer nav .game-options')||controls).append(b);}
  const optionBar=document.querySelector('footer nav .game-options')||controls;
  for(const id of ['auto','skip','history','save','quickload','slots-save','load','settings','sound','hide','fullscreen','title-screen','dynamic-portraits'])optionBar.append($(id));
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
    const back=document.createElement('button');back.textContent='返回标题';back.onclick=()=>{panel.remove();actions.action('title');};panel.append(label,back);host.append(panel);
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
    $('title').textContent=data.title;$('location').textContent=f.scene.location;$('speaker').textContent=l.speaker==='player'?(data.sessions.find(s=>s.id===sessionId)?.player?.name||'你'):data.characters.find(c=>c.id===l.speaker)?.name||'旁白';$('text').textContent=l.text;
    document.querySelector('article').style.cssText=dialogueStyle(active.dialogueOpacity,active.backgroundColor,active.panel,active.uiScale);$('text').style.cssText=active.typography?typographyStyle(active.typography,false,active.uiScale):'';$('speaker').style.cssText=active.typography?typographyStyle(active.typography,true,active.uiScale):'';

    const background=active.background&&data.assets[active.background.filename];$('bg').hidden=!background;if(background&&$('bg').getAttribute('src')!==background)$('bg').src=background;
    dynamicButton.hidden=uiScreen!=='ingame'||!active.actors.some(a=>dynamicModelForActor(data.live2dModels,a));dynamicButton.textContent=dynamicEnabled?'动态：开':'动态：关';dynamicButton.setAttribute('aria-pressed',String(dynamicEnabled));
    portraitStage.render(active.actors,{models:data.live2dModels,enabled:dynamicEnabled&&uiScreen==='ingame',speaker:l.speaker});
    stageEffects?.sync({key:effectSceneKey,effects:(f.effects||[]).filter(e=>!preferences.quickTransitions||e.kind!=='transition'),actors:active.actors,enabled:uiScreen==='ingame'});
    const master=preferences.masterVolume??1;
    $('music').volume=master*active.bgmVolume*preferences.bgmVolume*audioAssetVolume(data.audioVolumes,active.bgm);$('effect').volume=master*active.sfxVolume*preferences.sfxVolume*audioAssetVolume(data.audioVolumes,active.sfx);
    const audible=preferences.sound&&uiScreen==='ingame';
    if(!audible||!active.bgm){$('music').pause();if(!active.bgm)$('music').removeAttribute('src');}
    else{const src=data.assets[active.bgm.filename];if($('music').getAttribute('src')!==src)$('music').src=src;if($('music').paused)$('music').play().catch(()=>{});}
    audioLayers.sync((active.audioEffects||[]).map(e=>({...e,src:data.assets[e.asset.filename],volume:master*e.volume*preferences.sfxVolume*audioAssetVolume(data.audioVolumes,e.asset)})),audible,sessionId);
    const voice=f.voices?.[line];voicePlayer.sync({id:[sessionId,f.id,line,voice?.asset.filename].join('/'),src:voice&&data.assets[voice.asset.filename],enabled:audible&&preferences.characterVoices?.[l.speaker]!==false,volume:master*(preferences.voiceVolume??1)*voicePlaybackVolume(voice,data.audioVolumes),keepOnAdvance:preferences.keepVoiceOnAdvance});
    const effectKey=sessionId+f.id+(active.sfxCueKey||'')+(active.sfx?.filename||'');
    if(!audible||!active.sfx){$('effect').pause();lastEffect='';}
    else if(lastEffect!==effectKey){lastEffect=effectKey;$('effect').src=data.assets[active.sfx.filename];$('effect').play().catch(()=>{});}
    $('sound').textContent=preferences.sound?'声音：开':'声音：关';$('sound').setAttribute('aria-pressed',String(preferences.sound));
    hud.hidden=uiScreen!=='ingame'||data.mechanics?.enabled===false||!(data.mechanics?.stats||[]).some(s=>s.visible!==false);hud.style.display=hud.hidden?'none':'grid';hud.replaceChildren();for(const stat of data.mechanics?.stats||[])if(stat.visible!==false){const item=document.createElement('span');item.textContent=stat.name+' · '+mechanics.values()[stat.key];hud.append(item);}
    $('route').textContent=mechanics.ending()?'结局 · '+mechanics.ending():moduleView()?moduleView().name:atEnd?(f.scene.ending?'结局 · '+f.scene.ending:options().length?'请选择后续路线；未编排的分支会标明。':sequential()?'':f.placeholder?'':data.episode?data.episode.exit.label:'已到当前编排末尾'):'';
    $('progress').textContent=((f.authorShot?.offset||0)+line+1)+' / '+(f.authorShot?.length||f.scene.lines.length);$('progress').title='镜头 '+((f.authorShot?.index??index)+1)+' / '+(f.authorShot?.count||list.length)+' · 对白进度';
    $('prev').disabled=index===0&&line===0&&!canRewind();$('next').disabled=!!mechanics.ending()||!!moduleView()||(atEnd&&(!sequential()||!!f.scene.ending));
    $('auto').disabled=$('next').disabled;if($('next').disabled&&!options().length)actions.stop();
    host.classList.toggle('ui-title-screen',uiScreen==='title');host.classList.toggle('ui-dialogue-hidden',hideDialogue);
    document.querySelector('article').hidden=hideDialogue||(config.enabled&&config.screens.ingame.elements.some(e=>e.visible&&e.action==='dialogue'));
    // A single custom HUD button must not remove every fallback control.
    const customActions=new Set(config.enabled?config.screens.ingame.elements.filter(e=>e.visible&&e.action&&e.action!=='dialogue').map(e=>e.action):[]);
    for(const [id,action] of [['auto','auto'],['save','quicksave'],['quickload','quickload'],['slots-save','save'],['load','load'],['skip','skip'],['history','history'],['settings','settings'],['hide','hide'],['title-screen','title'],['fullscreen','fullscreen']])if($(id))$(id).hidden=customActions.has(action);
    controls.hidden=uiScreen!=='ingame'||['quicksave','quickload','save','load','auto','skip','history','settings','hide','title','fullscreen'].every(a=>customActions.has(a));
    mountGameUI(ui,config,{screen:uiScreen,onAction:actions.action,assetUrl:a=>data.assets[a.filename],dialogue:{speaker:$('speaker').textContent,text:l.text},dialogueStyle:active,typographyStyle});
    syncPlayback(actions.playback());
    controlsLayout.update(active);
    fallback.hidden=uiScreen!=='title'||(config.enabled&&config.screens.title.elements.some(e=>e.visible&&['new','continue'].includes(e.action)));
    actions.observeLine();
    if(uiScreen==='ingame'){
      actions.observeStage(active.background);
      if(reveal)reveal.show({id:sessionId+'/'+f.id+'/'+line,value:l.text,targets:[$('text'),...ui.querySelectorAll('.ui-dialogue-region p')],effect:preferences.textEffect,charactersPerSecond:preferences.textSpeed,instant:actions.playback()==='skip'});
      else {actions.observeLine(true);if(!moduleView())actions.completeEnding();finishEpisode();}
    }else reveal?.dispose();
    showChoices();
  }
  function showChoices(){
    const f=frames()[index], module=moduleView();choices.replaceChildren();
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
      if(module.draw){module.draw(choices,submit);return;}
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
    if(!choices.hidden){if(options().length)actions.pauseForChoice();for(const [choiceIndex,choice] of options().entries()){const b=actions.skinButton(document.createElement('button'));const outcome=createMechanicsRuntime?.(data.mechanics,mechanics.save()).step({...event('choice'),choiceId:f.scene.choices?.[choiceIndex]?.id||String(choiceIndex+1)}),available=choice.target||outcome?.ending||(outcome?.target&&routeTarget(outcome.target));b.textContent=choice.label+(available?'':' · 尚未编排');b.disabled=!available;b.onclick=()=>choose(choice,choiceIndex);choices.append(b);}if(options().length&&sequential()){const b=actions.skinButton(document.createElement('button'));b.textContent='继续当前已编排路线';b.onclick=()=>{next();actions.afterChoice();};choices.append(b);}}
  }
  const gallery=data.gallery||[];
  const storageId=data.projectId+(data.episode?'-'+data.episode.versionId:'');
  const actions=createGameUIActions({host,config,key:'gal-'+(data.preview?'preview':'published')+'-'+storageId+'-'+initialSession,progressKey:'gal-'+(data.preview?'preview':'published')+'-'+storageId,getFrames:frames,validPosition,characters:data.characters,getPosition:position,initialPosition:{sessionId:initialSession,index:0,line:0},seek,next,canAdvance:()=>!voicePlayer.busy()&&!reveal?.busy(),onScreen:screen=>{host.querySelector('#episode-exit')?.remove();uiScreen=screen;hideDialogue=false;render();},onHide:()=>{hideDialogue=!hideDialogue;render();},onPreferences:p=>{preferences=p;render();},onPlayback:syncPlayback,getEnding:()=>mechanics.ending(),gallery,renderMenu:(root,menu)=>mountGameUI(root,config,{screen:menu.screen,menu,onAction:()=>menu.close(),assetUrl:a=>data.assets[a.filename],typographyStyle}),assetUrl:a=>data.assets[a.filename]});
  if(data.episode?.status==='draft'){const note=document.createElement('small');note.id='episode-draft';note.textContent='测试冻结 · '+data.episode.warnings.map(w=>w.message).join('；');note.style.cssText='position:absolute;top:0;left:0;right:0;z-index:98;background:#382d13e6;color:#fff;padding:8px;pointer-events:none';host.append(note);}
  function syncPlayback(mode){
    $('auto').textContent=mode==='auto'?'自动：开':'自动：关';$('auto').setAttribute('aria-pressed',String(mode==='auto'));
    $('skip').textContent=mode==='skip'?'快进：开':'快进';$('skip').setAttribute('aria-pressed',String(mode==='skip'));
    for(const button of ui.querySelectorAll('button'))if(['auto','skip'].includes(button.dataset.action))button.setAttribute('aria-pressed',String(mode===button.dataset.action));
    if($('fullscreen')){$('fullscreen').textContent=document.fullscreenElement?'退出全屏':'全屏';$('fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement));}
  }
  document.addEventListener('fullscreenchange',()=>syncPlayback(actions.playback()));
  preferences=actions.preferences();
  fallback.onclick=()=>actions.action('new');$('next').onclick=()=>{actions.stop();next();};
  $('prev').onclick=()=>{actions.stop();if(line>0)line--;
    else if(canRewind()){const {from}=routeTrail.pop();({sessionId,index,line}=from);mechanics.restore(from.mechanicsState);}
    else if(index>0){index--;line=frames()[index].scene.lines.length-1;}render();};
  $('auto').onclick=()=>actions.action('auto');$('save').onclick=()=>actions.action('quicksave');$('load').onclick=()=>actions.action('load');$('sound').onclick=()=>actions.toggleSound();if($('fullscreen'))$('fullscreen').onclick=()=>actions.action('fullscreen');
  for(const [id,action] of [['quickload','quickload'],['slots-save','save'],['skip','skip'],['history','history'],['settings','settings'],['hide','hide'],['title-screen','title']])$(id).onclick=()=>actions.action(action);
  host.addEventListener('click',e=>{if(e.target.closest('button,.ui-runtime-overlay,nav,select,input,a,summary'))return;actions.stop();next();});
  document.addEventListener('keydown',e=>{if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||host.querySelector('.ui-runtime-overlay')||e.target.closest('input,textarea,select,button,[contenteditable=true]')||uiScreen==='title')return;if(e.code==='Space'||e.code==='ArrowRight'){e.preventDefault();actions.stop();next();}if(e.code==='ArrowLeft'){e.preventDefault();$('prev').click();}});
  window.addEventListener('pagehide',()=>{reveal?.dispose();controlsLayout.dispose?.();actions.dispose();audioLayers.stop();voicePlayer.stop();portraitStage.dispose();stageEffects?.dispose();});render();
}
