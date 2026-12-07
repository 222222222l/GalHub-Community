import {uiText} from './ui-text.mjs';
// Authored layouts are percentage-based for the existing 1280 x 720 player.
// Original aesthetic archetypes spanning cute, luxury, neutral, uncanny and classic genres.
const PRESETS = [
  // ── 偏可爱 · Cute & Pop ──
  {
    id:'sugar-ribbon',name:'奶霜丝带',category:'cute',categoryLabel:'偏可爱',polarity:'light',
    use:'甜点屋、萌系日常、校园恋爱、治愈轻甜',layout:'right',
    display:'rounded',body:'rounded',displayWeight:700,buttonWeight:600,recommendedFontId:'noto-sans-sc',
    accent:'#ff6b93',text:'#4a2233',button:'#ffeaef',panel:'#fff6f8',speaker:'#b8325a',panelOpacity:.94,radius:18,
    dialogue:{lineHeight:1.68,letterSpacing:.3,weight:500,fontSize:23,speakerSize:20},
    promptStyle:'草莓奶霜白（#FFF6F8）与樱桃蛋白霜粉（#FFEAEF）哑光奶油纸材质，圆润饱满的胶囊圆角，内嵌细巧纯白虚线缝线与树莓粉（#FF6B93）双层糖霜描边，底部带轻巧柔和的立体糖块投影，边角点缀极克制的微小心形或奶油星芒压花，整体明快软萌、干净通透'
  },
  {
    id:'soda-pop',name:'汽水波普',category:'cute',categoryLabel:'偏可爱',polarity:'light',
    use:'社团轻喜剧、夏日波普、偶像企划、元气青春',layout:'left',
    display:'rounded',body:'sans-serif',displayWeight:800,buttonWeight:700,recommendedFontId:'noto-sans-sc',
    accent:'#29a9ff',text:'#183454',button:'#ffffff',panel:'#f4faff',speaker:'#0e6eb8',panelOpacity:.94,radius:12,
    dialogue:{lineHeight:1.65,letterSpacing:.2,weight:500,fontSize:23,speakerSize:20},
    promptStyle:'冰镇弹珠汽水白（#F4FAFF）与高纯度白贴纸卡片材质，利落 2px 晴空汽水蓝（#29A9FF）与深海群青（#183454）双色图形描边，右下带清爽硬边波普错位色块投影，局部点缀微小透明气泡与斜切胶带几何标，清爽利落、充满弹性活力'
  },
  // ── 偏高级 · Luxury & Editorial ──
  {
    id:'velvet-gilt',name:'丝绒鎏金',category:'luxury',categoryLabel:'偏高级',polarity:'dark',
    use:'古典歌剧、豪门群像、西洋奇幻、严肃正剧',layout:'center',
    display:'serif',body:'sans-serif',displayWeight:400,buttonWeight:500,recommendedFontId:'noto-serif-sc',
    accent:'#d4b483',text:'#f5efe6',button:'#1d1a24',panel:'#121116',speaker:'#e2c699',panelOpacity:.92,radius:2,
    dialogue:{lineHeight:1.78,letterSpacing:.6,weight:400,fontSize:23,speakerSize:20},
    promptStyle:'深黑曜石天鹅绒（#121116）与暗紫檀哑光漆面（#1D1A24）材质，极细 1px 香槟古金（#D4B483，面积严格低于 5%）双层内嵌线框与精密微倒角，四角仅作极克制的几何菱形金属镶嵌，表面呈柔和丝绸漫反射而无廉价塑料高光，庄重、克制、剧院藏品级奢雅感'
  },
  {
    id:'ivory-editorial',name:'象牙画报',category:'luxury',categoryLabel:'偏高级',polarity:'light',
    use:'艺术电影感、文学慢叙事、美术馆、欧风书信',layout:'right',
    display:'serif',body:'serif',displayWeight:500,buttonWeight:500,recommendedFontId:'noto-serif-sc',
    accent:'#9a744c',text:'#231f1d',button:'#f2ece1',panel:'#faf7f2',speaker:'#7a5330',panelOpacity:.95,radius:2,
    dialogue:{lineHeight:1.82,letterSpacing:.5,weight:400,fontSize:23,speakerSize:20},
    promptStyle:'温润棉麻象牙手工纸（#FAF7F2）与暖米画册卡纸（#F2ECE1）材质，古铜金棕（#9A744C）极细藏书票单线与上下双横线装帧标尺，保留细腻压纹纸张肌理与充足呼吸留白，炭墨棕黑视觉重心沉稳，呈现独立艺术画册与古典书信的高级质感'
  },
  // ── 偏中性 · Neutral & Architectural ──
  {
    id:'swiss-mist',name:'雾灰建筑',category:'neutral',categoryLabel:'偏中性',polarity:'light',
    use:'现代都市、职场群像、近未来日常、纪实叙事',layout:'left',
    display:'sans-serif',body:'sans-serif',displayWeight:600,buttonWeight:500,recommendedFontId:'noto-sans-sc',
    accent:'#4a7c9b',text:'#18222c',button:'#e6ecf0',panel:'#f2f5f7',speaker:'#285878',panelOpacity:.92,radius:4,
    dialogue:{lineHeight:1.7,letterSpacing:.2,weight:400,fontSize:22,speakerSize:19},
    promptStyle:'晨雾矿物冷白（#F2F5F7）与云石浅灰磨砂玻璃（#E6ECF0）材质，瑞士国际主义网格几何比例，1px 理石钢蓝（#4A7C9B）精密分割线配左侧 3px 秩序索引色条，零多余花纹装饰，色调冷静中立，完全退后以衬托场景原画光影'
  },
  {
    id:'graphite-slate',name:'石墨中立',category:'neutral',categoryLabel:'偏中性',polarity:'dark',
    use:'硬科幻、战术群像、现代悬疑、全天候通用暗色',layout:'left',
    display:'sans-serif',body:'sans-serif',displayWeight:600,buttonWeight:500,recommendedFontId:'noto-sans-sc',
    accent:'#8aa6c1',text:'#edf2f7',button:'#1e2530',panel:'#14181f',speaker:'#a9c2d9',panelOpacity:.9,radius:4,
    dialogue:{lineHeight:1.7,letterSpacing:.25,weight:400,fontSize:22,speakerSize:19},
    promptStyle:'深石墨暗岩（#14181F）与玄武灰阳极氧化铝（#1E2530）微磨砂表面，1px 冰川灰蓝（#8AA6C1）微高光结构边线，利落 4px 工程圆角，无多余花边与霓虹光污染，安静沉稳的现代中性工业设计质感'
  },
  // ── 偏诡异 · Uncanny & Eerie ──
  {
    id:'uncanny-abyss',name:'朱砂怪谈',category:'uncanny',categoryLabel:'偏诡异',polarity:'dark',
    use:'中日式民俗恐怖、规则怪谈、病娇暗黑、旧宅诅咒',layout:'center',
    display:'kai',body:'serif',displayWeight:600,buttonWeight:500,recommendedFontId:'noto-serif-sc',
    accent:'#ce3b4b',text:'#ede3d8',button:'#1e1317',panel:'#0f0b0d',speaker:'#f06875',panelOpacity:.93,radius:0,
    dialogue:{lineHeight:1.85,letterSpacing:1,weight:400,fontSize:22,speakerSize:20},
    promptStyle:'冥墨焦黑旧宣纸（#0F0B0D）与暗血乌木（#1E1317）基底，0px 锋利直切角，不对称错位双层辰砂血红（#CE3B4B）细线框与暗红压痕，边缘带极克制的朱砂封条折角与枯墨飞白裂纹，中央阅读区深邃空旷，营造安静却令人脊背发凉的民俗异质感'
  },
  {
    id:'clinical-glitch',name:'阈限档案',category:'uncanny',categoryLabel:'偏诡异',polarity:'light',
    use:'心理恐怖、元叙事异常、梦核阈限空间、临床档案',layout:'left',
    display:'monospace',body:'monospace',displayWeight:700,buttonWeight:600,recommendedFontId:'noto-sans-sc',
    accent:'#d62849',text:'#111b18',button:'#e2eae6',panel:'#eff3f1',speaker:'#b01835',panelOpacity:.94,radius:0,
    dialogue:{lineHeight:1.68,letterSpacing:.5,weight:400,fontSize:22,speakerSize:19},
    promptStyle:'过曝荧光灯下的惨白医疗档案纸（#EFF3F1）与冷青灰标本标签（#E2EAE6）材质，0px 机械裁切直角，深冷墨黑极细网格刻度线配突兀的警报绯红（#D62849）不对称切口色标与微小错位重影边线，表面异常洁净却透出令人不安的临床审视感'
  },
  // ── 题材经典 · Genre Classics（保留既有 5 套 ID 并精修色彩与层次）──
  {
    id:'summer-air',name:'海风诗意',category:'classic',categoryLabel:'题材经典',polarity:'dark',
    use:'海岛夏日、青春重逢、校园抒情、透明感治愈',layout:'right',
    display:'serif',body:'sans-serif',displayWeight:600,buttonWeight:500,recommendedFontId:'noto-serif-sc',
    accent:'#82d4f2',text:'#fffaf0',button:'#163b54',panel:'#0e293d',speaker:'#9ce0f8',panelOpacity:.88,radius:8,
    dialogue:{lineHeight:1.72,letterSpacing:.35,weight:400,fontSize:23,speakerSize:20},
    promptStyle:'通透深海琉璃蓝（#0E293D）与潮汐青蓝（#163B54）半透水彩层叠材质，边缘带晴空浅青（#82D4F2）细亮折射水线与柔和海平线留白，轻盈干净、不厚重'
  },
  {
    id:'soft-romance',name:'暮色蔷薇',category:'classic',categoryLabel:'题材经典',polarity:'dark',
    use:'黄昏约会、微醺恋爱、细腻情感独白',layout:'right',
    display:'serif',body:'sans-serif',displayWeight:600,buttonWeight:500,recommendedFontId:'noto-serif-sc',
    accent:'#f2a7be',text:'#fff8f6',button:'#3f2737',panel:'#2a1a24',speaker:'#f7bfd0',panelOpacity:.9,radius:14,
    dialogue:{lineHeight:1.74,letterSpacing:.35,weight:400,fontSize:23,speakerSize:20},
    promptStyle:'微醺茶玫丝绒紫（#2A1A24）与暮色梅紫（#3F2737）缎面材质，对角花瓣式不对称柔圆角，山茶雾粉（#F2A7BE）细丝带镶边与温润珠光内缘，浪漫克制而不甜腻'
  },
  {
    id:'analog-mystery',name:'模拟悬疑',category:'classic',categoryLabel:'题材经典',polarity:'dark',
    use:'刑侦推理、复古科幻、时间循环、都市迷案',layout:'left',
    display:'sans-serif',body:'sans-serif',displayWeight:600,buttonWeight:500,recommendedFontId:'noto-sans-sc',
    accent:'#dfb676',text:'#f5eedc',button:'#1b2c34',panel:'#121e24',speaker:'#ebd09c',panelOpacity:.92,radius:3,
    dialogue:{lineHeight:1.7,letterSpacing:.4,weight:400,fontSize:22,speakerSize:20},
    promptStyle:'深青石板胶片暗盒（#121E24）与暗铜墨青（#1B2C34）金属标牌材质，精密黄铜金（#DFB676）左侧刻度条与微弱示波细线，克制的模拟仪器与博物档案质感'
  },
  {
    id:'ink-noir',name:'纸墨叙事',category:'classic',categoryLabel:'题材经典',polarity:'dark',
    use:'古典寓言、哥特悬疑、历史群像、严肃文学',layout:'center',
    display:'serif',body:'serif',displayWeight:600,buttonWeight:500,recommendedFontId:'noto-serif-sc',
    accent:'#c99a7b',text:'#f5ede2',button:'#26201e',panel:'#171413',speaker:'#deb598',panelOpacity:.93,radius:0,
    dialogue:{lineHeight:1.8,letterSpacing:.55,weight:400,fontSize:23,speakerSize:20},
    promptStyle:'松烟墨古籍封皮（#171413）与乌木版画（#26201E）肌理，枯玫瑰铜（#C99A7B）双线装帧细框与古典书页切角，沉静厚重的纸墨文学感'
  },
  {
    id:'retro-terminal',name:'霓虹终端',category:'classic',categoryLabel:'题材经典',polarity:'dark',
    use:'赛博朋克、像素都市、黑客潜行、电子酒馆',layout:'left',
    display:'monospace',body:'monospace',displayWeight:700,buttonWeight:600,recommendedFontId:'noto-sans-sc',
    accent:'#6ce5d6',text:'#eefaeb',button:'#1c293b',panel:'#121a28',speaker:'#86f0e2',panelOpacity:.92,radius:2,
    dialogue:{lineHeight:1.66,letterSpacing:.35,weight:400,fontSize:22,speakerSize:19},
    promptStyle:'深空夜蓝 CRT 终端底板（#121A28）与暗钢蓝模块按钮（#1C293B），清脆薄荷青磷光（#6CE5D6）1px 几何倒角边框与左侧状态灯条，干净利落的数字终端语汇'
  }
];

