"""Install an Argos text-translation model from the operator's model index."""
import json
import os
import re
import shutil
import tempfile
import urllib.request
import zipfile
from pathlib import Path


def install(home, source, target):
    pair = source + '_' + target
    destination = home / 'models' / pair
    if destination.is_dir():
        return destination
    if not re.fullmatch(r'[a-z]{2,3}_[a-z]{2,3}', pair):
        raise ValueError('Invalid language pair')
    index = json.loads((home / 'models.json').read_text(encoding='utf-8'))
    urls = [u for row in index if row['from_code'] == source and row['to_code'] == target
            for u in row['links'] if re.fullmatch(r'https://argos-net\.com/v1/translate-' + pair + r'-[\d_]+\.argosmodel', u)]
    if not urls:
        raise ValueError('No installed model or index entry for ' + pair)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as stage:
        archive = Path(stage) / 'model.zip'
        with urllib.request.urlopen(urls[0], timeout=45) as response, archive.open('wb') as out:
            shutil.copyfileobj(response, out)
        directory = Path(stage) / 'ready'
        with zipfile.ZipFile(archive) as model:
            for item in model.infolist():
                parts = item.filename.split('/')[1:]
                if not (parts == ['sentencepiece.model'] or len(parts) == 2 and parts[0] == 'model' and re.fullmatch(r'[\w-]+\.(bin|json|txt)',parts[1])):
                    continue
                file = directory.joinpath(*parts)
                file.parent.mkdir(parents=True, exist_ok=True)
                with model.open(item) as src, file.open('wb') as out:
                    shutil.copyfileobj(src, out)
        if not all((directory / name).is_file() for name in ['sentencepiece.model','model/model.bin']):
            raise ValueError('Unsupported model format for ' + pair)
        try:
            os.rename(directory,destination)
        except OSError:
            if not destination.is_dir():
                raise
    return destination
