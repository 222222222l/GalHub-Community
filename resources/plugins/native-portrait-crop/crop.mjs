// The host supplies image codecs. A plugin receives source bytes, never a project path.
export async function run(bytes, rect, {signal, removeBackground = false}, host) {
  const size = host.portraitSourceSize(bytes);
  host.validatePortraitCrop(rect, size);
  host.assert(size.width * size.height <= 16777216, '原图超过 1600 万像素，请先整理源图');
  signal?.throwIfAborted();
  const png = bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    ? bytes : await host.decodeJpeg(bytes, signal);
  const image = host.decodeRgbaPng(png, {allowRgb: true});
  if (removeBackground) {
    host.assert(image.pixels.some((value, i) => i % 4 === 3 && value < 255),
      '裁切不执行二次抠图；请先独立抠图，再选择透明原图裁切');
  }
  const output = host.encodeRgbaPng(host.cropRgba(image, rect));
  signal?.throwIfAborted();
  return {bytes: output, alpha: host.inspectPngAlpha(output), sourceSize: size, processor: 'native-rgba-crop-v1'};
}
