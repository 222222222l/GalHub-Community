"""CPU bridge to the pinned official YuE2 instrumental skill. No model loading."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / 'vendor'))
from instrumentalize import convert_score
from instrumental import validate_request
from abc_tools import parse_abc

request = json.load(sys.stdin)
abc, transfer = convert_score(request['abc'], overlap='vocal', keep_chords=True)
style = request['style'].strip().rstrip('.,')
if not style.lower().startswith('instrumental'):
    style = 'Instrumental, ' + style
for condition in ('no vocals', 'no singing', 'no choir', 'no spoken words'):
    if condition not in style.lower():
        style += ', ' + condition
mode = 'full' if parse_abc(abc).voices['Vocal'].chords else 'melody'
prepared = dict(id='galgame-bgm', style=style + '.', lyrics='', abc=abc, cot=mode, seed=request['seed'])
validate_request(prepared)
json.dump(dict(abc=abc, style=prepared['style'], lyrics='', mode=mode, transfer=transfer), sys.stdout, ensure_ascii=False)
