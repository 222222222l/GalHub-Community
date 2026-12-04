# 音效生成：模型选择与复现

核对日期：2026-09-29。目标是让文字冒险中的短音效、环境声通过现有 ComfyUI 队列生成、持久化、试听、绑定镜头并离线导出；不修改既有 ComfyUI 进程或其他模型环境。验收使用 `preview-copy.mjs` 创建的数据副本。

## 选型结论

质量优先推荐 **Stable Audio 3 Medium**，轻量任务提供 **Small SFX**。这些是开放权重模型，不能把“可下载”理解成没有使用限制的 OSI 开源软件。

[Stable Audio 3 技术报告 §5.3/Table 5](https://arxiv.org/html/2605.17991v1#S5.SS3) 给出了同一 BBC 音效测试集、5 秒生成的对照：

| 模型 | FAD ↓ | CLAP ↑ | 人工质量 OVL ↑ | 人工相关性 REL ↑ |
| --- | ---: | ---: | ---: | ---: |
| Woosh Flow | 0.580 | 0.277 | 3.45 | 3.80 |
| Woosh DFlow | 0.619 | 0.228 | 3.10 | 3.20 |
| TangoFlux | 0.760 | 0.179 | 2.35 | 3.25 |
| Stable Audio 3 Small SFX | 0.395 | 0.351 | 3.35 | 3.25 |
| Stable Audio 3 Medium | 0.369 | 0.369 | 3.65 | 3.95 |

这是供应方论文中的均值，不是本项目复现的排名；人工评分存在较大方差。Medium 有较强的替代证据，Small SFX 的客观指标占优，但人工评分没有全面超过 Woosh Flow。Large 未开放权重，不列为本地部署候选。不同论文的数据集和评测协议不同，不跨论文直接比较数值。

- [Sony Woosh](https://github.com/SonyResearch/Woosh)：推理代码主要 MIT，公开权重 CC-BY-NC；DFlow 以少量步骤实现低延迟。需要额外节点或 API 桥接。[Sony 自己的对照](https://arxiv.org/html/2604.01929v1#S4.SS5)也不支持简单地宣称 TangoFlux 比 Woosh 更好。
- [TangoFlux](https://github.com/declare-lab/TangoFlux)：官方仓库有 ComfyUI 接入目录；当前 README 列出非商业研究、WavCaps 学术用途与 Stability 许可条件，不选作本项目首选。
- [Stable Audio 3](https://github.com/Stability-AI/stable-audio-3)：Small SFX 最长 120 秒；Medium 同时面向音效/器乐。已有 [Comfy-Org 原生模型打包](https://huggingface.co/Comfy-Org/stable-audio-3)。使用遵循 [Stability AI 许可](https://stability.ai/license)；项目预设保留 Powered by Stability AI 标识。

## 实现

- `server/builtin-workflows.mjs` 提供两个仅用于 `sfx` 的预设：`builtin-stable-audio3-small-sfx`、`builtin-stable-audio3-medium`。未配置音效工作流时默认选择 Medium，已有选择保留。
- Medium v2 与官方模板采样子图一致：CheckpointLoaderSimple、CLIPLoader (`stable_audio`)、正向/空文本负向 CLIPTextEncode、KSampler（8 步、LCM、simple、CFG 1）、VAEDecodeAudio，SaveAudioAdvanced 选择 44.1kHz 立体声 FLAC。可直接导入 ComfyUI 的 API 图见 [stable-audio3-medium.api.json](../resources/workflows/stable-audio3-medium.api.json)。不需要自定义节点或额外 pip 依赖。
- 在工作流参数面板保存默认时长；新服务的素材生成弹窗可设置本次 `durationSeconds`（1–120 秒，步长 0.1）。Medium 按官方路径从 latent 长度推导条件，Small SFX 同步显式时长条件；任务快照及缓存包含时长，不修改共享预设。模型 latent 离散化可能造成数十毫秒的实际长度差。旧服务进程未声明单次时长能力时，前端只提供工作流默认时长说明。
- 正向提示与种子映射到原生节点。CFG 1 没有有效独立负向通道，排除要求应写进正向描述；启用 Qwen 润色时由现有无负向通道规则转写。关闭润色时推荐直接写英文声音描述。
- 复用 `server/comfy.mjs` 的队列、下载、内容哈希和失败处理；素材绑定由引擎持久化事件。镜头回放与 HTML 导出读取本地音频，不调用模型。

## 下载

已核对魔搭仓库 [Comfy-Org/stable-audio-3](https://modelscope.cn/models/Comfy-Org/stable-audio-3/files)，模型文件修订 `433aeb91732c448e30a8d28facf607cd6f2ec113`，与官方 Hugging Face 修订 `75aad8836271cb5a5123fb58304fae5d3bb4b0f9` 对应文件哈希一致。

```bash
# 魔搭直连；aria2 是可选下载工具，不是引擎运行依赖。
node scripts/install-sfx-models.mjs /mnt/Comfyui --modelscope --aria2 --medium
# 没有 aria2 时省略 --aria2，使用 Node 原生下载。
# 不需要 Medium 时省略 --medium（Small SFX + 编码器约 3.46 GB）。
```

下载脚本清除 aria2 子进程的代理环境变量、禁用 aria2 配置文件，Node 原生 fetch 不设置代理。固定版本与 SHA256 校验，先下载 `.part`，完成后改名；已有不同内容的正式文件拒绝覆盖。

| 文件 | 字节 | SHA256 |
| --- | ---: | --- |
| `checkpoints/stable_audio_3_small_sfx.safetensors` | 2270384940 | `ed9cf1b6172f1a8c2921a9560c21109ff3239524563ced9dce6dcdef41e2f515` |
| `text_encoders/t5gemma_b_b_ul2.safetensors` | 1187264003 | `1e1eba25be8872edb0d3c6335c6658fd6388e7b14b60da6e454e404cfcd8150e` |
| `checkpoints/stable_audio_3_medium.safetensors` | 9222116660 | `48d9c65e290e7bcd5194e0633bfc2424a59ee9683f5c2d58762d997b7d8ce0b5` |

## 实际验收

```bash
node scripts/preview-copy.mjs 18640 .data
node scripts/trial-sfx.mjs http://127.0.0.1:18640 http://127.0.0.1:8189 small-sfx
node scripts/trial-sfx.mjs http://127.0.0.1:18640 http://127.0.0.1:8189 medium
npm test
npm run check
```

测试脚本拒绝向非 `.tmp/preview-*` 工作区写入。创建独立测试工程，生成木门敲击（3 秒）、雨夜环境（8 秒）、走廊脚步（5 秒），保存 prompt ID、任务 ID、种子、工作流哈希、文件哈希、耗时与自包含回放到 `.tmp/sfx-evidence/`。这不是完整声学 benchmark；非静音、正常解码与任务成功不能代替人工听感评审。现场结果及尚未覆盖项见 `docs/STATUS.md`。

2026-09-29 现场结果：两种模型各完成三段真实生成，均为 44.1kHz 双声道 FLAC，时长误差 <0.03 秒、非静音、无满幅削波。项目端到端耗时 Small SFX 6.055/2.040/2.027 秒，Medium 4.036/3.035/2.029 秒；包含加载与轮询，不作为严格速度排名。浏览器另完成一次 3.5 秒门铃生成、入库及播放。所有模型文件已通过 SHA256，原服务未重启，原工程未写入测试数据。
