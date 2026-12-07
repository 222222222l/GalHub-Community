"""Translate listing metadata on the reviewer's machine using installed Argos models."""
import json
import os
import re
import sys
from pathlib import Path
from community_models import install

home = Path(os.environ['GALHUB_TRANSLATION_HOME'])
sys.path.insert(0, str(home / 'python'))
import ctranslate2
import langid
import sentencepiece


def translate(texts, source, target):
    if source == target:
        return texts
    folder = home / 'models' / (source + '_' + target)
    if not folder.is_dir():
        folder = install(home, source, target)
    if not (folder / 'model' / 'model.bin').is_file():
        raise ValueError('Missing translation model: ' + source + ' → ' + target)
    tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(folder / 'sentencepiece.model'))
    engine = ctranslate2.Translator(str(folder / 'model'), device='cpu', compute_type='int8', intra_threads=4)
    result = []
    for text in texts:
        sentences = re.split(r'(?<=[.!?。！？])\s*|\n+', text)
        segments = [line[start:start + 180] for line in sentences for start in range(0, len(line), 180)]
        pieces = tokenizer.encode(segments, out_type=str)
        translated = engine.translate_batch(pieces, beam_size=3, max_decoding_length=512) if pieces else []
        output = [tokenizer.decode(row.hypotheses[0]).replace('▁', ' ').strip() for row in translated]
        result.append((' ' if target == 'en' else '').join(output))
    return result


def main():
    item = json.load(sys.stdin)
    texts = [item['title'], item.get('description', ''), *item.get('tags', [])]
    source = langid.classify('\n'.join(texts))[0]
    english = translate(texts, source, 'en')
    output = {}
    for code, language in [('en', 'en'), ('zh-CN', 'zh'), ('ja', 'ja')]:
        values = texts if source == language else translate(english, 'en', language)
        output[code] = {'title': values[0], 'description': values[1], 'tags': values[2:]}
    print(json.dumps(output, ensure_ascii=False))


if __name__ == '__main__':
    main()
