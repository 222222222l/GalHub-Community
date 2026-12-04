"""The offline inspector and generation workers consume the same fixed recipes."""
import json
from pathlib import Path

import model_store as store

ASSETS = json.loads(Path(__file__).with_name("audio-assets.json").read_text("utf8"))
IRODORI = store.ROOT / "comfyui_nodes/ComfyUI-IrodoriTTS"
SCORE_CONVERTER = store.ROOT / "scripts/yue2-instrumental/convert.py"


def voice_entries():
    for item in json.loads((IRODORI / "models.lock.json").read_text("utf8"))["files"]:
        dest = item["destination"]
        if not item.get("variant") and not dest.endswith(("README.md", "configuration.json")):
            yield dict(label=dest, repo=item["repo"], remote=item["path"], relative="irodori_tts/" + dest,
                       size=item["bytes"], sha256=item["sha256"], hf="main", ms=item["revision"])


def weight_args(entry):
    return tuple(entry[key] for key in ("repo", "remote", "relative", "size", "sha256", "hf", "ms"))


def installed_source(name):
    return store.HOME / (name + "-" + ASSETS["sources"][name][1])
