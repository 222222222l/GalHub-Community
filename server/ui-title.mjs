import { encodeRgbaPng } from './png-alpha.mjs';
import { text } from './util.mjs';

// An original neutral canvas supplies the aspect ratio; it is never model output.
export function titleArtGuide() {
  const width=1536,height=512,pixels=Buffer.alloc(width*height*4);
  for(let i=0;i<pixels.length;i+=4)pixels.set([240,240,240,255],i);
  return encodeRgbaPng({width,height,pixels});
}
export function titleArtPrompt(title,style='',{transparent=true}={}) {
  const literal=text(title,'艺术字标题',120),direction=text(style,'艺术字风格',2000,true);
  return '独立视觉小说艺术字标题 Logo（Standalone visual-novel title wordmark）。在画面中央偏水平方向完整渲染以下唯一标题文字，严格逐字保留每一个字符、语种、笔画、标点与顺序：'+JSON.stringify(literal)+'。禁止增删字符、禁止翻译、禁止简繁转换、禁止添加任何副标题或额外字母。\n字形与材质方向：'+direction+'\n若输入参考图为默认纯浅灰空白导图则仅取画幅比例；若为风格参考图则仅提取笔触与配色质感。字形需具备清晰的主次笔画节奏与干净高对比外轮廓（双层描边或微衬影），确保叠加在复杂封面插画上依然醒目易读；四周保留充足安全留白，任何笔画与装饰均不触碰画布边缘。'+(transparent?'输出原生 RGBA PNG，标题笔画与紧贴的微装饰以外全部为真实完全透明像素（alpha=0），无纯色底板。':'使用均匀纯白背景，背景没有渐变、彩色块或投影，便于后续抠图裁切。')+'表面纯净无棋盘格纹理、无人物、无风景、无界面框或水印。';
}
