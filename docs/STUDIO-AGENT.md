# 游戏制作 Agent

外部 CLI 可通过独立的[项目 MCP 插件](PROJECT-MCP.md)读取当前工程，按授权编辑剧情或素材状态。


支持制作助手扩展的发行版中，管理员可在工坊卡片查看助手说明、权限范围、模型和制作方式，并打开助手调整。禁用会收起助手入口，后台仍有活动的助手任务时会提示等待。重新启用后可继续使用。工作区插件状态由管理员通过插件管理接口维护。

用户要求简易沉浸时，向 `game_immersive start` 传 `executionMode: "simple"`。它直连文字 API，保存剧情与已有素材绑定，回执 `media.status = "text-only"`。高级模式传 `"advanced"`；省略此字段的既有调用继续走高级路由。简易回合的媒体重试会给出明确提示。参见[沉浸入口说明](IMMERSIVE-MODE.md)。

## 全局和功能系统提示词

管理员从连接设置的“LLM 系统提示词”或工坊“全局与功能系统提示词”进入配置。每次请求提供引擎协议、全局提示和当前功能提示。功能项留空时仍应用全局内容，清空后保存即可移除自定义内容。作用范围包括常规文字、剧情续写、沉浸导演、制作助手、世界书、媒体提示词、翻译、剧本分析、构图识别和文本润色。

制作助手每个新轮次取得当前配置，临时切换模型仍沿用对应提示词。修改保存后从下一次请求生效。此配置保存在本机全局设置，权限沿用管理员设置接口。

NovelAI V5 可从外部媒体 API 配置后经既有 `game_media` 共享队列使用。当前支持文生图，Medium 固定 14 步、Euler Ancestral 和 UC。图像宽高为 64 的倍数，参考图输入会返回明确错误。额度查询由管理员配置界面发起，账户数据保留接口返回精度。


## 鉴赏预览样式边界（2026-11-16）

鉴赏内容可移动到独立子界面组件，不保证仍位于 `.ui-runtime-panel` 内；缩略图与音乐控件样式以 `.gallery-content` 为稳定范围，底图参与正常布局，局部表情补丁保留绝对坐标。该修复复用现有 game_ui 配置与资源，不要求助手重新生成、替换或重新勾选鉴赏素材。已生成的预览/HTML 是快照，需要重新创建才能获得新样式。

## 沉浸 CG 制作与工作流（2026-11-16）

战斗 CG 必须形成 `scene.media.cg`，不能用复用的空背景或 feedback 代替。沉浸导演读取不含密钥/图结构的 `workflowCatalog` 与默认 `mediaAssignments`，可用 `mediaWorkflows` 选择实际 ID；CG 按 CG 工作流独立排队，结果绑定原镜头并注册 CG 库。明确的作者 CG 制作要求在实际演出时缺计划会有界修复，持续遗漏则失败，不追加虚假的成功镜头。CG 完成后自动舞台不再叠加立绘；迟到结果不能覆盖作者已修改的构图。

沉浸 CG 将人物、敌人和当前背景作为分开的真实图像参考，按序编号；缺人物立绘时等待，不能静默降成文生图。Comfy 队列逐张上传本地参考并绑定远端名称；默认 CG 尺寸按工作流控制取 16:9，不继承方图或竖版立绘。Qwen 编辑指南是项目适配 Skill，官方两份模板原文和来源保留，不能称为官方 Skill。

## 沉浸选项复用（2026-11-16）

`game_immersive start` 与沉浸界面共用已有选项查找：普通选择命中保存路线后返回 `replayed:true`、原世界线和镜头，不调用文字模型或媒体队列，不要求有效生成连接。回放回执不得转为 `operation:media` 重新调度。只有新的行动/未制作选项，或用户通过 `/meta` 明确要求重演、重新制作或扩展分支时才进入导演生成。meta 携带 `choiceId` 时提供目标选项上下文，旧版世界线保留；指导不写入玩家对白。

已有分支的重做使用独立的 `/meta 重新生成选项 2 的后续内容`。普通按钮提交选项文字，草稿和附件继续留在输入框。恢复历史分支优先使用当前世界线，选项重排后可按原有且唯一的选项文字匹配保存的分支。

作者明确要求换历史立绘时，使用 `start` 并传入目标 `sessionId`、`fromTurnId`、当前 `revision` 及独立的 `/meta` 指令。导演从该镜头的角色和差分目录编排替换。回执 `committed` 且 `historyEdited:true` 表示实际落盘，`media.status:reused` 表示直接使用已有立绘。重复查询以相同世界线和镜头 ID 核对结果。

## 精修台音视频裁切边界（2026-11-16）

