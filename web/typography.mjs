export const DEFAULT_TYPOGRAPHY = { fontId: 'system', fontSize: 22, speakerSize: 20, weight: 400, lineHeight: 1.8, letterSpacing: 0, color: '#405048', speakerColor: '#5a8965', align: 'left', italic: false, strokeWidth: 0, strokeColor: '#ffffff' };

// Pure and self-contained so standalone exports use exactly the same renderer.
export function typographyStyle(value = {}, speaker = false, scale = 1) {
  const t = { fontId: 'system', fontSize: 22, speakerSize: 20, weight: 400, lineHeight: 1.8, letterSpacing: 0, color: '#405048', speakerColor: '#5a8965', align: 'left', italic: false, strokeWidth: 0, strokeColor: '#ffffff', ...value };
  const stacks={
    'sans-serif':'"Microsoft YaHei",system-ui,sans-serif',
    serif:'"Noto Serif SC","Source Han Serif SC","Songti SC","STZhongsong","SimSun",Georgia,serif',
    rounded:'"Hiragino Maru Gothic ProN","YouYuan","Microsoft YaHei UI",sans-serif',
    monospace:'ui-monospace,"Cascadia Mono",Consolas,"Microsoft YaHei",monospace',
    kai:'"Kaiti SC","STKaiti","KaiTi","Yu Kyokasho",serif'
  },fallback=stacks[t.fontFamily]||stacks['sans-serif'];
  const font = /^[a-z0-9_-]{1,80}$/.test(t.fontId) && t.fontId !== 'system' ? '"gal-' + t.fontId + '",'+fallback : fallback;
  // Scale against the 1280px canvas with a readable floor on narrow previews and phones.
  return 'font-family:' + font + ';font-size:max('+(11*scale)+'px,' + ((speaker ? t.speakerSize : t.fontSize) * scale / 12.8) + 'cqw);font-weight:' + (speaker ? Math.max(600, t.weight) : t.weight) + ';line-height:' + t.lineHeight + ';letter-spacing:' + (t.letterSpacing / 12.8) + 'cqw;color:' + (speaker ? t.speakerColor : t.color) + ';text-align:' + t.align + ';font-style:' + (t.italic ? 'italic' : 'normal') + ';-webkit-text-stroke:' + (t.strokeWidth / 12.8) + 'cqw ' + t.strokeColor + ';paint-order:stroke fill';
}
