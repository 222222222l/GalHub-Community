"""Inspect one fixed audio recipe in its worker's interpreter, without inference."""
import argparse
from contextlib import redirect_stdout
import importlib
import io
import json
import os
from pathlib import Path
import runpy
import sys

import model_store as store
from audio_assets import ASSETS, IRODORI, SCORE_CONVERTER, installed_source, voice_entries, weight_args

SMALL_FILE = 40 << 20


def check(key, label, status, detail, **extra):
    return dict(id=key, label=label, status=status, detail=detail, **extra)


def inspect_file(entry, paths, verify):
    """Prefer a verified alternate copy to a partial, stale or unverified first hit."""
    key = entry["relative"]
    label = entry.get("label", key)
    size, sha = entry["size"], entry["sha256"]
    best = check(key, label, "missing", f"未找到 {key}")
    candidate = None
    for path in dict.fromkeys(paths):
        try:
            if not path.is_file():
                continue
            before = store.version(path)
            if before[1] != size:
                detail = f"{key} 大小不符，预期 {size} 字节"
            elif verify:
                if store.verified(path, size, sha, force=True):
                    return check(key, label, "ready", "SHA-256 校验通过"), path
                detail = f"{key} 的 SHA-256 不符或校验时文件发生变化"
            elif store.verified(path, size, sha, verify=False):
                return check(key, label, "ready", "已匹配本机 SHA-256 校验记录"), path
            elif size <= SMALL_FILE:
                if store.digest(path) == sha and store.version(path) == before:
                    return check(key, label, "ready", "SHA-256 校验通过"), path
                detail = f"{key} 的 SHA-256 不符或校验时文件发生变化"
            else:
                best = check(key, label, "unverified", f"已找到 {key}，大小匹配，待完整校验")
                candidate = candidate or path
                continue
        except OSError:
            detail = f"无法读取或校验 {key}"
        if best["status"] != "unverified":
            best = check(key, label, "invalid", detail)
    return best, candidate


def watermark(verify):
    config = ASSETS["silentcipher"]
    try:
        from huggingface_hub.constants import HF_HUB_CACHE
        hub = Path(HF_HUB_CACHE)
    except ImportError:
        home = Path(os.environ.get("HF_HOME", Path.home() / ".cache/huggingface"))
        hub = Path(os.environ.get("HF_HUB_CACHE", os.environ.get("HUGGINGFACE_HUB_CACHE", home / "hub")))
    folder = hub / "models--sony--silentcipher"
    ref = folder / "refs/main"
    # voice_models creates a missing ref from the pinned local snapshot. A differing ref is fatal.
    try:
        conflict = ref.exists() and ref.read_text("utf8").strip() != config["revision"]
    except (OSError, UnicodeError):
        conflict = True
    yield check("silentcipher.ref", "SilentCipher 44.1 kHz 固定版本", "invalid" if conflict else "ready",
                "缓存 main 指向其他版本" if conflict else config["revision"])
    for entry in config["files"]:
        name = Path(entry["relative"]).name
        path = folder / "snapshots" / config["revision"] / entry["relative"]
        result, _ = inspect_file(entry, [path], verify)
        yield {**result, "id": "silentcipher." + name, "label": "SilentCipher / " + name}


