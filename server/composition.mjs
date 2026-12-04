import { assert, clone, text } from './util.mjs';
import { validateTypography } from './fonts.mjs';
import {validateExpressionPatch,portraitFraming} from './character-media.mjs';

// Resolve only server-owned catalog entries. Never trust client URLs or MIME.
export function validateComposition(input, project, catalog) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '舞台编排无效');
  const find = (value, kind) => {
    if (value === null) return null;
    const filename = typeof value === 'string' ? value : value?.filename;
    assert(!project.removedAssets?.some(a=>a.filename===filename),'素材已从项目移除，请先在素材管理中恢复');
    const item = catalog.find(a => (a.kind === kind || kind === 'background' && a.kind === 'cg') && a.asset.filename === filename);
    assert(item, '素材不在资源库中或类别不匹配：' + kind);
    return clone(item.asset);
  };
  const number = (v, min, max, name) => { assert(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max, name + '超出范围'); return v; };
  assert(Array.isArray(input.actors) && input.actors.length <= 6, '舞台最多放置 6 个角色');
  const ids = new Set();
  return {
    background: find(input.background, 'background'), bgm: find(input.bgm, 'bgm'), sfx: find(input.sfx, 'sfx'),
    bgmVolume: number(input.bgmVolume, 0, 1, '音乐音量'), sfxVolume: number(input.sfxVolume, 0, 1, '音效音量'),
    dialogueOpacity: number(input.dialogueOpacity ?? 0.94, 0, 1, '对白框不透明度'),
    ...(input.typography === undefined ? {} : { typography: validateTypography(input.typography) }),
    actors: input.actors.map(a => {
      assert(/^[a-zA-Z0-9_-]{1,80}$/.test(a.id) && !ids.has(a.id), '舞台角色 ID 重复或无效'); ids.add(a.id);
      assert(!a.characterId || project.characters.some(c => c.id === a.characterId), '角色不属于当前作品');
      assert(typeof a.flip === 'boolean', '镜像参数无效');
      const asset = find(a.asset, 'portrait'); assert(asset, '角色立绘不能为空');
      const variants=project.characters.find(c=>c.id===a.characterId)?.portraitVariants||[],v=variants.find(v=>v.id===a.variantId)||variants.find(v=>v.asset.filename===asset.filename);
      const patch=a.expressionPatch||(v?.patch?{...v.patch,asset:v.asset}:null);
      const expressionPatch=patch?{...validateExpressionPatch(patch),base:find(patch.base,'portrait'),asset:find(patch.asset,'portrait')}:null;
      return { id: a.id, characterId: a.characterId || null, label: text(a.label, '立绘名称', 120), variantId: text(a.variantId || '', '差分 ID', 80, true), ...portraitFraming(a.portraitFraming), asset:expressionPatch?.base||asset,...(expressionPatch?{expressionPatch}:{}), flip: a.flip, x: number(a.x, 0, 100, '横向位置'), y: number(a.y, -30, 80, '纵向位置'), scale: number(a.scale, 0.25, 2, '立绘大小'), rotation: number(a.rotation ?? 0, -180, 180, '旋转角度'), opacity: number(a.opacity, 0, 1, '立绘透明度'), z: number(a.z, 0, 20, '图层') };
    })
  };
}
