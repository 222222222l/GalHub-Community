# Agentic-Galhub 项目 Agent 指南

项目开发统一按[开发总计划](docs/DEVELOPMENT-PLAN.md)领取。先完成回合制守点战；素材精修与无限生成画布归入素材制作，企业 Demo 单独排期。

本文件是项目级架构和操作索引。编码约束见 [AGENTS.md](AGENTS.md)，开发流程见 [项目开发 skill](skills/agentic-galhub-dev/SKILL.md)。应用内制作助手不会自动读取本文件；默认只接收 studioSystemPrompt() 和受限工具目录，不能执行 shell；用户提出 UI、排版或完整作品任务时，由 server/ui-design-skill.mjs 按需附加仓库内的 [Galgame UI 设计 skill](skills/galgame-ui-design/SKILL.md)。

## 启动与定位

- Node.js >=22，原生 ES modules；`npm start` 启动，`npm test` 与 `npm run check` 验证。
- 数据、认证和端口由 `server/workspace.mjs` 解析。环境变量 `GAL_STUDIO_DATA_DIR`、`GAL_STUDIO_AUTH_DIR`、`PORT` 优先于忽略文件 `workspace.local.json`。先确认实际配置与端口进程，不凭文档中的旧端口停止其他应用。
- 当前本机工作台使用 14311、`.data-e2e`、`config/auth`；这是本机部署记录，其他电脑以自身配置为准。正式修改前确认没有运行中的生成、助手和发布任务。
- 若已有 HTTP_PROXY/HTTPS_PROXY 且直连模型超时，支持 `--use-env-proxy` 的 Node 可用 `node --use-env-proxy server/index.mjs`。先用 `node --help` 核对支持；保留 NO_PROXY 的 localhost/127.0.0.1，避免本地 API 被转发。不要把代理凭据或模型密钥写入文档。

## 两类 Agent

| 主体 | 权限与入口 |
| --- | --- |
| 仓库开发 Agent | 按 AGENTS.md 修改原创仓库；不改父目录商业发行版或复制其代码/素材 |
| 应用内制作助手 | `server/studio-agent.mjs` 管理聊天、身份和取消；`server/studio-tools.mjs` 定义 JSON Schema、权限、工具回执；没有文件系统、shell、全局配置或认证工具 |

助手默认跟随当前连接：OpenAI Chat 使用 `server/studio-http.mjs`，通过 `server/providers.mjs` 发送真实 tools/tool_calls；显式选择 pi 模型时使用原 pi SDK。两种协议的历史隔离，切换后重新查询工程。模型名和可用状态由 `/api/studio-agent/info` 返回；不要从文档猜测实际模型。

## 产品取舍