export const GALGAME_UI_PRESETS = Object.freeze(PRESETS.map(p => Object.freeze({
  id: p.id, name: p.name, category: p.category, categoryLabel: p.categoryLabel,
  polarity: p.polarity, use: p.use, layout: p.layout,
  recommendedFontId: p.recommendedFontId,
  fontPair: Object.freeze({ display: p.display, body: p.body, displayWeight: p.displayWeight, buttonWeight: p.buttonWeight }),
  palette: Object.freeze({ panel: p.panel, button: p.button, text: p.text, accent: p.accent, speaker: p.speaker }),
  promptStyle: p.promptStyle
})));

const TITLE_ACTIONS = [['new','开始游戏'],['continue','继续游戏'],['load','读取存档'],['settings','设置'],['gallery','鉴赏'],['credits','制作名单']];
const HUD_ACTIONS = [['quicksave','快存'],['quickload','快读'],['save','存档'],['load','读档'],['auto','自动'],['skip','快进'],['history','回想'],['settings','设置'],['hide','隐藏'],['title','标题'],['fullscreen','全屏']];
const validTitle = title => typeof title==='string'&&title.trim()?title.trim().slice(0,120):'未命名作品';
const element = (id,kind,label,action,x,y,width,height,z,typography)=>({
  id,kind,label,action,asset:null,visible:true,x,y,width,height,z,opacity:1,
  ...(typography?{typography}:{})
});

