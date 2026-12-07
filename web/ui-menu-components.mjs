import {uiText} from './ui-text.mjs';
// Component identities are shared by the authoring canvas and the functional player.
export const SETTINGS_FIELDS={
 reading:[['textEffect','文字出现效果','select'],['textSpeed','文字速度','range'],['autoSeconds','自动阅读等待','range'],['skipMode','快进范围','select'],['continueAutoAfterChoice','选择分支后继续自动','checkbox'],['continueSkipAfterChoice','选择分支后继续快进','checkbox'],['keepVoiceOnAdvance','保留上一句语音','checkbox']],
 sound:[['sound','声音开关','button'],['masterVolume','总音量','range'],['bgmVolume','音乐音量','range'],['sfxVolume','音效音量','range'],['voiceVolume','配音音量','range'],['characterVoices','角色配音开关','list']],
 display:[['dialogueOpacity','对白框不透明度','range'],['quickTransitions','关闭转场动画','checkbox'],['fullscreen','切换全屏','button']]
};
export const MENU_COMPONENTS={
 save:Array.from({length:12},(_,i)=>({action:'slot-'+(i+1),label:'槽位 '+(i+1),type:'slot'})),
 settings:[...['reading','sound','display'].map((id,i)=>({action:'settings-tab-'+id,label:['阅读','声音','显示'][i],type:'tab'})),...Object.entries(SETTINGS_FIELDS).flatMap(([tab,fields])=>fields.map(([id,label,type])=>({action:'setting-'+id,label,type,tab}))),{action:'settings-reset',label:'恢复默认设置',type:'button'}],
 gallery:[...['portraits','cg','backgrounds','bgm'].map((id,i)=>({action:'gallery-tab-'+id,label:['立绘与差分','特殊 CG','背景','音乐'][i],type:'tab'})),{action:'gallery-items',label:'鉴赏列表区域',type:'list'},{action:'gallery-card',label:'鉴赏卡片样式',type:'template'},{action:'gallery-back',label:'返回栏目',type:'button'}],
 credits:[{action:'credits-body',label:'制作名单正文',type:'credits'}]
};
export const menuComponent=action=>Object.values(MENU_COMPONENTS).flat().find(c=>c.action===action);
export function assetTargetCompatible(element,target){return !['trackAsset','thumbAsset'].includes(target)||menuComponent(element.action)?.type==='range';}
export function replaceUIAssets(config,targets,asset,{target='asset'}={}){
 let count=0;for(const {screen,id}of targets){const e=config.screens?.[screen]?.elements.find(e=>e.id===id);if(!e||!assetTargetCompatible(e,target))continue;if(target==='asset'){e.asset=structuredClone(asset);if(!asset&&e.kind==='image')e.kind=e.action?'button':'text';}else{e.componentStyle||={};e.componentStyle[target]=structuredClone(asset);}count++;}return count;
}
export function arrangeUIElements(elements,command,{columns=3,gap=2}={}){
 if(!elements.length)return;
 const left=Math.min(...elements.map(e=>e.x)),top=Math.min(...elements.map(e=>e.y)),right=Math.max(...elements.map(e=>e.x+e.width)),bottom=Math.max(...elements.map(e=>e.y+e.height));
 if(command==='grid'){const rows=Math.ceil(elements.length/columns),w=(80-gap*(columns-1))/columns,h=(62-gap*(rows-1))/rows;if(w<=0||h<=0)throw Error(uiText('间距过大'));elements.forEach((e,i)=>Object.assign(e,{x:10+i%columns*(w+gap),y:25+Math.floor(i/columns)*(h+gap),width:w,height:h}));return;}
 if(command==='distribute-x'||command==='distribute-y'){if(elements.length<3)return;const horizontal=command==='distribute-x',key=horizontal?'x':'y',size=horizontal?'width':'height',sorted=[...elements].sort((a,b)=>a[key]-b[key]),start=horizontal?left:top,end=horizontal?right:bottom,spacing=(end-start-elements.reduce((n,e)=>n+e[size],0))/(elements.length-1);if(spacing<0)throw Error(uiText('选区空间不足以无重叠均分，请扩大分布范围或缩小组件'));let cursor=start;for(const e of sorted){e[key]=cursor;cursor+=e[size]+spacing;}return;}
 for(const e of elements){if(command==='left')e.x=left;if(command==='right')e.x=right-e.width;if(command==='top')e.y=top;if(command==='bottom')e.y=bottom-e.height;if(command==='center-x')e.x=(left+right-e.width)/2;if(command==='center-y')e.y=(top+bottom-e.height)/2;}
}
export function menuComponentElements(screen,{slots=6}={}){
 const make=(c,x,y,width,height)=>({id:'component-'+c.action,kind:'text',label:c.label,action:c.action,asset:null,visible:true,opacity:1,z:4,x,y,width,height});
 if(screen==='save')return MENU_COMPONENTS.save.slice(0,slots).map((c,i)=>make(c,10+i%2*42,24+Math.floor(i/2)*Math.min(19,64/Math.ceil(slots/2)),38,Math.min(16,56/Math.ceil(slots/2))));
 if(screen==='credits')return [make(MENU_COMPONENTS.credits[0],10,23,80,66)];
 if(screen==='gallery')return MENU_COMPONENTS.gallery.map((c,i)=>i<4?make(c,10+i*20,23,18,8):c.action==='gallery-items'?make(c,10,35,80,54):c.action==='gallery-back'?make(c,61,8,16,8):({...make(c,12,38,24,46),componentStyle:{columns:3,gap:12,imageHeight:220}}));
 if(screen==='settings')return MENU_COMPONENTS.settings.map(c=>c.type==='tab'?make(c,10+['reading','sound','display'].indexOf(c.action.slice(13))*27,23,25,8):c.action==='settings-reset'?make(c,64,83,26,7):make(c,12,35+SETTINGS_FIELDS[c.tab].findIndex(([id])=>c.action==='setting-'+id)*6.5,76,6));
 return [];
}
