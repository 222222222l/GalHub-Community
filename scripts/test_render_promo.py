import unittest
import importlib.util
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
spec = importlib.util.spec_from_file_location('promo_renderer', Path(__file__).with_name('render-promo.py'))
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)
static_frame = renderer.static_frame


class CameraTests(unittest.TestCase):
    def test_slow_pan_has_fractional_motion_without_pixel_jumps_or_reverse_steps(self):
        canvas = Image.new('RGBA', (320, 180), 'black')
        ImageDraw.Draw(canvas).rectangle((160, 0, 163, 179), fill='white')
        overlay = Image.new('RGBA', canvas.size)
        positions = []
        for frame in range(120):
            row = np.asarray(static_frame(canvas, overlay, 'pan-right', frame, 120))[90, :, 0].astype(float)
            positions.append(float(np.dot(row, np.arange(320))/row.sum()))
        velocity = np.diff(positions)
        self.assertTrue(np.all(velocity <= .01))
        self.assertLess(np.max(np.abs(np.diff(velocity))), .08)
        self.assertGreater(positions[0]-positions[-1], 13)

    def test_text_overlay_stays_fixed_during_camera_motion(self):
        canvas = Image.new('RGBA', (320, 180), 'navy')
        ImageDraw.Draw(canvas).ellipse((80, 40, 160, 120), fill='white')
        overlay = Image.new('RGBA', canvas.size)
        ImageDraw.Draw(overlay).rectangle((5, 5, 65, 25), fill='gold')
        for motion in ['push-in', 'pan-left', 'pan-right', 'hold']:
            first = static_frame(canvas, overlay, motion, 0, 120)
            last = static_frame(canvas, overlay, motion, 119, 120)
            self.assertEqual(first.crop((5, 5, 65, 25)).tobytes(), last.crop((5, 5, 65, 25)).tobytes())
        self.assertEqual(static_frame(canvas, overlay, 'hold', 0, 120).tobytes(), static_frame(canvas, overlay, 'hold', 119, 120).tobytes())


if __name__ == '__main__':
    unittest.main()