export function makeGalgameUIDesignPreset(presetId,title){
  const preset=PRESETS.find(p=>p.id===presetId);
  if(!preset)throw Error(uiText('未知 Galgame UI 设计预设: ')+presetId);
  const name=validTitle(title);
  const long=Array.from(name).length;
  const isCenter=preset.layout==='center';
  const isRight=preset.layout==='right';
  const headingX=isCenter?20:isRight?7:46;
  const headingWidth=isCenter?60:isRight?60:48;
  const headingAlign=isCenter?'center':isRight?'left':'right';
  const menuX=isCenter?36:isRight?71:6;
  const menuWidth=isCenter?28:isRight?24:26;
  const menuY=isCenter?44:34;
  const menuStep=isCenter?8.5:9;
  const menuHeight=6.6;
  const titleElements=[
    element('design-title','text',name,null,headingX,isCenter?13:18,headingWidth,16,3,{
      fontSize:long>16?36:long>10?44:long>6?58:72,
      fontWeight:preset.displayWeight,align:headingAlign,
      fontFamily:preset.display
    }),
    ...TITLE_ACTIONS.map(([action,label],i)=>element('design-title-'+action,'button',label,action,
      menuX,menuY+i*menuStep,menuWidth,menuHeight,4,{
        fontSize:20,fontWeight:action==='new'?Math.min(800,preset.buttonWeight+100):preset.buttonWeight,
        align:isCenter?'center':'left',
        fontFamily:preset.body
      }))
  ];
  const ingameElements=[
    element('design-dialogue','text','对白区域','dialogue',4,68,92,23,2,{fontFamily:preset.body}),
    ...HUD_ACTIONS.map(([action,label],i)=>element('design-hud-'+action,'button',label,action,
      Math.round((4.1+i*8.34)*100)/100,93.4,7.65,6,5,{
        fontSize:15,fontWeight:preset.buttonWeight,align:'center',
        fontFamily:preset.body
      }))
  ];
  return {
    designPresetId:preset.id,
    title:{text:name,align:headingAlign},
    theme:{accent:preset.accent,text:preset.text,button:preset.button,panel:preset.panel,
      panelOpacity:preset.panelOpacity,radius:preset.radius,fontId:'system',fontSize:20},
    screens:{title:{elements:titleElements},ingame:{elements:ingameElements}}
  };
}

