"""Execute the bundled Irodori Anime dialogue recipe without a graph server."""
import json
import sys
from pathlib import Path

VENDOR = Path(__file__).resolve().parents[2] / "comfyui_nodes" / "ComfyUI-IrodoriTTS" / "vendor"
sys.path.insert(0, str(VENDOR))


def render(spec, checkpoint, codec, output):
    from irodori_tts.inference_runtime import (
        InferenceRuntime, RuntimeKey, SamplingRequest, default_runtime_device, resolve_cfg_scales
    )
    import soundfile as sf
    import torch

    device = str(default_runtime_device())
    runtime = InferenceRuntime.from_key(RuntimeKey(
        checkpoint=str(checkpoint), codec_repo=str(codec),
        model_device=device, model_precision="bf16", codec_device=device, codec_precision="fp32"
    ))
    try:
        if not runtime.watermarker.ready:
            raise RuntimeError("SilentCipher watermark is unavailable; install its pinned offline snapshot")
        reference = spec.get("reference") or None
        caption = spec["caption"] or None
        request = SamplingRequest(text=spec["prompt"], caption=caption, seed=spec["seed"],
                                  ref_wav=reference, no_ref=not reference, num_steps=40)
        request.cfg_scale_text, request.cfg_scale_caption, request.cfg_scale_speaker, _ = resolve_cfg_scales(
            cfg_guidance_mode=request.cfg_guidance_mode, cfg_scale_text=request.cfg_scale_text,
            cfg_scale_caption=request.cfg_scale_caption, cfg_scale_speaker=request.cfg_scale_speaker,
            cfg_scale=None, use_caption_condition=bool(runtime.model_cfg.use_caption_condition and caption),
            use_speaker_condition=bool(runtime.model_cfg.use_speaker_condition_resolved and reference))
        result = runtime.synthesize(request)
        audio = result.audio.detach().float().cpu().flatten()
        if result.sample_rate != 48000 or not audio.numel() or not torch.isfinite(audio).all() or audio.abs().max() == 0:
            raise ValueError("Irodori returned invalid or silent audio")
        sf.write(output, audio.numpy(), result.sample_rate, subtype="PCM_16")
    finally:
        runtime.unload()


if __name__ == "__main__":
    models = Path(sys.argv[1])
    render(json.load(sys.stdin), models / "Irodori-TTS-v4.1-Anime/model.safetensors",
           models / "Semantic-DACVAE-Japanese-32dim/weights.pth", sys.argv[2])
