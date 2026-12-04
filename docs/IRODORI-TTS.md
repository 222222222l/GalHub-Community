# Irodori-TTS Anime 日语配音节点与实测

日期：2026-10-02。用户目标：下载指定 Anime 模型，依据官方推理脚本实现完整 ComfyUI 节点包，并用日语验证 Galgame 配音。

## 交付与使用

- 节点源码：[ComfyUI-IrodoriTTS](../comfyui_nodes/ComfyUI-IrodoriTTS/README.md)。8 个自定义节点覆盖固定版本 `infer.py` 的全部 54 项参数；包含 3 套画布工作流及对应 API JSON。
- 已安装到 `/mnt/Comfyui/custom_nodes/ComfyUI-IrodoriTTS`，指向本仓库目录。
- 本轮专用测试实例：`http://127.0.0.1:8189`，GPU 5，独立 Python `.tmp/irodori-venv/bin/python`；只启用本节点包及 ComfyUI 核心节点。原有 8190 服务及其 Python 环境未重启、未替换依赖。
- 完整模型和 INT8 权重、tokenizer、Semantic-DACVAE 已下载到 `/mnt/Comfyui/models/irodori_tts/`。模型主文件、codec 与 INT8 合计约 4.41 GB，来自魔搭，直连且 SHA-256 校验通过。其他四种量化变体在下载器中可选，本轮未下载。
- 日语音频原件：`/mnt/Comfyui/output/irodori_galgame/`。这里列出的音频来自先期节点测试。后续已接入引擎的“对白配音”类型及逐句播放，见 [配音指南](VOICE.md)；正式工程没有混入验收音频。
- 本地试听页：`.tmp/irodori-artifacts/japanese-samples/index.html`；节点 ZIP 与试听 ZIP 在同级目录。试听包解压后打开 `index.html`，包含原始 WAV、日语台词、caption 和生成回执。

使用时导入 `workflows/japanese-voice-design.json` 并运行，右侧 Preview Audio 可以播放结果。批量角色工作流 `japanese-dialogue-reference.json` 需要先在 LoadAudio 上传参考 WAV。模型目录与 codec 按当前 ComfyUI 安装位置自动解析；自定义绝对路径也可填写。

## 来源与版本

