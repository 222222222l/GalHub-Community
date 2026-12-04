# 官方 infer.py 参数对应表

固定版本：`89f9d8fbd4d51ea019867ee1197725ede1df13c5`。BooleanOptionalAction 的正/负开关映射为一个布尔控件。默认值与上游一致；设备的 `auto` 由 ComfyUI 选择。

| 官方参数 | 节点 / 输入 | 默认值 | 官方说明 |
| --- | --- | --- | --- |
| `--checkpoint` | ModelLoader / `checkpoint` | `None` | Local model checkpoint path (.pt or .safetensors). |
| `--hf-checkpoint` | ModelLoader / `hf_checkpoint` | `None` | Hugging Face model repo id or repo/subfolder containing model.safetensors (e.g. your-org/your-model or your-org/your-model/int8-weight-only). |
| `--lora-adapter` | AdvancedOptions / `lora_adapter` | `None` | Optional PEFT LoRA adapter directory to load dynamically for this inference run. The adapter is applied at runtime and is not merged into the base checkpoint. |
| `--text` | Synthesize / DialogueBatch / `text` | `None` |  |
| `--caption` | Synthesize / DialogueBatch / `caption` | `None` | Optional caption/style-control text for caption-enabled voice-design checkpoints. |
| `--output-wav` | SaveWav.filename_prefix / `output_wav` | `output.wav` |  |
| `--model-device` | ModelLoader / `model_device` | `default_runtime_device()` | Model inference device (e.g. cuda, mps, cpu). |
| `--model-precision` | ModelLoader / `model_precision` | `fp32` | Model precision for weights/compute. |
| `--codec-device` | ModelLoader / `codec_device` | `default_runtime_device()` | Codec device for reference encode/decode (e.g. cuda, mps, cpu). |
| `--codec-precision` | ModelLoader / `codec_precision` | `fp32` | Codec precision for weights/compute. |
| `--codec-deterministic-encode` | ModelLoader / `codec_deterministic_encode` | `True` | Use deterministic DACVAE encode path (default: enabled). |
| `--codec-deterministic-decode` | ModelLoader / `codec_deterministic_decode` | `True` | Use deterministic DACVAE decode path (default: enabled). |
| `--max-ref-seconds` | AdvancedOptions / `max_ref_seconds` | `None` | Maximum reference duration in seconds. By default, use the checkpoint recommendation (30 seconds for legacy checkpoints). Set <=0 to disable the cap. |
| `--ref-normalize-db` | AdvancedOptions / `ref_normalize_db` | `-16.0` | Target loudness (dB/LUFS-like) for reference audio before DACVAE encode (e.g. -16.0). Set to 'none' to disable. Default: -16. |
| `--ref-ensure-max` | AdvancedOptions / `ref_ensure_max` | `True` | Scale reference audio down only when peak exceeds 1.0 after optional loudness normalization. Effective only when --ref-normalize-db is none/null/off (default: enabled). |
| `--codec-repo` | ModelLoader / `codec_repo` | `Aratako/Semantic-DACVAE-Japanese-32dim` |  |
| `--max-text-len` | AdvancedOptions / `max_text_len` | `None` | Maximum token length for text conditioning. Defaults to checkpoint metadata max_text_len when available, else 256. |
| `--max-caption-len` | AdvancedOptions / `max_caption_len` | `None` | Maximum token length for caption conditioning. Defaults to checkpoint metadata max_caption_len when available, else max_text_len. |
| `--num-steps` | Synthesize / DialogueBatch / `num_steps` | `None` | Sampling steps. Defaults to 40 for RF and 4 for MeanFlow checkpoints. |
| `--t-schedule-mode` | AdvancedOptions / `t_schedule_mode` | `linear` | Timestep schedule for RF Euler sampling. |
| `--sway-coeff` | AdvancedOptions / `sway_coeff` | `-1.0` | Sway Sampling coefficient used when --t-schedule-mode=sway. |
| `--seconds` | Synthesize / DialogueBatch / `seconds` | `None` | Manual output duration in seconds. If omitted, duration-enabled checkpoints predict duration automatically; older checkpoints fall back to 30s. |
| `--duration-scale` | Synthesize / DialogueBatch / `duration_scale` | `1.0` | Scale predicted duration when --seconds is omitted (>1 longer, <1 shorter). |
| `--num-candidates` | Synthesize / DialogueBatch / `num_candidates` | `1` | Number of candidates to generate in a single batched sampling pass. |
| `--decode-mode` | Synthesize / DialogueBatch / `decode_mode` | `sequential` | Codec decode mode. 'sequential': decode each candidate one-by-one (lower VRAM), 'batch': decode all candidates at once (faster, higher VRAM). |
| `--compile-model` | ModelLoader / `compile_model` | `False` | Enable torch.compile for core inference methods (default: disabled). |
| `--compile-dynamic` | ModelLoader / `compile_dynamic` | `False` | Use dynamic=True for torch.compile (default: disabled). |
| `--cfg-scale-text` | AdvancedOptions / `cfg_scale_text` | `3.0` |  |
| `--cfg-scale-caption` | AdvancedOptions / `cfg_scale_caption` | `3.0` |  |
| `--cfg-scale-speaker` | AdvancedOptions / `cfg_scale_speaker` | `5.0` |  |
| `--cfg-guidance-mode` | AdvancedOptions / `cfg_guidance_mode` | `independent` | CFG formulation. 'independent': each enabled condition uses its own uncond pass, 'joint': drop all enabled conditions together (2x NFE), 'alternating': alternate enabled condition unconds each step. |
| `--cfg-scale` | AdvancedOptions / `cfg_scale` | `None` | Deprecated. If set, overrides --cfg-scale-text/--cfg-scale-caption/--cfg-scale-speaker. |
| `--cfg-min-t` | AdvancedOptions / `cfg_min_t` | `0.5` |  |
| `--cfg-max-t` | AdvancedOptions / `cfg_max_t` | `1.0` |  |
| `--truncation-factor` | AdvancedOptions / `truncation_factor` | `None` | Scale initial Gaussian noise before Euler sampling (e.g., 0.8 flat / 0.9 sharp). Default: disabled. |
| `--rescale-k` | AdvancedOptions / `rescale_k` | `None` | Temporal score rescaling k (Xu et al., 2025). Set together with --rescale-sigma. Default: disabled. |
| `--rescale-sigma` | AdvancedOptions / `rescale_sigma` | `None` | Temporal score rescaling sigma (Xu et al., 2025). Set together with --rescale-k. Default: disabled. |
| `--context-kv-cache` | AdvancedOptions / `context_kv_cache` | `True` | Precompute per-layer text/speaker context K/V projections for faster sampling (default: enabled). |
| `--speaker-kv-scale` | AdvancedOptions / `speaker_kv_scale` | `None` | Force-speaker mode: scale speaker K/V projections by this factor (>1 strengthens speaker identity). Default: disabled. |
| `--speaker-kv-min-t` | AdvancedOptions / `speaker_kv_min_t` | `0.9` | Disable speaker KV scaling after crossing this timestep threshold (applies while t >= value). Default: 0.9. |
| `--speaker-kv-max-layers` | AdvancedOptions / `speaker_kv_max_layers` | `None` | Apply speaker KV scaling only to first N diffusion layers (default: all layers). |
| `--speaker-uncond-mode` | AdvancedOptions / `speaker_uncond_mode` | `mask` | Unconditional speaker embedding formulation for speaker-conditioned checkpoints. 'mask': zero out the embedding (default, lower VRAM). 'noise': replace with Gaussian noise of the same stddev as the reference embedding. |
| `--seed` | Synthesize / DialogueBatch / `seed` | `None` | Sampling seed. If omitted, a random seed is generated per request. |
| `--trim-tail` | AdvancedOptions / `trim_tail` | `True` | Trim trailing near-zero latent region with Echo-style flattening heuristic (default: enabled). |
| `--tail-window-size` | AdvancedOptions / `tail_window_size` | `20` |  |
| `--tail-std-threshold` | AdvancedOptions / `tail_std_threshold` | `0.05` |  |
| `--tail-mean-threshold` | AdvancedOptions / `tail_mean_threshold` | `0.1` |  |
| `--show-timings` | Synthesize / DialogueBatch / `show_timings` | `True` | Print per-stage timings from post-model-load through latent decode (default: enabled). |
| `--ref-wav` | Reference / `ref_wav` | `None` | Reference waveform path for speaker conditioning. |
| `--ref-wavs` | Reference / `ref_wavs` | `None` | Reference waveform paths to encode separately and concatenate in input order before applying the checkpoint's maximum reference length. For v4-Small long-reference cloning, prefer multiple shorter clips from the same speaker; this matches training. A single uninterrupted long recording is accepted but has not been evaluated. |
| `--ref-latent` | Reference / `ref_latent` | `None` | Reference latent (.pt) path for speaker conditioning. |
| `--ref-latents` | Reference / `ref_latents` | `None` | Reference latent (.pt) paths to concatenate in input order before applying the checkpoint's maximum reference length. |
| `--ref-embed` | Reference / `ref_embed` | `None` | Speaker Inversion embedding (.speaker.safetensors) path for speaker conditioning. |
| `--no-ref` | Reference.mode=none / `no_ref` | `None` | Run without speaker reference conditioning. Valid for text-only or text+caption-only inference even when the checkpoint supports speaker conditioning. |

额外适配参数：`keep_loaded` 控制模型驻留；`source/model_name` 选择本地模型；`min_seconds/max_seconds` 暴露官方 runtime 的自动时长范围；`wav_subtype` 控制保存格式。`show_timings` 在单句节点可选，批量节点默认启用，所有回执均包含分阶段耗时。

`output_wav` 改为 ComfyUI 输出目录下的前缀和自动编号；无法覆盖输出目录之外的任意文件。未接 Reference 等价于 `--no-ref`。
