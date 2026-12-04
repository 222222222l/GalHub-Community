"""Optional local export encoder. No model, network, matte or background fill."""
import io
import json
import sys
from PIL import Image, features

if sys.argv[1:] == ['--probe']:
    print(json.dumps({'webp': features.check('webp')}))
    sys.exit(0)

Image.MAX_IMAGE_PIXELS = 32000000
image = Image.open(io.BytesIO(sys.stdin.buffer.read()))
if image.width * image.height > 32000000:
    raise ValueError('Image exceeds 32 megapixels')
original = image.size
if getattr(image, 'n_frames', 1) > 1:
    raise ValueError('Animated image must retain its original encoding')
image = image.convert('RGBA')  # Keep alpha; never composite onto black or white.
max_edge, quality = int(sys.argv[1]), int(sys.argv[2])
if max_edge and max(image.size) > max_edge:
    image.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
result = io.BytesIO()
image.save(result, format='WEBP', quality=quality, method=4, exact=True)
metadata = {'width': image.width, 'height': image.height, 'originalWidth': original[0], 'originalHeight': original[1]}
sys.stdout.buffer.write(json.dumps(metadata).encode() + b'\n' + result.getvalue())
