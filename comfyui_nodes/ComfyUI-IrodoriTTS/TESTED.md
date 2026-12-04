# 实测状态（2026-10-02）

- 8 个节点、固定上游 infer.py 的全部 54 项参数已映射。
- ComfyUI / H100 / Python 3.12 / Torch 2.10.0+cu128 / TorchAO 0.16.0+cu128 / TorchCodec 0.10.0+cu128 实际推理通过。
- 完整 Anime 模型 FP32 和 BF16、INT8 权重；无参考 caption 设计、共享 WAV 参考的 4 句日语批量台词、2 候选 batch decode、codec latent 参考、多段 AUDIO 参考实际通过。
- independent / joint / alternating CFG、sway、重缩放、speaker KV、KV 缓存开关和裁尾开关已用于实际生成。
- 选定 9 段音频共 44.80 秒，48 kHz 单声道，全部启用官方水印。WAV 与各批生成回执成对保存；未对输出做自动响度处理。
- 原生 Preview Audio 浏览器验证：3.84 秒音频元数据正常，readyState=3，页面运行错误 0。
- 节点测试 9/9，通过文件哈希确认 vendored 官方代码未经修改。量化兼容处理只发生在适配器构造 runtime 的上下文。

未实测：LoRA / speaker embedding、其他量化格式、MeanFlow checkpoint、torch.compile、CPU/MPS/XPU、长篇多角色剧情。没有进行母语人工听评或 ASR 对照；请试听发音、停顿、情绪及角色音色稳定性。单条 PCM16 样本有一个满幅采样点，可选择 FLOAT 导出后自行进行响度制作。

本机样本原件在 `/mnt/Comfyui/output/irodori_galgame/`；试听包 `Irodori-Galgame-Japanese-Samples.zip` 解压后打开 index.html。节点安装和参数说明分别见 README.md、PARAMETERS.md。完整验收记录保存在宿主项目 docs/IRODORI-TTS.md。
