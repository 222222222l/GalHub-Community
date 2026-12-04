"""Entry point for fixed simple-mode media recipes. Paths are supplied by the engine."""
import json
import os
import sys
from pathlib import Path

from audio_assets import ASSETS, voice_entries, weight_args
from model_store import weight


def voice_models():
    paths = {entry["relative"].removeprefix("irodori_tts/"): weight(*weight_args(entry))
             for entry in voice_entries()}
    from huggingface_hub import snapshot_download
    from huggingface_hub.constants import HF_HUB_CACHE
    rev = ASSETS["silentcipher"]["revision"]
    try:
        snapshot_download("sony/silentcipher", revision=rev, local_files_only=True)
    except FileNotFoundError:
        snapshot_download("sony/silentcipher", revision=rev)
    ref = Path(HF_HUB_CACHE) / "models--sony--silentcipher/refs/main"
    ref.parent.mkdir(parents=True, exist_ok=True)
    if ref.exists() and ref.read_text().strip()!=rev:
        raise RuntimeError("SilentCipher cache has a different revision; set HF_HOME to an isolated cache")
    if not ref.exists():
        ref.write_text(rev)
    return paths


def main():
    kind, output = sys.argv[1:]
    spec = json.load(sys.stdin)
    if kind == "voice":
        paths = voice_models()
        from irodori_voice import render
        os.environ["HF_HUB_OFFLINE"] = "1"
        print("GAL_INFERENCE",flush=True)
        render(spec, paths["Irodori-TTS-v4.1-Anime/model.safetensors"],
               paths["Semantic-DACVAE-Japanese-32dim/weights.pth"], output)
    elif kind in {"background", "cg", "portrait"}:
        from qwen_image import render
        render(spec, output)
    elif kind in {"sfx", "bgm"}:
        from sound import render
        render(kind, spec, output)
    else:
        raise ValueError("Unsupported media kind")


if __name__ == "__main__":
    main()
