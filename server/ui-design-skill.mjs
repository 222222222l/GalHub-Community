import {readFileSync} from 'node:fs';

// The in-app assistant deliberately has no shell or resource loader. We inject
// the reviewed, repository-bundled skill only for relevant user turns.
const skillFile=new URL('../skills/galgame-ui-design/SKILL.md',import.meta.url);
const playbookFile=new URL('../skills/galgame-ui-design/references/layout-playbook.md',import.meta.url);
const materialsFile=new URL('../skills/galgame-ui-design/references/comfyui-prompts-and-palettes.md',import.meta.url);
let cachedSkill='';

export function isGalgameUIDesignRequest(message){
  if(typeof message!=='string')return false;
  return /(?:\bui\b|界面|排版|布局|版式|菜单|按钮|对白框|对话框|标题页|开始画面|封面|视觉设计|美术风格|配色|色票|主题色|界面皮肤|按钮皮肤|字形|字体|字号|阅读样式|visual[\s-]*novel[\s-]*(?:ui|design)|完整(?:可玩|交付)?(?:的)?(?:作品|短篇)|(?:全套|整套).{0,8}(?:ui|界面|美术)|(?:完整|制作|生成|开发|做一[个款部]).{0,12}(?:游戏|galgame|视觉小说)|(?:游戏|galgame|视觉小说).{0,12}(?:完整|制作|生成|开发))/i.test(message);
}

function skillBody(file){
  return readFileSync(file,'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'').trim();
}

export function galgameUIDesignInstructions(message){
  if(!isGalgameUIDesignRequest(message))return '';
  if(!cachedSkill)cachedSkill='\n\n[内置 Galgame UI 设计技能；仅适用于本轮有关 UI 的工作]\n'+
    skillBody(skillFile)+'\n\n[布局、配色与验收细则]\n'+skillBody(playbookFile)+'\n\n[素材提示词与色票]\n'+skillBody(materialsFile)+
    '\n[结束 Galgame UI 设计技能]\n';
  return cachedSkill;
}