已保存的精修图片可以由作者在原生工程中明确采用到一个角色立绘、差分或镜头。保存候选和采用是两次独立操作。采用及撤回由引擎写入工程事件，预览与发布从同一工程读取结果；流程不调用模型。见[候选对比与采用](ASSET-WORKBENCH.md#比较精修候选并采用到剧情)。

人工精修台可通过 POST /api/projects/:id/media-trim 另存起止区间，engine.saveTrimmedMedia 保存派生素材、来源和 durable 事件；原分类、原文件和已绑定镜头保留。使用本地 FFmpeg / FFprobe，不占生成工作流或调用模型。输出素材与普通素材相同，可供后续 game_inspect / 素材绑定读取。

当前未为制作助手新增裁切工具，不把这一人工 HTTP 功能描述成 game_media 的生成参数。新增能力后应继续复用同一 engine 事务；界面实测因电脑操作工具停止而未完成，不能以单测或真实文件裁切结果冒充浏览器验收。

## 独立角色名字框与画布选区（2026-11-15）

游戏内 screens.ingame.elements 支持唯一 action=speaker 的角色名字框，其 asset、x/y/width/height、typography 与对白区域分别保存；显示当前说话人，label 只用于编辑标识。显式隐藏该元素也会关闭旧的内嵌名字框。助手修改名字框继续使用 game_ui，共享现有校验与素材引用，不新增工具。

前端批量编辑改用画布 Ctrl 点击和框选；替换窗口直接作用于选区。添加功能仅在缺失控件时提供明确恢复按钮；旧的全部图层清单和布局起点入口已移除。此轮为确定性交互修改，未新增模型调用验收。

## 尊重用户选择的工作流（2026-11-15）

助手通过 `game_immersive` 推进剧情时，同样遵循[沉浸模式的角色定声规则](IMMERSIVE-MODE.md)。已有角色的手动选声和参考录音优先于自动选声。

`game_media.workflowId` 可指定任意已导入工作流，`kind` 只决定素材归档和绑定，不根据工作流原分类限制。未指定时继承用户对应用途的默认值；标题继承独立的 `comfy.assignments.titleArt`，未设置时保留旧标题默认。不要擅自换用内置模型。手动工作流优先于角色固定声线的工作流 ID，音色和种子仍继承角色契约。自动配音保持原声线选择。

普通图像工作流制作 UI/标题时使用纯白背景，原生透明工作流才要求 RGBA。工作流未映射宽高时不要强设尺寸；需要编辑/多图参考时先检查参考映射和容量。沉浸模式同样遵守所选工作流，缺少编辑能力应提示配置，不能静默替换。实际输出类型不符会报错，不改变素材用途来伪装成功。

## 继承本地 pi 与独立 API（2026-11-15）

工坊的常规文字来源可继承本地 pi 默认设置、指定 pi 模型或单独配置 API。`modelRouting.assistant/immersive.transport=pi-local` 直接继承本地 pi；null 跟随常规默认；显式 pi 仍固定服务商/模型；API 功能使用独立保留的 `apiProvider` 协议和 API 参数，即使常规默认已切到 pi。助手的 HTTP 工具协议仍限 OpenAI Chat。不要把 Vertex 模型填成 API 模型 ID 冒充同一连接；以实际 turn.model 为准。配置不属于剧情数据，也没有开放给应用内助手修改。见 [模型路由说明](MODEL-ROUTING.md)。

## 子界面编排与鉴赏选择（2026-11-15）

`game_inspect section=ui` 返回六个画面的配置、可用动作与模板。`game_ui.config.screens.save/settings/gallery/credits` 可分别编排存读档、设置、鉴赏和制作名单。`menu-panel/menu-title/menu-close` 是外框、标题和关闭；旧 `menu-content` 保留兼容。内部可用 `slot-1..12`、`settings-tab-*`、`setting-*`、`gallery-tab-*`、`gallery-items`、`gallery-card`、`credits-body` 独立编排，各功能组件每页只能有一个。`componentStyle` 支持独立 hoverAsset/selectedAsset/trackAsset/thumbAsset、颜色、边框、内距、滑块/轨道尺寸和鉴赏列数/间距/图片高度；批量换图应保留 ID、action、文字和几何。`menus.slots` 为 1–12，`menus.credits` 是制作名单正文。对象字段合并、elements 数组整组替换，修改前读取并保留其他元素。预览、回放、HTML 与工程包共享结构。

`gallery.mode=selected` 配合 `selection` 稳定条目 ID 选择展示内容；新工程默认空选择，旧配置缺少 mode 时兼容自动收录。额外项目图片/音频用 `gallery.items`，条目 ID 格式为 `portrait|cg|backgrounds|bgm:pick:<文件哈希>`，资产必须属于当前作品；配音和音效保留实际类别以遵循独立导出开关。CG 仍遵循剧情解锁。勿把鉴赏选择当素材删除。

## 独立音频压缩与预设字体（2026-11-15）

`game_export.options.voiceAudio` 与 `bgmAudio` 各自接受 `{format:"original"|"mp3",bitrate:64,mono:true}`；码率可取 32/48/64/80/96/128/160/192/256/320 kbps。轻量默认配音 64 单声道、BGM 96 保留声道，均衡 96/160；布尔 `voices/bgm` 仍控制是否带出。不要关闭声音冒充压缩；ready 后读 `report.audio.voice/bgm` 的实际大小与项数。编码器缺失应说明，不能假称已压缩。工具、CLI、HTTP 与界面共享实现，原音频及完整工程包不变。配置与验收见 [游戏导出](GAME-EXPORT.md)。

`game_style.fontFamily` 可选 `sans-serif/serif/rounded/monospace/kai`，模板会保留自身对白类别；fontId 仍可选择内嵌字体。长标题适配是播放器呈现行为，不改写保存的标题或字体参数。

## 轻量 HTML 导出（2026-11-15）

`game_export format=html operation=start` 使用最近读取的 `revision`，可传 `sessionId` 与 `options`。用 `operation=get taskId=…` 查询；`list` 找回最近记录；`cancel` 取消独立任务。与界面/HTTP 共用服务，聊天停止不会取消已提交导出。ready 才能交付 `downloadUrl`、`outputPath`、`bytes`；失败原因保留在记录。省略 operation 兼容旧直接链接，`format=package` 仍导出完整可编辑备份。

`options`：`preset=original|balanced|light`；`voices/portraits/backgrounds/bgm/sfx/gallery` 均为布尔开关。`background` 与 `portrait` 分别支持 `{format:"webp"|"original", quality:30..100, maxEdge:0|256..8192}`。轻量预设改变画质参数，界面另默认取消鉴赏库；声音默认保留，需要明确取消。局部差分/基底保护像素尺寸。配音/BGM 的独立 MP3 选项见上文，SFX、UI 与动态 PSD 保留原样。所有变换只作用于产物，不更改原素材、剧本和修订。WebP 需可选本地 Python/Pillow，缺失应说明并改用用户选择的原画质。

正式服务器默认文件夹为仓库 `outputs/games`（环境变量 `GAL_STUDIO_EXPORT_DIR` 可覆盖），隔离副本为自身数据目录下 exports。浏览器另存副本遵从自身下载设置。界面发布先顺序保存剧本、舞台、UI、精修、对白及动态立绘与表单草稿，错误直接显示在导出窗口。CLI 使用 `node scripts/game-tools.mjs call --project <ID> --tool game_export --input <参数JSON文件>`；参数文件例如 `{"format":"html","operation":"start","revision":64,"sessionId":"真实ID","options":{"preset":"light","gallery":false,"voices":true}}`。用实际修订号和世界线 ID，查询状态后再给出下载链接。

## 原生裁切与 RMBG 2.0 优先（2026-11-15）

`game_portrait_crop` 已改为引擎本地 RGBA 像素裁切，不调用 ComfyUI，不重绘/缩放/填背景；检查 ready、`crop.hasTransparency` 与头顶/手部边界。裁切不二次抠图，必要时先 `game_portrait_matte portraitPurpose=design` 处理全身原图，再裁切。默认首选 RMBG-2.0；BEN2 仅在明确要求 `model=BEN2` 时使用。完整边界、透明通道修复及 Hydrogen 离线 ComfyUI 验收见 [原生裁切说明](NATIVE-PORTRAIT-CROP.md)。

## 抠图默认与任务回执（2026-11-15）

自动立绘、独立抠图和原图裁切均默认 BEN2，工具说明及任务的 `matting.model` 显示实际模型，不以 `galhub_rmbg_cutout` 节点 ID 推断版本。已知内置旧 1.4 预设迁移为 BEN2，历史快照不重写；旧自动抠图重新提交时要求新建 BEN2 任务，远端已有任务仍可恢复查询。本机 Easy-Use 默认也改为 BEN2，RMBG 2.0 已从魔搭补齐并实际验证。详见 [本机修复与证据](RMBG2-REPAIR.md)。

## 多 LoRA 与沉浸主动表情（2026-11-15）

沉浸导演的角色生成与表情规划走共享 MediaQueue：新角色自动补立绘，显著情绪缺少现有差分时每轮最多生成 2 个，先等待基底，再参考编辑，完成后绑定原镜头。声线资料不要求先手工框选脸区；已有有效面区才使用局部 patch。工坊的图像和 MiniMax 视频 LoRA 可配置最多 5 项独立权重并搜索本地文件；详情见 [LoRA 配置](LORA-STACKS.md) 与 [沉浸模式](IMMERSIVE-MODE.md)。

服装、腐蚀、装备与姿态变化使用 `game_media` 的 `portraitPurpose: "full-variant"`，并传 `variantId/variantLabel`。沉浸导演可输出 `fullPortraitVariants`。Qwen Image 2.1 默认引用该角色全身透明设定图，使用完整画幅，成品通过 PNG Alpha 校验后进入差分槽。历史脸部贴片与完整立绘的类型分开核对。

完整差分生成后会得到半身演出裁片。选择已有完整差分即可使用半身，修正历史取景通过 `game_immersive` 对指定镜头发送独立 `/meta`，沿用原差分 ID。作者明确要求全身入画时，为目标演员设置 `portraitFraming: "full"`。

## 通用素材工作台（2026-11-15）

「界面」页新增项目/目录/类型素材层级、所有媒体拖放，以及人工裁剪/魔棒/套索精修和图片图层 PNG 合成。保存统一经过 engine 的 `saveEditedImage`，保留来源与 revision、角色绑定检查。此为浏览器人工像素工具，当前助手没有鼠标像素绘制工具；素材生成和已有绑定仍复用原工具。使用及验证边界见 [素材工作台](ASSET-WORKBENCH.md)。

精修支持滚轮/按钮缩放与抓手平移，上下工作区可拖动分割。角色生成由共享队列区分原生 Alpha 与后处理抠图：不支持原生透明的模型使用均匀白底或明确黑底，避免向 Krea2 追加透明背景/棋盘格。助手与沉浸生成自动沿用该策略，无需另造生成工具。

## 沉浸互动工具（2026-11-15）

新增 `game_immersive`，与沉浸界面共用持久请求、导演校验、分叉和媒体队列。`operation=start` 需要 `revision/sessionId/requestId/text`，可带 `opening/fromTurnId/choiceId`；普通 text 是主角行动，可在同一条剧情后接 `/meta` 作者指导。主角原文写入剧本，指导独立保存并安排制作。start 返回异步请求 id，使用 `get` 查询，`committed` 才表示文字已持久化；媒体由返回 jobs 的真实状态判断。`list/cancel/media` 分别用于读回、取消未提交互动和补媒体调度。身份使用认证 owner，不接受工具参数伪造，跨项目遵循原沙箱。停止/失败不回滚既有剧情。模型连接不被工具修改，首次使用需要真实文字模型。

模型分配统一在「工坊 → 按功能分配模型」配置：`settings.modelRouting.immersive/assistant` 为 `{transport:"api",model}` 或 `{transport:"pi",provider,model}`，null 取消该覆盖，未提交的项保留。API 复用默认连接，不复制密钥。助手本轮显式 pi 选择优先于工坊助手配置；工坊配置优先于普通文字默认连接。助手选择不会改动沉浸配置，info 和实际请求使用同一个解析器；沉浸回执保留实际模型。

本地图像和文本参考从沉浸输入框上传，不把 base64 塞入助手工具。CLI 使用 `scripts/game-tools.mjs call --tool game_immersive --input <JSON文件>`，完整参数、已验收范围和限制见 [沉浸模式说明](IMMERSIVE-MODE.md)。

## 供应商、章节与数值玩法（2026-11-14）

制作模型下拉显示 `pi · 供应商 · 模型名`，可点「刷新模型」重新读取本地目录。发现使用 pi SDK 的认证可用模型与显式配置供应商目录，保留自定义模型回退；不会读取扩展或向浏览器返回凭据。Vertex 在 Windows 复用已有 gcloud ADC 与活动项目，显式环境配置优先；模型调用子进程沿用服务的代理参数。目录可见不等于各模型远端权限和额度均通过，调用失败会保留真实错误。

原生镜头使用 `chapter`（章名）、`chapterEnd`（本章收束）组织章节，与世界线、素材目录及旧状态变量 `chapter` 独立。`game_scene_write`、`game_scene_sequence` 的 shots/defaults、手写镜头、导入分析与剧本 JSON 均支持章名；`game_inspect section=chapters/scenes/scene` 可读回。先规划每章目标、冲突、转折和收束，通常 4–9 镜、尽量不超过 10 镜；完整保留连续冲突和选项的直接结果，不机械按数量切断。没有提供章名时沿用当前章，显式收束后开启新章；超长章在章节目录和序列预编排回执中提示核对。旧工程不会被自动改写。

工作区管理员在工坊安装「回合制守点战」后，制作助手可用 `game_inspect(section=help)` 从 `capabilities` 读取参数及命名结果，再用 `game_inspect(section=mechanics)` 取得当前绑定。通过 `game_mechanics(revision,config)` 保存实例的镜头、依赖版本、作者参数及三个结果出口。省略 `modules` 保留绑定，显式传入时完整替换。作者可在「状态 → 编辑绑定 → 试打当前配置」复核改动。示例工程见[山口值守](../resources/acceptance/g2-holdout-project.json)。

「状态」是独立的玩法设置工作区，支持同时添加好感度、SAN 等自定义数值，配置初始值、范围和显示开关。`game_inspect section=mechanics` 读取完整配置；`game_mechanics(revision,config)` 保存同一套配置，CLI 使用相同工具。config 的 stats/changes/triggers 是完整替换数组，先读后写并保留用户已有系统；服务端校验工程权限、修订号、数值键和镜头/选项引用。

- stats：`key/name/min/max/initial/visible`。数值自动限制在上下限内。
- changes：`id/name/enabled/event/sessionId/turnId/choiceId/updates`。event 为 enter 或 choice；choiceId 使用真实选项 ID。updates 中的 `operation=add/set` 分别增减或设值；一次规则可更新多个系统。
- triggers：`id/name/enabled/sessionId/match/conditions/target/ending`。可省略生效 sessionId 表示所有世界线；match 为 all/any；条件 operator 支持 gte/gt/lte/lt/eq/ne。target 为已有 `{sessionId,turnId}`，或提供命名 ending，二者择一。按数组顺序优先匹配，每条条件路线每次游玩触发一次，防止循环跳转。

数值运行态独立于作者的 scene.stateDelta。进入镜头/选择选项才结算，重绘不结算；普通回看不重复累计，重新选择历史路线应读档或开始新游戏。发布预览与离线 HTML 共用求值器、HUD、条件路线与结局弹层；快存和普通存档保存数值、已结算项和已触发条件。新游戏重置，跨路线读档完整恢复。条件路线目标即使没有普通选项连线也随 HTML 收集剧情和素材。工程包保存可编辑配置；源文件工程使用其自身变量命令，不套用原生镜头数值机制。

## 原生阅读界面与通用模板

原生发布预览及 HTML 默认提供阅读、声音、显示设置，偏好由玩家在浏览器保存。UI 编辑器的「应用通用 Galgame 模板（当前画面）」可应用标题或游戏内模板，支持撤销并通过原有 game_ui 配置事务保存。助手仍使用 game_ui 的 screens 元素与既有 action 字段；history 代表「回想」，quicksave / quickload 共用一个覆盖槽，save / load 为普通独立槽位。不要为了添加设置而覆盖已有图片与布局；没有自定义入口时播放器补齐默认按钮。姓名牌独立于正文排版。外部兼容源场景运行时暂不包含这套设置界面。

## CG 与鉴赏

特殊插画使用 game_media kind=cg；game_stage 的 background 接受 CG，actors=[] 表示独占画面。game_inspect ui 同时返回自动鉴赏清单；game_ui.config.gallery 管理栏目和条目覆盖，screens 元素可绑定 gallery / gallery-portraits / gallery-cg / gallery-backgrounds / gallery-bgm。替换 UI 素材时保留元素 ID、action 和布局。CLI 使用同一 game_inspect/game_ui 协议，详细字段与原生发布边界见 [GALLERY.md](GALLERY.md)。

## 分支背景验收

- 分叉保存的是当时的剧情快照。之后给父世界线补背景，不代表已有分支的共通镜头已更新。制作完成时应逐世界线检查 resolveStage 的实际背景（含逐句镜头），不能只检查素材库里有图。
- 发布预览显示当前世界线，并提示其缺背景镜头；显式空背景依然有效，不会自动继承另一分支。要同步共通背景时先核对镜头 ID、正文与场所，再按最新 revision 仅修改目标 composition.background，保留角色位置、音轨和分支差异。
- 2026-11-12 已修复当前作品三条分支的 12 处共通背景绑定；验收见 outputs/2026-11-12-preview-background/verification.json。

## 使用方法

1. 在「连接设置」配置模型，助手默认跟随连接设置：OpenAI Chat 协议直接使用配置的 HTTP 模型及 tools/tool_calls；例如本机已接入的 `qwen3.8-flash`。显式选择下拉列表中的 `pi · 模型` 时使用本机 pi，保留原 SDK 路径。其他 HTTP 协议尚未接入助手工具循环；pi SDK 已验证版本为 `@earendil-works/pi-coding-agent 1.1.0`。
2. 点击顶部 **✦** 或右下悬浮球，输入自然语言。Enter 发送，Shift+Enter 换行。拖动窗口标题栏移动；点击减号最小化，悬浮球也可拖动。位置和最小化偏好只保存在本浏览器。
3. 默认是「当前项目沙箱」。管理员点击「新对话」后可选择「所有游戏项目」并确认；对话建立后范围不可修改，模型不能自行授权。编辑者只能建立当前项目对话，访客无助手入口。
4. 发送前自动保存当前编辑器草稿；保存失败或冲突时保留输入。运行中可继续查看页面或最小化。若你同时产生了新草稿，助手不会自动覆盖，先处理草稿再点「同步工程到编辑器」。
5. 过程区按时间顺序保留公开模型文字、工具参数、结果和修订号，显示模型请求 / 工具调用进度；失败和次数耗尽后仍可排查，轮询不会重置工具卡展开状态。HTTP 按每次响应展示，pi 使用公开文本增量，不展示私密推理。以**服务端回执**和工程实际状态为准，不将模型文字中的“完成”当成执行证据。停止只中断后续步骤，已提交修改、素材及发布任务保留；任务需分别使用 game_job / game_webgal_publish 取消。发布 ready 后，工具回执下显示真实 ZIP 下载按钮。

对话保存在实际数据目录的 `studio-agent/chats/`，按登录凭据和项目隔离，刷新后可恢复；不进入工程导出和 Git。管理员轮换登录 Token 后使用新的凭据身份，不自动继承旧身份的聊天记录。模型最多每轮调用 32 次工具，单轮超时 5 分钟，每个对话最多 100 轮，之后新建对话。历史恢复采用对应协议的真实模型消息和工具回执；HTTP / pi 格式隔离，最多保留最近四轮且限制大小；更早的上下文通过工程查询恢复。

## 制作内容与工具选择

### Galgame 界面设计技能（按需加载）

仓库内置 skills/galgame-ui-design/SKILL.md，应用内制作助手在收到游戏 UI、标题菜单、对白框、布局审美或完整游戏制作任务时自动加载；普通配音、剧本等操作不额外消耗该技能的上下文。开发 Agent 可单独读取参考案例与布局手册。

制作新整套 UI：先调用 game_inspect(section=ui)，阅读 authoring.presets、styleRecipes、componentSizes 和当前 revision，再调用 game_ui(revision, designPresetId)，并搭配 game_style(revision, presetId, fontId?) 同步全局对白框、角色名配色与字形。内置 13 套原创质感方案覆盖五大维度：偏可爱（sugar-ribbon 奶霜丝带、soda-pop 汽水波普）、偏高级（velvet-gilt 丝绒鎏金、ivory-editorial 象牙画报）、偏中性（swiss-mist 雾灰建筑、graphite-slate 石墨中立）、偏诡异（uncanny-abyss 朱砂怪谈、clinical-glitch 阈限档案）以及题材经典（summer-air 海风诗意、soft-romance 暮色蔷薇、analog-mystery 模拟悬疑、ink-noir 纸墨叙事、retro-terminal 霓虹终端）。应用预设使用现有 UI 事件事务与权限校验；会重新布置标题、游戏内画面和主题，但保留原有封面与鉴赏。若已有精修画面，仅提供 config 做局部更新，切勿强行套预设。

game_ui 可同时传 designPresetId 和 config，后者的字段覆盖预设以适配具体作品。screens.title.elements / ingame.elements 仍是数组整体替换；不能把剧情分支选项当作常驻 UI 按钮。对白区域使用 kind=text/action=dialogue，元素 typography.fontFamily 支持 sans-serif / serif / rounded / kai / monospace 五类字族；正文的全局字号、颜色、角色名配色、字距、行距与离线嵌入字体（noto-sans-sc / noto-serif-sc）使用 game_style。

game_inspect(section=ui) 和 game_ui / game_style 写入回执会提供 designAudit（非阻断的布局与颜色预检）。其 pass 只表示没有检测出确定的按钮碰撞、对白遮挡或实色对比度错误，**不代表图像美术质量已合格**；生成 UI 素材与整部作品的截图、亮暗背景、长文案、窄屏及按钮功能仍须人工预览。完整提示词模板与色票手册见 [ComfyUI 提示词与色票全集](../skills/galgame-ui-design/references/comfyui-prompts-and-palettes.md)，视觉参考与样本依据见 [设计案例](../skills/galgame-ui-design/references/design-sources.md)。

新作品默认使用现有镜头、世界线、舞台、音频和 UI 工具。`game_inspect` 的摘要提供 `content.kind`、原生镜头数与场景数；不要仅因用户提到特效或变量就另外新建兼容工程。原生已有同类能力时直接复用。

只有需要导入或维护已有场景工程时才使用 `game_webgal_script` 和场景发布工具。纯场景工程的镜头编排、原生 UI、逐句音频接口会明确拒绝，避免修改后预览不生效；媒体生成仍使用共用素材队列，生成后绑定至场景。混合工程先明确编辑哪份内容，两份数据均保留。单文件 HTML 导出针对原生镜头；场景内容发布为含运行时的网页 ZIP，完整工程包保留全部内容。

批量音轨、节点分组和配音分类的操作与边界见 [批量制作说明](BATCH-AUTHORING.md)。

## 标准化工具与 CLI

| 工具 | 操作 |
| --- | --- |
| `game_inspect` | 项目摘要、角色、世界书、镜头目录 / 详情、素材、任务、工作流、UI、工具说明 |
| `game_project_update` | 作品名称、世界观、风格 |
| `game_character` | 单个角色新增 / 更新，保留已有立绘 |
| `game_scene_write` | 编写镜头、对白、选项、结局、出场人物 |
| `game_branch` | 分叉、改名、回退、删除镜头、恢复点 |
| `game_shot` | 拆分 / 合并镜头并迁移段落媒体 |
| `game_stage` | 背景、立绘、位置、缩放、旋转、镜像、音乐和音效 |
| `game_asset_update` | 单个 / 批量素材名称、类别、目录及音量；仅当前项目、同媒体类别转换 |
| `game_story_batch` | 节点批量音轨 / 动画转场、可逆镜头分组和拆包；一个修订原子提交 |
| `game_audio` | 逐句配音 / BGM / 音效绑定与移除 |
| `game_style` | 全局对白预设同步、字体、字号、角色名颜色、字距、行高、不透明度、位置与缩放 |
| `game_ui` | 标题、主题、菜单、按钮与画面元素配置 |
| `game_media` | 图像、视频、音乐、音效、配音异步生成 |
| `game_job` | 授权范围内的任务查询、取消、重试 |
| `game_projects` | 工程目录；全项目授权下新建作品 |
| `game_episode` | list/save/check/freeze；稳定镜头范围、检查报告与不可变章节版本摘要 |
| `game_export` | 固定修订后台 HTML / 工程包；episodeId + versionId 导出冻结章节 |
| `game_webgal_script` | inspect 读取文件/资源引用；validate/propose 检查和文本/动画提案；rename-resource/rename-scene 引用感知改名提案；bind-asset 当前项目素材绑定提案；apply 原子保存 |
| `game_webgal_publish` | start/get/list/cancel；与发布窗口共享固定修订任务、状态和下载产物 |

工具目录与参数规范：`node scripts/game-tools.mjs list`。CLI 与 HTTP / pi 助手共用相同 JSON Schema、权限和事务检查；不需要额外的 MCP 服务。

创建一个 UTF-8 JSON 参数文件 `inspect.json`，内容为 `{"section":"summary"}`，然后执行：

```sh
node scripts/game-tools.mjs call --project <项目ID> --tool game_inspect --input inspect.json
```

默认使用 `workspace.local.json` / 环境变量的端口和固定管理员 Token 文件。可传 `--url`、`--token-file`、`--chat`、`--request-id`；只有显式 `--scope all` 才创建全项目对话。复用相同对话和 request-id 不重复提交同一请求。远程地址必须 HTTPS；Token 不放命令参数值、不打印。工具成功返回 JSON 执行记录。

系统提示词由 `server/studio-tools.mjs` 的 `studioSystemPrompt()` 生成，工具定义位于同一文件。每轮注入当前作品、真实角色 / 世界线 ID、修订号和编辑器选区；详细镜头与素材按需查询。pi 保留原有的一次修复；HTTP 最多 20 次模型请求、32 次工具调用，按真实错误回执修正，不无条件重放写入。失败步骤仍显示在记录里。

素材生成后，使用 `game_inspect assets` 取得真实 assetId，再通过 `game_webgal_script bind-asset(revision,assetId,path)`、apply 将素材加入 WebGAL 资源，之后编辑场景引用。同路径覆盖必须显式 replace=true；跨项目素材、类型不匹配和哈希损坏会被拒绝。任务状态附 phase/updatedAt；未经重新查询的回执仅代表提交时快照，不能据此推断同时运行数量。

当前边界：不是任意系统 shell，也不替代源代码编辑器。世界书完整生成 / 应用、Live2D 训练、本地文件上传、连接配置与认证管理仍使用原有面板。视频目前只进入素材库。自然语言质量取决于所选模型；确定性权限检查和真实工具回执独立于模型是否正确理解指令。

## 实现契约

目标：在编辑器中用手机聊天式气泡交谈，驱动已配置模型完成当前游戏工程的常用制作操作。窗口可拖动、最小化为可拖动悬浮球；对话和工具结果由服务端保存。自然语言输入不限制为快捷命令。

执行形态：用户触发的单 Agent 工具循环。工作室负责权限、项目状态、工具执行与持久化；HTTP 路径由 providers 请求模型并串行执行结构化工具；pi 路径由独立 Node 子进程嵌入本机 SDK。没有第二个规划 / 审核 Agent。标准化 JSON Schema 工具同时供 pi 和命令行桥使用，避免模型生成任意 HTTP 路径、脚本或工程文件。

默认范围为绑定的当前项目。每次工具调用都由服务端检查目标工程、素材、任务和修订号；`cwd` 只是工作目录，不作为安全边界。管理员可在创建新对话时明确选择所有项目；该权限只扩展游戏工程访问，不授予系统文件、任意命令、认证、密钥或服务配置访问。pi 的内置文件 / shell 工具、用户扩展、技能和外部上下文不加载。这里的沙箱是制作工具的能力隔离，不宣称是 OS 容器。

状态：对话绑定创建者、项目和不可变权限范围；聊天记录独立于作品导出。发送前保存编辑器草稿，失败则保留输入。执行中产生新草稿时不强行刷新覆盖；工程更新使用修订号，冲突必须重读后决定。服务重启将未完成轮次标为中断，不自动重放写操作。取消停止后续工具，已提交工程事件和已排队媒体任务保留。

上下文：系统提示词说明工程 / 世界线 / 镜头 / 素材的数据关系、当前项目和选区、权限、操作步骤、ID 与修订号规则、素材异步生成规则、失败修复和成功验证。工具返回精简 JSON，复杂详情按需查询。对话历史限量注入；不会把整部游戏和所有素材每轮塞进提示词。

最小验证：隔离项目内读取 → 创建角色 → 编写镜头 → 读回结果；跨项目调用、素材和任务越权必须拒绝；错误修订号不得覆盖；未授权用户不能读取其他人的对话；取消 / 超时 / 重启不得重放写入。UI 验证拖动、最小化、恢复、气泡、工具结果与未保存保护。全套 `npm test` / `npm run check` 后更新正式服务，保留环境与数据。

模型验收与确定性测试分开：fixture 只证明权限与执行链路，不能证明模型理解质量。真实 HTTP / pi 验收仅在隔离工程副本运行并记录具体模型、任务结果和失败；未验证的模型不宣称可靠率。

本机 pi SDK 的版本和声明为实现依据；上游参考：[SDK 文档](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sdk.md)。

## 实施步骤

1. 制作工具目录、权限边界、提示词和命令行桥。
2. pi 子进程、聊天持久化、任务状态与取消接口。
3. 浮动聊天 UI、编辑器上下文与草稿保护。
4. 权限 / 工程事务 / 中断恢复测试、隔离交互与真实 pi 验收。
5. 更新使用说明、验证记录与正式服务。

## 2026-11-08 Flash 验证结果

用户要求“完整可玩作品、工程文件和直接可玩的 HTML”时，不能仅以素材任务 ready、源码写入成功或测试通过作为交付。原生单文件 HTML 与 WebGAL 发布包是不同产物，不自动互转。需要核对当前项目及格式、实际非空分镜/场景、每个选项的目标、所有结局、媒体引用、存读档，以及能恢复继续编辑的 `.galgame` 工程；交付明确可打开的文件链接，并在正式工作台选择对应作品。WebGAL 源码存在不代表原生镜头存在，空原生世界线也不能作为有剧情的 HTML 导出依据。

本次后续补正另外完成原生短篇《雨停前的失物招领 · 完整版》，包含 8 个独立镜头、90 段独立对白和两结局，并交付内嵌素材的 HTML 与工程包。该补正由 Codex 直接编写和编排，不能计为 Flash 自主完成。验收边界和正式导入结果见 [实施状态](STATUS.md)。

后续从零 Demo 与本地 ComfyUI 验收新增素材绑定、空工程提示及场景目录保护，测试数增至 271；其中发现并记录了需要人工路径修正的失败，不据前一组四轮通过推断完全自主能力。参见 [从零 Demo 记录](DEMO-EVAL-2026-11-08.md)。

实际使用已接入的 `openai-chat / qwen3.8-flash`，独立副本完成资源改名、动画/场景修改、后台发布及发布读回 4 轮，共 24 次工具调用。原文与资源哈希保留、引用同步、发布修订和 ZIP 清单全部通过；内置浏览器确认真实下载按钮并完成下载。确定性测试 269/269 通过。

首次直连超时，启用本机已有环境代理后成功；正式 14311 已使用 NODE_USE_ENV_PROXY=1 更新。单轮约 105–267 秒，暂未验证长篇、多语言或完整演出恢复矩阵。网络要求、复跑命令、用量和证据边界见 [详细验收记录](ASSISTANT-EVAL-2026-11-08.md)。开发入口见 [agent.md](../agent.md) 和 [项目开发 skill](../skills/agentic-galhub-dev/SKILL.md)。

## 2026-11-08 完整交付补齐

新增 `game_portrait_matte`（角色/差分独立本地抠图）与 `game_voice_translate`（对白/音色翻译）；`game_media` 贯通 variantId、variantLabel、removeBackground、caption、lyrics、durationSeconds、sourceText 和 enhancePrompt。检查角色返回原图与差分的文件名和 Alpha 信息。失败跟踪按 lineIndex / variantId / kind 区分，避免一个差分成功掩盖另一个失败。

ComfyUI 的 RGB 角色生成默认在同一任务快照追加本地 BEN2（优化前景开启），保存抠图前原图，最终保存节点输出作为立绘。原生透明工作流保留原流程；有残底时可强制 removeBackground=true。本地素材哈希引用会上传为图像或音频参考。API 图片显式自动抠图暂不支持，可生成后独立处理。

真实 qwen3.8-flash 调用完成三角色基础立绘调度、部分差分和 51 句日语译稿；批量差分遇到修订冲突与请求预算耗尽，原生透明差分出现无效 Alpha 和紫色残底。Codex 通过共用接口补齐、重生成并绑定，不能作为模型全自动制作通过证明。用户明确选择日语角色配音，中文正文保留。本地 Irodori TTS 生成 51 句，YUE2 生成无歌词音乐，全部世界线绑定共 105 个角色对白实例。完整验收与默认要求见 [交付标准](COMPLETE-DELIVERY.md)。

## 2026-10-24 验证结果（历史）

后续修复：助手模型默认“跟随连接设置”，同一聊天下一轮直接使用最新 pi 配置。主动指定的模型只覆盖助手选择；保存连接设置刷新模型目录，bootstrap 也重新读取本机 pi 模型列表。`game_job retry` 与生成队列共用最新连接，返回 `retryMode`（恢复原任务 / 重新提交 / 切换当前服务）。相关热更新回归见 `test/live-settings.test.mjs` 和 `test/comfy-retry.test.mjs`。

已完成上述五步。确定性验证：192 项项目测试通过，包含 9 项制作助手 / 浮窗测试；离线契约、模块语法与 diff 检查通过。CLI 通过真实本地 HTTP 认证、项目工具查询和结果回执验收。

真实模型为本机 `sglang-qwen38 / Qwen3.8-27B`，pi SDK 1.1.0；全部写入发生在 18691 工程副本。最初测试发现两类问题：合成历史让模型用文字模拟工具执行；同轮连续写入沿用旧 revision，并错误声称失败写入已完成。修复为恢复实际 pi 消息 / 工具回执、服务端可信执行记录、冲突的一次有界修复和未完成状态。失败轨迹保留在 `.tmp/studio-live-eval-before-repair.json`。

修复后两次独立三轮验收均通过实际工程校验：角色与三句镜头创建；精确修改一句对白并保留两句旁白、写入字号与颜色；跨项目修改被拒绝且目标工程未改变。第一组耗时约 7.3 / 8.7 / 3.7 秒，第二组约 8.0 / 5.8 / 3.6 秒。证据 `.tmp/studio-live-eval-pass-1.json`、`.tmp/studio-live-eval.json`。这些是定向开发验收，不是盲测基准或其他模型可靠率保证。

浏览器验证窗口拖动、悬浮球拖动 / 恢复、位置与聊天刷新恢复、390px 窄屏边界、切换作品后的聊天隔离、真实任务停止、工具记录和工程改名同步；页面脚本异常 0。自动文件选择受 Chrome 扩展文件 URL 权限限制，验收使用文本 Token 登录。截图 `.tmp/studio-agent-window.png`。

正式服务使用当前本机配置的 14310，已更新并验证新接口与静态资源；原 3 个工程、连接设置和认证文件保持不变。回执 `.tmp/studio-service-receipt.json`。未调用媒体生成或真实付费外部服务，未在 Linux 上执行本轮测试；仅本机 Windows / Node 24 与上述模型有 live 证据。
# Carbon 接入与后台恢复（2026-11-11）

Google 官方 OpenAI 兼容地址使用 `https://generativelanguage.googleapis.com/v1beta/openai`，模型 ID 必须以真实 models/生成响应核对。官方 Google 地址默认采用 SSE；其他服务可通过高级参数 `{"stream":true}` 开启。流式工具只在响应完整结束后执行；签名保存在服务端协议历史，不在前台展示。

连接设置新增：

- **联网检索**：默认关闭，开启后 HTTP 与 pi 助手共用 `game_research`，查询公开资料摘要与链接，不具备任意网络/文件/shell 权限。
- **后台响应重试次数**：默认 3，可设 0–8。HTTP 对网络、429、500/502/503/504 和中断流进行退避重试，尊重 Retry-After（最多 60 秒）；401/403、参数/协议错误不重试。只重试未完成的模型响应，不重放已提交工具。请求计数包含重试，前台显示每次原因与等待时间。pi 使用 SDK 对应的 agent-level retry，不叠加 provider-level retry。
- **上限测试**：默认关闭，仅显式开启时移除制作助手单轮时限、模型请求和工具次数上限。保留手动取消、修订/权限检查、输出大小及外部供应商限制。当前测试工程开启，不代表产品默认无限执行。

`game_scene_write(mode=append, entryChoice=选项ID或文字)` 连接分支第一镜头；后续连续镜头省略。`game_inspect(section=playback)` 读回真实目标与可达结局，不能只凭世界线已创建判定可玩。选项 ID 仍按位置编号，已有绑定后重排须重新核验。

实测证据、来源、已知限制与最终完成度见 [Carbon 制作验收](CARBON-PRODUCTION-EVAL-2026-11-11.md)。

角色制作新增 game_character_media：保存半身/胸像构图、当前基底面部像素区域与固定 voiceProfile；game_media 支持 portraitPurpose（stage/design/expression）、voiceCharacterId（素材库试音）及 emotion（单句情绪）。表情必须先检查基底再配置 faceRect。不要用旧全身变体替代新的面部小图。声线档案改变会解除旧绑定，旧任务拒绝覆盖。


### 模型采样检查（2026-11-12）

`game_inspect workflows` 及 `game_job` 返回 sampling：实际模型、profileId、defaults、fixed、actual 和来源。Qwen Image 2.1 Turbo 生产档固定 8 步/CFG=1；普通版与 Krea 按各自模型默认值。未知模型标记未登记，不由助手推断步数。旧错误采样任务需重新提交，重试不修改历史快照。采样回执证明参数，不证明听感或画质。


## 原画裁切契约（2026-11-12）
已有 designPortrait 时使用 game_portrait_crop / 角色素材面板的原画裁切入口。像素坐标、原尺寸和源文件写入 stageCrop；不进行扩散生成或缩放。默认先用 Easy-Use BEN2 对完整原画移除背景，再裁切；add_background=none、refine_foreground=true（用户指定默认优化前景），保持原尺寸且不调用扩散模型。优化前景可调整边缘 RGB，不能宣称 RGB 完全不变。独立抠图与生成后自动抠图也默认 BEN2。缺少节点/权重时明确失败，不回退 RMBG 或白色阈值清除。仍需目视检查手指、白衣和发丝，不将 Alpha 非空等同于质量合格。更换基底会清除旧脸框，旧异步任务不能覆盖新基底；传 replaceStageUses=true 可原子更新未归档世界线 composition 对当前旧基底的直接引用并清除旧补丁，保持布局/背景/音轨；shotCues 与其他差分不自动替换，须另行核查。需要新姿态/重绘时才显式使用 game_media.redrawStage=true。


## 2026-11-13 预编排镜头序列

连续原生镜头优先使用 `game_scene_sequence`：公共配置写一次，逐镜头只传对白和差异；`preview` 不写入，`append` 一次修订原子保存，返回真实镜头 ID。四种预设、自动入场/旁白保留、转场边界、选项入口与缺素材规则见 [预编排制作说明](SCENE-SEQUENCES.md)。CLI 与 HTTP 使用同一引擎事务，助手前台显示预检查/已保存的明确回执。单镜头编辑与 WebGAL 源文件仍使用现有工具。

## 2026-11-14 Carbon 的界面编排回执

`game_ui.config` 提供标题、主题、菜单及画布元素的明确字段定义。元素类型仅 image/text/button；对白用 text + dialogue 动作。空配置拒绝写入，不增加修订号。数值/枚举校验返回合法范围或选项。

`game_inspect ui` 返回 authoring 中的实际传统布局示例与每个画面的合法动作。鉴赏素材按分类支持 offset/limit（默认20）；素材仅返回 filename/mime，补丁返回基底与矩形，避免历史素材元数据挤掉布局说明。检查各分类 total 后再读取后续页。通用的结果截断提示不能代替实际分页。

## 2026-11-14 YuE2 纯音乐默认规则

`game_media kind=bgm` 默认 `musicMode=instrumental`，`lyrics` 留空；只有用户明确需要主题曲时才指定 `musicMode=theme-song` 并提供歌词。界面音乐用途与 HTTP/助手走同一队列。YuE2 自动覆盖未映射的模板歌词，不能仅凭提示词中的 no vocals 认定纯音乐。

流程为 YuE2 模型规划 ABC → 官方 skill 的 Vocal 音符转 Ins 与保留检查 → 固定修改后 ABC 生成音频。原谱、转谱、真实输入与失败记录可从 job.musicRecipe.artifacts 对应的数据目录检查。转换不通过或乐谱超过生成时长上限时停止，不能退回人声工作流或截断冒充完成。模型写谱失败至多再尝试一次；音乐描述由制作助手撰写，曲谱仍由 YuE2 编写。

现有 Comfy 量化模型与官方完整推理基线不同；精度、依赖、许可证和验证范围见 [本地适配说明](../scripts/yue2-instrumental/README.md)。正式试听仍需听音判断，不用 Vocal 音符为零代替听感验收。

YuE2 的 `durationSeconds` 是单次音频生成上限，不保证严格时长。模型写谱超过上限时先保留并停止；若决定保留完整编曲，可显式 `game_job operation=retry durationSeconds=240` 等提高该任务上限（1–600秒），沿用已保存原谱与转换，不重新写谱、不改共享工作流。此参数仅用于超长谱失败的重试。

鉴赏运行时按角色聚合基础立绘与差分，一角色一个展示框，可左右切换。设计原画默认隐藏（gallery 的 design 条目仍可显式覆盖），导出与编辑器使用同一投影/播放器。单独的角色设定原画属于创作参考，不应默认作为玩家鉴赏的独立展示卡。替换封面时 ui-upload 只注册资源，仍需 ui 配置将 title.background 指向新素材，并处理旧标题图片层避免遮挡。CG 重绘后同步更新演出背景与鉴赏显隐，保留旧素材历史。

## 2026-11-14 单组件 UI 与玩家完成进度

`game_media kind=ui,target=library,uiComponent=buttonSkin/hoverSkin/titleDecoration,uiScreen=title|ingame` 连接现有 UI 单组件生成器。workflowId 使用支持 uiAtlas 的工作流；width/height 为256–2048之间32的倍数，prompt只描述一张组件。单图不套固定图集契约、不切片；未指定 uiComponent 的旧 atlas 行为保留。reference 可引用当前作品图片，真实参考不被中性画布覆盖。生成资源ready后再用 game_ui 应用 theme.buttonSkin/hoverSkin 或标题image元素；装饰图片 label 留空，实际文字保留为独立text元素。透明像素检查与人工目视验收仍需分别执行。Carbon本次真实任务、失败与重试说明见STATUS及忽略输出目录的ui-receipt.json。

CG 鉴赏条目新增 sourceFilename 作为原剧情触发素材；鉴赏替换图不改变此关联。玩家只有实际播放到对应背景后才解锁，存于浏览器项目级进度，各路线共享，重新开始不重置。标题页/界面编辑不能用来解锁；导出保留素材、解锁是体验规则。旧存档到对应画面时触发，不从历史已读文字猜测。编辑回放、试玩和发布各自保存进度。

结局帧最后一句完整显示后，共享播放器自动展示具体结局的 END 达成、menus.credits 制作信息及返回标题页。作者填写正确署名；无需为每个结局手工追加重复名单镜头。普通剧情末尾未设置 ending 不冒充结局。新游戏可再次触发完成页，快进/自动在此停止。


## 2026-11-14 UI skill 验收与后续方向

UI skill 的本地验收与后续主线见 [沉浸角色扮演与章节发行计划](PLAN-IMMERSIVE-EPISODES.md) 和 STATUS 中的“PR 1 本地验收与章节开发计划”。真实助手已验证选预设、修改 theme/标题位置、读回审计；截图后的构图纠正通过文字反馈完成，不代表助手具备自动截图视觉理解。原生舞台视频和章节冻结等后续任务仍按各自计划实施。

## 2026-11-14 本地 MiniMax H3 视频与宣传片

内置 `builtin-minimax-h3-i2v`（20步基线）与 `builtin-minimax-h3-i2v-turbo4`（本地LightX2V四步LoRA）连接 ComfyUI 核心 H3 节点，不调用云端Hailuo。`game_media kind=video,target=library` 必须引用当前项目图片；`durationSeconds` 为1–10秒并映射到24fps的17k+5帧网格，实际时长由成片决定。`width/height` 是32的倍数；720p可用1280×736生成后裁整到1280×720。`samplingSteps` 按用户要求覆盖单任务步数，不改共享工作流或模型；四步LoRA用8步不等于专用八步LoRA。读取workflows可见尺寸、时长、采样步数支持，后台任务不能仅凭提交回执算完成。

队列接受SaveVideo的MP4/WebM和其他视频保存节点的video/videos/gifs输出集合，按MIME挑选视频，不能把预览PNG冒充视频。视频保存在素材库，可预览、下载、工程打包；原生舞台尚不播放视频。旧已注册H3模板会补齐steps控件并保留用户的既有图参数。

`scripts/render-promo.py --plan <JSON> --assets <素材目录> --output <MP4> --ffmpeg <程序路径> [--video <生成开场>]` 可渲染助手提供的有限镜头计划，低于60秒，使用Pillow与FFmpeg/OpenH264/AAC。无模型调用和网络，不运行模型生成的任意代码、不修改故事。Carbon负责分镜/中文文案、选材与实际H3工具调用；开发者审查计划和画面后执行渲染，回执分别记录。

宣传片代码运镜使用逐帧浮点仿射与bicubic重采样，避免zoompan裁切坐标取整导致的阶梯跳动。字幕单独固定叠加，镜头起止缓入缓出；成片同时核对帧数/帧率/时长。scripts/test_render_promo.py用合成像素检查慢速平移的连续性和文字固定，实际成片仍需逐帧运动与浏览器播放验收。

## 2026-11-14 Hydrogen UI 与素材工作区验收

`game_media` 新增 `uiComponent="titleArt"` 与必填 `titleText`，配合 `kind="ui"`、`target="library"`、`workflowId="builtin-qwen-image21-title-art"`，默认 1536×512。生成到库不代表已经应用；ready 后仍用 `game_ui` 绑定标题图片，label 用作可访问描述。悬停皮肤用普通按钮 filename 作 reference。主 skill、布局手册与新色票/素材提示词参考均按需注入。

真实 Hydrogen 已完成一套新封面/游戏内 UI 的六项素材生成与最终绑定；中途地区错误、用户切换代理后的恢复，以及开发者渲染修复都有独立证据。详见 [验收报告](HYDROGEN-UI-GALLERY-VALIDATION.md)。素材画廊的批量删除是项目范围软移除，保留磁盘文件与其他作品，不能报告为永久文件清理；素材章节目录与当前镜头组也不能报告为已经实现章节发行。


## 章节发布（EP-01）

界面入口为顶部菜单的“章节发布”，见 [使用说明](EPISODES.md)。助手与 CLI 使用 `game_episode`，不会调用生成模型：

1. `list` 读取当前 revision 和章节/版本摘要；通过 `game_inspect` 读取真实 sessionId/turnId。
2. `save` 传 revision、title、sessionId、startTurnId、endTurnId（完整镜头，结束镜头包含在内）；更新时另传 episodeId。
3. `check` 传 revision、episodeId，读取 issues/warnings；修复边界、缺文件、字体许可及待生成素材。
4. `freeze` 传 revision、episodeId、status=release；只有作者明确接受缺图/等待状态时，才可使用 status=draft、acceptCurrentAssets=true。成功返回 versionId、contentHash 和新 revision。
5. `game_export` 传 format=html、operation=start、revision、episodeId、versionId，随后 get 到 ready 才交付 downloadUrl。旧版冻结内容不会受后续源工程修改影响。

冻结不设置源镜头 ending，下一章在原世界线续写。首版不收录未制作的选项分支；跨界范围音轨、实际镜头视频和数值条件跳转会定位报错，不默默丢弃。工具回归验证的是本地共享服务，未冒充真实模型调用验收。CLI 参数沿用 `node scripts/game-tools.mjs call --project <项目ID> --tool game_episode --input <参数JSON文件>`，不需新增插件或队列。

NovelAI 协议依据为 [官方 API Schema](https://image.novelai.net/docs/doc.json)、[官方 Effort 文档](https://docs.novelai.net/en/image/effort/) 和 [NekoAI-JS 参数序列化](https://github.com/Nya-Foundation/NekoAI-JS/blob/main/src/utils/metadata-utils.ts)。本项目按协议独立实现适配。