def source_files(kind):
    if kind == "voice":
        base = IRODORI / "vendor"
        files = ["irodori_tts/inference_runtime.py", "irodori_tts/tokenizer.py", "irodori_tts/codec.py",
                 "irodori_tts/watermark.py"]
        label = "Irodori Anime 执行代码"
    elif kind == "sfx":
        base = installed_source("stable-audio-3")
        files = ["stable_audio_3/model.py", "stable_audio_3/loading_utils.py", "stable_audio_3/factory.py"]
        label = "Stable Audio 3 执行代码"
    else:
        base = installed_source("ai-toolkit")
        files = ["extensions_built_in/audio_models/yue2/src/" + name + ".py"
                 for name in ("model", "tokenizer", "pipeline", "vae")]
        files.extend(["toolkit/util/comfy_quant_import.py", "toolkit/util/convrot_quant.py"])
        label = "YuE2 写谱和渲染执行代码"
    missing = [name for name in files if not (base / name).is_file()]
    yield check("source", label, "missing" if missing else "ready",
                "缺少 " + "、".join(missing) if missing else "已找到固定工作流执行代码")
    if kind == "bgm":
        files = ["convert.py", *("vendor/" + name + ".py" for name in
                 ("abc_tools", "common", "instrumental", "instrumentalize", "compile_score"))]
        missing = [name for name in files if not (SCORE_CONVERTER.parent / name).is_file()]
        yield check("converter.files", "YuE2 ABC 转谱脚本", "missing" if missing else "ready",
                    "缺少 " + "、".join(missing) if missing else "已找到转谱、编谱和校验脚本")


class ProbeFailure(RuntimeError):
    """A local, display-safe diagnostic."""


def runtime_check(key, label, probe, **extra):
    try:
        return check(key, label, "ready", probe() or "可在生成解释器中加载", **extra)
    except Exception as exc:
        # Import errors can include the user's complete library path or endpoint URL.
        missing = getattr(exc, "name", None)
        reason = "无法加载 " + missing if isinstance(missing, str) else type(exc).__name__
        if isinstance(exc, ProbeFailure):
            reason = str(exc)
        return check(key, label, "missing" if isinstance(exc, ModuleNotFoundError) else "invalid", reason, **extra)


def symbols(dependencies):
    for module, names in dependencies.items():
        package = importlib.import_module(module)
        for name in names.split():
            if not hasattr(package, name):
                raise ProbeFailure(f"缺少运行接口 {module}.{name}")


def device(kind):
    import torch
    if kind == "voice":
        from irodori_tts.inference_runtime import default_runtime_device, resolve_runtime_dtype
        target = torch.device(default_runtime_device())
        if target.type not in ("cuda", "xpu"):
            raise ProbeFailure("Irodori 固定流程需要支持 BF16 的 CUDA 或 XPU 设备")
        resolve_runtime_dtype(precision="bf16", device=target)
    else:
        target = torch.device("cuda")
    if target.type == "cuda":
        if not torch.cuda.is_available():
            raise ProbeFailure("生成解释器无法使用 CUDA 设备")
        if kind != "sfx" and not torch.cuda.is_bf16_supported():
            raise ProbeFailure("生成设备无法使用 BF16")
        return torch.cuda.get_device_name()
    return str(target)


def converter_probe():
    # The production CPU bridge transforms an existing score on stdin. Exercise its
    # parser, transfer and validation using two fixed bars entirely in memory.
    abc = ('X:1\nT:\nM:4/4\nL:1/32\nQ:1/4=90\n'
           'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"\n'
           'V: Ins clef=treble name="Ins Melody" snm="Inst."\nK:C\n% verse\n'
           'V: Vocal\n"C"C8D8E8G8|Z|\nV: Ins\nC16E16|G8E8D8C8|\n')
    original = sys.stdin
    output = io.StringIO()
    try:
        sys.stdin = io.StringIO(json.dumps(dict(abc=abc, style="piano", seed=1)))
        with redirect_stdout(output):
            runpy.run_path(str(SCORE_CONVERTER), run_name="__main__")
    finally:
        sys.stdin = original
    result = json.loads(output.getvalue())
    if result["lyrics"] or result["transfer"]["vocal_notes_after"] or result["transfer"]["output_ins_notes"] != 8:
        raise ProbeFailure("已知 ABC 谱例转谱校验失败")
    return "内置 ABC 谱例读取、转谱及校验通过"


def pcm_output():
    import soundfile
    if not soundfile.check_format("WAV", "PCM_16"):
        raise ProbeFailure("libsndfile 无法写入 WAV PCM_16")
    return "WAV PCM_16"