章节冻结、剧集与角色扮演属于[总计划第 3 项](docs/DEVELOPMENT-PLAN.md#episodes)。优先验收第 1 项所需的编辑、回放和保存；规划中的能力分别记录实施状态。

原生已有能力优先复用，按实际缺口采用兼容功能，不以 WebGAL 命令全覆盖驱动产品扩张。`web/project-content.mjs` 从真实内容派生编辑/发布目标；不能用当前面板或浏览器旧模式替代。混合工程明确选择内容，不自动互转或新增第二份剧情主数据。

## 代码边界

- `server/engine.mjs`：所有剧情/源文件写入及事件保存，revision/baseHash 防止覆盖。
- `server/webgal-script.mjs`：源文件诊断、场景和媒体资源引用感知重命名。
- `server/webgal-tools.mjs`：WebGAL 检查、文本/重命名提案与应用；提案本身不改变工程。
- `server/webgal-builds.mjs`：同一个发布管理器供 HTTP 和助手/CLI 使用；任务绑定用户、工程和固定修订。
- `server/webgal-runtime.mjs` / `webgal-build-worker.mjs`：运行时编译和后台 ZIP，无模型调用。
- `web/webgal-editor.mjs`：源码、资源、动画和发布入口；`web/studio-agent.mjs`：模型选择、聊天、工具记录与真实下载按钮。

## 助手常见制作流程

工具规范以 `node scripts/game-tools.mjs list` 为准；CLI 调用经认证 HTTP，与助手使用同一执行器。

1. WebGAL 文本/动画：`game_webgal_script inspect(path)` → `propose(revision,files)` → 核对差异 → `apply(revision,proposalId)` → 再读。
2. 资源/场景改名：`inspect` → `rename-resource` / `rename-scene(revision,from,to)` → `apply` → 核对引用及资源哈希。不要仅替换文本冒充资源改名。
3. 素材接入 WebGAL：`game_inspect assets` → `bind-asset(revision,assetId,path)` → `apply` → 编辑场景引用。只接受当前项目素材；替换同路径需显式 `replace=true`，不向模型传 base64。
4. 发布：`inspect` 获取 revision/baseHash → `game_webgal_publish start` → `get`。只有 ready 返回 downloadUrl；取消用 `cancel(taskId)`。停止聊天不会取消已经提交的发布任务。
5. 原生镜头继续使用 `game_scene_write` 等原生工具；WebGAL 剧情不可无损地转换成原生镜头。生成素材继续使用 `game_media/game_job`，仅在用户要求时调用。

## 批量制作与可观测性

节点多选、助手与 HTTP 的素材属性/批量属性均走 engine 的 `updateAssetMetadata` / `batchStory`。范围音轨复用 `saveAudioRegion` 校验，不能用逐镜头舞台音效冒充持续环境音。配音分类从当前对白绑定派生，兼容翻译配音的 lineText。镜头分组只是可还原的画布结构，保留原镜头及播放语义。扩展属性类型和工程包校验须同步。详见 [批量制作说明](docs/BATCH-AUTHORING.md)。

助手 `activity` 保存公开文字、请求及工具引用，不存 thinking；`tools` 是执行事实，`modelMessages` 只供服务端协议历史使用。读取接口必须能核对新增写入字段，避免模型重复写入。

## 验证与证据

完整可玩作品遵循 [完整交付标准](docs/COMPLETE-DELIVERY.md)：全部主要角色的完整透明立绘与明显差分、约定语言的逐句配音、BGM、专用封面/UI、分支绑定与离线包验收，不能只用生成队列 ready 判定成品。RGB 角色工作流默认首选本地 RMBG-2.0，BEN2 仅显式备用（不回退 RMBG-1.4）；已有立绘用 `game_portrait_matte`（完整设定图用 portraitPurpose=design），裁切用引擎原生 RGBA `game_portrait_crop`，配音翻译用 `game_voice_translate`。`game_media` 支持差分、显式抠图、音色、参考音频、歌词和时长参数；参数须由所选工作流实际映射。

真实模型测试使用 `scripts/preview-copy.mjs` 复制工程；仅在需要复用连接时添加 `--settings-from`。副本含私有配置，不提交或对外导出。

`scripts/eval-studio-assistant.mjs --run-live --url <副本地址> --token-file <副本Token文件> --model <实际模型ID> --output <忽略的输出目录>` 创建合成工程，验证资源改名、动画/场景编辑和后台发布。它会真实调用模型并可能计费；普通 `npm test` 不触发这些调用。

以工具执行记录、工程读回和发布清单判定成功；模拟服务测试只证明协议与权限，不证明模型质量。定向实测也不代表所有模型、长剧情和所有演出组合都可靠。现状和未完成项见 [STATUS](docs/STATUS.md)、[WebGAL 状态](docs/WEBGAL-ADAPTATION-STATUS.md)、[制作助手说明](docs/STUDIO-AGENT.md)。


## Windows 内测发行

构建与安装契约见 [RELEASE](docs/RELEASE.md)。`npm run release:build -- --help` 查看可信运行时输入；`npm run release:verify -- <发行目录>` 在独立数据目录验证 Windows 安装、运行时与发布。分发产物保留 SHA-256 与验收 JSON，不提交 outputs、用户数据或认证。


### 原生章节冻结

`server/episodes.mjs` 投影固定单路线、检查边界/资源、冻结字体与内容哈希；写入仍由 engine 的 saveEpisode/freezeEpisode 事务完成。`web/episodes.mjs` 使用统一保存后接相同 HTTP 服务；game_episode 和现有 game_export/Worker 共用后端。快照只存白名单数据，不存可执行 HTML；预览/发行均由可信 exportHtml 重新渲染。冻结引用纳入工程包及素材移除保护。详细契约见 docs/EPISODES.md。

## 2026-11-26｜玩法驱动的制作组织

制作助手先输出版本化 Gameplay Spec（核心循环、实体/事件、约束、资产槽、验收场景），再由调度层按依赖与资源所有权选择单执行者或并行任务；Galgame 用分支可达性和人物/资产一致性门，守点战用确定性规则、战斗回放和操作反馈门。剧情/场景状态修改仍由 engine.mjs 单一事实源提交，独立素材任务通过现有媒体队列并发。生产者提交证据，独立验证者检查冻结修订的实际播放器与原生导出。故障显示任务 trace、重试预算和人工接管；不把本文当作应用内助手自动加载的提示词。跨引擎仅先验证语义 IR + capability adapter，不重写 2D 主线；优先缩短新玩法原型验证周期。实施卡见开发总计划 2026-11-26 增量。
