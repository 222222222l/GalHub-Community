export function activate({assert, png}) {
  return {
    run({base64}) {
      assert(typeof base64 === 'string' && base64.length <= 24 * 1024 * 1024 && /^[A-Za-z0-9+/]+={0,2}$/.test(base64), '精修 PNG 编码或大小无效');
      const bytes = png.encodeRgbaPng(png.decodeRgbaPng(Buffer.from(base64, 'base64'), {allowRgb: true}));
      return {bytes, alpha: png.inspectPngAlpha(bytes)};
    }
  };
}
