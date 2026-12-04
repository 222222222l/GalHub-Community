import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts/fixed-media"))
from bgm_style import instrumental_style


class InstrumentalStyleTest(unittest.TestCase):
    def test_scene_style_survives_with_instrumental_constraints(self):
        style=instrumental_style("gentle piano, coastal mystery, warm melancholic ambient, 76 BPM")
        self.assertIn("gentle piano, coastal mystery, warm melancholic ambient, 76 BPM",style)
        self.assertTrue(style.startswith("Instrumental"))
        for condition in ("melody played entirely by instruments","no vocals","no choir","no singing","no lyrics","no humming","no spoken words"):
            self.assertIn(condition,style)

    def test_vocal_direction_and_lyric_blocks_do_not_reach_planning(self):
        for prompt,forbidden in [
            ('piano with female vocals, slow tempo [Chorus]\nStay with me',('female vocals','Stay with me')),
            ('忧郁，钢琴与女声合唱，歌词：留下我',('女声','留下我')),
            ('instrumental jazz, a singer sings “call my name”',('singer','call my name')),
        ]:
            with self.subTest(prompt=prompt):
                rendered=instrumental_style(prompt)
                for token in forbidden:
                    self.assertNotIn(token,rendered)
        self.assertIn('gentle piano and strings',instrumental_style('female choir'))


if __name__=='__main__':
    unittest.main()