def runtime(kind):
    if kind == "voice":
        sys.path.insert(0, str(IRODORI / "vendor"))
        deps = {"irodori_tts.inference_runtime": "InferenceRuntime RuntimeKey SamplingRequest",
                "transformers": "AutoTokenizer AutoConfig ModernBertModel", "dacvae": "DACVAE", "silentcipher": "get_model",
                "safetensors.torch": "load_file", "torchaudio": ""}
    elif kind == "sfx":
        sys.path.insert(0, str(installed_source("stable-audio-3")))
        deps = {"stable_audio_3.model": "StableAudioModel", "stable_audio_3.loading_utils": "load_diffusion_cond",
                "transformers": "T5GemmaEncoderModel AutoTokenizer AutoConfig", "safetensors": "safe_open"}
    else:
        package = installed_source("ai-toolkit")
        sys.path[:0] = [str(package / "extensions_built_in/audio_models/yue2"), str(package)]
        deps = {"src.model": "YuE2Model CONTEXT", "src.tokenizer": "YuE2TextTokenizer",
                "src.pipeline": "YuE2Pipeline", "src.vae": "YuE2VAE", "tokenizers": "Tokenizer",
                "toolkit.util.comfy_quant_import": "Int8Embedding import_comfy_quantized_layers",
                "toolkit.util.ostris_quant": "OstrisLinear", "safetensors.torch": "load_file"}
        yield runtime_check("converter", "YuE2 ABC 转谱运行环境", converter_probe)
    for module, names in deps.items():
        yield runtime_check("import." + module, module, lambda: symbols({module: names}))
    yield runtime_check("soundfile", "SoundFile / libsndfile 音频输出", pcm_output, score=False)
    yield runtime_check("device", "CUDA FP16" if kind == "sfx" else
                        ("CUDA / XPU BF16" if kind == "voice" else "CUDA BF16"), lambda: device(kind))


def inspect(kind, assets_only=False, verify=False):
    checks = []
    paths = {}
    entries = list(voice_entries()) if kind == "voice" else ASSETS[kind]
    for entry in entries:
        repo, remote, relative, _, _, hf, _ = weight_args(entry)
        result, path = inspect_file(entry, store.candidates(repo, remote, relative, hf), verify)
        paths[relative] = path
        checks.append(result)
    if kind == "voice":
        checks.extend(watermark(verify))
        checkpoint = paths.get("irodori_tts/Irodori-TTS-v4.1-Anime/model.safetensors")
        if checkpoint:
            # InferenceRuntime resolves bundled tokenizer files relative to the selected checkpoint.
            selected = next((d for d in (checkpoint.parent / "tokenizer", checkpoint.parent.parent / "tokenizer")
                             if (d / "tokenizer_config.json").is_file()), None)
            for entry in (item for item in entries if "/tokenizer/" in item["relative"]):
                path = selected / Path(entry["relative"]).name if selected else None
                if not path or paths[entry["relative"]] != path:
                    result, _ = inspect_file(entry, [path] if path else [], verify)
                    if result["status"] != "ready":
                        checks.append(check("layout." + entry["relative"], entry["label"], result["status"],
                                            "所选 Irodori 主权重旁缺少匹配的 tokenizer 文件"))
    checks.extend(source_files(kind))
    if assets_only:
        checks.append(check("runtime", "生成运行环境", "unverified", "仅检测本地文件，尚未验证生成解释器"))
    else:
        checks.extend(runtime(kind))
    return dict(kind=kind, ready=all(item["status"] == "ready" for item in checks), checks=checks)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("kind", choices=("voice", "sfx", "bgm"))
    parser.add_argument("--assets-only", action="store_true")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1",
                      GAL_STUDIO_MEDIA_OFFLINE="1")
    sys.dont_write_bytecode = True

    def offline(event, _args):
        if event in ("socket.connect", "socket.getaddrinfo"):
            raise OSError("Offline model inspection")

    sys.addaudithook(offline)
    with redirect_stdout(sys.stderr):
        report = inspect(args.kind, args.assets_only, args.verify)
    print(json.dumps(report))