export function makeGalgameUIDialogueStyle(presetId,{embedFont=false}={}){
  const preset=PRESETS.find(p=>p.id===presetId);
  if(!preset)throw Error(uiText('未知 Galgame UI 设计预设: ')+presetId);
  const d=preset.dialogue;
  return {
    dialogueOpacity:preset.panelOpacity,
    backgroundColor:preset.panel,
    panel:{x:4,y:68,width:92,height:23},
    uiScale:1,
    typography:{
      fontId:embedFont?preset.recommendedFontId:'system',
      fontFamily:preset.body,
      fontSize:d.fontSize,speakerSize:d.speakerSize,weight:d.weight,
      lineHeight:d.lineHeight,letterSpacing:d.letterSpacing,
      color:preset.text,speakerColor:preset.speaker,
      align:'left',italic:false,strokeWidth:0,
      strokeColor:preset.polarity==='light'?'#ffffff':'#000000'
    }
  };
}

function contrast(hexA,hexB){
  if(!/^#[0-9a-f]{6}$/i.test(hexA||'')||!/^#[0-9a-f]{6}$/i.test(hexB||''))return null;
  const lum=hex=>{
    const rgb=[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
    return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  };
  const [a,b]=[lum(hexA),lum(hexB)].sort((x,y)=>y-x);
  return (a+.05)/(b+.05);
}
function overlapArea(a,b){
  return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*
    Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
}

// A geometry and legibility preflight, not an automated assessment of artistic taste.
export function auditGalgameUIDesign(config,dialogueStyle){
  const issues=[];
  const report=(code,screen,message,severity='warning')=>issues.push({code,screen,severity,message});
  const title=config?.screens?.title?.elements?.filter(e=>e.visible)||[];
  const ingame=config?.screens?.ingame?.elements?.filter(e=>e.visible)||[];
  if(!title.some(e=>e.kind==='text'&&e.label?.trim()||e.kind==='image'&&e.asset&&e.label?.trim()))report('title-heading','title',uiText('缺少可读的作品标题或有文字描述的标题图片'));
  for(const action of ['new','load','settings'])if(!title.some(e=>e.action===action))report('title-action-'+action,'title',uiText('开始界面缺少 ')+action+uiText(' 操作'));
  // Match the player: a saved dialogue panel overrides the authored rectangle.
  const dialogue=ingame.filter(e=>e.action==='dialogue').map(e=>({...e,...dialogueStyle?.panel}));
  if(dialogue.length!==1)report('dialogue-count','ingame',uiText('应有一个自定义对白区；否则确认是否使用默认对白框'));
  for(const d of dialogue){
    if(d.width<65||d.height<17)report('dialogue-readable-area','ingame',uiText('对白区域偏窄或偏矮，长台词可能溢出'));
    if(d.y<55)report('dialogue-art-obstruction','ingame',uiText('对白区过高，容易遮住人物脸部与演出主体'));
  }
  for(const [screen,items] of [['title',title],['ingame',ingame]]){
    const buttons=items.filter(e=>e.kind==='button'&&e.action);
    for(let i=0;i<buttons.length;i++){
      const a=buttons[i];
      if(a.height<5.6||a.width<4.7)report('touch-target',screen,a.label+uiText(' 的命中区域偏小'));
      for(let j=i+1;j<buttons.length;j++){
        const b=buttons[j];
        if(overlapArea(a,b)>Math.min(a.width*a.height,b.width*b.height)*.18)
          report('button-collision',screen,a.label+uiText(' 与 ')+b.label+uiText(' 互相遮挡'),'error');
      }
    }
    if(screen==='ingame'){
      for(const b of buttons)for(const d of dialogue){
        if(overlapArea(b,d)>b.width*b.height*.18)
          report('dialogue-collision',screen,b.label+uiText(' 遮挡对白区'),'error');
      }
    }
  }
  for(const [screen,items] of [['title',title],['ingame',ingame]])for(const b of items.filter(e=>e.kind==='button')){
    if(b.asset||config?.theme?.buttonSkin)continue; // Image contrast requires visual review.
    const ratio=contrast(b.typography?.color||config?.theme?.text,config?.theme?.button);
    if(ratio!==null&&ratio<4.5)report('button-contrast',screen,b.label+uiText(' 文字与底色对比不足 4.5:1'),'error');
  }
  const dialogueBg=dialogueStyle?.backgroundColor||config?.theme?.panel;
  const dialogueContrast=contrast(dialogueStyle?.typography?.color,dialogueBg);
  if(dialogueContrast!==null&&dialogueContrast<4.5)report('dialogue-contrast','ingame',uiText('对白文字与有效底板对比不足 4.5:1'),'error');
  const panelContrast=!dialogueStyle?.typography?.color?contrast(config?.theme?.text,config?.theme?.panel):null;
  if(panelContrast!==null&&panelContrast<4.5)report('panel-contrast','ingame',uiText('主题文字与面板底色对比不足 4.5:1'),'error');
  return {kind:'layout-and-contrast-only',pass:!issues.some(i=>i.severity==='error'),issues};
}
