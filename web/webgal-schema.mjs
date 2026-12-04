// Original adapter metadata, pinned to OpenWebGAL 15173bc (4.6.6).
// This describes editing contracts; registration is not evidence of runtime execution.
const rows = [
  ['say','对白','speaker vocal volume fontSize fontColor concat notend unlockname'],
  ['intro','全屏文字','hold fontSize fontColor backgroundColor animation'],
  ['miniAvatar','小头像',''], ['filmMode','电影模式',''], ['setTextbox','文本框',''],
  ['getUserInput','玩家输入','title buttonText default'],
  ['changeBg','背景','transform duration ease animation enter exit'],
  ['changeFigure','立绘','id left right center zIndex transform animation enter exit motion expression'],
  ['changeFigureDiff','立绘差分','id left right center'], ['bgm','背景音乐','volume enter unlockname series'],
  ['playVideo','视频','skip'], ['playEffect','音效','id volume loop'],
  ['pixiPerform','粒子 / 扩展','id'], ['pixiInit','清除粒子',''],
  ['setComplexAnimation','组合动画','target duration'], ['setFilter','滤镜','target duration'],
  ['setAnimation','持续动画','target'], ['setTempAnimation','临时动画','target relative inherit'],
  ['setTransform','变换','target duration ease'], ['setTransition','转场','target enter exit'],
  ['applyStyle','样式',''], ['changeScene','切换场景',''], ['choose','选项',''], ['end','结束',''],
  ['label','标签',''], ['jumpLabel','跳转标签',''], ['chooseLabel','旧标签选择',''],
  ['setVar','变量赋值','global'], ['if','旧条件指令',''], ['callScene','调用场景',''],
  ['showVars','变量调试',''], ['wait','等待',''], ['return','返回',''],
  ['unlockCg','解锁 CG','name series'], ['unlockBgm','解锁音乐','name series'], ['callSteam','Steam','']
];
export const WEBGAL_VERSION = '4.6.6';
export const WEBGAL_COMMANDS = rows.map(([name,label,params])=>({name,label,params:[...new Set(['next','when',...params.split(' ').filter(Boolean),...(['setTransform','setAnimation','setTempAnimation'].includes(name)?['keep','parallel','transformFrom','writeDefault','writeFullEffect']:[])])],runtime: ['if','chooseLabel'].includes(name)?'unregistered':name==='setFilter'?'no-op':name==='callSteam'?'host-required':'registered'}));
export const WEBGAL_COMMAND_MAP = Object.fromEntries(WEBGAL_COMMANDS.map(c=>[c.name,c]));
export const WEBGAL_SAMPLE = '; WebGAL 场景，分号之后为注释\nsetVar:trust=0;\n旁白:车站的灯亮了。;\nchoose:等待:wait.txt|离开:leave.txt;\n';
export const WEBGAL_SAMPLE_FILES = [
  {path:'game/scene/start.txt',text:WEBGAL_SAMPLE},
  {path:'game/scene/wait.txt',text:'setVar:trust=trust+1;\nlabel:arrival;\n旁白:你决定等下一班车。;\nend;\n'},
  {path:'game/scene/leave.txt',text:'旁白:你向海边走去。;\nend;\n'}
];