- [魔搭 Anime 模型](https://www.modelscope.cn/models/phasefield-audio/Irodori-TTS-v4.1-Anime)；[作者模型说明](https://huggingface.co/phasefield-audio/Irodori-TTS-v4.1-Anime)。这是日语动漫表现方向的微调，caption / emoji 的实际表现仍需试听。
- [官方推理代码](https://github.com/Aratako/Irodori-TTS/tree/89f9d8fbd4d51ea019867ee1197725ede1df13c5)：原样 vendoring，文件哈希锁定；节点适配器独立实现。
- DACVAE `414c20785fc3a28373073ea8ef7a1316eeeaca6e`，SilentCipher `d46d7d0893a583d8968ab3a6626e2289faec9152`。
- 官方水印权重来自 `sony/silentcipher`，固定 HF revision `a1c4d021905e0dc5b24be5f68db5fc4dba410ee1`。魔搭对应资源返回 404，因此水印权重从 HF 直连下载，仍未使用代理。所有最终样本回执均为 `watermarked=true`。
- 实测环境：Python 3.12、H100 80 GB、Torch 2.10.0+cu128、torchaudio 2.10.0+cu128、TorchAO 0.16.0+cu128、TorchCodec 0.10.0+cu128；模型使用 FP32 或 BF16，codec FP32。依赖使用本机缓存安装并按 wheel RECORD 校验文件，原 ComfyUI 保持 Torch 2.13.0+cu130 / torchaudio 2.11.0+cu130。

## 真实 ComfyUI 生成结果

以下 9 段最终选定音频合计 **44.80 秒**，均为 **48 kHz、单声道 PCM16**。独立解码检查有限值、非静音、采样率、时长和 SHA-256；种子、参数、参考模式与耗时保存在各批次首个 `.wav.json`。

| 测试 | 文件 | 实际时长 | Prompt ID |
| --- | --- | --- | --- |
| FP32，无参考，日语 caption，自动时长 | `01_welcome_00003_.wav` | 3.84 秒 | `131b2194-7559-42a9-8cc3-8615e9d344c3` |
| BF16，共享参考声音，4 句不同情绪台词 | `02_mio_dialogue_00001_.wav` 至 `00004_` | 5.48 / 4.92 / 5.12 / 7.44 秒 | `268a2b6f-df98-4ec9-8f98-da3c84d15f11` |
| INT8，2 候选，batch decode，24 步，手动时长 | `03_int8_candidates_00001_.wav`、`00002_` | 各 5.00 秒 | `b9600e43-445f-4ab0-bf16-ebbcbb1a7526` |
| 官方 codec latent 参考，joint CFG、sway、speaker KV、重缩放、关闭裁尾 | `04_latent_joint_00001_.wav` | 4.00 秒 | `46387576-0cfd-4dc7-bf1e-e7f35bf79a66` |
| 两段 AUDIO 参考，alternating CFG、sway、开启 KV 缓存与裁尾 | `05_multi_reference_00001_.wav` | 4.00 秒 | `5f373b13-e911-4a50-83c7-731fa05a1823` |

首句：`おかえり。ずっと、あなたを待っていたんだよ。`

四条共享参考台词：

1. `大丈夫。何があっても、私はあなたの味方だから。`
2. `べ、別に、あなたのことを待っていたわけじゃないんだからね。`
3. `ねえ、少しだけ、このまま一緒にいてくれない？`
4. `あははっ🤭、もう、そんな顔しないで。明日もまた、ここで会おうね。`

四句批量请求含首次加载耗时约 20.24 秒；INT8 双候选请求含首次加载约 12.74 秒。测试文本、精度、步数和候选数不同，不能据此宣称量化比完整模型快或慢。完整模型暖机后的参考台词单句 runtime 日志约 1.5–1.9 秒，属于本机样本观察，不是延迟承诺。

第二条批量台词的 PCM16 文件有 1 / 236160 个样本达到满幅，其余所选文件未检出满幅样本。没有自动调整输出响度；需要保留后期余量时选择 FLOAT 输出再进行音频制作。

## 兼容处理与验证

- ComfyUI 全局 `torch.inference_mode()` 导致 TorchAO 量化张量从 CPU 迁移 CUDA 时出现 storage alias 错误；同权重在官方 standalone loader 中正常。本节点仅在 runtime 构造阶段局部退出 inference mode，采样仍沿用官方实现。修复已通过真实 INT8 生成与回归测试。
- TorchCodec 解决参考音频读取；水印完整 snapshot 和 `main` ref 解决离线 cache 解析。没有通过关闭水印或替代模型规避错误。
- 节点单测 **9/9**：54 参数对应、上游源码哈希、None/0 区分、参考顺序、配置拒绝、下载锁、推理上下文与缓存刷新、多候选保存长度与不覆盖、AUDIO 参考转换。
- 项目 `npm test` **86/86**、`npm run check` 通过。首次受限环境运行未通过，允许 localhost 的环境复跑通过。
- 浏览器导入 3 套工作流成功，节点类型正确、页面运行错误 0；原生 Preview Audio 的实际可播放验证记录在 `.tmp/irodori-evidence/browser-generation.json`。
- 最终打包版本再次通过 INT8 双候选和两路原生预览，prompt `8f8e49c8-3bf9-4428-b42f-2164ffc77faf`。离线试听页的 9 个播放器均加载到有效时长；上述 44.80 秒统计只包含选定样本，不计复跑文件。
- 原始请求、完整 history、失败诊断和截图：`.tmp/irodori-evidence/`；所选样本统计：`.tmp/irodori-artifacts/japanese-samples/results.json`。

## 未验证边界

LoRA、预训练 speaker embedding、其他四种量化格式、MeanFlow checkpoint、CPU/MPS/XPU、torch.compile 及超过模型训练时长的生成尚未做实测。这些接口按固定官方脚本暴露，不应把参数覆盖当成全平台运行保证。

尚未进行母语人工听评、ASR 文本一致性评估、长篇剧本角色一致性或人声音色相似度评测。音频生成成功不等于可直接用于成品；请结合试听判断日语读音、emoji 表现、停顿和情绪，尤其注意共享参考是否足够稳定。当前前端存在原安装版本落后于 ComfyUI 后端推荐版本的提示，未升级用户原安装。
