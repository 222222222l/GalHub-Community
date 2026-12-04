# 内置 ComfyUI 工作流

入口：「工坊 → 模型路径 / 参数 / 检查」。模板在首次启动时自动安装，已有自定义配置在重启后保留。工坊的各用途默认值和所有单次生成窗口均列出全部已导入工作流（包括媒体 API），用户自行选择；分类只是目录信息。现有默认值保留，生成按钮不绑定固定模型名称。

封面、标题、UI 和区域布局也可独立选工作流。切片与标题提示词按本次用途应用；其他用途借用标题/UI 预设时不会强制走对应流程。输出尺寸仅在已映射控制项上修改；没有映射时沿用工作流图的设置。图片/音频/视频必须匹配实际输出格式，编辑所需的参考输入和容量仍需满足。旧的用途参考文件在高级设置的兼容折叠区保留。

## 模板与当前模型文件

采用 Comfy-Org/workflow_templates 官方模板，固定来源提交 a7acaf8cee9ccccdaf4b26ce04a9fced4c4d13de。工程将官方 UI 子图展开为可通过 HTTP 提交的 API 图，保留核心编码、采样与解码连接。

| 内置工作流 | 当前 H100 模型路径（相对 ComfyUI/models） | 适配 |
|---|---|---|
| [Qwen Image 2.1 编辑](https://github.com/Comfy-Org/workflow_templates/blob/a7acaf8cee9ccccdaf4b26ce04a9fced4c4d13de/templates/image_qwen_image_2_1_image_edit.json) | diffusion_models/qwen_image_2.1_bf16.safetensors；text_encoders/qwen3vl_8b_bf16.safetensors；vae/qwen_image_2.1_vae_bf16.safetensors | 单张参考图，画布跟随输入；25 步、CFG 1、Euler/simple；缓存开启；保存 PNG |
| [Krea 2 Turbo 文生图](https://github.com/Comfy-Org/workflow_templates/blob/a7acaf8cee9ccccdaf4b26ce04a9fced4c4d13de/templates/image_krea2_turbo_t2i_int8.json) | diffusion_models/krea2_turbo_int8_convrot.safetensors；text_encoders/qwen3vl_4b_bf16.safetensors；vae/qwen_image_vae.safetensors | 8 步、CFG 1、Euler/simple；可选 LoRA 关闭，模板内 TextGenerate 改为外部 Qwen3.8-27B 润色 |
| [MiniMax Music 3](https://github.com/Comfy-Org/workflow_templates/blob/a7acaf8cee9ccccdaf4b26ce04a9fced4c4d13de/templates/audio_minimax_music_3.json) | diffusion_models/minimax_music3_dit_fp32.safetensors；text_encoders/minimax_music3_text_encoder_pruned_bf16.safetensors；vae/minimax_music3_dav.safetensors | 本地生成，无需 Comfy Cloud 认证；30 步、CFG 1.7；分块解码，MP3 V0 |

路径选择器读取当前后端的模型枚举，不下载模型、不修改远端模型目录。文件存在只证明可找到文件，选择其他架构或任意重命名的模型仍可能在执行时报错。新机器需先在 ComfyUI 设置模型目录并安装对应节点。

默认背景为 Krea、立绘为 Qwen 编辑、BGM 为 MiniMax；保留用户原有非空默认分配。首次生成立绘须上传参考图，也可在素材卡改选 Krea 从文字创建第一张立绘。未自动启用每回合生成，以免无意排队所有素材。

## 提示词路径

手动素材生成与边玩边制作的自动素材任务都统一经过：

「工坊」与「连接设置」均提供“自动润色素材提示词”开关。默认开启；关闭后新任务直接使用原文，不调用润色模型。设置持久保存，已创建任务固定使用创建时的开关状态，重试不会切换；两种模式的缓存隔离。以下 Qwen 处理规则仅在开启时生效。Krea 没有独立负向通道，关闭润色时请直接在正向提示中写明排除要求。

原始提示词 / 负向要求 / 参考图上下文 → 本地 pi 的 Qwen3.8-27B（系统提示词见下表）→ 润色结果与画幅 → ComfyUI → 本地素材文件 → 镜头事件。

| 目标工作流 | 使用的系统提示词（prompt 目录，可直接编辑） |
|---|---|
| 含 `TextEncodeQwenImage21` 且本次无参考图 | `system_prompt_t2i.txt`：Qwen-Image 2.1 官方文生图改写模板，输出英文观察式画面描述 + `wh_ratio` |
| 含 `TextEncodeQwenImage21` 且本次带参考图 | `system_prompt_edit.txt`：Qwen-Image 2.1 官方编辑润色模板，输出编辑指令 + `wh_ratio` / `ratio_follow` |
| 其它工作流（Krea 2、MiniMax Music 3、自定义 API 图） | 代码内置的通用素材润色规则，维持原行为 |

字段含义、返回契约与自定义模板目录见 `prompt/README.md`。

两份官方模板就是系统提示词本身，按原文发送、不做拼接改写；本项目的差异写在 `galgame-runtime.md`（输出信封补 `negative` 字段、声明模型看不到参考图、逐字保留画面文字、背景默认无人物、立绘单角色等硬约束）与 `galgame-runtime-no-negative.md`（CFG 1 时把负向要求转写成正向描述）里，作为运行时要求放在用户消息开头，其后紧跟待改写的数据 JSON。改完这些文件下一个任务即生效，无需重启；文件缺失或异常简短时任务直接报错，不会退回旧提示词。

- 润色模型独立固定为 pi 中发现的 Qwen3.8-27B，不随剧本模型切换而改变；本机使用 sglang-qwen38。
- 官方模板返回的 `rewritten_prompt` 提交给正向提示词，`wh_ratio` 在用户没有手填输出宽高时按约 1 MP 吸附到工作流画布的合法档位（Qwen 预设即 32 的倍数、256–2048），`ratio_follow` 与无效比例沿用工作流保存的宽高；`negative` 进入负向框。返回值不是合法 JSON、多图任务丢掉 `<imageN>` 标记、或改写歌词时，任务失败且不提交 ComfyUI。
- 保留原意、明确画面文字、编辑保持项及 <image1> 等标记；无独立负向通道或 CFG=1 时，将负向限制转入正向描述。只做文本处理，不假称看到了参考图。
- BGM 默认纯器乐。歌词可单独填写且必须原样保留，不会被 Qwen 重写或凭空补出。Music 3 的 max_duration 是上限，模型可以提前结束。
- 润色失败会明确报错，绝不直接把未润色原文交给工作流。已有润色结果在重试中复用；命中素材缓存会复用先前已经润色的结果，不重复调用模型。
- 在队列任务中点击「原文 / 润色结果」查看两份文本、所用模板、官方判定画幅与最终输出像素。种子、原文、结果和模型来源持久化在任务文件中。
- 此功能覆盖所有 ComfyUI 素材提示词，不改变玩家自由行动或已提交剧本的原文。参考图文件、种子、模型路径和歌词不是需重写的提示词。

## 已完成真实联调

2026-09-25，经本机 127.0.0.1:8189 隧道调用 H100 ComfyUI 0.37.0：

- Krea 生成 1024×1024 晴日下午天文台 PNG，1,505,304 字节。
- Qwen Image 2.1 使用该图片作参考，仅改为金色黄昏，输出 1024×1024 PNG，1,870,524 字节。
- MiniMax Music 3 生成约 11.99 秒 MP3，379,637 字节；浏览器 readyState=4、无解码错误。短测仅将该任务时长设为 12 秒，默认值已恢复 60 秒。
- 三项任务均记录真实 Qwen3.8-27B 润色来源，并已绑定到“夏日工坊 · 官方模型联调”作品的两个镜头。原有作品没有改动。

单次联调不代表任意题材的提示词忠实度、人物一致性、音乐可循环性均有保证。音频已验证生成和解码，未对音乐审美或完全无人声做人工听审。Qwen 编辑当前内置单参考图版本；多图编辑可通过已有 API 工作流导入扩展。音乐不冒充环境音效，SFX 仍需单独指定工作流。

## 角色介绍立绘

在「故事」点击角色卡，顶部为立绘插槽，下方展开「生成 / 更换角色立绘」即可选择工作流并生成。首次推荐 Krea 2；Qwen 编辑需要上传参考图。角色任务无需先创建镜头，完成后自动绑定该角色，角色列表同时显示缩略图。立绘在角色级别独立保存，替换记录保存在 characterEvents；保存角色文字不会覆盖已有立绘，也不会自动覆盖镜头素材。当前示例为浅色实底 PNG，并非透明抠图。

### 原生透明表情差分

新增「Qwen Image 2.1 · 透明立绘差分」预设：LoadImage → Qwen 编辑编码/采样 → VAE 解码 → SaveImage。Qwen Image 2.1 原生支持 RGBA；提示词要求透明背景和人物保持项，不添加 RMBG 或其他抠图节点。能力说明见 [Qwen 官方仓库](https://github.com/QwenLM/Qwen-Image-2.1)。

在角色卡生成区域填写差分 ID（例如 smile）及名称（例如 微笑），选择透明差分预设并上传原始立绘参考图。提示词同时描述所需表情、原生透明背景和应保持的人物/服饰/姿势/构图。完成后差分单独保存在 portraitVariants，原始立绘不变，插槽下方按钮可切换预览；留空差分 ID 则替换原始立绘。

服务端验证实际 PNG 像素：必须为 RGBA，包含真实透明像素与不透明前景；纯白底、假棋盘格和完全空图不会作为透明差分绑定。预览的棋盘格仅是 CSS 背景，图像文件不会绘制棋盘格。模型生成的轻微半透明边缘保留，不额外抠图或修剪 Alpha；不同背景下的发丝边缘和表情一致性仍需作者检查。
