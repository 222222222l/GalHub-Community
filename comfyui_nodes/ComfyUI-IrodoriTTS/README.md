# ComfyUI Irodori TTS — 日语 Galgame 配音

将 [Irodori-TTS 官方推理代码](https://github.com/Aratako/Irodori-TTS/tree/89f9d8fbd4d51ea019867ee1197725ede1df13c5) 适配为 ComfyUI 节点。默认模型为 [Irodori-TTS-v4.1-Anime](https://www.modelscope.cn/models/phasefield-audio/Irodori-TTS-v4.1-Anime)，支持角色音色设计、参考声音、情绪说明、多候选和批量台词。

本包覆盖固定版本 `infer.py` 的 **54 个命令行参数**。官方 Python runtime 原样保留，SHA-256 校验见 `upstream.lock.json`；参数逐项对应见 [PARAMETERS.md](PARAMETERS.md)。训练程序不属于推理节点范围，LoRA 和 speaker embedding 接口用于加载已有产物。

## 安装

1. 将整个目录放入 `ComfyUI/custom_nodes/ComfyUI-IrodoriTTS`。
2. 在运行 ComfyUI 的 Python 环境安装 `requirements.txt`。建议先创建独立环境，避免其他节点依赖冲突。Linux / CUDA 12.8 对应官方依赖的组合：

   ```bash
   python -m pip install torch==2.10.0 torchaudio==2.10.0 torchvision==0.25.0 --index-url https://download.pytorch.org/whl/cu128
   python -m pip install torchao==0.16.0 torchcodec==0.10.0
   python -m pip install -r requirements.txt
   ```

   TorchCodec 读取参考音频需要系统 FFmpeg。不要将不同 CUDA/Torch 版本的 torchaudio 混用。`requirements.txt` 不主动替换已有 Torch；量化模型还需要版本匹配的 TorchAO。
3. 下载模型。下面的下载器只连接魔搭和其 CDN，显式绕过代理，按固定版本和 SHA-256 验证文件：

   ```bash
   python download_models.py --models-dir /path/to/ComfyUI/models/irodori_tts
   # 可选 INT8：完整 tokenizer 和 codec 同样自动下载
   python download_models.py --models-dir /path/to/ComfyUI/models/irodori_tts --variant int8-weight-only
   ```

   目录结构：

   ```text
   ComfyUI/models/irodori_tts/
     Irodori-TTS-v4.1-Anime/
       model.safetensors
       tokenizer/tokenizer.json
       tokenizer/tokenizer_config.json
       int8-weight-only/model.safetensors  # 可选
     Semantic-DACVAE-Japanese-32dim/weights.pth
   ```

4. 官方 runtime 自动使用 SilentCipher 水印。首次运行会从 Hugging Face 下载官方水印模型；魔搭尚未找到对应资源。可先直连下载到缓存：

   ```bash
   python download_watermark.py --cache-dir /path/to/hf-cache
   export HF_HUB_CACHE=/path/to/hf-cache
   # 所有权重下载完成后，可选离线运行
   export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
   ```

   此下载器也不走代理。未成功加载水印时官方会记录警告；生成回执中的 `watermarked` 表明本次 runtime 是否启用水印。
5. 启动 ComfyUI，导入 `workflows/*.json`。`*.api.json` 用于 HTTP `/prompt`；同名无 `.api` 文件用于画布导入。

## 节点

| 节点 | 用途 |
| --- | --- |
| Irodori · Model & Codec | 完整/量化模型、codec、设备、精度、确定性和编译设置 |
| Irodori · Japanese Speech | 单句日语、caption、随机种子、时长、步数、多候选 |
| Irodori · All Advanced Parameters | CFG、采样、KV、参考归一化、裁尾、LoRA 等全部高级参数 |
| Irodori · Reference Voice / Latents / Speaker | 不使用参考、AUDIO、WAV 单/多参考、latent 单/多参考、speaker embedding |
| Irodori · Append Reference Clip | 按顺序追加多个 ComfyUI AUDIO 参考 |
| Irodori · Galgame Dialogue Batch | JSON 台词数组、共享角色参考、逐句情绪和参数覆盖 |
| Irodori · Save WAV + Generation Receipt | 输出 WAV、SHA-256、生成参数及耗时 JSON |
| Irodori · Release Models | 接收生成回执作为依赖，释放本节点缓存模型 |

输出保存在 **ComfyUI/output/irodori_galgame/**，直接运行这些独立 ComfyUI 示例不会自动写入游戏引擎的素材库；在 AI Galgame Studio 中使用内置 Irodori 配音工作流时，引擎会下载音频入库，并按任务目标绑定台词。保存节点支持 PCM16、PCM24、FLOAT；同批候选各保存一个文件，序号不覆盖旧文件。首个 WAV 同目录的 `.wav.json` 记录整批文件与台词，`audio_start_index` 对应台词的第一个候选索引。

`keep_loaded=true` 只保留最近一个 runtime；切换模型会卸载旧模型。模型未纳入 ComfyUI 原生模型驻留管理，完成音频生成后建议连接 Release Models，再运行显存较大的图像任务。`compile_model` 第一次运行需要额外编译时间，默认关闭。更换原路径的权重后，文件时间戳会触发缓存刷新；也可手动释放模型。

## 给同一角色配音

先用 voice-design 工作流找到合适声音，将生成 WAV 或自有参考音频接到 `LoadAudio → Reference(mode=audio)`，再连接 Synthesize 或 Dialogue Batch 的 `reference`。多段参考通过 Audio List 串联；路径列表支持每行一个路径或 JSON 字符串数组，空格不切分文件名。

批量台词示例：

```json
[
  {"id":"mio_001","character":"澪","text":"大丈夫。何があっても、私はあなたの味方だから。","caption":"優しい若い女性。穏やかに、相手を安心させる。"},
  {"id":"mio_002","character":"澪","text":"べ、別に、あなたを待っていたわけじゃないんだからね。","caption":"同じ若い女性。照れ隠しをして、少し早口で話す。"}
]
```

`rescale_k` 与 `rescale_sigma` 必须同时设置或同时为 `none`，否则官方 runtime 会拒绝。

每行可覆盖 `seed`、基础采样参数和任意高级参数；未指定 seed 时按起始种子逐句递增。caption 控制表现方式，但不能保证同角色一致性；跨句音色请使用共享参考，并实际试听筛选。

可选数值参数使用字符串控件：`none` 保留官方自动/关闭语义，`0` 是数值零，不能混为一谈。例如 `num_steps=none` 使用 checkpoint 默认步数，`seconds=none` 预测时长，`ref_normalize_db=none` 关闭参考响度归一化。`seed=-1` 每次重新抽取种子并记录真实种子。

`ref_embed` 与 LoRA 文件需来自匹配的基础模型。不要将声纹 embedding 与 codec latent 混用。推理支持模型元数据自动识别的量化/MeanFlow，但本 Anime 模型并不因此变成 MeanFlow 模型。

## 验证与边界

```bash
python -m unittest discover -s tests -v
python scripts/run_workflow.py workflows/japanese-voice-design.api.json --url http://127.0.0.1:8189 --output ./test-output
```

静态测试校验参数覆盖、官方源码完整性及配置转换；实际日语生成结果另见项目 `docs/IRODORI-TTS.md`。文件生成成功、非静音与时长检查不等同于发音准确、情绪合适或角色一致性评审。

官方源码及模型各自保留其许可证/使用条件。上游源码 MIT 许可证见 `vendor/IRODORI-LICENSE`，模型条件请阅读下载的 model card。
