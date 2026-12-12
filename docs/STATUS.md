# 实施状态

## 4.1 首作发行 · 独立 HTML 镜头数据（2026-12-09，自动化复核）

独立 HTML 在确定剧情路线后收录播放器用到的镜头字段。导演输入、镜头素材提示、生成记录和玩家设定描述留在制作工程。旧动态立绘继续按静态素材匹配，播放器保留 PSD 和绑定参数。导出版本升至 6，同一修订再次请求导出时会重新生成。

Windows 上经登录的 HTTP 入口导出临时合成作品，关闭服务后用离线 Chrome 从第一句走到结局。该次 HTML 为 211357 字节，SHA-256 为 `48f3877a1ec2cb2341fb5a80762d6aa108c3066afb48b2ad8a33d921ddde134d`，播放期间 HTTP 请求和页面错误均为零。项目测试 573/578 通过，0 失败；3 项媒体裁切和 2 项 WebGAL 官方运行时测试因本机可选依赖跳过，`npm run check` 通过。首作的公开授权与创作者签收另行核对。

## C 端 0.2.0 正式版

此版本合入三语示例与演示视频、素材状态与分叉、按工程授权的 MCP 接入、素材导入后的跨面板同步，以及可安装的界面语言包。[正式版下载与核验文件](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)。以下按日期保留开发和验收记录。

## 2026-12-07 C 端预发布验收

素材画布已接入图片精修、音视频裁切、状态预览、分叉、回到上一步及显式入库。导出可附带独立的工作流 JSON。导入会重建记录，缺少源文件的步骤可查看历史，要继续编辑须提供对应素材。外部 CLI 通过可选的「项目 MCP 接入」插件按工程授权，设置见 [项目 MCP](PROJECT-MCP.md)。

## 2026-12-07 前五部示范作三语配音/字幕、游戏内全套三语 UI 切换、线上热更新与 v4 宣传片（待人工验收）

审阅分支 `review/community-acg-showcase`（接续 `a9f6202`，完整保留并行提交的 `5739af6` / `a9f6202` 界面语言包与目录翻译改动）。**人工验收状态：待验收**（遵循 2026-11-27 暂缓合并策略，未合并至 `origin/main`）。

- **游戏内全套三语（`zh` / `ja` / `en`）UI 与功能按钮切换**（`server/game-ui.mjs`、`web/game-ui-actions.mjs`、`web/published-game.mjs`、`web/ui-components.css`、`test/multilingual-voice.test.mjs`）：
  - `server/game-ui.mjs` 支持校验并持久化可选 `title.titleVariants`、`title.subtitleVariants`、`menus.creditsVariants`（`zh | ja | en`）。
  - `web/published-game.mjs` 在**标题页右上角（`.is-title-corner`）**与**局内名牌同基线位置**均挂载浮动 `#lang-toggle`，浮层扩展至 **6 组一键混搭预设**（`中字中配` / `中字日配` / `中字英配` / `日字日配` / `EN / EN` / `EN / JP`），切换前即通过 `uiConfig` 注入本地化 `design-title` / `design-subtitle` / 6 枚标题按钮 / 11 枚底栏 HUD 按钮（英文底栏 `Settings` 采用紧凑 `Config` 避免 1/11 窄格折行），同步更新 `document.documentElement.lang`、`host.dataset.gameLang`、fallback 按钮、`#dynamic-portraits`、`?lang=zh|ja|en` 参数及轻玩法 `✦ 风格` / `✦ スタイル` / `✦ Style` 8 套皮肤自定义浮层。
  - `web/game-ui-actions.mjs` 完整本地化存档/读档、快存提示、回想（`formatHistory` 动态重译）、鉴赏、制作名单（`creditsVariants`）、结局达成浮层及设置三标签（`language` 变更时保持焦点实时重绘）。单语旧测试夹具（如 `test/mechanics.test.mjs`）默认维持 `'zh'` 零破坏。
- **前五部示范作英语字幕与原生英语配音**（`examples/acg-showcase/` & `outputs/releases/community-preview-beta5/showcases/`）：
  - 使用本机 `pi` CLI 模型 **`openai/gpt-6.2-sol`**（`--no-extensions --no-skills --no-tools`）完成全部 5 部作品 **42 句去重（45 句总计）**对白字幕、角色名、地点、选项、结局、标题/副标题及 `24` 句口语 TTS 台本与表演提示翻译，并将英文弯引号归一化为 ASCII 撇号/引号以消除 CJK 字体全角间距。
  - 使用本机 ComfyUI `BreezeTTS2`（`int8 hybrid (recommended)`，RTX 4070 Ti 12GB，`VoiceDesign` 锚点 + `VoiceClone` 锁音色）生成 **6 名角色共 24 句英语原生配音**（`24/24` 一次通过时长与 RMS 质检，`mean=-15.6dB` 至 `-27.0dB`），归一化为单声道 80 kbps MP3，无损 `.galgame` 往返重导并保留全部 5 套内置 Galgame UI 设计预设（`auditGalgameUIDesign` `5/5` `0` 问题）：
    - `potion-after-hours`（`velvet-gilt`）：`19` 句 / `11zh+11ja+11en`（9 句独立），`HTML 11.7 MB` / `PKG 31.59 MB`，`sha256: 1f24fd5c9d01...`
    - `nine-minutes`（`soft-romance`）：`8` 句 / `4zh+4ja+4en`，`HTML 3.21 MB` / `PKG 2.25 MB`，`sha256: 98dc36d35a6d...`
    - `crimson-protocol`（`ink-noir`）：`6` 句 / `3zh+3ja+3en`，`HTML 2.58 MB` / `PKG 1.83 MB`，`sha256: 0307ef97c9a6...`
    - `neon-shift`（`sugar-ribbon` 亮调）：`6` 句 / `4zh+4ja+4en`，`HTML 3.21 MB` / `PKG 2.30 MB`，`sha256: b1992d1ea9ba...`
    - `starrail-holdout`（`graphite-slate`）：`6` 句 / `4zh+4ja+4en`，`HTML 2.88 MB` / `PKG 2.10 MB`，`sha256: e484e6bbf351...`
- **线上 Cloud Run 社区广场热更新与目录译文同步**（修订 `galhub-catalog-00028-gin`，保留全部原 `/play/<id>` 永久链接）：
  - `1c1abcf41b0683a34776d04e24ad6d60` → 新版 `011175941a792d5741259e61a8916d76`（`zh/en/ja`）
  - `e9410b9977a290c74c386beb35217c93` → 新版 `89d60bf7e1208f0b362ba041c983e7c3`（`zh/en/ja`）
  - `d27907f05c985dfd8c7d5fb297cc434a` → 新版 `a434829b79198cc0904617201a1a51d4`（`zh/en/ja`）
  - `40d7cd3153a1bbf7691f0b609c0be718` → 新版 `55998f4aba16de97c903eb69312d684a`（`zh/en/ja`）
  - `d41070e397b3b695c3f40c517373fc58` → 新版 `34f803614e7205aad62d919f1eb96e5a`（`zh/en/ja`）
  - 同步更新 `examples/community-listing-translations.json` 并通过 `scripts/community-review.mjs translate` + `approve` 生效；核验线上 `8` 部作品（`8/8` `/api/community/covers/<id>/<ver>` 返回 `HTTP 200 image/jpeg`，`8/8` 含 `en`/`ja` 译文）与 `21` 款官方插件（含 `locale-ja@1.0.1`、`locale-ko@1.0.1`、`locale-zh-tw@1.0.1`）。
- **v4 宣传视频重制与三语 README 同步**（PyTorch CUDA `float32` 亚像素无抖动，`30 fps` `H.264 High` / `BT.709` / `yuv420p` / `aac 48kHz stereo` / `-14 LUFS`，严格 `< 46 MB`）：
  - `GalHub-ACG-Showcase-Landscape.mp4`：`248.26s`（`04:08`），`40.34 MB`（`42,300,471 B`），`-14.1 LUFS`，`sha256: bbaf813c9c2ddbcdc215126c9e762d8a6fffee8ec4602e7caf71a2afcb067b96`（含实机中/英/日全套 UI 切换、同句原声 CN→JP→EN 对比与线上 21 款插件市场 + 工作台插件管理）。
  - `GalHub-ACG-Promo-Vertical.mp4`：`133.86s`（`02:14`），`26.68 MB`（`27,971,537 B`），`-14.3 LUFS`，`sha256: 123ff71390b9dca0bdda6e912a2e088e6ce367c915c63c3d3475f1eb8b003f2c`（含实机三语 UI + 白霜日/英原声对比 + 移动端统一插件市场，顶部遮罩零文字重叠）。
  - `GalHub-Potion-Immersive-MakingOf.mp4` 保持不变（`02:11` / `23.2 MB` / `-13.6 LUFS`）。
  - 刷新 `docs/social/media/feat-plugin-market.jpg`、`feat-plugin-market-en.jpg`、`feat-lang-potion-en.jpg` 及三语 `README.md` / `README.zh-CN.md` / `README.ja.md`（同步 `568` 测试、`21` 官方插件含 3 套语言包、三语配音/界面与 v4 视频元数据）。
- **验证证据与已知备注**：
  - `npm run check`：`offline contracts: pass`；`npm test`（带 Python + FFmpeg `PATH`）：**`568 / 568` 通过**（`0` 失败、`0` 跳过、`24.72s`）。
  - 导出 HTML 音频完整性核验：**`26 / 26` 配音槽位**均为 3 条独立 SHA-256 音频 Data URL；Chromium 1255 实测 5 部作品（`1280×720` + `390×844`）**`TOTAL_BROWSER_ERRORS=0`**、`0` 溢出错位、`5/5` 设置页实时重绘通过，4×4 视频故事板均已人工看图确认。
  - **备注（未越权改动上游已部署服务）**：线上社区页 `web/community-en.json` 中上游离线翻译存在几处生硬英文短语（如 `最新上线`→`I'm on the line.`、`本期主打`→`This is the main call.`、`开源二次元叙事广场`→`Open source secondary narrative square`），已保留并行提交原貌，待后续统一校订并重新部署 Cloud Run。轻玩法内置插件（`resources/plugins/*/player.mjs`）作者自定义题目数据仍以中文原稿为主，外围 `✦ Style` / `✦ スタイル` 8 套皮肤面板已完整三语化。

## 2026-12-07 社区目录翻译与插件版本管理

新增八部示例作品及官方插件的目录译文。市场卡片仅展示选购信息，详情提供 SHA-256、大小与下载数，可按下载次数排序。审核工具为新版本生成可覆盖的译文。工作台在更多菜单里提供语言设置，启动、返回前台和定时检查已安装市场包的更新，管理员在插件管理器切换版本或回退。下载计数从此版本起累计。

## 2026-12-07 个人版界面语言与社区语言包

工作台和登录页内置简体中文、英语。管理员可从语言菜单或插件管理器安装日本語、繁體中文、한국어。停用或卸载当前语言包后回到简体中文。公共社区和投稿页面独立提供简体中文、English、日本語。工作台内嵌社区会带入支持的界面语言。

翻译目录采用离线辅助翻译并校订了常用导航、登录和安装流程。项目标题、故事正文、投稿者的介绍和游戏内语言由创作者决定。专业编辑器用语仍需母语审校。验证覆盖语言包完整性、界面插值、真实浏览器切换与刷新、官方包导入、卸载回退以及社区登录入口。

## 2026-12-07 统一社区插件市场、工作台插件管理升级与三语 README 插件规范（待人工验收）

审阅分支 `review/community-acg-showcase`（接续 `0c253678`）。**人工验收状态：待验收**（遵循 2026-11-27 暂缓合并策略，未合并至 `origin/main`；`origin/main` 与本地 `main` 均核对为 `02c7ebf7` 无新增上游提交）。

- **分工与独立审阅（2026-11-26 生产契约）**：
  - **Phase 1（Codex `gpt-6.2-astra`）**：实现独立云端插件注册表 `registry/plugins.json`（`cloud/gcp/plugin-catalog.mjs`、`cloud/gcp/storage.mjs`、`cloud/gcp/server.mjs`、`cloud/gcp/Dockerfile`）、共享 fail-closed 校验模块（`server/plugin-bundle.mjs`）、工作台管理员专属导入接口 `POST /api/plugins/import` 与社区代理（`server/plugins.mjs`、`server/community.mjs`、`server/index.mjs`）、18 款官方插件打包/演练/审核 CLI（`scripts/package-plugins.mjs`、`scripts/community-practice.mjs`、`scripts/community-review.mjs`）、基础前端接线及 7 项新增测试（`test/community-plugins.test.mjs`、`test/plugin-import.test.mjs`）。
  - **独立代码审阅与缺陷修复（协调者）**：逐行审阅全部 diff 并修复 7 处细节隐患——① `server/plugin-bundle.mjs` 拦截 `manifest.json`/`.galhub-meta.json` 保留资源路径并对齐 `gameplay/v1` 导出正则；② `cloud/gcp/plugin-catalog.mjs` 改用 `Object.hasOwn`、`finish()` 核验 `format`、`byOwner()` 按 `updatedAt` 降序及中文 `zh-CN` 排序；③ `cloud/gcp/server.mjs` 对 `finishPluginUpload`/`withdrawPlugin` 补充 32 位十六进制 ID 400 校验；④ `server/index.mjs` 将 `/community-plugin-upload.mjs` 静态注册进 `authFiles`；⑤ `scripts/package-plugins.mjs` 读取内置插件说明并补全 `native-portrait-crop` 中文简介；⑥ `scripts/community-review.mjs` 上传 `PUT` 增加 `180s` 超时保护；⑦ `web/app.mjs` 顶栏 `studio-community-button` 补齐 `onPluginImport` 回调；⑧ 修复 `scripts/community-practice.mjs` 中 `/studio` 路由 `frame-ancestors` 策略（允许 `127.0.0.1` / `localhost` 嵌入）；⑨ 修复 Chromium 1255 ES2024 `/v` 正则模式下 `pluginId` `pattern` 未转义 `-` 的控制台报错。
- **Phase 2 前端审美与交互精修**（`web/community.html`、`web/community.css`、`web/community.mjs`、`web/community-account.mjs`、`web/community-plugin-upload.mjs`、`web/plugin-manager.mjs`、`web/dedicated-workspace.css`）：
  - `/community` 与 `/studio` 合并为 **「作品广场 | 插件市场」** 统一入口（同步 `?tab=plugins`、支持键盘 `←/→` 切换与 `/` 上下文聚焦搜索），完整保留暗夜剧场 / 晴昼画册双主题、WCAG AA 对比度（实测最低 `5.54:1`）及既有作品广场 DOM 契约。
  - 插件市场支持官方 SHA-256 `.galhub-plugin` 包下载、内置可选标识、社区用户 **上传 `.galhub-plugin` 包（≤ 32 MiB，自动解析清单与 SHA-256）** 与 **提交 GitHub 仓库链接（零服务端 SSRF，外链强制 `noopener noreferrer`）** 双模式投稿、统一「我的投稿」审阅/撤回/同 ID 新版迭代。
  - 工作台「插件管理」升级为全皮肤变量化双列网格（通过 `test/chrome-tokens.test.mjs`，零硬编码 hex），带分类/安装状态实时计数、即时搜索、本地/社区 `.galhub-plugin` 导入确认抽屉与一键直达 `/studio?tab=plugins`；从 iframe 点击「发送到工作台」**绝不静默安装**，默认保持 `#plugin-import-trust` 未勾选且 `#plugin-import-submit` 禁用，官方包走既有 SHA-256 校验 `PUT /api/plugins/:id`。
- **Phase 3 三语 README 与插件规范**（`docs/PLUGIN-AUTHORING.md`、`README.md`、`README.zh-CN.md`、`README.ja.md`、`docs/social/media/feat-plugin-market.jpg`、`docs/social/media/feat-studio-plugins.jpg`）：
  - 移除逐一罗列 01–08 作品的两张长表（保留线上广场与 `examples/` 引导，及《回车之前的心跳草稿》非官方/非商业同人署名 ZipZipPipe / 上善无形），新增 18 款内置/可选插件全景与自定义插件制作/安全/发布规范。
- **线上 Cloud Run 部署与官方插件上架**（GCP `cliff-api-514602` / `us-central1`）：
  - Cloud Build `3d80e293-08bf-473b-a7d9-203edb471de4` 构建 `us-central1-docker.pkg.dev/cliff-api-514602/galhub-pilot/community@sha256:1b5eb418955c866585c94bf37e9c81383a9537c7d47879493ab6e5998e50485d`，修订 **`galhub-catalog-00016-dln`** 承接 **100%** 线上流量。
  - 幂等上架并审核通过全部 **18 款官方插件**（`11` 个 `.galhub-plugin` 包 + `7` 个 `builtin` 内置条目，待审队列清空），既有 **8 部线上作品**（`registry/catalog.json`）零改动完好；实测在线下载 `live2d-studio-1.0.0.galhub-plugin`（`14,115,469` 字节）HTTP `200`、SHA-256 精确一致、`Content-Security-Policy: sandbox; default-src 'none'`。
- **验证证据**：
  - `npm run check`：`offline contracts: pass`。
  - `npm test`：**`563 / 563` 通过**（`0` 失败、`0` 跳过、`16.47s`）。
  - 静态巡检：4 份文档 **`139` 条链接 / `69` 张图片 `0` 断链**、`0` 外链 CDN、`0` 密钥模式、`git diff --check` 通过。
  - Chromium 1255 完整 E2E：**`TOTAL_BROWSER_ERRORS=0`**，深/浅色 `1280×720` 与 `390×844` 均 `0` 横向溢出、WCAG 最低对比度 `5.54:1`，账号注册 → `.galhub-plugin` 上传 → GitHub 提交 → 审批下载校验 → `/studio?tab=plugins` iframe 回传显式确认 → 安装/禁用/卸载全链路通过。
- **已知备注 / 遗留差异**：
  - 连续高频写入同一 GCS 注册表对象 `registry/plugins.json`（如一次性批量上架 18 个插件）可能触发 GCS 单对象约 1 次/秒写入速率限制；当前可通过 `plugin-seed-official` 幂等重试完成，后续如高频批量写入可在 `cloud/gcp/storage.mjs` 增加 `429/503` 退避重试。
  - 端口 `4310` 当前由无关进程 `QQ`（PID `11468`）占用，遵循进程归属校验规则未干预；待作者确认人工验收后再决定是否合并至主分支。

## 2026-12-07 开始界面套用 5 套内置 Galgame UI 设计预设、三语发布仓 README 与热更新线上 5 作（待人工验收）

审阅分支 `review/community-acg-showcase`（接续 `94daad2`、`167d520`）。**人工验收状态：待验收**（`GalHub-Community` `main` 按作者 2026-12-07 显式指令以快照方式同步）。

- **三语发布仓 README 与宣传图集更新**（`README.md`、`README.zh-CN.md`、`README.ja.md`、`README.en.md`、`docs/social/media/`）：首页 `README.md` 改为**英文默认**，新增 `README.zh-CN.md`（简体中文）与 `README.ja.md`（日本語），`README.en.md` 保留跳转指引；新增 21 张渐进式 JPEG（总计 `2.47 MB`，零外链 CDN，含 5 作斜切主视觉横幅与 3 张无语言文字冲突的视频播放封面卡），全部 154 条相对链接与 63 处图片引用校验 `0` 断链、`0` 密钥/外链命中。
  - **同步注意**：`Agentic-galgame-maker` 仓的 `.github/workflows/sync-consumer.yml` 会在推送 `integration/community-desktop-main-20261202` 时以该分支快照更新 `GalHub-Community/main`；后续如需从主仓自动同步，请先将本批次改动并入该集成分支以免被旧快照覆盖。

- **根因**：此前 `configureGameUI` 仅传入了 `designPresetId` 与 `title` 元信息，未调用 `makeGalgameUIDesignPreset()` / `makeGalgameUIDialogueStyle()` 生成 `screens.title.elements`（`design-title` 与 6 个菜单按钮）及 `screens.ingame.elements`，导致离线 HTML 退回无样式居中文字与默认底部 `开始游戏` 按钮。
- **播放器与样式补齐**（`web/published-game.mjs`、`web/ui.css`、`web/ui-components.css`）：
  - 当内置预设 11 按钮 HUD 替代默认底栏（`controls.hidden`）且作品为多语种时，`#lang-toggle` 自动转为浮动芯片 `.gal-lang-floating` 贴齐对白框右上沿（与左侧 `.dialogue-nameplate` 同基线对齐），并同步本地化标题 6 按钮、`design-title` 与预设 HUD 11 按钮文案（`zh`/`ja`/`en`）。
  - 补充 `[data-ui-element="design-subtitle"]` 排版、左栏标题定向轻遮罩与 `@container(max-width:600px)` 移动端顶置标题/副标题 + 底部 3×2 预设按钮坞适配。
- **按封面构图与色温为 5 部示范作匹配 5 套不同内置预设**（均通过 `.galgame` 无损往返重建，`auditGalgameUIDesign` **5/5 通过、0 问题**，全部沿用原永久 `/play/<id>` 链接热更新至 Cloud Run 线上 8 作目录）：
  1. 《魔药店打烊后：请负责喝下这瓶真话水》（`1c1abcf41b0683a34776d04e24ad6d60` / rev 2 `908d94ecc01c48900963cf000b7b76b0`，`10.37 MB`）：**`velvet-gilt` 丝绒鎏金**（左栏 `x: 3.8%` 避让莉莉丝与芙蕾雅面部）。
  2. 《打烊后九分钟》（`e9410b9977a290c74c386beb35217c93` / rev 5 `d778b99b1e2ae0b3db91dc83dd711c61`，`2.71 MB`）：**`soft-romance` 暮色蔷薇**（茶玫花瓣柔圆角，左栏避让白霜）。
  3. 《绯色禁令：23:59》（`d27907f05c985dfd8c7d5fb297cc434a` / rev 5 `1e2ba7740f441b89536db7bc7ed68727`，`2.21 MB`）：**`ink-noir` 纸墨叙事**（松烟乌木 `0px` 古籍双线，左栏同时避让红酒杯、金怀表与陆沉舟）。
  4. 《霓虹夜班：心动营业中》（`40d7cd3153a1bbf7691f0b609c0be718` / rev 5 `61e1706f1f6db673b2ff04d61578f78a`，`2.75 MB`）：**`sugar-ribbon` 奶霜丝带·亮调**（草莓奶霜糖霜胶囊，左栏避让星野蜜）。
  5. 《星轨防线：零点誓约》（`d41070e397b3b695c3f40c517373fc58` / rev 5 `55c242a96ba35ece061d2fc7553b7818`，`2.51 MB`）：**`graphite-slate` 石墨中立**（深空暗钢 + 冰蓝 `#68c8ff` 左侧 3px 刻度条，左栏避让绯夜与日出亮斑）。
- **验证**：Headless Chromium 1255 实拍全部 5 作 `1280×720` 桌面、`820×720` 分屏与 `390×844` 竖屏标题页（归档于 `outputs/releases/community-preview-beta5/screenshots_titles/`）及游戏内浮动 `#lang-toggle` 切换（5/5 `fbHidden=true`、`btns=6`、说话人及 HUD 日语联动通过、`potion-after-hours` 中日独立音轨 `73a08a36d33c` / `916e60cd00ea` 完整内嵌）；`npm run check` 通过、`npm test` **556/556 通过**（`14.98s`）。

## 2026-12-07 原生中日双语双配、线上 Cloud Run 广场更新、《魔药店打烊后》从零实录与 v3 宣传片（待人工验收）

审阅分支 `review/community-acg-showcase`（接续同日提交 `00d7b59`，基于 `release/community-preview-1` `0553be8`）。**人工验收状态：待验收**（遵循 2026-11-27 暂缓合并策略，保留 `main`、`release/community-preview-1` 与 `outputs/releases/community-preview-beta4` 原样以便对照）。

- **原生多语言文本与中日双配音轨实时切换**（`server/engine.mjs`、`server/project-package.mjs`、`server/assets.mjs`、`server/export.mjs`、`web/game-ui-actions.mjs`、`web/published-game.mjs`、`web/ui-components.css`、`test/multilingual-voice.test.mjs`）：
  - `attachDialogueVoice` 支持 `options.language` / `options.primary`，写入 `voice.variants[lang]` 并向后兼容旧字段；`validateDialogueDraft` 新增可选 `speakerVariants`、`locationVariants`、`titleVariants`、`endingVariants`、`choiceVariants`；`filterRemovedAssets`、`project-package.mjs`、`assets.mjs` 与 `export.mjs` 全链路保留并压缩多语配音（`.galgame` 打包往返与单文件 `.html` MP3 压缩均已由 `test/multilingual-voice.test.mjs` 验证）。
  - 独立离线播放器自动检测多语种并挂载右下角 `#lang-toggle` 与 `.gal-lang-popover`（单语作品自动隐藏），支持 **中字中配 / 中字日配 / 日字日配** 一键预设及字幕/声优音轨独立混搭（同步入驻 `设置 → 阅读 / 声音`），实时切换对白、说话人、标题、地点、结局、选项与底栏控制文案并即时重播对应 `voice.variants[voiceLang]`。
- **线上 Cloud Run 作品广场部署与内容刷新**（`cloud/gcp/catalog.mjs`、`web/community.mjs`；GCP `cliff-api-514602` / `us-central1`）：
  - `cloud/gcp/catalog.mjs` 将单作者配额改为仅计活跃作品（排除 `withdrawn`），上限由 `8` 调至 `12`（全站 `64` 不变）；`web/community.mjs` 增加 `'zh/ja': '中 / 日双语'` 映射。
  - 通过受控 Cloud Build 服务账号 `galhub-pilot-build@cliff-api-514602.iam.gserviceaccount.com` 构建（Build ID `5b8bd86f-0798-4d07-8103-911e92d678ee`，镜像摘要 `us-central1-docker.pkg.dev/cliff-api-514602/galhub-pilot/community@sha256:5301360681a6c79b3460cb59d5362a096f7b3c695412128780bd45137ef66bbf`），修订 **`galhub-catalog-00013-hdk`** 承接 **100%** 线上流量（`/community` 深/浅双主题与 `/studio` HTTP 200 均已核验）。
  - **下架 3 部早期测试作**：`潮汐信箱`（`c97e0a8b30860aa64f3b206aa47a4f34` / `4d5d12f8500988f94535bac3db75a243`）、`雾港最后一束灯`（`8dbe006ac8aab07322b64bcb6afca540` / `e2c5f197ae3320e4b1c4e7dd67095a7f`）、`雨停前的失物招领`（`1c42aa5ff9c2af813b2169633e090a29` / `d222db09e465669d7fbb1d020a65e98d`）。
  - **保留 3 部既有高完成度作品 + 新上架 5 部中日双配示范作（线上共 8 部，8/8 封面接口 HTTP 200 有效 JPEG，桌面与 `390px` 移动端 `overflowX: false`）**：
    1. [魔药店打烊后：请负责喝下这瓶真话水](https://galhub-player-601687902275.us-central1.run.app/play/1c1abcf41b0683a34776d04e24ad6d60)（`1c1abcf41b0683a34776d04e24ad6d60` / `0dd6a3822b164ad676841ed16094e355`，`zh/ja`，HTML `10.36 MB` / `.galgame` `30.69 MB`，9 中 + 9 日双配）
    2. [星轨防线：零点誓约](https://galhub-player-601687902275.us-central1.run.app/play/d41070e397b3b695c3f40c517373fc58)（`d41070e397b3b695c3f40c517373fc58` / `ac6fcc931f210f05cfb98dc47adbc91b`，`zh/ja`，HTML `2.50 MB` / `.galgame` `1.86 MB`，4 中 + 4 日双配）
    3. [霓虹夜班：心动营业中](https://galhub-player-601687902275.us-central1.run.app/play/40d7cd3153a1bbf7691f0b609c0be718)（`40d7cd3153a1bbf7691f0b609c0be718` / `1bc80e2d519bbcc0f089d3753977a8df`，`zh/ja`，HTML `2.74 MB` / `.galgame` `1.98 MB`，4 中 + 4 日双配）
    4. [绯色禁令：23:59](https://galhub-player-601687902275.us-central1.run.app/play/d27907f05c985dfd8c7d5fb297cc434a)（`d27907f05c985dfd8c7d5fb297cc434a` / `a3fc4a96b478dd78cced7afaacc0dcd0`，`zh/ja`，HTML `2.20 MB` / `.galgame` `1.57 MB`，3 中 + 3 日双配）
    5. [打烊后九分钟](https://galhub-player-601687902275.us-central1.run.app/play/e9410b9977a290c74c386beb35217c93)（`e9410b9977a290c74c386beb35217c93` / `25d68f7250dd180333757122b5240613`，`zh/ja`，HTML `2.70 MB` / `.galgame` `1.90 MB`，4 中 + 4 日双配）
    6. [回车之前的心跳草稿](https://galhub-player-601687902275.us-central1.run.app/play/24679d372810c91fe8da450cb07b79c7)（保留，`zh-CN`，`29.14 MB`，96 句日语配音，保留非官方/非商业同人署名）
    7. [壶中问道](https://galhub-player-601687902275.us-central1.run.app/play/1a2d76b81103f6d0a67843763d612b04)（保留，`zh-CN`，`21.74 MB`）
    8. [今晚不用看时间](https://galhub-player-601687902275.us-central1.run.app/play/b500e91139619ce0341e80d0f8041cb0)（保留，`zh-CN`，`23.75 MB`）
- **全新沉浸模式全流程实录示范作《魔药店打烊后：请负责喝下这瓶真话水》**（隔离工程 `c2ea769e-43d3-47f8-9f2a-b977e2e4cddc`，导出至 `examples/acg-showcase/potion-after-hours/`）：
  - 仿《精灵幻想》工作流，在隔离 C 端 Studio 中**零预设角色**启动，接入 `pi / google-vertex/gemini-3.8-flash` 与本机 `ComfyUI 0.47.0`（`RTX 4070 Ti 12GB` / `12,878,086,144 B`）：实跑 **23/23** 项画面/配音/音效任务全部就绪（含原创质检重绘 100% 原创祖母绿炼金师芙蕾雅与 2D 绘本风魔药店背景、自动 `RMBG-2.0` 透明抠图、`Qwen-2.1` 像素锁定双人脸红差分、`/meta` 原生 RGBA「魔药浸湿」完整透明全身差分、历史回放双世界线分叉、2 张多图参考 16:9 双女主结局 CG、9 句 `Irodori-TTS-v4.1-Anime` 日语配音 + 9 句 `BreezeTTS2` 中文配音与 4 条 `Stable Audio 3` 音效）。
  - **诚实记录与未静默替换边界**：因本机未安装默认 `builtin-minimax-music3` 权重（缺少 `minimax_music3_text_encoder_pruned_bf16.safetensors`），实录期间 4 次默认配乐任务如实报 `HTTP 400 failed` 并显示于底栏，未静默替换演示音频；终版封装时显式导入原创 `YuE2` 纯器乐 BGM，校验 4 条显式 `storyLinks`（零死路），`.galgame` 预检 `0` 警告，导出实玩 `0` 控制台错误。
  - **实录中即时发现并修复的 2 项真实 C 端缺陷**：
    1. `web/published-game.mjs`：点击 `#lang-popover` / `.gp-style-popover` 内部按钮触发 `render()` → `replaceChildren()` 使 `e.target` 脱离 DOM，导致冒泡到 `<main>` 时 `closest()` 失效并误推进对白；已补充 `stopPropagation()` 并热更新 4 部线上旧示范作至 rev 4，Chromium 实测 4/4 通过（`voiceSwitched=true textSwitched=true spkSwitched=true`）。
    2. `web/immersive.css`：`body.immersive-mode #choices` 原 `inset: 22% 12% auto` 横穿双女主眼部；已调整为 `inset: auto 12% 33%; max-height: 36%` 并经实录截图复核完全避让面部。
  - **待后续跟踪的轻微观察**：切换到 0 镜头空工程进入沉浸模式时，在首幕落盘前的 `"世界正在回应..."` 遮罩下会短暂保留上一工程的 SVG `#bg`（不影响生成与落盘，记录备查）。
- **v3 零抖动宣传片与独立全流程实录纪录片**（`docs/social/` 与 `outputs/releases/community-preview-beta5/`，全部 `< 48 MB`，PyTorch CUDA `float32` 双三次亚像素缩放，`H.264 High@L4.1 yuv420p TV BT.709 30fps` + `AAC 160k 48kHz 立体声`，内含无旁白遮挡的 `Irodori-TTS` 日语声优实机音轨对比、《魔药店打烊后》实录、`《回车之前的心跳草稿》`长程标杆片段与真实线上 8 作广场录屏）：
  - 竖屏宣传片 `GalHub-ACG-Promo-Vertical.mp4`（`1080×1920`，`119.27s`，`23.85 MB`，`-14.2 LUFS`，True Peak `-2.0 dBFS`，SHA-256 `6236868bcdbfb50948bd36983b92ea713e784f541ca29205659a936936745451`）及 `.zh-CN.srt`（已复核修复第 11 镜移动端标题文字重叠）。
  - 横屏完整演示 `GalHub-ACG-Showcase-Landscape.mp4`（`1920×1080`，`238.95s`，`39.69 MB`，`-14.0 LUFS`，True Peak `-1.5 dBFS`，SHA-256 `067b6f65b0ed83ded4a18e3e0d9204eb19938de4f74145e2a366d14801305dcf`）及 `.zh-CN.srt`。
  - 独立全流程纪录片 `GalHub-Potion-Immersive-MakingOf.mp4`（`1920×1080`，`131.31s`，`23.15 MB`，`-13.6 LUFS`，True Peak `-1.1 dBFS`，SHA-256 `5de4ff62cd22e9450c82babed1340dd377f0f6161fe5d05fce4e6adbde586f2f`）及 `.zh-CN.srt`。
- **v3 自动化验证与归档**：
  - `npm run check` 离线契约通过；`npm test`（含新增 `test/multilingual-voice.test.mjs` 2 项，带本机 Python 3 + FFmpeg）**556/556 通过**（0 失败、0 跳过，`25.52s`）；11 个改动代码文件静态扫描零外链 CDN、零密钥模式。
  - 线上广场初次未滚动检查中第 7/8 张卡片因 `loading="lazy"` 未加载，经逐一请求确认 **8/8** 封面均返回 `HTTP 200` 有效 JPEG（`150.0–303.1 KB`）。
  - 归档 `outputs/releases/community-preview-beta5/` 已刷新 `verification.json`、`video-manifest.json`、`audits/{live_cloud_audit,potion_production_log}.json`、24 张 v3 实录截图、3 张 `4×4` 故事板与 `SHA256SUMS.txt`（99 文件）；本机端口 `4310` 经核验仍为 `QQ`（PID `11468`）未做中断。

## 2026-12-07 轻玩法插件 Galgame 美学改版、实时风格自定义与 v2 零抖动宣传片（`00d7b59`，已由上节 v3 刷新）

审阅分支 `review/community-acg-showcase`（接续同日提交 `ca14550`，基于 `release/community-preview-1` `0553be8`）。**人工验收状态：待验收**（遵循 2026-11-27 暂缓合并策略，保留 `main`、`release/community-preview-1` 与 `outputs/releases/community-preview-beta4` 原样以便对照）。

- **轻玩法插件成熟 Galgame 面板改版与用户自定义风格系统**（`web/ui-config.mjs`、`server/game-ui.mjs`、`web/ui-components.css`、`web/game-ui-actions.mjs`、`web/published-game.mjs`、`web/ui-editor.mjs`、`web/gameplay-editor.mjs` 及四款 `v1.1.0` 插件 `resources/plugins/{signal-calibration,investigation-puzzle,light-slg,turn-holdout}/player.mjs`；`versions/1.0.0/player.mjs` 完整保留兼容）：
  - 移除硬编码深青色 SaaS 卡片并改用成对 WCAG AA 语义变量（`--gp-*`）；新增 `auto` + **8 套亮暗皮肤预设**（5 套暗调：`velvet-gilt` 丝绒鎏金、`noir-dossier` 绯夜档案、`astral-tactical` 星轨战术、`glass-mist` 雾感琉璃、`uncanny-abyss` 诡秘深渊；3 套高明度亮调：`sugar-ribbon` 奶霜丝带、`soda-pop` 汽水波普、`ivory-editorial` 象牙手账）、**4 种避让布局**（`center` / `left` / `right` / `compact`，默认 `top: 7.5%; max-height: 55cqh` 不遮挡立绘与对白框）与 **6 种边框雕饰**（`auto` / `minimal` / `hairline` / `double-frame` / `corner-gems` / `pop-offset`），并支持不透明度（`0.65–1`）、圆角（`0–28`）、磨砂模糊（`0–24`）与自定义强调色。
  - **四款 `v1.1.0` 面板重绘**（`initial`/`restore`/`act` 玩法逻辑不变）：`signal-calibration` 分段共振槽与 `+N` 徽章、`investigation-puzzle` 双栏书房平面图与圆形猩红蜡封热点 pin、`light-slg` 轮次圆点与资源进度卡、`turn-holdout` 双阵营血条 / `◆◆` AP 菱形点 / 快捷技能按钮（与无障碍 `<select>` 同步）。
  - **作者与玩家双向自定义**：工作台 `界面 → 玩法面板风格（轻玩法插件）` 支持撤销/重做持久化，`#module-trial` 试玩栏支持实时换肤；导出后的离线 `.html` 玩家可在「`设置 → 显示`」或面板右上角「`✦ 风格`」浮层实时切换皮肤、位置、雕饰与透明度（本地持久化，不丢失当前玩法进度）。
- **四套示范作品同步重建**（`examples/acg-showcase/`，立绘统一置于 `position: 'right'`、插件面板 `layout: 'left'` 零遮挡）：
  - 《打烊后九分钟》（`nine-minutes`，`velvet-gilt` 丝绒鎏金）：HTML 1.90 MB / `.galgame` 1.37 MB。
  - 《绯色禁令：23:59》（`crimson-protocol`，`noir-dossier` 绯夜档案）：HTML 1.67 MB / `.galgame` 1.21 MB。
  - 《霓虹夜班：心动营业中》（`neon-shift`，`sugar-ribbon` 奶霜丝带·亮调）：HTML 1.87 MB / `.galgame` 1.39 MB。
  - 《星轨防线：零点誓约》（`starrail-holdout`，`astral-tactical` 星轨战术）：HTML 1.78 MB / `.galgame` 1.42 MB。
- **v2 零抖动双版本开源宣传片**（`docs/social/` 与 `outputs/releases/community-preview-beta5/`，H.264 High `yuv420p` BT.709 `30fps` + AAC 48kHz 立体声）：
  - 以 PyTorch CUDA 浮点亚像素双三次重采样（`torch.nn.functional.grid_sample(..., mode='bicubic', align_corners=False)`）替换 FFmpeg `zoompan` 整数像素裁剪，彻底消除缩放阶梯抖动。`cv2.phaseCorrelate` 90 帧二阶加速度实测：`v_01_shira` `jerk_rms` 由 `1.8158 px`（74 处 `>0.35 px` 跳变）降至 **`0.0196 px`**（0 处，**92.6×**）；`l_01_shira` 由 `1.1542 px`（60 处）降至 **`0.0101 px`**（0 处，**114.3×**）；`l_02_lucien` 由 `1.7976 px`（86 处）降至 **`0.0116 px`**（0 处，**155.0×**）。
  - 扩充 6 条克隆 `BreezeTTS2` 旁白与实录画面，重点呈现：**第三方内容生成 API 自由接入**（按角色路由，密钥仅存服务端）、**本地 RTX 4070 Ti 12GB 显存稳跑实测**（离线导出 1.67–1.90 MB 免显卡畅玩）、**轻量 AVG 快速导出 ⇄ 长程精品打磨双轨**、**剧情与世界线 4 线 8 节点可视化交互**（点击节点实时同步右侧舞台监视器）及**四款插件 Galgame 面板与 `✦ 风格` 实时换肤**。
  - 竖屏短片 `GalHub-ACG-Promo-Vertical.mp4`（`1080×1920`，90.64s，23.15 MB，`-14.1 LUFS`，True Peak `-1.8 dBFS`，SHA-256 `d943643641e12d75d5d0e6311dcd01a9660e40441f3f059e6ff8fa2618924147`）及 `.zh-CN.srt`。
  - 横屏完整演示 `GalHub-ACG-Showcase-Landscape.mp4`（`1920×1080`，165.04s，34.35 MB，`-14.0 LUFS`，True Peak `-1.8 dBFS`，SHA-256 `39d4deb7cc55fd6704ed031e7775751849241ecb587cc6d9710989a879c17d65`）及 `.zh-CN.srt`。
- **v2 自动化与实机验收**：
  - Headless Chromium 1255 跨暗/亮背景最坏对比度审计（`plugin_contrast_audit.json`，4 套示范作 + 全 8 套皮肤共 12 组）：**70/70 项全部通过**（`5.42:1`–`17.4:1`，含 `opacity: 1` 禁用按钮）、控制台错误 `0`、对白框重叠 `0`、卡片裁切 `false`。
  - 源码全量测试（含新增 `test/gameplay-ui-style.test.mjs` 3 项，带本机 Python 3 + FFmpeg）：`npm test` **554/554 通过**（0 失败、0 跳过，13.92s），`npm run check` 离线契约通过；15 个改动文件静态扫描零外链 URL、零密钥模式。
  - 归档 `outputs/releases/community-preview-beta5/` 已刷新 `verification.json`、`plugin_contrast_audit.json`、`jitter_benchmark.json`、16 张截图/故事板与 `SHA256SUMS.txt`（64 文件）；本机端口 `4310` 经核验仍为 `QQ`（PID `11468`）未做中断。

## 2026-12-07 二次元作品广场改版、四套一致性示范作品与开源宣传片（初版 `ca14550`，已由上节 v2 刷新）

审阅分支 `review/community-acg-showcase`（基于 `release/community-preview-1` `0553be8`）。**人工验收状态：待验收**（遵循 2026-11-27 暂缓合并策略，保留 `release/community-preview-1` 与 `outputs/releases/community-preview-beta4` 原样以便对照）。

- **社区作品广场前端改版**（`web/community.html`、`web/community.css`、`web/community.mjs`、`cloud/gcp/catalog.mjs`）：改用「暗夜剧场」默认深色主题（`#090b12` 底 + `#c91f4f` 绯红主 CTA + `#8cd8ff` 冰蓝标签）与「晴昼画册」浅色主题（`#f3f5fa`）一键切换；新增 Hero 缩略图坞（支持悬停/聚焦/降动效暂停自动轮播）、分类实时计数、可选 `tags`（最多 6 条、每条 ≤24 字，向后兼容无标签目录）及 `390px` 移动端单行顶栏与无封面投稿水印防遮挡。严格沿用既有 DOM 契约与零外链 CSP。
- **四套原创二次元示范作品**（`examples/acg-showcase/`，全员 PG-13 合规，弃用 SDXL `chenkinnoob-0.42`，参照主分支《精灵幻想》管线以 3 张 Nano Banana 锚点 + 本地 `Krea 2 Turbo` 锚点/背景 + `Qwen-Image 2.1 Turbo` 像素锁定表情差分与多图参考 16:9 CG + `RMBG-2.0` 透明抠图 + `BreezeTTS2` 音色设计/克隆中文配音 + `YuE2` 原创配乐生成；WebP/MP3 平衡压缩）：
  - 《打烊后九分钟》（`nine-minutes`，Galgame / 姐系反差，`signal-calibration@1.1.0`）：HTML 1.87 MB / `.galgame` 1.37 MB。
  - 《绯色禁令：23:59》（`crimson-protocol`，乙女向 / 书房搜证，`investigation-puzzle@1.1.0`）：HTML 1.64 MB / `.galgame` 1.21 MB。
  - 《霓虹夜班：心动营业中》（`neon-shift`，叙事 RPG / 甜酷夜班，`light-slg@1.1.0`）：HTML 1.84 MB / `.galgame` 1.39 MB。
  - 《星轨防线：零点誓约》（`starrail-holdout`，互动影游 / 轨道守点，`turn-holdout@1.1.0`）：HTML 1.75 MB / `.galgame` 1.42 MB。
  - `scripts/community-practice.mjs` 同步预置以上 4 作与既有《雾频来信》（共 5 部），`scripts/build-release.mjs` 已补充复制 `examples/acg-showcase`。
- **双版本开源宣传视频**（`docs/social/` 与本机 `outputs/releases/community-preview-beta5/`，H.264 High@L4.1 `yuv420p` BT.709 30fps + AAC 48kHz 立体声，实测 `-13.9 LUFS`）：
  - 竖屏短片 `GalHub-ACG-Promo-Vertical.mp4`（`1080×1920`，74.11s，21.77 MB，True Peak `-1.8 dBFS`，SHA-256 `740d647d327e6bd8b7b4b5f922fce45c7403a860270688f1b24d1f550a966dfd`）及 `.zh-CN.srt`。
  - 横屏完整演示 `GalHub-ACG-Showcase-Landscape.mp4`（`1920×1080`，115.60s，30.91 MB，True Peak `-2.0 dBFS`，SHA-256 `6d85def5f4da3a544a8e6abca391c9b36122cd1fc9e457a4ff1899692cee6327`）及 `.zh-CN.srt`。
- **实机验证与已知边界**：
  - Headless Chromium 1255 实测社区广场深色桌面、浅色桌面与 `390×844` 移动端：控制台错误 `0`、破图 `0`、横向溢出 `false`，15 项选择器 WCAG 对比度全部 ≥ 4.5:1（5.54:1–18.05:1）；完成本机练习场注册、邮箱验证码激活、独立 HTML 投稿、送审与 `approve` 上架。
  - 4 套离线 HTML 均在真实 Chromium 中走通对应 `v1.1.0` 轻玩法插件并抵达结局 CG。
  - 隔离工作台（零私有凭据复制）导入 `nine-minutes.galgame` 并接入本机 `pi`：初次使用 `google-vertex/gemini-3.5-flash` 时 `/meta` 成功但自由 Roleplay 返回一次 `状态变更必须是对象` 校验失败；切换 `google-vertex/gemini-3.8-flash` 后 `/meta`（实时将第 2 镜白霜眼镜立绘替换为微醺摘镜脸红差分）与自由 Roleplay（实时生成第 4 镜《微光下的指尖交错》）均实机提交成功（隔离录制未绑定自动配音/音效工作流，故状态栏如实显示 `配音 0/2 · 音效 失败 1`；剪辑时裁去模型等待静默帧）。
  - 源码全量测试（带本机 Python 3 + FFmpeg）：`npm test` **551/551 通过**（0 失败、0 跳过，13.05s），`npm run check` 离线契约通过；已扫描改版前端文件，零外链 CDN 与零密钥泄漏。
  - 外部模型生成质量、内容调性与最终上线发布仍待作者人工验收；Windows x64 完整安装包未在本批重新打包，线上 Cloud Run 目录服务未变更；本机端口 `4310` 经核验为 `QQ`（PID `11468`）未做中断。

## 2026-12-07 C 端社区首版候选包

增加本机发布练习场、作者撤回指定版本、保留作品链接的新版投稿、《雾频来信》双结局示例和本机 ComfyUI 工作流。日出 CG 已在 RTX 4070 Ti 实际生成，种子 7640501，PNG SHA-256 为 `08c1d5de8efbef3689cad88bfe1ebaba4a99fe8a07bc6d2afd71f6ba0c6b052e`。完整工程包已预检并重新导入，含 3 份图片。实录覆盖两条结局、工程导入、真实绘图、下载原件哈希比对、送审及撤回。使用包内 Python 和 FFmpeg 在 Windows 上运行源码全量测试，551 项全部通过。离线契约检查通过。安装包附 13 张截图、分功能视频、中文旁白和字幕。正式目录的升级需独立部署。操作见 [社区教程](COMMUNITY-PREVIEW.md)。

## 2026-12-04 C 端工作台内的作品社区

用户已在本机手动验收侧栏「社区」和 HTML 导出后的「上传到作品社区」，并确认推送。此后向原仓库的 `integration/community-desktop-main-20261202` 分支推送时，GitHub Actions 将当前源码树同步至 [GalHub-Community](https://github.com/222222222l/GalHub-Community) 的 `main`。目标仓库从本次验收快照独立记录历史，每次同步提交的 `Source-Commit` 指向原提交。

本地 C 端集成分支 `integration/community-desktop-main-20261202` 接入正式社区。侧栏「社区」在工作台中打开线上作品页。「发布游戏」完成单文件 HTML 导出后，可从本次结果或最近导出点击「上传到作品社区」。表单带入该修订的导出文件与工程名，作者可检查资料、选择类型并确认授权后送审。超过 50 MiB 时提示重新压缩导出。WebGAL 源工程继续输出网页 ZIP。

社区登录使用云端来源的分区会话。独立网站和嵌入入口分别验证各自的 Cookie。Chromium 在隔离引擎副本中浏览六部线上作品，从《潮汐信箱》的实际导出结果进入投稿，完成登录、核对预填文件及标题、送审和查看回执，再返回原导出窗口。账号和存储写入使用隔离测试服务，收到的 HTML 与引擎下载件 SHA-256 一致。正式工作台 4311 已重启并读回正式社区列表与登录入口。自动测试 547 项通过，4 项跳过，离线契约检查通过。

## 2026-12-04 网页自主上传 HTML 作品

作品广场新增「上传作品」入口，支持登录后直接选择 .html 或 .htm 文件，最大 52,428,800 字节。作者归属与署名来自当前账号，上传到私有对象存储后校验实际长度、HTML 内容和 SHA-256，再进入原有审核队列。用户在「我的投稿」查看状态。工作台冻结章节与运维整作的投稿流程沿用原限制。

隔离云端使用真实 Chromium 上传满额文件，核对待审状态、审核下载件、审核通过后的游戏内按钮及玩家下载件；原件和下载件摘要相同。未压缩与 gzip 传输均核对完整的 50 MiB。比上限多一字节的文件被拒绝。隔离浏览器另验证了传输失败后重试仅生成一条投稿记录。初次慢速下载验收暴露了传输时限问题，已调整大文件流式读取和 Cloud Run 请求时限，增加协商压缩。

正式目录修订 `galhub-catalog-00014-bup` 与播放器修订 `galhub-player-00008-xaf` 已接管流量。正式移动页面已复核投稿入口、登录引导及原六部作品列表，抽验了既有作品的播放和下载。全量测试 546 项通过、4 项跳过，离线契约检查通过。

## 2026-12-04 广场点赞、收藏和密码规则

正式目录修订 `galhub-catalog-00009-bek` 接管全部流量。展映区、作品卡片与详情页均可点赞和收藏。登录账号按作品去重，可取消；游客收藏仍保存在本机。目录支持按点赞数或收藏数降序分页，同量时按上架更新时间和作品 ID 排序。原账号收藏可幂等导入，上线核对时没有待导入的收藏。

社区设置新密码时统一接受 8–128 个字符，要求大写字母、小写字母、数字、特殊符号至少两类。现有密码继续可登录。隔离浏览器验证了 8 位密码注册、点赞与取消、收藏与取消、刷新保留、排序变化及手机布局。公网浏览器验证了三个展示位置、密码表单及排序入口，正式接口核对了六部作品的两种排序。测试中有一次系统随机分配了 Fetch 禁用的端口，重新运行后共 545 项通过、4 项跳过。离线契约检查通过。

## 2026-12-04 社区邮箱激活与密码重设

正式目录修订 `galhub-catalog-00007-rab` 接管全部流量。新注册须先验证邮箱，再设置密码并激活账号。老账号保持原登录方式，可凭当前密码申请绑定，在邮件中确认邮箱。通过邮箱重设密码后撤销所有旧会话与发布凭证，保留验证器。

云端候选使用 QQ SMTP 真发两封邮件，经过授权仅核对该测试账号在收件箱中的激活邮件和重设邮件，浏览器打开链接并完成两项提交。正式网址拒绝重复使用已消费的重设验证码，六部公开作品仍可读取。云端浏览器脚本在重设提交后的登录表单切换时超时，重设请求日志为 HTTP 200。另在隔离浏览器测试中等待登录表单就绪，核对旧密码拒绝、新密码登录成功。旧账号绑定、验证码过期、用途限制、会话与发布凭证撤销及两步验证保留均通过接口测试。全量测试 543 项通过，4 项跳过，离线契约检查通过。临时测试账号已清理。

## 2026-12-04 社区个人账号上线

远端 PR #8 的 `f861054` 已是本地 `9a37fe7` 的祖先。按上海日期检查远端分支、PR 与 issue，未发现当日新计划。Google Cloud 目录服务修订 `galhub-catalog-00005-nuw` 已接管正式流量，公开目录仍有六部作品。

社区注册采用用户名与密码，支持昵称、退出、密码重设、一次性恢复码和可选验证器两步登录。服务端依据有效会话处理账号设置和收藏，依据账号专属凭证识别工作台投稿。账号对象存放在独立私有桶，密码加盐后用 scrypt 派生，浏览器使用 Secure、HttpOnly 会话 Cookie。改密、恢复或启用验证器时撤销旧会话及发布凭证。

接口验收用两个账号提交同一项目，检查私有列表、状态读取、撤回、收藏、改密撤销及恢复码单次使用。Cloud Run 候选与正式网址均用 Chromium 实测注册、昵称、改密、验证器、重新登录、同设备切换账号后的收藏隔离，以及 390px 布局。自动测试 542 项通过、4 项跳过，离线契约检查通过。本地工作台 4311 已验证静态入口。试玩进度仍由独立播放器按作品保存在本机浏览器。

## 2026-12-03 《回车之前的心跳草稿》立绘修复上线

原试玩链接已切换至发行版本 `191d170f7ddac2a0f2c5a7a0b85d1469`。公网下载件和本地修复件均为 30,553,849 字节，SHA-256 均为 `bd6ad90e07f6ee8ae7528556807b5faaaab4d1298e8531e526ca5ab49558608b`。

此前版本 `b289d839c90855118fe2509c1076064b` 与本地导出件一致，两者都缺少舞台角色。rev561 工程中的九条素材移除记录屏蔽了立绘及表情引用，原始 PNG 均完整。发行副本按 rev551 的正常演出恢复了三位角色的主立绘和表情映射。制作工程的文件摘要保持原值。修复后的发行源副本、独立 HTML 和公网截图归档在本机 GalHub 的 `outputs/2026-12-03-heart-portrait-repair/`。

验收覆盖四条世界线的 28 个镜头位置，逐一比对出场角色、站位、表情贴图与历史正常版本。96 段日语配音的内嵌数据与前一线上版本一致。本地和公网 Chromium 分别走通三个结局并在每幕验证画面。首幕显示 ChatGPT 和 Claude，第二幕 DeepSeek 入场，三条终幕各自显示结局 CG。在旧版第 4 句实际快存后，新版从同一句继续并显示双人立绘。

## 2026-12-03 作品广场与完整示例上架

Google Cloud 目录修订 `galhub-catalog-00004-xfd`、播放器修订 `galhub-player-00004-cts`。广场从已上架版本读取真实封面，支持切换展映、按类型浏览、实时搜索、排序、设备内收藏、查看作品详情和复制分享链接。公开服务与本地工作台均经过 1440×900 和 390×844 Chromium 验收。两种尺寸均无横向溢出。545 项自动测试与离线契约检查通过。

| 公开作品 | 发行物与验收记录 |
| --- | --- |
| [回车之前的心跳草稿](https://galhub-player-601687902275.us-central1.run.app/play/24679d372810c91fe8da450cb07b79c7) | 从 rev561 的初始世界线导出完整三线，含 28 个路线镜头位置、96 个独立日语对白音频和结局 CG。立绘修复版 30,553,849 字节。下载 SHA-256 与本地网页发行版一致；Chromium 从公开链接走通 ChatGPT、Claude 和 DeepSeek 三个结局。标题页保留非官方、非商业标识，注明 ZipZipPipe、上善无形、立绘制作改动、原帖及相应许可。 |
| [壶中问道](https://galhub-player-601687902275.us-central1.run.app/play/1a2d76b81103f6d0a67843763d612b04) | 角色参考重制版 rev58 原件，22,800,021 字节，含六幅电影风分镜、12 句普通话对白与配乐。公网走通「云门开，乡泉枯」和「泉归乡，门不再开」。下载 SHA-256 与原交付一致。 |
| [今晚不用看时间](https://galhub-player-601687902275.us-central1.run.app/play/b500e91139619ce0341e80d0f8041cb0) | 年轻角色一致性重制版 rev56 原件，24,908,181 字节。欧·亨利《麦琪的礼物》现代改编，含六幅电影风分镜、14 句普通话对白与配乐。公网走通「空皮套里的表链」和「明天一起去」。下载 SHA-256 与原交付一致。 |
| [雨停前的失物招领](https://galhub-player-601687902275.us-central1.run.app/play/1c42aa5ff9c2af813b2169633e090a29) | 从演出版 v2 的 rev31 工程导出中文双结局网页发行版，5,636,727 字节，保留演出、BGM 和雨声。角色对白以字幕呈现，公开版省略权属记录不全的日语参考声。两条路线的离线和公网试玩均通过。 |
| [雾港最后一束灯](https://galhub-player-601687902275.us-central1.run.app/play/8dbe006ac8aab07322b64bcb6afca540) | 使用原 WebGAL 的 13 个场景脚本、三段原创有声动画和四幅图制作 406,781 字节的独立网页播放版。保留简中、英语、日语和两种结局。公网验收观测了实际视频进度、两个结局与换语言。 |
| [潮汐信箱](https://galhub-player-601687902275.us-central1.run.app/play/c97e0a8b30860aa64f3b206aa47a4f34) | 保留之前的正式冻结章节、原有分享链接和存档，新增来自实际场景的封面。 |

## 2026-12-03 个人版作品社区 · Google Cloud 单区域试点

最新规划草案 [PR #8](https://github.com/222222222l/Agentic-galgame-maker/pull/8) 的提交 `f861054` 已合入本地个人版开发分支。公开目录界面、输入过滤和契约测试沿用 [PR #7](https://github.com/222222222l/Agentic-galgame-maker/pull/7) 的成果。Google Cloud 上传、审核、播放器和本机投稿入口在此分支实现。已发出的 beta.3 安装包对应 `395bdf34`，社区试点属于后续开发。

| 验收项 | 2026-12-03 实测结果 |
| --- | --- |
| 投稿来源与身份 | 在隔离工作台用原创场景和图像制作两幕短篇，生成正式冻结版本。从导出任务取原件，未确认授权返回 400；重复投稿返回同一发行版本。第二作者查询他人回执返回 404，作者尝试审核返回 403。 |
| 云端发布 | 两个独立 Cloud Run 服务使用同一镜像和不同服务账号，部署在 us-central1。待审版本匿名访问返回 404。审核员下载核对后上架，云端目录与本机广场均可搜到作品。工作台浏览器从「章节发布」进入导出历史，可查到已上架回执。 |
| 公开试玩与下载 | Chromium 匿名访问，进入第二幕快存，刷新后读回同一句对白。离线 HTML 也通过此流程。线上下载与独立工作台导出均为 165,758 字节，SHA-256 为 `e158cd85279bdff1ab339c4a62daf3890d701e85a138e001878f69a9df18ea51`。 |
| 断点续传 | 实际向 GCS 发送 262,144 字节后中断，重新查询会话，从下一字节续传至 5,408,645 字节；通过云端 SHA-256 和冻结章节清单校验后送审，再撤回。单独上传无冻结信息的 HTML 返回 422，匿名直读私有对象被拒绝。 |
| 撤回 | 第二作者发布单独副本并撤回，目录移除。永久分享、固定版本试玩、内嵌正文和下载四种地址均返回 404。公开目录保留原创演示《潮汐信箱》。 |

[公开作品广场](https://galhub-catalog-601687902275.us-central1.run.app/community) · [《潮汐信箱》永久链接](https://galhub-player-601687902275.us-central1.run.app/play/c97e0a8b30860aa64f3b206aa47a4f34) · [投稿和审核操作说明](../cloud/gcp/README.md)

最终云端镜像摘要为 `sha256:81eb3bb042e8e9e3a4b1dd656a301582653570e5dea1add8463bc0a238f45cb2`，目录和播放器修订分别为 `galhub-catalog-00003-nxc`、`galhub-player-00003-26n`。本地 544 项自动测试通过，离线契约检查通过。另以 Windows 个人版构建和自带 Node 启动验证，作品广场返回 200，并显示云端样例；团队权限入口返回 404。

当前开放受邀投稿和匿名游玩。人工独立作者验收、举报流程、月度费用告警、日/新/北美独立网络测量与多语言目录见开发计划 4.5。正式发布安装包待人工验收。

## Windows 个人创作内测 0.2.0-beta.3

发行源基于 11 月 25 日作者验收后的主线 02c7ebf。Windows 个人构建保留本机主凭据和任务归属，只开放个人创作入口。工坊离线提供 7 个玩法与素材插件、8 个媒体适配包、Live2D、提示词润色及单人制作助手。该助手沿用已验收的主线实现。增量基线为正式 beta.2，构建 ID 前缀 c8a0e8d4875d。安装、插件与增量验收报告由发布脚本随产物生成。此次验证范围为本机离线流程，外部生成质量与摄像头跟踪效果另行验收。

2026-11-25 作者已通过本轮统一验收，范围为玩法插件 1.1.0、工坊入口与启停、素材处理插件拆分及草稿与保存反馈。下列各条保留交付当日的验证记录。主线接续 2.1.2 候选对比与采用。

## 2.1.2 精修候选对比与采用（2026-11-25，作者已验收）

上轮验收已记录并推送至 main，提交 `c046890`。在原生工程中，已另存的立绘、背景和 CG 可从候选素材卡或产出它的节点打开「对比与采用」。作者可以并排查看来源、候选和尺寸，选定角色主立绘、已有差分或镜头后核对目标当前绑定。采用与撤回均为独立工程事务，记录候选和前一绑定，按工程修订及目标原图校验；冲突后须读回最新状态再选择。旧版精修台保存的候选也可采用。

- 主树全量 528/528，正式服务所在分支 539/539，均零跳过，两树离线契约检查通过。定向测试覆盖角色与差分、还原空位、变更后的裁切或表情保护、镜头投影、离线 HTML 及工程包往返。开发中首次并发 HTTP 测试用了无有效 CSRF 的请求；改用编辑者会话后验证并发一笔成功、一笔 409，并单验访客拒绝。
- [Chrome 验证脚本](../scripts/verify-candidate-adoption.mjs)在工程副本中实际制作两张透明 PNG，核对比较图像素，采用到一个角色差分及一个镜头。模拟另一窗口先变更目标，确认冲突保留新绑定，刷新并选择后可采用；从候选素材卡撤回可恢复采用前的图片。原图、候选、其他差分与其他镜头的数据均保留。
- 正式服务原先已停止，已在上次使用的 15063 端口按原数据与认证目录重新启动，认证读回可用。启动前后原工程、工作区设置、访问控制与安装表哈希一致。实际编辑验收只使用测试副本。
- 作者可按[操作说明](ASSET-WORKBENCH.md#比较精修候选并采用到剧情)手验图像对比、指定采用和撤回，再以两个窗口验证过期绑定提示。2026-11-25 作者已确认验收通过。

## 通用玩法与插件参数入口（2026-11-23，待作者验收）

工坊与插件管理保留简短功能说明；图片、音视频、玩法和媒体 API 的详细配置放在各自工作面板。正式版静默运行的素材提示词润色可在插件管理直接调整，和工坊读取同一工作区设置。浏览器覆盖两处读写同步、持久化、保存失败时恢复，以及非管理员和已禁用插件的操作限制。

四个玩法包发布目录更新至 1.1.0。镜头绑定编辑器支持按表增删、排序、命名和试玩。进度与行动可设置多种增量；回合制对抗可编双方名单、行动效果、目标与开销；调查解谜可编热点、证据与通关组合；轻策略调度可编资源、行动变化、执行条件、结果优先级和剧情出口。测试故事和带剧情的发布样例放在独立样例工程。既有 1.0.0 绑定从可信历史版本加载原玩家规则及存档；升级插件包后，同一工程可以继续编辑旧绑定，也可以创建新版本绑定。

- 主树 525/525、正式服务所在分支 536/536 全量测试通过，零跳过。两树 `npm run check` 通过。回归包括显式升级后保留禁用状态、旧版与新版并存、按版本解析和回读存档。
- Chrome 工程副本验证了新增第三个参战单位、第四个行动、自定义进度，以及新建调查点并发放证据。轻策略实际添加第五种资源和第五个结果，上移、改结果 ID 后仍保留编写的结局与其他结果已绑定的镜头。试玩、保存、预览与离线 HTML 另行验证。旧版三出口作品覆盖读档、剧情跳转和断网运行。[表格编辑与保存脚本](../scripts/verify-gameplay-tables.mjs)。
- 正式工作台 15063 已重启，认证回读确认四个玩法包均可获取 1.1.0。工作区保留原有安装和工程内容，原先安装的信标校准显示可更新。正式数据上的升级由作者选择。
- 作者验收从「工坊 → 插件管理」检查简要卡片与更新按钮；从「状态 → 玩法模块」创建新绑定，自定义名单或资源，试玩并保存。选一个已有 1.0.0 绑定继续读档，核对原规则。

## 工坊插件入口、启用状态与参数（2026-11-23，待作者验收）

工坊原先按少数能力 ID 生成按钮，图片、音视频和玩法卡片只显示名称。现在工坊与插件管理从同一目录显示安装状态、功能说明和可调参数；已安装并启用的插件提供相应工作台入口。原生工程打开素材处理插件时自动筛选兼容素材，WebGAL 源工程提供素材画廊和适用范围说明。玩法数值、枚举、默认值直接来自插件清单。

工作区管理员可启用或禁用单个插件。首次安装和旧安装默认启用。禁用后安装记录、画布节点和素材保留，后端同时停止提供可执行能力。跨标签页同步状态；恢复启用后可继续原工程。制作助手有活动任务时须等待结束才能禁用。

主树全量 518/518，正式服务所在扩展分支 533/533，均零跳过；两树离线契约检查通过。独立 Chrome 副本从截图所示的工坊卡片实际进入编辑器、另存透明 PNG 和 1 秒 WAV，在另一工程验证禁用后前后端均拒绝新执行，再启用恢复入口；覆盖双标签同步。既有工坊回归另覆盖 18 个插件、11 种媒体协议入口、源工程与卸载占用保护。[浏览器回归](../scripts/verify-workshop-asset-plugins.mjs)

正式服务 15063 已重启，原工程、设置、凭据文件和安装表哈希一致。认证回读确认全部 18 个目录项均有功能说明和参数，原先已安装的图片精修、音视频裁切、信标校准、制作助手仍为已启用。第三方 API 未进行计费调用。

作者手验从「工坊 → 已安装插件」直接打开两种素材工作台，核对素材筛选、参数和另存；在 A 工程禁用一个插件，再到 B 工程确认它保留在列表中，重新启用后打开已有素材或节点。等待作者确认后提交推送。

## 2.1.0 素材处理插件与首批画布节点（2026-11-23，待作者验收）

图片精修和音视频裁切分别成为工作区可选插件，起始版本均为 1.0.0。工程可从素材卡创建修改节点，按住标题拖动，打开编辑器另存候选，并从候选接出下一个节点。工程包保留节点与素材，导入时会提示缺失的处理插件。卸载前检查工作区所有工程的节点引用。详见[操作与包结构](ASSET-WORKBENCH.md)及[总计划 2.1](DEVELOPMENT-PLAN.md#refinery)。

- 全量测试 518 项通过，零跳过。覆盖插件独立启用、在用节点与执行中的任务阻止卸载、工程修订冲突、导入含缺失插件的工程包并恢复候选 PNG，以及 FFmpeg 裁切含音轨和静音视频。主分支与正式服务所在目录均通过 `npm run check`。
- 在正式服务代码的隔离数据副本 15108 上，[浏览器验证脚本](../scripts/verify-asset-processors.mjs)覆盖无插件、仅图片、仅音视频、双装；实际另存透明 PNG，刷新后检查候选像素、按住对比原图；从两秒 WAV 截取 0.25–1.25 秒，核对 16,000 字节 PCM 与源文件对应片段一致。下游节点使用上游另存的文件；从第二个工程尝试卸载会显示第一个工程，删除引用节点并卸载后仍可播放片段。[草稿脚本](../scripts/verify-refinery-drafts.mjs)另行验证一键保存两张图，以及第二张保存失败后的重试。本次未进行人工听感和视频画面观感验收。
- 正式服务 15063 已重启，认证回读确认两插件均可发现、默认未安装。重启前后核对了原工程、设置、凭据文件及安装表哈希。测试工程和样片只写入隔离副本。此轮未重新构建 Windows 安装包。
- 作者手验：依次单装和双装，在两个工程核对菜单；从图像和媒体各创建一个节点，另存候选、刷新、接下游，核对原图与实际试听／视频播放；跨工程卸载应列出占用，移除最后一个对应节点后可卸载并继续使用成品。与 2.1.1 草稿反馈一起验收，再提交和推送。

## 2.1.1 素材精修台草稿与保存反馈（2026-11-23，待作者手验）

G4 已由作者验收，提交 `82cf454` 已推送到 main。按总计划从玩法进入素材制作。原有精修台已能顺序保存两张图；本轮使作者能看到、找回并逐项核对当前工程的修改。

- 编辑 A 后切到 B，「待保存草稿」按另存名称列出两项，点名称可切回对应编辑状态。顶部保存按钮按实际项数显示；最近一次精修保存回执列出素材库确认的名称。第二项失败时，第一项仍显示在已写入的回执里，余下草稿可继续编辑、重试。播放位置存档和工程写入各自反馈。
- 在主线及部署目录分别启动 `scripts/preview-copy.mjs`，用[浏览器回归脚本](../scripts/verify-refinery-drafts.mjs)向副本导入测试工程及两张确定性 PNG。Chrome 实际用魔棒清除 A 的一半像素并裁剪 B，来回切换两份草稿，保存播放位置，再执行一键保存。验证刷新后的派生 PNG 全部像素、尺寸、来源及工程事件，并核对两张原图。
- 两种保存路径分别验证：正常时 A、B 各提交一次；在测试浏览器中拦截 B 的首次保存并返回 503 后，请求顺序为 A 成功、B 失败、B 重试成功，A 的写入只有一次。亮暗主题待保存按钮的实测字色对比度均超过 9:1。全量 516 项测试通过、零跳过，两套代码均通过 `npm run check`。
- 修正启动时过早进入「界面」会留下空编排容器的问题。浏览器刻意延迟预览模块，先进入精修台，再切回「故事」，核对容器数量并用鼠标实际点击「存档」。正式工作台 15063 已重启，核对工程、设置、认证及插件安装表哈希，并读回了四个前端文件。
- 手验：打开「界面」，任选两张图分别执行删除选区和裁剪，填写不同名称。确认顶部显示两项、点击名称可以切换；切到「故事」用「存档」后，两项仍在。执行「一键保存所有改动」，回到精修台核对两项回执，刷新后到本工程素材库按名称找回两张派生图。未提交的像素编辑保留在当前页面，关闭或刷新前请先保存。

## G4 调查解谜与轻策略（2026-11-23，作者统一手验通过）

总计划 1.5。新增两个工作区可选插件。工坊安装一次后，各工程可以在「状态 → 玩法模块」绑定镜头、编辑参数、试玩、配置结果出口。两个玩法均复用 G1 的 `package/v1`，由玩法实例保存状态并让播放器接回剧情。HTML 发行物内嵌该作品实际用到的玩法。

| 机制 | 已开发 | 验证与手验路径 |
| --- | --- | --- |
| 调查解谜《末班邮戳》 | 配置三个热点的名称、位置、线索和道具，设置合成配方、错配反馈和出口。重复调查可重读线索，物品只发一次。 | 调查分拣台、值班簿、挂衣钩。用残存邮戳和铜衣牌错配一次，再选中残存邮戳快存。重开快读后加选投递页，组合出渡口签收地址，去渡口送信，进入「迟到的回信」。 |
| 轻策略《潮汐前哨》 | 复用原有中文轻 SLG 样例的初始资源、三班规则与三个结局。玩家可改派行动，交班时才结算，存档包含尚未结算的调度。 | 依次加固、取物、点灯。在第二班选取物后快存并重开，快读后核对补给 1／堤防 3／信号 0，结算本班。第三班点灯结算，接入「今夜照常靠岸」。 |

- 构建采用同一个原生发行队列。运行 `node scripts/build-gameplay-example.mjs examples/investigation-puzzle/last-post.json <新目录>` 或将输入换为 `examples/light-slg/project.json`，每次得到同名工程包和玩家 HTML。轻策略素材来源及三条完整路线见[样例说明](../examples/light-slg/README.md)。
- Chrome 在隔离工作区实测从工坊安装到工程导入、实例配置、预览、离线 HTML 和跨浏览器重开读档。另在状态面板改了热点名称和坐标，用试玩验证，保存再读回。已使用调查插件的工程在卸载时得到 409。对比两个播放器存档，错配后重试一次、三个策略结局及断网游玩均通过。离线验证零网络请求。
- 结合实际作品皮肤检查默认、悬停、选中、禁用和键盘焦点。调查文字最低 5.10:1、焦点标记最低 6.47:1；轻策略文字最低 7.45:1、焦点标记 11.47:1。调查在 390px 触屏视口走完调查、滑动、选择、组合和离开。可重复运行[调查浏览器回归](../scripts/verify-investigation-puzzle.mjs)和[策略浏览器回归](../scripts/verify-light-slg.mjs)。上述检查基于本机 Chrome 及触屏模拟。
- 主线 `npm test -- --test-concurrency=2` 共 516 项通过，零跳过，主线和部署目录 `npm run check` 通过。一次并发回归中，已有媒体 API 用例在 80 毫秒内未收到提交回执而超时；该文件单跑 10 项通过，随后重跑全量也通过。新插件加入目录后，裁切插件的旧测试改为按插件 ID 核对安装状态。
- 正式工作台继续使用 15063 和原数据目录。已在部署目录的独立数据副本上用同一组最终发行物重跑两个浏览器脚本。更新两个插件的工坊目录并核对原有安装表、工程、认证和设置哈希。作者已确认本轮两项玩法统一验收通过。

## G3 独立可玩样例《岚口值夜》（2026-11-23，作者手验通过）

总计划 1.4。交付可编辑的 `holdout-release.galgame` 和可直接在浏览器打开的 `holdout-release.html`。四条世界线、五个原生镜头讲述末班撤离车过桥的值守故事。三种战果各有后续对白与结局。此次验收范围为原生工程的独立发行、导入和战中存读档。

- [构建脚本](../scripts/build-holdout-release.mjs)使用临时工作区、工作区插件及原生发行队列。运行 `node scripts/build-holdout-release.mjs --output outputs/g3-holdout`，目标使用新目录或空目录。故事的工程、世界线和镜头标识在重复构建间保持稳定。工程包和 HTML 成对发布。
- 工程导入预检按插件和版本汇总绑定数量及当前工作区就绪状态。浏览器副本实测同一工程包在安装前显示缺少所需版本或能力；工坊安装后显示已就绪，通过「导入并打开」可编辑，用前端导出按钮也成功下载可玩 HTML。预检不会自动安装插件。
- [发布验收脚本](../scripts/verify-holdout-release.mjs)以 `preview-copy.mjs` 副本、工程包和证据目录为位置参数，`--html` 指定最终发行文件。发布预览、后台队列下载的 HTML 和交付 HTML 各自从第二回合快存、完全关闭 Chromium 再重开。读回双方生命、剩余行动点、补给、防御、动作序号，并逐项比较可选目标。三端都接入「一路放行」「接防钟声」「从水渠撤离」。两份 HTML 都在独立的断网浏览器配置中以 `file://` 打开，来自播放器的服务器请求均为零。本轮在同一台 Windows 机器验证。
- 作者手验可在第 1 回合让鸢两次攻击前锋并结束回合，第 2 回合让鸢给自己补给、舟防御自己，再快存、关闭、用同一浏览器打开同一文件并快读。预期双方守卫生命均为 5/5，各余 1 AP，舟处于防御，补给 ×1，后卫生命 4/4。
- 主线 `npm test -- --test-concurrency=4` 共 510 项通过、零跳过；主线与部署代码均通过 `npm run check`。本机 14311 在本次系统启动后落入 Windows 保留范围，实际绑定报错 10013；正式工作台本次按进程端口覆盖运行在 15063，仍使用原数据和认证目录，启动前后比对了 11 个工程文件、设置、认证和安装表哈希。试玩入口 15061 单独提供发行文件。

作者已通过守点玩法验收，并反馈发行页「执行行动」深字落在深底上。Chrome 复现为 1.11:1；修复作品皮肤选择器后，预览、队列发行物及实际交付 HTML 均测得「执行行动」默认、悬停、键盘焦点 9.53:1，禁用 6.00:1；「结束回合」8.27:1。两者均有 2px 焦点轮廓。重新生成原入口，工程与战斗镜头标识保持稳定。UI 制作与完整交付契约已加入合成底色和状态实测规则。

**场景原图。** 使用内置 ImageGen 生成，转存为[山口夜景 JPEG](../examples/holdout-release/pass.jpg)，同时用作标题和背景，图像随独立 HTML 内嵌。提示词如下。

<details><summary>查看生成提示词</summary>

Create one original, widescreen 16:9 landscape background plate for a Chinese narrative adventure. Cinematic hand-painted gouache and lithograph texture, richly atmospheric but restrained. High mountain pass in the blue hour of night after a light rain. A tiny mid-century signal keeper's hut with warm amber lit windows and a red signal lantern sits on the right third of the composition, above a winding road with distant pinpoints of convoy lights. Layered indigo ridges, slanting firs, low silver fog, wet reflecting road, muted jade shadows, subtle grain. Broad dark breathing space in upper left and lower foreground for a separately rendered game title and dialogue. Make the hut beautifully designed, solitary, with readable silhouette, an emotionally tender mood of keeping watch. No people, no text, no typography, no signature, no UI, no borders. Full bleed landscape.

</details>

## G2 回合制守点战（2026-11-23，作者手验通过）

总计划 1.3。《山口值守》是原生镜头验收工程，开局绑定守点遭遇，击退、守住和失守分别进入三个剧情镜头。双方各支持一至两名单位。作者在「状态 → 玩法模块」设置姓名、生命、每人行动点、攻防与补给消耗/效果、防御目标、敌方目标策略、守点回合数和出口。点「试打当前配置」可先试打，再保存绑定。

- [可选插件](../resources/plugins/turn-holdout/manifest.json)的规则和控件由包内 `player.mjs` 提供。工作区验证安装快照，编辑试打、发布预览和独立 HTML 使用同一个运行函数。后台导出在任务受理时固定所需函数；普通作品导出不含战斗代码。
- 玩家选择存活单位、行动、合法目标，再执行或结束回合。防御持续一个敌方阶段，补给受库存与生命上限约束。存档包含回合、每名单位的生命与剩余行动点、防御、库存及已结算动作序号。
- [规则测试](../test/turn-holdout.test.mjs)验证行动消耗、错误目标、倒下单位、补给、敌方轮换、重复提交、恢复快照、缺包、占用和后台发布。主线 `npm test -- --test-concurrency=4` 共 510 项通过，零跳过。主线与正式工作台代码的 `npm run check` 均通过。
- [浏览器复验](../scripts/verify-turn-holdout.mjs)在两个通过 `preview-copy.mjs` 创建的副本执行。两个副本分别用真实预览和断网本地 HTML 打出「山路放晴」「车队穿过山口」「岗亭失联」；第一击后存档，刷新快读读回前锋生命 2/4、鸢剩余 1 AP。面板把攻击消耗改为 2 后，试打、预览和导出均在一击后耗尽鸢的行动点。
- [作者手验工程](../resources/acceptance/g2-holdout-project.json)保留默认的 1 AP 攻击。正式工作台 14311 的工坊已列出插件，仍由管理员选择安装。服务重启前后核验原工程、设置、认证和安装表。作者已于 2026-11-23 确认 G2 通过，进入 G3 独立作品交付。

## G1 工作区玩法插件宿主（2026-11-22，作者手验通过）

总计划 1.2。工坊按工作区安装插件，原生工程在「状态 → 玩法模块」绑定镜头、填写参数，为每个命名结果选择目标镜头或结局。解绑写入工程修订，同时释放该工程对插件的占用。卸载检查所有工程，列出仍有绑定的工程及其归档状态。新工程无需预装玩法插件。

- 可选的[信标校准清单](../resources/plugins/signal-calibration/manifest.json)声明参数、玩家可见状态、动作、条件与出口。宿主按动作序号结算，保存每个实例的字段、版本、序号和完成状态。快读恢复进度；无模块数据的旧存档从实例初始状态开始。
- 原生预览、直接导出和后台导出共用播放器，只嵌入可达世界线引用的定义。有未安装依赖的工程可导入，面板显示受影响的绑定；预览和发布会报告缺少的插件及版本。交互镜头无法冻结为固定播放章节，检查结果会给出镜头。
- [宿主回归](../test/gameplay-modules.test.mjs)覆盖重复及乱序动作、同镜头连续操作、第二份清单的资源消耗与不同结果、旧快照、跨线出口、工程包、归档项目卸载保护及后台导出。主线运行 `npm test -- --test-concurrency=4` 共 507 项通过，零跳过；`npm run check` 通过。
- [浏览器复验](../scripts/verify-gameplay-module.mjs)在主线副本和正式工作台代码的副本上分别执行。工坊安装后切换工程，两个状态面板都能绑定模块；保存配置后重开读回，卸载弹窗列出占用者。在发布预览和断网 HTML 中从 1/3 快存、进行第二次校准、刷新快读回 1/3，再到「信号锁定」。两个播放器也实读 G0 的中继台快存并走到「静默守候」。
- 本轮支持确定性的整数状态、条件动作和命名出口，每个镜头可绑定一个实例。正式工作台端口 14311 已重启并核验原工程、认证、设置和插件安装记录。作者已确认 G1 验收通过。

## G0 旧格式数值工程与快存回归（2026-11-22，作者手验通过）

依据总计划 1.1 / G0，固定可读的[《山口中继站》工程](../resources/acceptance/g0-relay-project.json)及[中继台快存](../test/fixtures/g0-relay-quicksave.json)。工程使用主线 `cc234fc` 已支持的旧 JSON 备份格式；快存由该版本的浏览器播放器实际写出，使用专门制作的测试剧情。两份样本固定在仓库中，回归时直接读入。

| 手动操作 | 预期可见结果 |
| --- | --- |
| 开始游戏，选「接通备用电源」 | 电量 / 信号从 2 / 0 变为 5 / 2，跳到中继台。 |
| 在中继台点「快存」，关闭提示并选「发送求援」 | 电量 / 信号为 0 / 3，出现「救援已应答」。 |
| 刷新同一页面，开始游戏，点「快读」，再选「关闭电台」 | 恢复时为 5 / 2；结算后为 0 / 2，出现「静默守候」。 |

自动复验运行 `node --test test/mechanics.test.mjs`。[浏览器复验脚本](../scripts/verify-mechanics-relay.mjs)接收 `scripts/preview-copy.mjs` 创建的副本目录路径；可用 `GAL_STUDIO_PLAYWRIGHT_MODULE` 与 `GAL_STUDIO_TEST_CHROME` 指定本机 Playwright 和 Chrome。脚本只向该副本导入样例，用真实预览和断网的本地 HTML 各读同一份快存、走两个结局。另在独立导入的工程上，经「状态」面板把电量初值改为 3，保存、重开、导出后，玩家初始电量为 3。

首次全量测试中两条已有的本地 HTTP 用例报连接失败，其中一个测试进程停滞后结束；ComfyUI 重试文件单跑 6 项通过，4 路并发与随后默认并发的两次全量复测均为 504 项通过、零跳过，`npm run check` 通过。本轮只添加验收工程、存档和测试；作者已确认验收通过。

2026-11-22 已合并各工作区、社区与 OrgOS 草稿的开发排期。当前任务树、素材精修与无限画布实施卡统一见[开发总计划](DEVELOPMENT-PLAN.md)。下文按日期保留实现和验收记录。

## 主线玩法排期（2026-11-22）

本轮将状态面板、可选玩法模块和离线可玩样例列为优先交付，回合制对战是首个拟实现模块。视频仅保留过场制作与嵌入。实施基线、OhMyGame 对照和交付门槛见[玩法实施卡](PLAN-GAMEPLAY-MODULES.md)。

## 从画布生成未编排分支（2026-11-21 实现，2026-11-22 作者已验收）

- 将空心选项圆点拖到空白处可填写下一镜头的内容与要求，并从当前模式可用的文字模型中选择。已有选项继续复用。生成完成时镜头和连线原子保存，素材由简易固定脚本或普通工作流异步生成。
- Chromium 隔离工程使用替身文字模型验证了生成表单、异色拒绝、单次模型覆盖、刷新续查、镜头落点及连线持久化。确定性用例验证背景、立绘、配音、BGM 和音效入队。完整工作区 518 项测试通过。此次提交的独立快照运行了 503 项测试，全部通过，离线契约和画布浏览器回归也通过。本轮尚未跑真实媒体模型。

## 世界线画布圆点连线（2026-11-21 实现，2026-11-22 作者已验收）

- 分支与镜头后续使用颜色区分的输入、输出圆点。支持从两侧开始拖线，释放后直接保存。不同颜色和同一方向不能连接；右键输出端可断开或恢复自动连线。
- 节点可从整张卡片拖动。开始拖动时捕获指针，支持出框拖动、边缘自动平移和负坐标，刷新后保留排布。分镜画布可以全屏编排。
- 隔离 Chromium 使用《精灵幻想》的精简副本，验证同色吸附、异色拒绝、双向起拖、断开恢复、全屏以及节点拖出旧边界和刷新后的坐标。全量 516 项测试和离线契约通过。

## 世界线合流与镜头节点编排（2026-11-21 实现，2026-11-22 作者已验收）

- 节点图展示选项去向和未编排选项，区分起点、分支、结局及共享镜头。编辑者可手工连接跨世界线选项或镜头后续，断开或恢复自动判断，并保存节点颜色与备注。节点配置纳入工程包，原生 HTML 播放采用同一连线结果。
- 已保存的选项优先复用，缺少直接连线时可合流到同根世界线中状态相同的唯一委托镜头。新镜头继承当前分支的实际立绘，避免表情切换覆盖已有完整差分或独立立绘。
- 隔离 Chromium 使用《精灵幻想》实存剧本截取，验证农场手工合流、森林自动合流、未编排选项可见、颜色备注刷新持久化、回放可返回分支点以及回放无新增生成任务。独立浏览器也验证了原生 HTML 和沉浸模式的跨世界线后续跳转与回退。全量 514 项通过，离线契约通过。本轮立绘继承由确定性用例验证。

## 沉浸历史选项回放（2026-11-21，待作者手验）

- 普通点击只提交选项。草稿和附件留待编辑者单独发送。已保存的选项即使调整了编号、拆分了起点镜头，仍可按原选项和段落来源定位。只有显式发送 `/meta 重新生成选项 2` 等剧情重做指令才创建新版；仅有归档路线时提示恢复或明示重做。
- 使用《精灵幻想》「迟来的粘液危机」的两条已存路线在隔离浏览器验收。带重做草稿的三次普通点击均返回原目标、零生成任务及零工程变化。随后明确发送重做指令，真实 Hydrogen 新建一条路线，两个旧路线保持原样。覆盖旧编号选项重排、起点拆分及非剧情 /meta 请求。

## 完整立绘差分默认半身演出（2026-11-21，待作者手验）

- 从完整透明差分派生独立半身 PNG，沿用当前演出基底对应裁框；无裁框时采用居中的 4:5 半身取景。默认在舞台、历史回放和发布版使用半身。单镜头可显式设置 `portraitFraming: "full"`。有同名完整差分时，旧导演误建的 `_halfbody` 脸部贴片由舞台解析到对应半身图。
- 用《精灵幻想》「迟来的粘液危机」验证两人同框。克蕾雅 736×832，希尔薇 704×864，均为原基底裁框。真实 Hydrogen 指令完成全身与半身往返切换，刷新后保留，未新增生图任务。关闭鉴赏馆的离线 HTML 从标题开始播放也显示两张半身图。
- 正式工作台已补齐这两张派生图。核对工程中的全身原图、剧情事件及其他正式配置。510 项自动化测试和离线契约检查通过。

## Qwen 全身透明立绘差分（2026-11-21，待作者手验）

- 完整差分与脸部表情单独路由。服装、腐蚀、装备及姿态变化从角色全身透明设定图编辑，按原图保留完整构图并检查输出 PNG 的 Alpha。兼容旧导演把身体变化放进 `expressions` 的回执；已有同名脸部贴片时，可沿原差分 ID 重新生成，旧版留在角色历史。
- 独立副本用 `gemini-4-hydrogen` 发出纯 `/meta` 请求，由固定 Qwen Image 2.1 Turbo INT8 ConvRot 以希尔薇 1024×1536 全身图生成并保存整张差分。高级透明 Qwen 工作流也以同一参考实际生成完整立绘。两张成品均核对头顶、手、靴子和服装变化；独立浏览器检查角色卡默认采用完整差分并保留纯表情选项。
- 本机默认 Vulkan 在参考图编辑中报告 `device lost`，已为完整差分单独配置经官方 SHA-256 校验的同版本 CUDA sd-cli。简易模式固定脚本仍独立运行。样片与回执在 `.tmp/full-portrait-qa/`。全量 509 项及离线契约通过。

## 沉浸历史回放与立绘替换（2026-11-21，待作者手验）

- 沉浸画面顶部可定位各世界线的历史镜头。管理员和编辑者可在回放时用独立 `/meta` 指令替换当前镜头已有角色的立绘或差分。历史替换在工程事务内保存，保留对白、选项与演员摆位，并同步已合并的画面段落。并发修改目标立绘或构图时返回冲突。
- 独立 Chromium 验收以 `gemini-4-hydrogen` 提交实际指令，确认第一幕立绘变更、第二幕仍显示原图、浏览器刷新后第一幕仍显示替换图。回执没有生成任务。自动化覆盖角色与差分权限、并发冲突、世界线隔离及工程包回读。全量 507 项通过，离线契约通过。

## 简易沉浸全模型自动自检（2026-11-20，作者已验收）

- 进入简易沉浸会在后台检查。工作台「更多」、工坊及沉浸画面均可打开六项结果。Qwen 的背景、立绘、CG 与参考图编辑共用权重；YuE2 写谱和合成共用权重。检测区分文件、生成解释器、执行代码与设备。管理员可执行完整离线校验并复用校验记录。
- 在独立数据目录用真实模型完成全量离线校验，图像、配音、音效、BGM 写谱和合成均通过，空白文字模型 ID 被识别。Chrome 覆盖自动检测、两种权限、桌面及手机入口，过程中无媒体任务或页面错误。
- 正式工作台 14311 的六项均通过。原手验副本 14877 只有图像通过，文字配置缺模型 ID，配音缺生成 Python，音效还缺配套配置和推理代码，BGM 两阶段缺生成 Python 和推理代码。该副本能识别共享模型库中的权重。文字状态仅验证本地配置，完整自检不调用文字 API 或媒体推理。
- 全量 Node 回归 490/490、Python 音频自检 6/6、下载器回归 13/13，离线契约检查通过。一次 Node 复跑中普通抠图测试访问临时 HTTP 服务失败，随后未改代码整套复跑通过。

## S03 首个图像模型的准备与恢复（2026-11-20，作者已验收）

手验反馈：仅有外部权重、尚无专用 venv 时，旧面板允许先做离线自检，失败后还提示重复自检。已将准备环境作为该状态下的主操作，区分「环境未创建」和「解释器无法运行」。在作者使用的验收副本通过模型准备接口创建了 venv，再运行离线自检，浏览器确认三份外部权重已校验、独立 Python 环境已检测。全量 486 项 Node 测试与 13 项 Python 回归通过。

- 管理员可从「更多 → 本地图像模型准备」选择魔搭或 Hugging Face，提前准备 Qwen Image 2.1 Turbo INT8 ConvRot。页面分别列出本地候选、哈希校验结果及预计新增下载量。首个图像 venv 可从 Windows 发行包的 Python 创建，原有固定脚本继续按需补齐缺件。
- 通过真实 HTTP 接口取消准备任务，重新准备后完整校验三份外部权重，共 17,283,095,877 字节。纯离线自检核对了解释器、权重、执行器和可枚举设备。另在隔离环境调用同一固定生成脚本，产出可解码的 256×256 PNG。
- 两源的三个固定 revision 文件均用真实 Range 请求核对。针对 675,509,688 字节的 VAE，分别从两源续传最后 2 MiB，再校验完整文件的 SHA-256。执行器压缩包完成了一次真实全新下载。两源分别从空缓存完整下载全部权重仍待验证。
- Node 全量复跑 483/483，Python 下载器回归 13/13，离线契约检查通过。一次 Node 回归在清理沉浸测试的临时目录时遇到 Windows EBUSY，未改代码的整套复跑通过。另用临时 Windows 开发包的内置解释器和独立数据目录验证了模型面板及空库自检。

## S02 首个可选插件：原生立绘裁切（2026-11-20，作者已验收）

- 管理员可在工坊或从角色页安装随发行包提供的裁切插件。新工作区按需安装，已初始化的旧工作区自动迁移。卸载后停止接收新裁切，已受理任务继续完成。工程继续保存原图、裁片和镜头绑定。
- 在隔离副本安装后，从澪的透明立绘裁出 48×64 PNG。卸载后重新读到同一裁片，离线播放器 HTML 中也有相同的像素文件。重装后绑定仍在。另从已卸载的工作区创建副本，确认插件保持未安装。
- 浏览器验收覆盖从角色卡安装并返回、编辑者权限、保存到舞台及回放；API、制作助手、CLI 发现和旧任务兼容性有脚本回归。全量 475 项测试和离线契约检查通过。此次交付范围为随引擎分发的可信插件；第三方插件样例按 S11 跟进。[手验步骤](GENERATION-ENTRYPOINTS.md#原生立绘裁切插件)

## 创作者生成入口与工程样例（2026-11-20，待作者手验）

- [生成入口与工程验收样例](GENERATION-ENTRYPOINTS.md) 提供两份可直接导入的《雨后的选择》。每份有两条世界线、四个镜头和一名角色；无插件包携带六项素材，高级包另有一张绑定到车站镜头的微笑差分。
- 已在空白副本从工作台选文件导入，刷新并重开两个工程。在广场、车站与码头三处实际切镜，核对浏览器加载的背景、角色基底及差分。无插件包完成原生裁切并读回 48×64 PNG，角色设定原图保留。另验证跨镜头 BGM 持续播放。
- 工程包 HTTP 预检、导入、服务重开及素材哈希复核通过。在本机设置转谱和图像导出所需的 Python 解释器后，全量 470 项测试及离线检查通过。本轮的高级包使用预存素材，真实 ComfyUI 生成留给高级工作流验收。

## 按角色立绘提示词定声（2026-11-20，作者已验收）

- 沉浸导演首次设计声线时读取该角色的立绘生成提示词和设定。新 NPC 同轮共用 appearance；旧工程的自动默认声线可以在下一次对白补齐。裁切和抠图追溯源任务，缺少生成记录时使用角色外观。手动选声、参考录音和已绑定的台词保留。
- 实际工程副本中，gemini-4-hydrogen 参考澪的立绘提示词设计了年轻女性、清透中低音、平静且语速略慢的声线。用原日语对白、原情绪和原 seed 经本地 Irodori 生成 8.92 秒、48 kHz 的 WAV。验证已录制对白不会被覆盖，在副本腾出绑定后确认新音频可绑定并读回。
- 470 项自动测试通过，离线契约检查通过。作者确认澪的立绘定声样本可以接受，并要求继续下一项开发。

## 简易配乐与默认声线（2026-11-20，待人工试听）

- 实际测试场景的 BGM 描述已有钢琴、海边悬疑和忧郁氛围。旧简易脚本把描述原样送入写谱阶段。现在导演仅填写器乐编排，固定脚本清理合唱、演唱指令与歌词块，写谱和渲染都使用相同的纯器乐风格，渲染歌词为空。用含女声演唱及歌词要求的输入生成了 30 秒 WAV，保留了钢琴和氛围提示。
- 测试场景里实际出声的是澪。旧角色档案有明确的女性设定，配音任务却沿用了通用成人声模板。修正后在工程副本用同句、同种子与同情绪重新走逐句配音队列，确认新 WAV 已绑定到对应对白。已有参考音、手动指定的声线及种子优先。已录制的音频按原作品保存。
- 自动回归覆盖场景描述保留、中英文演唱提示过滤、旧档案回退、手动选声和参考录音。器乐样本与女声样本供作者试听。

## 固定脚本简易沉浸（2026-11-19，待人工验收）

原生工程的「简易沉浸」开关决定下一次请求的执行路径。开启后用独立文字 API 编排剧情，并从本地队列按需生成媒体；关闭后使用普通沉浸的模型与工作流分配。旧录音和图像在回放时直接复用。环境发现、下载源选择、缓存和手验入口见[沉浸模式](IMMERSIVE-MODE.md)。

| 验证项 | 本机证据 |
| --- | --- |
| 角色配音 | Irodori Anime 生成日语 PCM16 WAV。隔离浏览器中开场与续写各有一条 NPC 录音，当前句自动播放，刷新后两条绑定均存在。文字 API 使用固定 HTTP 样例。 |
| 图像生成与编辑 | Qwen Image 2.1 Turbo 和 Qwen3-VL 编码器均用 INT8 ConvRot，VAE 用 BF16。真实生成与参考图编辑分别产出 PNG；测试工程回读角色基底、微笑差分和修改后的背景，原图保留。实测使用 256×256。 |
| 音效与配乐 | Stable Audio 3 Small SFX 产出 5 秒、44.1 kHz WAV；YuE2 经器乐转谱产出 30 秒、48 kHz WAV。均核对非静音采样、素材哈希和镜头绑定。 |
| 安装与回归 | 本机复用磁盘已有权重与 Python，按需安装固定图像执行器并补齐音效配置文件。替代源、哈希错误、已有文件复用与保护用离线测试验证。无环境的浏览器路径仍可保存文字。 |

全量 Node 测试 468/468、离线契约检查与模型缓存回归通过。正式工作台在 14311 重启并通过认证读回；26 个既有工程、工作流、连接配置和认证相关文件哈希保持一致。

人工验收时建议在新场景中要求 NPC 说话、加入门铃和钢琴配乐，等待各项完成。再以原图为参考修改表情和背景，刷新回放，最后关掉开关继续一轮。本轮尚未在全新环境分别从两个源完整下载所有大权重，声音表现、角色相似度与音乐风格由作者试听、看图确认。

## S01 简易文字沉浸（2026-11-18，脚本通过，待人工验收）

- **入口与完成范围**　原生工程画布上的“简易沉浸”直连文字 API；空工程可当场配置并生成开场。新回合沿用原生剧情事务，已有选项可回放；未安装生成模型时只使用文字和既有素材。顶部菜单保留“高级沉浸 · 模型与工作流”。旧请求与省略执行模式的 API 调用沿用高级行为。
- **冷启动**　新工作区从离线编辑开始，普通工作台启动和简易连接保存跳过 pi 目录探测。打开工坊、选择 pi 或使用旧版 pi 润色时再解析高级配置。完整包中的内置工作流资源与 WebGAL 等仍在，拆包见 [S02–S11 开发卡](PLAN-SIMPLE-ENGINE.md)。
- **脚本结果**　全量 `npm test` 467/467，`npm run check` 通过。初次运行时 Windows 的 `python` 指向系统商店别名；设置 `GAL_STUDIO_PYTHON` 与 `GAL_STUDIO_IMAGE_PYTHON` 为带 Pillow/WebP 的解释器后，全量通过且无跳过。[沉浸服务回归](../test/immersive.test.mjs) 覆盖高级默认设为 pi、简易直连、零媒体任务、重启读回、拒绝简易媒体重试、无 API 时已有选项回放、HTML 导出，以及错误模式拒绝。
- **浏览器证据**　在 `preview-copy.mjs` 创建的合成工程副本中运行 Chrome，实际发出两次 HTTP 文字请求（本地固定响应服务），持久化两轮、媒体任务 0、页面异常 0。覆盖首次配置、关闭向导后返回手写、开场、自由输入、刷新与高级入口。修复了空舞台原按钮丢失和页面尚未准备好时可点击的问题。本机证据在 `outputs/2026-11-18-simple-core/browser.json` 与同目录截图。
- **复跑**　服务层运行 `node --test test/immersive.test.mjs`。浏览器层运行 `node scripts/verify-simple-immersive.mjs outputs/simple-acceptance`。使用测试机的 Playwright；独立安装时把 `GAL_STUDIO_PLAYWRIGHT_MODULE` 指向其 JS 入口，`GAL_STUDIO_TEST_CHROME` 可指定 Chrome 可执行文件。这两项只供浏览器验收使用。
- **本机交付**　按工作区配置启动 14311 源码工作台。已登录读回双入口、简易 bootstrap 和 9 个工程；启动前后 12 个工程、配置、认证文件的哈希一致。本轮未制作新发行包。
- **请手验**　新建一个有世界设定的原生测试作品，点“简易沉浸”，用自己的文字 API 生成开场并自由输入。返回制作后刷新，查看两轮对白和媒体队列，再从顶部菜单打开高级沉浸。真实供应商响应质量、用户机器上的体验待手验。HF / ModelScope 下载、本地 GPU/CPU 推理和插件安装继续按后续卡分别交付。

## beta.2 主题、章节选区、NovelAI 与系统提示词（2026-11-17）

- 暗色皮肤同步浏览器原生控件的 `color-scheme`，下拉选项使用皮肤文字色和面板色。
- 节点图支持 Ctrl / Command / Shift 多选与框选，通过“设为章节”命名并打开章节发布。镜头组可展开到原镜头；共享前缀需要选择对应世界线；章节范围保持同线连续镜头。
- 外部媒体 API 新增 NovelAI V5 High / Medium。Medium 使用独立模型、14 步和 Euler Ancestral、固定 UC；High 默认 23 步。SSE 完整结果进入共享媒体队列与素材库，支持取消、错误回执和 PNG 校验。当前接入文生图，宽高为 64 的倍数，界面可设置本次尺寸。
- 账户查询使用当前官方 image.novelai.net 的 `/user/subscription`。实测 api.novelai.net 对提供的持久令牌返回 400 并要求使用 image 域名。显示订阅/购买/合计 Anlas、V5 剩余及购买百分比、透支状态和恢复速率；缺失用量显示未提供。
- 管理员可在连接设置或工坊打开“LLM 系统提示词”，配置全局与十个功能项。全局和当前功能提示依次追加至引擎 system，作用于直接 API 与 pi 请求；制作助手每轮重新读取配置，润色缓存身份纳入提示词哈希。
- 浏览器隔离验收覆盖暗色控件、Ctrl 点选、Ctrl 框选、命名后章节范围、系统提示词保存与 NovelAI Effort/额度界面。真实 NovelAI Medium 经共享队列生成一张 1216×832 PNG，完成前后额度查询；百分比保留服务端精度，账户具体读数保存在本机验收回执。High 与参考图能力未做收费验收。
- 新增完整包运行时复用、beta.1 到 beta.2 差分构建、文件校验后独立版本重建与原子指针切换。新增安装/升级脚本与教程。466 项自动测试和离线检查通过。完整包安装/重启/裁切/导出，以及 beta.1→beta.2 实际增量升级均通过；增量覆盖错误基线、篡改文件、重复更新、运行中旧服务保留、数据与认证保全。发布验证结果分别保存为完整包和增量包旁的 `.verification.json`，源码与构建产物通过提交 ID 对应。


## 统一保存与单路线章节冻结 EP-01（2026-11-17）

- 精修台按项目登记并顺序保存全部图片/音视频裁切草稿，保留素材名称、角色目标、失败项和新改动；切换项目再回来可恢复当前草稿。顶栏显示全部待存项；剧本/工作流导入弹窗不再截断 Ctrl+S，也不会误触追加导入。
- 新增“章节发布”：稳定起止镜头 ID、范围检查、正式/测试冻结、历史版本预览及现有后台任务导出。每版冻结单条已演出路线，物化背景、角色/表情补丁、音频、UI、数值状态、动态模型 PSD/rig 与字体字节/授权；不携带世界书、角色私密描述或生成提示词。
- 章节以“本集待续”或原结局显示独立出口，停止声音和自动播放并返回标题；存档隔离到版本。源世界线不写 ending、不分叉，可继续第二章。后续角色/UI/对白及素材任务只能改变源工程。
- 工程包校验/还原覆盖冻结快照、嵌套 UI、素材哈希和独立字体资源；已冻结引用阻止素材移除，批量移除在写入前整体检查。HTTP、game_episode、game_export 和 CLI 共享事务与发布管理器；制作助手返回真实版本/任务回执。
- 浏览器使用合成隔离工程验证：两章范围→冻结→预览→待续返回标题→后台下载，控制台无异常，模型调用 0；精修隐藏图片及音频草稿、项目隔离、部分失败重试均通过。另有快照不变、字体授权、工程包往返、表情补丁、旧动态立绘绑定和数值状态回归。证据：outputs/2026-11-17-development。
- 最终 458 项全量测试及离线检查通过。浏览器与测试使用隔离目录，不修改正式工程；主服务已更新到 14311；9 个正式工程及配置等 27 个文件哈希不变，音视频裁切能力就绪。
- 首版按完整镜头、固定单路线发布；跨章节范围音轨需先拆分，数值条件跳转和实际镜头视频明确报错。测试冻结必须显式接受当前素材，播放器显示缺图/待任务提示。EP-02 外置媒体 ZIP、剧集目录、跨章记忆及新内测安装包仍未交付，见 [缺口审计](DEVELOPMENT-GAPS-2026-11-17.md) 和 [章节发布](EPISODES.md)。

## 开发文档与闭环审计（2026-11-17）

以 54bc785 为基线核对主计划和六份旧计划，完整清单见 [开发缺口审计](DEVELOPMENT-GAPS-2026-11-17.md)。确认统一保存存在“遗漏非当前精修草稿”和“导入弹窗截断保存”两处调用路径断点；章节发行、剧集目录、体验包和跨章记忆尚未完成。区分已有实现、只缺验收、源码/发行包不同步、历史延期及陈旧文档。本次只读核对代码和既有证据，未改功能、操作工程、调用模型或重新运行全量测试。

## 发布预览鉴赏页布局修复（2026-11-16）

- 在真实工程的自包含预览中复现：素材和差分底图均已正确嵌入，但自定义鉴赏列表被移动到独立 gallery-items 组件后不再位于 `.ui-runtime-panel` 内，旧缩略图规则失效；UI 图层的绝对定位图片规则又使底图脱离文档流，实测图片显示高度为 0、按钮仅 18px。
- 将卡片、缩略图、图片、差分切换按钮及音频控件的必要样式限定到稳定的 `.gallery-content` 内。底图恢复正常文档流，补丁图片保留原绝对坐标；保留作者卡片皮肤、列数、图片高度和独立布局，修复局部变量覆盖卡片图片高度的问题。预览与独立 HTML 共用同一份 CSS。
- 对原工程只读导出，核验 58 项资源、30 项鉴赏条目的素材映射完整，25 张去重图片全部可解码。真实 Chrome 在与预览相同的 CSP 下核对：11 组立绘缩略图高度恢复为配置的 220px，差分补丁坐标正确、详情完整显示并可返回、5 项背景、2 项 CG 的锁定/解锁状态、4 项音乐互斥播放，桌面及平板画幅无脚本错误。证据位于 outputs/2026-11-16-gallery-preview。
- 447 项全量测试和离线检查通过。本次未修改工程、鉴赏选择或素材，没有调用生成模型；已有预览快照和旧导出 HTML 需重新创建才能带入修复样式，旧 beta.1 ZIP 未重新打包。

## 沉浸选项回放、CG 执行与多图编辑（2026-11-16）

- 已制作选项按起点镜头/选项 ID 与标签查找当前或其他未删除世界线，直接返回原镜头并复用素材；不依赖原请求或生成连接，不改变工程修订。旧工程和完整包恢复兼容。`/meta` 可指定目标选项重新编排或增加分支，前端点击不再丢弃指导，原路线保留。
- 真实 CG 漏调度根因：旧导演把战斗插画写入 background，复用已有背景后被跳过；调度及 bindings 缺少 CG。现已支持 `media.cg`、CG 绑定、工作流目录及 `mediaWorkflows` 真实 ID 校验，CG 不受背景复用抑制。明确 CG 要求缺计划时有界修复；持续遗漏不会以文字承诺代替执行。
- CG 收集当前人物/差分、敌人与原背景作为分开的真实参考图，按编号说明身份及画风；缺人物图时等待依赖，重启可恢复。队列逐张上传本地参考并使用远端名称，修复了旧逻辑只上传列表第一张的问题。默认 CG 尺寸按工作流网格取 16:9，Qwen 为 1536×864；完成后整幅显示，不自动叠加立绘，迟到结果不覆盖手工构图。
- 核对 Qwen 官方仓库修订 ab96caa9：没有独立 Skill；本地两份官方提示词原文与上游逐字节一致。新增项目自有 `skills/qwen-image21-edit/SKILL.md`，按需供导演使用并纳入后续发行白名单；保留官方来源、文件哈希及协议。
- 447 项全量测试、定向 CG/参考上传/画布测试通过；最终离线检查与服务更新结果见 outputs/2026-11-16-immersive-replay。旧工程副本 HTTP 连续选择两次原选项，模型调用/新媒体任务均为 0，工程字节不变；现有 18 处已保存选项入口只读查找均命中。
- 真实 Qwen 工作流已在 18791 隔离副本接入 4 张参考并生成 1536×864 PNG，实际尺寸与原镜头绑定均读回核对；实图已检查，两位女主与敌人各自身份保留，画风与原参考一致性明显改善。原失败方图保留为旧素材，不重写对白/配音或增加世界线。真实调用验证的是该工作流与这组素材，不代表所有模型/提示词的质量；未做浏览器逐项点击验收，也未重新打包旧 beta.1 ZIP。

## Live2D 包体分析与后续扩展边界（2026-11-16）

- 对最终 beta.1 ZIP 按条目测量：Anime2.5DRig 目录解压 11.143 MiB、压缩 5.471 MiB，占下载包 3.32%；其中 Face Mesh 追踪占压缩体积 5.213 MiB。共享 Node/Python/FFmpeg 和外部模型权重不计作可移出的 Live2D 依赖。
- 记录制作扩展默认不安装、保留原仓库独立安装入口的后续约束。当前集成已有保存桥接、中文和离线播放修改；拆分前须处理已有动态模型的播放与导出，不能直接删目录或以未经适配的上游替换。
- 本次只进行实际 ZIP 统计、上游入口核对与文档更新，未修改运行代码、正式工程或已验收安装包；未重跑应用测试，也未声称可选扩展已实现。详见 RELEASE-SIZE-ANALYSIS.md。

## Windows 内测发行与目录整理（2026-11-16）

- 本地提交当前沉浸模式、素材精修、界面多选、工作流选择与导出代码。发布工具使用 esbuild 逐模块编译 ESM，保留原路径和函数序列化，不做会引入辅助函数的标识符混淆。
- 提供 Windows x64 自包含 ZIP、Install/Start/Stop 入口、中文安装教程和内测清单。随包 Node、同 ABI 最小 Python/Pillow、FFmpeg/FFprobe、WebGAL 4.6.6、字体和许可证；排除工程、素材、密钥及开发机配置。
- 程序按版本安装，数据与认证在独立目录；升级不强制终止运行任务，停止只作用于匹配本安装回执的进程。SHA-256 清单用于核对解压和复制完整性。
- 435 项源测试与离线检查通过。编译开发包已通过真实 Windows PowerShell 全新安装、中文/空格路径、包内运行时、音视频裁切、序列化 renderer、HTML/WebGAL Worker、重启和再次安装数据保护检查；最终分发包按同名 verification.json 留证。尚未在另一台物理机器或真实收费模型环境验收。
- 53 份旧隔离副本已通过可恢复的跨盘归档移出 E 盘，释放约 13.25 GiB；正式工程和生成文件保留。发行 ZIP 与验收回执位于忽略的 outputs/releases。构建与运行边界见 RELEASE.md。

## 精修台音视频裁切（2026-11-16）

- 音频与视频在精修台显示秒数起止点、切点滑条、当前位置标记、区间试听 / 预览和恢复完整区间。另存 WAV 或 H.264/AAC MP4，沿用原素材分类，保留来源及已绑定镜头。图片精修控件在音视频模式隐藏；关闭工作区会暂停媒体。
- engine.saveTrimmedMedia + POST media-trim 统一校验来源、真实时长与修订，保存派生素材和事件。FFmpeg / FFprobe 本地处理；精确切点重新编码，无声视频保留无声。HTTP 素材支持 206/416 字节范围读取，浏览器可直接跳转。
- 6 项新增用例、435 项全量测试和离线检查通过。全量测试使用已有 ComfyUI Python/Pillow，并发 4；未修改既有网络重试 / 登录测试。独立副本 HTTP 真正保存 3.25 秒音频与 4.24 秒含音轨视频，原文件与剧情不变，工程包往返通过。证据见 outputs/2026-11-16-media-trim。
- 验证缺口：电脑操作工具因无法可靠识别浏览器地址停止，实际浏览器交互和窄屏视觉验收未完成。没有调用文字、图像或媒体生成模型。详见 ASSET-WORKBENCH.md。正式 14311 端口原进程已停止，按工作区配置和当前代理环境恢复，并显式使用已有 ComfyUI Python；音视频能力已读回可用，9 个工程及工作流、设置、认证共 27 份文件哈希不变。

## 画布选区、折叠状态与角色名字框（2026-11-15）

- 移除右栏全部元素清单、空组件下拉框和布局起点按钮。Ctrl / Meta / Shift 点击增减选区；空白处拖动框选，Ctrl 拖动可从底板上开始框选。仅完整包住的当前分栏可见控件参与，Esc 可取消，成组选中后支持整体拖动、方向键、对齐和删除。
- 对齐与排列仅在多选时显示；只有缺失控件时提供「恢复缺失控件」。图库选择、本地导入和向选区拖入图片统一批量替换选中底板，保留几何、文字、功能和其他状态图。换图窗口直接使用画布选区，取消第二套目标列表。
- 侧栏原生 details 的展开/收起状态在选中、修改与重绘后保留；舞台动态折叠区在替换 DOM 前同步状态，避免尚未触发的 toggle 丢失。网格列数与间距随重绘保留。
- 游戏内名字框支持独立 speaker 元素：进入旧布局编辑时按原名字框位置生成草稿，显示真实说话人，可单独选中、拖动、缩放、换底板与调字形。显式隐藏/删除名字框不恢复旧内嵌框；旧工程未进入编辑前保留兼容显示。保存、HTML、工程包通过共享结构保留此元素。
- 429 项测试和离线检查通过；独立副本浏览器验证 Ctrl 三选、实际拖动框选、对齐、批量底板替换及撤销、缺失控件恢复、网格展开和参数保持、名字框坐标与宽度和素材保存。独立 HTML 实机确认动态名字、图片内嵌、坐标与宽度一致，旧内嵌名字框没有重复。证据：outputs/2026-11-15-canvas-editing。此轮未调用模型；不涉及生成质量评估。2026-11-16 已更新正式 14311 服务，保留原进程环境，9 个工程及工作流、设置和认证文件共 27 份校验无变化。

## 工作流由用户自由分配（2026-11-15）

- 工坊与高级设置的所有媒体用途、单次素材生成、角色声线、封面、标题、UI 和区域布局入口统一展示完整工作流目录（包括媒体 API）。原分类保留为目录元数据，不再作为调用门槛；保留现有默认值，新增用途默认值按旧行为计算，不迁移正式设置。旧默认参考文件收进兼容折叠区。
- 封面/标题/UI 按钮去掉固定模型名称，各窗口可临时改选工作流。模板根据所选工作流的原生透明能力使用 RGBA 或纯白背景；未映射尺寸的工作流沿用自己的尺寸。标题、图集切片与透明校验按实际请求用途执行，不把预设功能强加给其他用途。实际媒体格式、参考输入和容量仍验证。
- 角色固定声线不覆盖用户手选工作流；自动配音仍继承原声线默认值。沉浸模式不再私自用内置模型替换所选立绘/表情工作流，缺少编辑能力时提示补充。缓存区分用途，部分设置更新不清空其他默认值。
- 422 项自动化测试和离线检查通过。隔离副本浏览器确认 11 个用途均列出全部 16 个导入工作流，跨分类 UI/标题任务成功；真实 `google-vertex/gemini-4-hydrogen` 通过 `game_media` 指定同一自定义工作流成功生成标题。图像执行使用本地模拟 ComfyUI 验证调用、格式与入库，没有宣称测量各真实生成模型的画质。证据见 `outputs/2026-11-15-workflow-choice`。

## 常规文字继承本地 pi 与独立 API（2026-11-15）

- 工坊默认文字卡增加本地 pi 继承、指定 pi 模型和独立 API 三种来源。可直接选 Vertex，读取本地默认值/认证与 gcloud ADC；API 协议、地址、模型和 Key 独立保留。明确区分 pi 默认设置与其他终端会话的临时选择。
- 修复功能 API 路由沿用全局 pi 协议的问题；全局 pi 和功能 API 可并用，显式 pi 功能不被全局继承覆盖。沉浸和助手支持 `transport=pi-local`，请求启动时固定实际模型，显示与回执采用真实模型身份。
- 419 项测试、离线检查；真实 Hydrogen 在隔离 pi 默认配置副本中经过常规文字入口成功返回。没有改原 pi 默认值或正式工程；浏览器证据及局限见 [模型路由说明](MODEL-ROUTING.md)。

## 修复界面切回故事 / 舞台后预览消失（2026-11-15）

- 复现：界面工作台临时移走预览和工具栏，退出时错误地将预览插到分割线后、工具栏放到 main 顶部。网格第一行被分割线占用，游戏画面降至约 1 像素高度。
- 修复：临时分组时保存每个节点的原 DOM 位置，退出时还原原节点及准确顺序。预览保持在原分割线之前，工具栏回到制作工具容器，移除临时分组和分割线；保留画布、控件与草稿节点。
- 验证：增加 20 次分组/还原、相邻节点逆序移动及重复清理的回归测试；隔离副本浏览器连续 6 次界面与故事/舞台往返，分割线保持 10px，背景正常载入。调整故事比例至 57%、精修比例至 38% 后各自独立恢复，经过素材页再返回也正常，无控制台错误。完整检查与截图见 `outputs/2026-11-15-pane-switch`。本次是前端布局修复，没有触发模型或素材生成。

## 子界面编排、鉴赏选择与素材删除（2026-11-15）

- 继续优化内部组件：槽位、设置项及轨道/滑块、标签、鉴赏列表/卡片和名单正文均可独立选中、移动、缩放和换图；支持 Shift/图层多选、对齐、均分和自定义网格。批量换肤按画面、原素材或组件筛选，普通/悬停/选中/轨道/滑块独立保存，一次撤销且不改功能或几何。浏览器验证 7 标签跨页替换和撤销/重做、7 滑轨批量替换并保留单独滑块、自定义三列槽位与实际音量值。测试增至 411 项，离线检查通过。参考及设计规则见 [子界面组件设计](SUBMENU-COMPONENT-DESIGN.md)。

- 界面工作台增加「子界面」下拉，可编排存档/读档、设置、鉴赏、制作名单。四类面板角色接入相同画布、草稿恢复、撤销、保存、预览和 HTML 运行时；存档数量与制作名单正文可编辑，原有动态控件与关闭语义保留。
- 鉴赏按名称/类别筛选并勾选项目素材，新工程默认仅所选；旧自动收录兼容。未选素材不会因鉴赏库被嵌入导出，CG 解锁、角色差分及声音类别沿用运行时规则。工程包允许 UI screens.settings，同时继续拒绝无关 settings/API 配置字段。
- 工作台素材卡单项删除、复选批量删除和全选筛选结果，复用现有原子项目移除服务。提交前保存全部草稿；清理 UI/鉴赏引用并重置旧草稿，避免重新保存带回素材。只移除当前工程，磁盘、历史和其他工程保留。
- 验证：409 项测试与 npm run check；独立副本浏览器覆盖四页、保存后坐标/正文/槽位、声音设置、所选鉴赏、实际存读档、删除取消/单项/两项批量以及刷新不复活。5 份原图哈希保持，导出仅含选中鉴赏图片。真实 `google-vertex/gemini-4-hydrogen` 修改制作名单两字段，复查其余配置完全保留，并导出 ready；独立 HTML 内嵌素材正常显示且无控制台错误。证据在 `outputs/2026-11-15-submenus`。详见 [界面编辑](UI-EDITING.md)。

## 导出音频压缩与预设排版修复（2026-11-15）

- 修复独立播放器数值 HUD 的 inline display 覆盖 hidden，封面/返回标题隐藏，进入游戏才显示。原有历史 HTML 保持原样；重新导出使用新版渲染器，版本进入后台复用键。
- 预设对白保留 serif/rounded/monospace/kai/sans-serif 字体类别，并贯通校验、工具与导出；旧预设可从按钮类别继承。长标题按真实字体、换行和字距适配，不截断内容；104 个浏览器组合（13 预设 × 4 宽度 × 中英）均通过边界检查。
- “对白与按钮”保留五项有效功能，在可用时浮出展示，选择后收起；界面编辑模式不再留下空折叠，避免展开工具挤小舞台。
- 配音/BGM 各自支持保留原编码或 MP3、32–320 kbps 和单声道；均衡 96/160、轻量 64/96。使用本地 FFmpeg，不经 ComfyUI、不覆盖原文件；单独统计大小，较小的原编码保留，取消清理临时文件。HTTP、助手与界面共享任务。
- 正式 14311 服务已更新（进程 5684）；当前已保存 r72 已生成新版全声音轻量 HTML（10,772,493 字节），位于 outputs/games。9 个项目、连接/认证与本地工具配置共 13 个文件在重启和导出前后哈希不变。
- 406 项测试、项目检查通过；独立码率 48/160 实际经 UI 导出；副本保留全配音与 BGM 的轻量包 56,972,539 → 10,772,490 字节。Hydrogen 实际调用 start/get 核对 ready、两类码率与大小，工程哈希不变；独立 HTML 中配音 readyState=4、无解码错误，封面/开始/返回标题均验证。详见 [导出说明](GAME-EXPORT.md)。

## 可配置的原生 HTML 导出（2026-11-15）

- 原先仅触发浏览器 Blob 下载，工程 output 目录没有产物；等待没有进度，失败 toast 被 modal 顶层遮挡。现改为持久后台任务，弹窗内显示保存/整理/压缩进度、失败原因、大小、服务器完整路径与可重复下载入口，并支持取消和最近导出。主发布入口及项目管理共用窗口；源工程仍沿用 WebGAL 发布。
- 原画质/均衡/轻量预设；可单独选配音、立绘及表情、背景/CG、BGM、SFX、鉴赏库。背景和立绘各自设置 WebP 质量及最长边；保留 Alpha，不填底色，表情补丁和基底保持尺寸。压缩只处理导出副本，不覆盖素材。UI/PSD 保持原编码；音频限制已由上方独立 MP3 压缩更新。
- 正常启动写入 `outputs/games`，可用 `GAL_STUDIO_EXPORT_DIR` 指定服务器目录；createApp/隔离副本默认写自身数据目录的 exports。旧 GET `/export` 及完整工程包保持兼容；`game_export start/get/list/cancel` 与 HTTP 共用任务管理器、认证用户、固定修订及素材/产物哈希检查。ready 才显示下载；重启中断和损坏文件有真实失败回执。
- 404/404 自动化测试及项目检查通过；新增实际 WebP/Alpha/表情坐标、资源排除、保存失败、固定修订、身份、取消/重启及 HTTP 下载验证。隔离《精灵幻想》r64 原画质 76,217,399 字节，轻量且无配音/鉴赏库 15,832,622 字节；浏览器实际下载落在本机 Downloads，独立静态服务播放时背景与透明立绘均正常。证据在忽略目录 `outputs/2026-11-15-game-export`。
- WebP 是可选本地 Python/Pillow 编码器（本机已验证），优先 `GAL_STUDIO_IMAGE_PYTHON` / `COMFY_PYTHON` 后尝试 python/python3；缺失时明示原画质可用，不假装已压缩。导出构建本身不调用文字或媒体模型；补做真实 `google-vertex/gemini-4-hydrogen` 助手验收，实际执行 inspect → game_export start（复用同配置产物）→ get，核对 ready、选项、路径与字节数，原工程哈希不变。全量测试曾遇到原有随机监听端口落入 fetch 禁用端口的问题，复跑 404/404 通过。
- 正式 14311 已更新为进程 25836；9 个项目、连接设置与认证共 12 个文件在重启和导出前后哈希保持一致。正式已保存修订 r65 生成原画质 78,474,084 字节和关闭配音/鉴赏库的轻量版 15,832,622 字节，实际保存在 `outputs/games`；浏览器草稿保留，未替用户提交尚未保存的编辑。

## 原生 RGBA 裁切与 RMBG 2.0 首选（2026-11-15）

- 替换旧 ComfyUI RGB 裁切链：Node 本地逐像素复制 RGBA，保留透明/半透明和隐藏颜色，不重绘、不缩放、不填背景；Windows JPEG 也在本地解码。共享队列不等待 GPU，本地任务无需 ComfyUI 连接；旧裁切任务重试走新处理器并保留旧回执。
- 独立抠图支持完整 `designPortrait`，与裁切解耦。自动与独立立绘抠图首选 RMBG-2.0，BEN2 仅显式备用；Easy-Use 默认同步为 RMBG-2.0。工具、任务字段与“裁切记录”区分本地裁切和抠图，并提供实际 Alpha/像素保持记录。
- Hydrogen 在 ComfyUI 地址不可达的副本中实际调用原生裁切，ready、hasTransparency=true，RGBA 全像素匹配。398/398 测试与项目检查通过。原始静态测试一次随机端口失败，定向与全量复跑已通过，失败记录保留。
- 正式服务已更新；《精灵幻想》两位角色从原始全身图做 RMBG-2.0 后原生裁切，修复黑底并保留头顶、双手。目标项目仅图片相关绑定更新，剧情/世界线/声线和 306 条旧任务保持；其余项目、模型配置及认证文件哈希不变。说明与证据见 [原生裁切](NATIVE-PORTRAIT-CROP.md)。
- 正式 14311 进程 17188、ComfyUI 27736，后台无活动任务。浏览器逐项确认新裁片尺寸、原阅读位置 06/06、透明森林叠加，以及“原生裁切记录”棋盘格预览。目标项目修订 54→62，9 个项目保留；未提交或推送 Git。

## RMBG 2.0 安装修复与 BEN2 默认（2026-11-15）

- 从魔搭官方 `briaai/RMBG-2.0` 补齐 6 个缺失文件（884,971,429 字节），SHA256 全部匹配，保留原 ONNX；修复 Easy-Use 误将仅含 ONNX 的目录作为 Transformers 模型加载的问题。冷重启后实际完成 1024×1280 透明图与蒙版。
- 本机 Easy-Use 新节点默认改为 BEN2，已通过运行中对象信息读回。应用正常新任务原本已经使用 BEN2；残留内置 1.4 预设迁移为 BEN2 兼容入口，历史输出/快照及自定义图保留。旧自动抠图不得重新提交 1.4，仍支持恢复已有远端任务。助手与提示词记录显示实际抠图模型。
- Hydrogen 助手实际提交 BEN2 并查询 ready，未发生重绘或重复提交；394/394 全量测试和项目检查通过。完整来源、安装位置、备份和执行证据见 [修复说明](RMBG2-REPAIR.md)，原始记录在 `outputs/2026-11-15-rmbg2-repair/`。
- 正式 14311 已更新（PID 27508），ComfyUI 经 Manager 原参数重启后为 PID 6228，RMBG 2.0 冷启动再次成功。9 个项目及配置/认证共 12 个文件哈希不变，302 条原任务文件均不变，工作流只迁移已知旧 1.4 内置预设。浏览器确认“抠图模型：BEN2 · 前景边缘优化”，正式登录已恢复；未提交或推送 Git。

## 多 LoRA 与沉浸主动角色表情（2026-11-15）

- 图片与本地 MiniMax H3 视频预设支持最多 5 项独立权重/开关 LoRA，按顺序串联，保留原视频加速节点；旧配置、任务快照及重试兼容。工坊提供逐项本地列表检索，摘要与任务记录显示全部已启用项。见 [LoRA 说明](LORA-STACKS.md)。
- 沉浸导演主动规划新角色外观与显著情绪差分，每轮最多 2 个、每角色 1 个，语义 ID 复用。持久调度等待基础立绘，再选参考编辑工作流生成差分；语音资料不再阻塞未配置脸区的完整差分。就绪后仅切换原目标镜头，保护手动编排、角色改动和手动差分；媒体完成不会使正在生成的下一幕发生剧情冲突。
- Hydrogen 实测普通剧情输入，无 `/meta`、无预设角色，主动生成米拉立绘及 worried 差分，并自动绑定镜头。图像使用实际 Krea2 LoRA 与 Qwen 编辑，证据见 `outputs/2026-11-15-lora-expressions/`；该定向副本首轮只配置角色流程，背景/音乐/语音未配置警告如实保留，不代表完整游戏交付。
- 保持媒体质量边界：生成与自动抠图可能仍有软边/残留，需要人工精修；未证明所有模型都会稳定主动规划，也未实测任意五 LoRA 叠加视频的兼容性或质量。
- 392/392 全量测试与 `npm run check` 通过。第二轮浏览器普通剧情继续主动生成 smile 差分与日语配音；差分就绪后无需刷新切换画面，阅读位置不变。正式 14311 已更新（PID 4936），9 个工程及模型配置/认证共 12 个文件哈希未变，14 个工作流原图与已有参数保持，仅两个视频预设新增默认关闭的 LoRA 挂载点。未提交或推送 Git。

## 精修缩放、上下分割与立绘纯色底策略（2026-11-15）

- 精修增加放大/缩小、1:1、适合窗口、5%–800% 连续滚轮缩放、鼠标锚点保持，以及抓手/空格/中键平移。视图变化不改动图片像素或进入编辑历史。
- 上下编排/精修面板复用故事页分割器，支持拖动、方向键、双击重置与比例持久恢复；切回故事页恢复原 DOM 和布局。1600px 与 390px 浏览器均已验证。
- 修复 BEN2 包装将 requiresAlpha 误当作生成模型原生透明，以及半身立绘固定追加 transparent background 的问题。非原生角色使用纯白或明确纯黑底，原生工作流保留透明，局部脸区修补不重写背景；生成前与润色后再次规范化，共用 API 分支同样处理。
- 389/389 全量测试、项目检查通过。真实本地 Krea2 + BEN2 完成 768×960 立绘，原图四角为 [255,255,255] / 近白色，输出有效 Alpha；实际背景与原图保留。自动抠图仍可能留有小块或边缘残留，未宣称完全替代人工精修。
- 证据：`outputs/2026-11-15-zoom-cutout/`。不自动重画已有工程素材；旧任务的新派发也复核背景策略，已有完成图片保持原样。
- 正式 14311 已更新（PID 36820），9 个项目及配置/认证共 12 个文件哈希未变。登录恢复并实际展示 100% 放大与上下比例调整；缩小编排区时图片、文字和按钮同步缩放。全量 389/389 后，最终预览适配另通过 21 项针对性回归及项目检查。未提交或推送 Git。

## 通用素材编排与人工精修台（2026-11-15）

- 界面页素材库移除仅 UI/封面过滤，默认当前工程，支持跨项目选择、目录/类型层级、搜索和逐类展开。全部媒体可拖动；全部图片可编排/精修，音视频可拖入预览与复制。
- 将下方空白区域改为图片精修台，支持裁剪、容差魔棒（连续/全图）、自由套索/逐点套索、删除/仅保留、透明预览、缩放、原图对比和撤销重做；可另存新 PNG 或应用到明确角色绑定。统一 engine 写入口，原图保留、来源与 revision 检查、过期角色绑定保护、工程包来源依赖均已验证。
- 上方可见图片图层可合并导出为立绘、背景、CG 或 UI 素材；保留原游戏 UI 编排。修复拖动后的 UI 撤销快照格式。窄屏采用顺序滚动，避免多个面板各挤成很小的视窗。
- 384/384 测试与项目检查通过；隔离副本浏览器实际完成魔棒、套索、裁剪、撤销/重做、保存/绑定、立绘和音效拖放、1280×720 CG 合成，以及 1600px/390px 布局检查。像素结果和截图见 `outputs/2026-11-15-asset-workbench/`。
- 边界：像素历史保存在当前页面，不含羽化/发丝恢复或音视频剪辑；精修角色不会自动改写所有历史手工舞台引用。详细使用、内存边界与 API 见 [素材精修说明](ASSET-WORKBENCH.md)。本轮人工像素操作不调用生成模型。
- 正式服务 14311 已更新（PID 28148），四个新增静态模块在线返回 200；9 个原工程、模型配置和认证共 12 个文件哈希全部未变，无活动生成任务。浏览器登录已恢复并打开真实角色精修台，原有未保存 UI 草稿保留；未提交或推送 Git。

## 沉浸输入、混合制作与按功能模型设置修复（2026-11-15）

- 主角原文保存为 `player` 正文，剧本、编辑器、舞台、独立播放与 JSON 剧本往返均保留姓名与内容。长输入分段保留字符；NPC 配音索引顺移。启动时通过 engine 一次性恢复旧 action-only 沉浸记录，保留历史媒体与分支。
- 支持剧情后直接接 `/meta` 同时提交，分离剧情与制作指令、附件与作者事件；指令不进入台词。怪物规划与攻击音效映射到已有媒体队列；历史被忽略的指令不会因恢复而自动调用模型。
- 工坊新增按功能模型设置，分别列明默认文字连接、沉浸导演、制作助手及媒体工作流。持久覆盖只保存模型标识；API 复用默认连接凭据，pi 使用本机配置。助手临时下拉明确只影响助手；沉浸回执显示实际模型。
- 380/380 全量测试及项目检查通过。真实 `gemini-4-hydrogen` 混合消息生成怪物立绘、背景和攻击音效并绑定；默认 Carbon 与两个 Hydrogen 路由独立实测成功，助手实际返回 `google-vertex/gemini-4-hydrogen`。浏览器验收剧本主角正文、沉浸回放与工坊保存/刷新。证据：`outputs/2026-11-15-immersive-followup/`。
- 边界：pi 的沉浸文字入口仍不支持图像参考，工坊明确提示使用视觉 API。章节发行等原计划未在此次修复中扩展；未验证所有模型的审美、音效主观质量或长篇一致性。
- 正式服务 14311 已更新（PID 30752），当前沉浸为 API Hydrogen、助手为 pi/Vertex Hydrogen、常规文字默认仍为 Carbon。9 个原工程保留；其中《精灵幻想》恢复 4 条主角输入、5 个镜头与原事件前缀均保持，另 8 个工程与认证文件哈希未变。仅预期的项目迁移及模型分配配置发生变化，原文件已在本机 `.tmp/immersive-followup-main-backup` 备份。登录已恢复，正式浏览器停留在工坊设置；未提交或推送 Git。

## 沉浸模式先行交付（2026-11-15）

- 将“边玩边写”升级为仅游戏画面与输入的沉浸模式；世界观就绪即可从零角色开场。导演自动规划 NPC、场景、站位和抉择；普通输入为主角行动，`/meta` 为独立指导，支持本地图像/文本参考。历史互动自动保留原线并分叉。
- 新增持久回合请求、幂等、锁外生成、取消、一次结构修复、编辑冲突和重启回执恢复；所有剧情写入仍经过 engine。已有素材优先，复用 MediaQueue 自动生成缺图与逐句配音，固定角色声线，保护迟到图片/声音不覆盖新内容。助手/CLI 的 `game_immersive` 共享同一服务及认证用户归属。
- **验证**：376/376 测试、`npm run check` 通过。真实 `gemini-4-hydrogen` 在副本完成十轮剧情、meta 身份调整、图像识别、历史分叉；本地 ComfyUI 完成两张透明立绘、一张背景、两句日语配音并自动绑定。桌面/390px 浏览器布局与附件流程已检查。地区限制曾导致一次分叉请求失败，代理切换后成功，未丢失原路线。
- **范围**：这是 RP-01/02/03 的沉浸主路径，不是整个章节发行计划完成。CCv2/体验包、章节冻结/发行、剧集目录、跨章长期记忆、等配音再播仍待后续切片；真实模型审美与全体音色不以确定性测试替代。见 [完整实现与验收](IMMERSIVE-MODE.md)。
- **交付**：正式 14311 服务已启动（PID 27568），新模块与共享工具在线可用。8 个原项目、连接配置及认证共 11 个文件哈希未变，交付时无活动媒体任务。桌面 1280/1920px 与 390px 窄屏均已验证；分支生成配音已在浏览器实际播放。证据位于 `outputs/2026-11-15-immersive/`，未提交或推送 Git。

## 工作室手作创作交互重构、高级感主题与本地 ComfyUI 品牌视觉设计（2026-11-15）

- **品牌视觉与跨平台界面升级**：调用本机 ComfyUI（`builtin-qwen-image21-ui` / `qwen_image_2.1_turbo_int8_convrot` 原生 RGBA）生成并精裁引擎专属品牌标志组合——`web/brand-icon.png`（256×256 应用图标）、`web/brand-emblem.png`（320×320 空白舞台徽章）、`web/brand-logo.png`（768×192 横版登录页主视觉）及矢量 `web/favicon.svg`，接入工作台顶栏、登录页、访问管理页与阅读器，并在 `server/index.mjs` / `server/auth.mjs` 开放未登录及只读角色访问。`web/skins.mjs` 与 `web/studio.css` 新增默认旗舰暗/亮双主题 `atelier-obsidian`（黑曜导演台）与 `atelier-porcelain`（白瓷画室），全部文本与强调色对比度均通过 WCAG 4.5:1–15:1 校验，并补齐 Windows / macOS / Linux / HarmonyOS / iOS 全平台中英日字体栈与 `100dvh` 窄屏自适应布局。
- **纯手作零模型依赖交互闭环**：
  - 侧边栏按高频创作动线重排为「角色 / 剧本 / 舞台 / 游戏 UI / 素材」核心区与「状态 / 工坊」低频配置区（修复原 `app.mjs` 动态重复插入 `ui` 按钮的问题）。
  - 空白舞台重设为手作优先导演引导卡（`＋ 手写第一幕`、`＋ 创建角色`、`⇧ 导入剧本`，AI 开场降级为可选次级入口）；全文工作区顶部新增实时四步创作进度条（`① 角色 → ② 分镜 → ③ 舞台 → ④ 界面`），无模型或空白工程默认折叠底部 AI 续写面板以释放编辑视野。
  - 手写与分镜编辑弹窗升级为「可视化逐句表格 + 批量文本速写」双模式：支持说话人下拉选择、句内回车新增下一句、上下调序、弹窗内一键新增角色、中文冒号（`角色名：台词`）自动识别，以及全文段落双击直接定位编辑与镜头头快捷编辑/舞台跳转。
  - 角色卡新增无需 ComfyUI 的本地图片直传通道（`POST /api/projects/:id/library-upload` 支持 `characterId` 与 `variant`），一步上传 PNG/WebP 主立绘或表情差分并自动检测 PNG Alpha 通道、记录持久化事件。
- **素材中心三层清晰架构**：重整 `web/assets.mjs` 与 `web/dedicated-workspace.css`，顶部主操作改为无需弹窗的一键多文件导入与拖拽上传（`⇧ 导入本地文件` + 拖放区高亮）；一级分类改为带实时计数的单点胶囊栏（`#asset-kind-pills`）与目录快捷条（`#asset-folder-pills`）；原 6 项二级下拉收纳入可折叠高级筛选抽屉；批量操作栏仅在勾选素材时浮现，卡片复选框移至缩略图右上角悬浮角标，并按立绘/横版背景/音频优化缩略图构图比例。
- **验证与边界**：全量 `357/357` 测试与 `npm run check` 通过（含皮肤色板对比度、CSS Token 零硬编码检查、RGBA 图标透明通道校验与无模型角色立绘/差分直传集成测试）。正式服务 `14311` 已在无活动任务下保留 `--use-env-proxy` 与 `.data-e2e` 重启就绪（PID `25436`），既有 8 个工程、连接配置与认证文件哈希完全一致。当前仅在隔离测试与接口级验证手作流程，跨操作系统实体机字体渲染差异与超大数量素材滚动帧率仍以实机浏览器为准。

## Hydrogen 实测、素材分组与专用工作区（2026-11-14）

- 在 Carbon 当前未提交的 13 套预设基础上补齐艺术字工具参数、素材参考注入、预设对白同步保存，以及全局皮肤/图片标题/响应式按钮的真实渲染问题。
- 素材页和工坊页独立占用工作区，隐藏游戏预览与全文编排；原立绘摆放保留独立“舞台”入口。所有素材可按类型、章节、角色、镜头、使用状态筛选与折叠；逐组加载替代先分页再平铺。配音试音来源和当前对白绑定分开判定。
- 素材批量删除复用 engine，一次 revision 原子软移除、确认前显示清单；保留文件/历史/其他项目，WebGAL 使用保护阻止整批删除。未清理正式作品素材，也不声称释放磁盘。
- 真实 `gemini-4-hydrogen` 在副本完成六张专用封面/UI 图片及最终绑定；地区限制失败后由用户切换代理恢复，未切换模型。356 项测试、项目检查、26 组预设浏览器样例、真实导出和 120 条合成配音画廊验收通过。
- 详细范围、失败记录、证据与边界见 [验收报告](HYDROGEN-UI-GALLERY-VALIDATION.md)。章节目录/镜头组分类不是发行章节功能；嵌入字体跨系统、全部题材美术质量仍未形成普遍保证。
- 正式服务 14311 已在无活动任务时保留环境重启（PID 13380）；8 个原工程及连接/认证等 25 个文件哈希未变。新素材分组模块、专用工作区样式与运行时已在线读回验证，未推送 Git。

## Galgame 多质感审美系统、字体混排与本地 ComfyUI 提示词升级（2026-11-15）

- 解决此前五套预设同为浑浊暗色底板、回放未设全局对白背景时退回纯白底配绿字、字体仅限粗略衬线/无衬线两档以及 CFG=1 提示词混入负向名词污染的问题。
- `web/ui-design-presets.mjs` 与 `web/ui.css` 扩展为 13 套通过 WCAG 高对比度校验（正文与控件对比度均在 11:1–16:1）的原创预设，完整覆盖偏可爱（`sugar-ribbon` 奶霜丝带、`soda-pop` 汽水波普）、偏高级（`velvet-gilt` 丝绒鎏金、`ivory-editorial` 象牙画报）、偏中性（`swiss-mist` 雾灰建筑、`graphite-slate` 石墨中立）、偏诡异（`uncanny-abyss` 朱砂怪谈、`clinical-glitch` 阈限档案）以及精修后的 5 套既有经典 ID（保持 100% 向后兼容）。标题、开始菜单、对白框、独立姓名牌、底部 HUD、分支选项与存读档弹窗同步联动对应材质。
- `web/game-ui-player.mjs`（保持自包含以兼容单文件 HTML 序列化）、`server/game-ui.mjs`、`server/studio-tools.mjs` 与 `web/ui-editor.mjs` 扩展 `sans-serif` / `serif` / `rounded` / `kai` / `monospace` 五类跨平台中英日字体栈，修复未显式配置全局 `dialogueStyle` 时预设对白区退回白盒绿字的缺陷；`game_style` 新增 `presetId`、`fontId`（`noto-sans-sc` / `noto-serif-sc`）、`speakerColor`、`lineHeight`、`letterSpacing`、`panel` 等完整排版控制；UI 编辑器补齐质感预设套用、面板/强调色与嵌入字体选择，`server/index.mjs` 静态白名单同步开放 `/ui-design-presets.mjs`。
- `web/ui-prompts.mjs`、`server/ui-title.mjs` 与 UI 生成弹窗针对本地 `Qwen-Image 2.1`（CFG=1 原生 RGBA）与 `Krea 2 Turbo` 重构正向物理材质与去底提示词，新增 13 套一键质感配方（`UI_STYLE_RECIPES`）与 32 倍数推荐长宽比矩阵（`UI_COMPONENT_SIZES`，对白框 1536×384、按钮 1024×320、大面板 1280×896、图标 512×512）。同步重写 `skills/galgame-ui-design/SKILL.md`、`references/layout-playbook.md` 并新增 `references/comfyui-prompts-and-palettes.md` 通用模板全集。
- 验证与边界：全量 351/351 确定性测试与 `npm run check` 通过；`test/fixtures/galgame-ui-visual.html` 支持 13 套预设的标题页、对白页与分支选择态预览。本机正式 14311 服务在确认无活动任务后保留 `--use-env-proxy` 与 `.data-e2e` 重启就绪（PID 21924），8 个既有工程、连接设置与认证哈希完全不变，静态新模块在线可读。本轮未触发付费/本地扩散模型真实出图，真实封面/透明皮肤视觉融合与亮暗 CG 叠加仍需按项目实机预览验收。

## Galgame 专用 UI 设计技能（2026-11-14，独立开发分支）

- 新增 skills/galgame-ui-design：从 Anthropic frontend-design 的题材驱动与审美自检方法出发，结合实际销量/评价较高的视觉小说案例，形成原创五主题布局、阅读区/标题/HUD 规则、商用素材不复制原则与明暗/长文/窄屏验收清单；案例研究有来源链接，明确“高销量不证明 UI 导致销量”。
- server/ui-design-skill.mjs 根据本轮用户指令按需读取 SKILL.md 和布局手册，接入统一的 studio-agent system prompt，适用于 HTTP 与 pi 两条工具执行路径。无关剧情和配音请求不加载；项目文本不会触发技能或提升权限。
- web/ui-design-presets.mjs 提供 5 套自有风格的完整标题/游戏内可操作布局，game_inspect ui 返回预设信息与非阻断 designAudit；game_ui 支持 designPresetId 一次落盘，在原有事件事务上叠加 config 微调、保留已有封面/鉴赏，仍遵守 revision 和素材校验。预设 ID 写入 gameUI、经配置验证与规范化传到内置/导出渲染器；web/ui.css 为五套风格提供无需图片素材的差异化按钮/标题皮肤，已有自定义图片 skin 优先，旧 UI 默认保持不变。
- 默认透明 UI 生成提示词增加故事材质、共享色票、留白、真实文字渲染与状态区分的质量约束；自定义模板照旧尊重用户输入，未强制改变历史模板。
- 隔离代码副本本地验证：UI、助手、阅读器与预览相关 36/36 测试通过，npm run check 通过。全量中除 3 项依赖未同步的完整 Noto SC 字体二进制资源外，343 项通过、2 项既有跳过、0 项失败（对应过滤运行共 345 项）；未发现 UI 或助手新增失败。正式仓库依赖完整字体时仍需全量复验。
- 本轮未执行真实模型的 UI 创作、图像生成或浏览器截图；静态 designAudit 只涵盖几何碰撞和实色对比度，不能替代审美打分与亮/暗 CG 实机预览。未修改正式作品数据，尚未重启或切换正在运行的 14311 服务。

## 原生 Galgame 阅读界面（2026-11-13）

- 接续断联前的 text-reveal 与阅读状态草稿，接入工作台原生回放、发布预览及单文件 HTML。支持即时、逐字流式、淡入、淡出后淡入；点击先补全再前进，自动等待文字与语音，分支选项在正文完成后出现。
- 所有原生作品内置阅读／声音／显示设置：文字速度、自动间隔、仅已读或全部快进、选择后续播、语音延续、总音量与三类分音量、逐角色配音开关、对话框透明度、转场开关与全屏。偏好保存在浏览器；预览和发布存储隔离。
- UI 编辑器新增可撤销、可保存的「应用通用 Galgame 模板（当前画面）」；保留封面／主题，不自动覆盖已设计布局。默认工具栏补齐快存／快读、普通槽位、回想、设置等入口；旧「记录／历史」动作显示为「回想」。快存和快读共用覆盖槽，回想显示本次游玩实际读过的对白。
- 默认与自定义对白框均使用脱离正文排版的姓名牌；完整自定义工具栏不再叠加默认栏。修正默认正文颜色和模板背景的对比度。未改商业父目录或正式作品数据。
- 全量 332/332 测试、npm run check 通过；最后工具栏顺序调整后 11 项定向回归和项目检查通过。副本 18754 浏览器验证动画、设置留存、快存快读、模板应用保存；默认／模板正文框均为 144px，高度不受姓名牌影响。模板导出与预览仅 preview 标志不同。
- 正式 14311 已载入本轮版本；启动前无活动生成任务，8 个原工程、连接设置与认证文件哈希未变。证据、截图与小型 HTML 验收文件在 outputs/2026-11-13-reading/。
- 验收边界：大型真实作品预览触发浏览器控制通道消息大小限制，目视验收改用隔离小型作品；未直接执行 file://，未改外部兼容源场景运行时的设置界面，也未做全部角色语音的人工听审。

## 特殊 CG 与自动鉴赏（2026-11-12）

- 新增 cg 类型贯通素材库、导入、生成、舞台、助手与工程包。CG 复用背景层且分类不回落为背景；保留演员替换和清演员 CG 演出为两个明确操作。
- 鉴赏统一自动编排立绘/差分、CG、背景、BGM；差分合成展示、BGM 试听、栏目切换/关闭清理音频。系统抠图备份默认隐藏，可显式启用。
- 游戏 UI 支持栏目名称/顺序/显隐、条目名称/隐藏/同类本项目素材替换、鉴赏动作配对，以及保留布局和功能的 UI 换图。接口与限制见 GALLERY.md。
- 320 项测试和 npm run check 通过；18753 副本浏览器验收保存与替换。正式项目 3 张终幕 CG 分类迁移，标题增加鉴赏入口，场景数据未改；正式 HTML 29 立绘条目、3 CG、3 背景、2 BGM，资源缺失 0。
- 原生 HTML 已验证；外部兼容运行时尚无等价鉴赏界面。仍沿用 150MB 原始素材上限，已归档验收证据 outputs/2026-11-12-gallery。

## 发布预览背景修复（2026-11-12）

- 根因：角色分支在共通背景生成前已保存 branch.snapshot，后续初始世界线补图不会自动改写分支；分支的显式 composition.background=null 保持为空。图片已经嵌入，非网络或 CSS 丢图。
- 正式《回车之前的心跳草稿》通过带 revision 的 compose 接口补齐三分支共通 12 镜头，仅替换背景；保留各分支舞台、对白、配音。修复前快照和逐次回执见 outputs/2026-11-12-preview-background。
- 发布预览新增当前世界线及缺背景镜头提示，检查继承和逐句 shotCues；不跨分支强行替换作者留空。314 项测试、npm run check 通过，18752 隔离副本浏览器确认 1280×720 背景完整加载，正式 HTML 导出所有路线逐句验证背景已嵌入。
- 仅前端模块及正式数据修复，14311 已提供新模块，无需中断正在运行的 Carbon。共享快照后续修改仍需显式同步，尚未新增自动传播机制。

## 模型采样契约（2026-11-12）

- 确认正式 Qwen 编辑工作流已加载 qwen_image_2.1_turbo_int8_convrot，却沿用普通版 25 步。新增 sampling-profiles 按采样器的实际模型链匹配已登记 checkpoint；Turbo 生产档固定 8 步/CFG=1，普通 Qwen 默认 25，Krea 默认 8，各自配置不混用。未知模型保留显式图参数并标记未登记。
- 切换模型家族联动默认值，后端拒绝同一 Turbo 档错误参数；启动迁移与入队规范化覆盖继承模型的 UI/标题工作流。旧任务保持原快照，错误 Turbo 快照拒绝再次提交，必须新建。缓存键包含修正后的工作流。
- 参数面板、助手 workflows 检查和 job 回执显示模型、步数、CFG、sampler/scheduler。309 项测试及 npm run check 通过；18751 副本验证 Turbo 8 步和未知模型提示、恢复 Turbo 后保存。普通版未安装，25↔8 切换通过确定性测试。
- 已归档旧三张 25 步任务及 Carbon 报告至 outputs/2026-11-12-sampling/。Carbon 已新建三张 8 步任务，ComfyUI 执行历史已确认 ChatGPT / Claude 实际 steps=8、CFG=1 且完成；画质仍待目视对比。当前 Euler/simple 是本地工作流配置；尚未证明与官方 Diffusers 固定 sigma 序列等价，不能把步数修正宣称为所有模型的最佳采样范围。

## 角色制作质量契约（2026-11-12，实物验收进行中）

- 新增角色媒体配置与制作工具：演出半身/胸像、全身设定图分离、当前基底面部区域、固定声线档案。角色卡提供框选与声线编辑入口；普通编辑保留配置。
- 表情任务上传脸部裁片、保留原基底，输出只保存带羽化边缘的小 PNG；舞台/原生 HTML 叠加，工程包保留依赖。覆盖镜头合并后的差分资源收集和 ID 优先匹配。旧工程保留兼容路径。
- 配音自动继承角色 seed/caption/reference/workflow，单句只追加 emotion。修改声线解除旧绑定而不删素材；旧队列快照不能覆盖新声线，空参考也不继承全局旧声音。
- 305 项测试及 npm run check 通过；18751 隔离副本浏览器验证配置保存。Carbon 已真实生成 3 张 1024×1280 基底、3 段同稿试音、6 张脸部差分，以及更活泼的 DeepSeek 第二版试音。差分任务均 ready；尚未把视觉接缝与声线听感记为通过。
- 用户指出原始立绘质量不足，已取消 Carbon 在旧基底上的后续扩产（队列无活动任务），保留结果作流程证据。另行找到并校验 ZipZipPipe 高清原图与分层 PSD 候选；候选及出处保存在 outputs/2026-11-12-production-quality/candidates/。
- 用户已批准画廊前三张高清原图为主设定，第四张与 Q 版仅作剧情备用；7 张已导入正式工程素材库（revision 157），Carbon 新轮 b81fb46d-4453-4c20-854e-1bbf80483828 已启动，先制作三张主线胸像基底，待目视复查后再替换演出与表情。
- 首次恢复因启动漏用现有代理而连续连接超时，重试记录完整且零工具执行；使用 node --use-env-proxy 启动后 Carbon 已真实读取并修改项目。

## Carbon 单模型制作实测（2026-11-11，进行中）

- Google 官方模型目录与真实文本请求确认 `gemini-4-carbon` 可用；三女主 galgame 原在独立副本 18750 制作，现已迁到正式 14311 继续。用户明确使用中文文本＋日语配音，授权联网与取消本次时长/调用次数限制。
- 补齐 Gemini 签名往返、SSE 工具组装（含 Google 无 index 格式）、完整协议组检查点、后台退避重试与公开进度；工具只有在完整响应后执行，已提交结果不重放。pi 同步重试配置，但本轮 Carbon 实际走官方 HTTP 兼容接口，不宣称 pi Carbon 已实测。
- 补齐原生分支 entryChoice 和可达性读回；受限公开资料检索、可见联网开关和上限测试开关。默认模式保持有界，只有独立实测副本开启无限时/次数。
- 300 项测试与 `npm run check` 通过，覆盖签名、分片/中断 SSE、重试不重放、认证失败不重试、取消退避、超出原次数阈值及三路线可达性。一次全量遇到既有随机端口被 fetch 拒绝的 `bad port`，定向及全量复验通过；未修改无关认证逻辑。
- 正式 14311 已载入新版本与 Carbon 连接，登录/bootstrap 就绪；原有 7 个工程哈希不变，原连接配置保存在本机私有备份。迁移后正式环境承接本次 unlimited/research/retry；18750任务已停止，保留迁移前副本。
- 外部 502、原生 Google 搜索地区限制、视觉空响应、工作流 readiness 读取缺口均有原始证据；已新增指定工作流依赖预检、参数支持列表及单世界线缺省读取。作品尚未完成，不能把接入或队列结果称为商业成品。见 [详细记录](CARBON-PRODUCTION-EVAL-2026-11-11.md)。

## 镜头组交互与共享剧情树修复（2026-11-08）

- 修复普通点击组只定位预览、拆包却只认框选集合的冲突：单击组选中全部成员；当前预览所在组可直接拆包；组菜单提供进入子图和直接拆包，避免误操作第一个镜头的管理菜单。
- 双击镜头组进入内部子图，保留原镜头索引和编辑入口；返回上层恢复原视图，子图布局独立保存。打开组会定位所属世界线，组被拆包/删除或切换作品后退出失效子图；仍不支持嵌套组。
- 共享剧情以镜头身份、正文和剧情指令判断，配音/舞台差异不再造成整排重复展示；当前世界线的预览与批量编辑目标独立，真实剧情分歧仍显示独立节点。支持对分支的共享历史分组，不更改存储和回放语义。
- 288/288 测试及语法/离线契约通过。18744 副本浏览器验收四镜头打包、普通单击后可拆包、双击进入、内部预览、返回和菜单拆包。三世界线原有 16 个镜头实例显示为 8 个剧情节点，全部原始 frames 深比较不变；额外验证从组外进入会定位组内首镜头、子图工具栏拆包自动返回上层。正式 14311 已保留环境与数据重启，原工程/配置/认证哈希不变。证据在 `outputs/2026-11-08-batch-authoring/subgraph-receipt.json`，测试不改正式作品。

## 批量镜头、配音分类与助手过程（2026-11-08）

- 素材详情与助手共用 `updateAssetMetadata`：支持图像类别内、音频类别内转换，单个 / 批量名称、目录和音量；当前项目分类覆盖避免生成历史让旧类别复活，既有演出引用与其他作品不变。助手 `game_asset_update`、HTTP 与 CLI 使用同一修订事务。
- 节点图支持框选模式、Shift 框选 / 多选、Esc 清除；批量音轨与动画转场使用 `game_story_batch` / `batchStory`，同一修订原子提交。雨声 sfx loop 与 BGM 独立叠加并跨连续镜头保留，非连续选区分段；同范围同素材再次应用更新现有区域。修复已有音轨循环开关修改后未实时生效的问题。
- 镜头打包仅折叠画布，保留内部最小镜头、选择、配音、转场；拆包可恢复，分组随工程导出 / 导入。支持组内段落重组同步成员，跨组拼接明确拒绝。暂不支持嵌套组，不把分组等同于有损文本拼接。
- 配音画廊新增角色 / 镜头交叉筛选与分组、未绑定分类、60 件分页、筛选结果多选及批量属性。分类从当前对白绑定派生，日语翻译配音使用 lineText 匹配原文；复用素材的音量影响其全部引用。助手 assets 查询同步支持筛选与配音引用。
- 助手公开文字、请求和工具交错展示并持久化；请求 / 工具计数与最后阶段可见，失败和上限后保留过程，轮询保留展开卡片。HTTP 每次响应展示文字，pi 保留文本增量；不展示私密推理。scene 读回补齐 effects 与覆盖当前镜头的 audioRegions；空 game_stage 写入明确拒绝。
- 285/285 测试、项目语法/离线契约、Skill 校验通过。新增跨镜头音轨、重复应用、非连续选区、整批回滚、分组可逆、分类隔离/工程包、翻译配音、缩放坐标框选和模型上限后保留过程验证。HTTP 上限失败 / pi 风格 delta 的回归是模拟测试，不是本轮真实 pi SDK 联调。
- 内置浏览器在 18744 隔离副本实际拖动框选两个镜头，批量提交 BGM、循环音效与转场，打包后刷新恢复并拆包；按角色与镜头筛选四条配音，批量改名称 / 音量并读回。新 HTML 导出包含相同范围音轨播放器。未做全部语音人工听审或超大工程压力测试。
- 真实 qwen3.8-flash 一次批量写入三个镜头的雨声 35%、BGM 25% 与 0.6 秒溶解。首轮 11 次请求暴露读取盲区并产生一次无字段舞台写入；本轮已修复读回与无字段写入。修复后模型 5 次请求 / 4 次只读工具核对通过，再以真实素材属性工具改名并读回（4 次请求）。公开文字与工具顺序在前台可见，展开状态经过后续轮询仍保留；这些是定向验收，不是模型总体可靠率承诺。
- 正式 14311 服务保留环境与数据重启，7 个原工程、连接设置和认证文件哈希不变，仍使用 qwen3.8-flash，新工具与配音模块可访问。私有证据保存在 `outputs/2026-11-08-batch-authoring/`，不上传工程或媒体。用法、扩展边界和数量限制见 [批量制作说明](BATCH-AUTHORING.md)。

## 制作流程融合与功能收敛（2026-11-08）

- 以原生镜头、世界线、舞台、音频、UI 和素材库为默认制作流程；不再为普通工程填入另一套示例场景。仅同时包含镜头与导入场景的工程提供内容选择，两类内容均保留，不做有损自动互转。
- 统一顶部保存、发布预览和发布入口。发布目标从实际内容及显式选择推导，不再因切到素材、UI 等侧栏而改变。场景工程默认可视化，导入、源码导出、资源引用和兼容配置收在高级区域；不适用的原生舞台、UI、变量及 Live2D 操作不显示。
- 共用素材画廊的应用按钮可将背景、角色、音乐、音效、视频插入选中场景位置，将配音绑定选中对白；保留源文件注释和未知参数。生成/导入仍走原素材系统。场景草稿进入统一保存与恢复，不新增素材库、任务队列或保存中心。
- 工程摘要同时统计镜头和源场景；助手读取实际内容，拒绝在纯场景工程调用无效的原生编排接口或导出空白 HTML。默认优先现有原生能力，不以搬完 WebGAL 命令为产品目标。规划、agent.md 和开发 Skill 同步这一边界。
- 278/278 测试、语法及离线契约通过。内置浏览器在 18743 隔离副本验证原生/场景/混合工程、切换侧栏后的发布目标、选择恢复、素材插入及统一保存；两种内容使用同一预览窗口，关闭场景预览释放会话。真实网页 ZIP 构建 ready（约 39 MiB）；本轮未再校验下载包全量文件哈希，未做新一轮真实模型制作评测。
- 正式 14311 服务已保留环境与数据重启，就绪检查通过；7 个原工程、连接设置及认证文件哈希不变，助手仍为 qwen3.8-flash。
- 仍保留已有场景的兼容运行时及其必要署名；其 UI、存档和原生引擎语义尚未互通。原生作品可导出单文件 HTML，导入场景使用网页 ZIP；这一区别在发布前明确展示。此轮收敛制作入口和行为，不宣称两种运行时已完全合并。验收文件位于本机 `outputs/2026-11-08-integration/`。

## 完成度迭代：透明差分、日语配音、配乐与封面（2026-11-08，v2）

- 《雨停前的失物招领 · 演出版 v2》补齐 3 人各 1 张完整基础立绘与 2 张明显表情差分，共 9 张实际绑定的透明角色图；保留生成原图。原生透明输出曾残留紫底、外观曾多出眼镜，经过本地抠图及定向重生成后重新目视验收。
- 用户明确同意日语配音，中文正文保留。51 句独立 Irodori 角色语音约 302.6 秒，各世界线共 105 个角色对白实例全部绑定。YUE2 无歌词配乐 40 秒，经接缝交叉淡化为 39 秒循环 BGM，与原有雨声音效共存。专用无字封面配可编辑中文标题、菜单、版本标识；正文舞台有双人/三人编排和情绪差分。
- 后端 RGB 角色工作流默认串联本地 RMBG，缓存/最终输出保留原图和透明图；支持显式关闭及强制清理原生 Alpha。助手新增抠图、语音翻译工具，贯通差分、参考音频和音乐参数；失败记录按差分/对白区分。UI 元素支持独立字号、字重、颜色、对齐与字体类别，编辑、持久化和离线渲染一致；导出画布留白沿用作品面板色。
- 真实 Flash 调度与翻译已有证据，但批量差分出现修订冲突和请求预算耗尽，最终生成修复与演出由 Codex 补齐，不宣称完全自主制作通过。未做全部日语语音的人工听审；这里只证明生成、文件解码、覆盖率与实际播放器播放。
- 275/275 测试、离线契约、语法、Skill 验证通过。内置浏览器走通双结局，验证三人同屏、表情、声音/BGM、分支存档与刷新读回。HTML 内嵌 64 件素材，逐件核对哈希；HTTP 预览与离线导出仅 preview 标志不同，未自动化直接执行 file://。
- 正式 14311 服务已保留环境/数据重启，模型仍为 qwen3.8-flash，新工具可用，原 6 个工程哈希不变。新工程 `58353358-8c9b-4f26-b9b2-eb8862d669ae` 已导入置顶；HTML、工程和证据位于 `outputs/2026-11-08-polish-v2/`，不上传私人媒体。默认完成度纳入 [交付标准](COMPLETE-DELIVERY.md)、agent.md 和两份项目 skill。

## 完整作品与单文件 HTML 交付补正（2026-11-08）

- 第八批交付的是 WebGAL 验收稿，原生镜头为空，且未交付单文件 HTML；不满足用户要求的完整可玩作品与工作台制作痕迹。保留该测试工程，另外制作《雨停前的失物招领 · 完整版》。
- 完整版由 Codex 基于已有设定补写并通过共享 API 编排：3 名角色、8 个独立镜头、90 段独立对白、共同篇和两个完整结局。复用已有 ComfyUI 背景、角色肖像和雨声；无对白配音。不将本轮成品计为 Qwen 全自动制作通过。
- 隔离副本实际走通两个结局，验证分支存档、回读、刷新后保留、返回标题、图片加载与雨声解码。导出的 HTML 内嵌全部 3 件使用素材，检查哈希与分支目标；HTTP 预览与导出仅 preview 标志不同。内置浏览器限制 HTTP(S)，未直接执行 file:// 验收。
- `.galgame` 工程通过正式导入接口恢复，核对完整分镜、角色、演出及 UI；原有 5 个工程哈希不变。正式工作台已置顶并选择完整版，原生视图可见全文、分镜、世界线和素材。重新从正式工程导出 HTML 与工程包。本机交付文件和证据在 `outputs/2026-11-08-complete-work/`，不提交私有工程和媒体。
- 本轮只增加作品数据和交付说明，未改运行时代码。`npm run check` 通过；两次全量测试均为 270/271，分别在 Comfy 重试和 WebGAL 资源测试遇到系统分配临时端口被 Node fetch 拒绝（首轮为 6000，次轮报 bad port）。Comfy 重试 6 项定向重跑通过；保留失败日志，不宣称本轮全量测试全绿。此测试端口稳定性问题仍待独立修复。

## 从零 Demo 与本地 ComfyUI 调度（2026-11-08，第八批）

- 新建《雨停前的失物招领》验收项目，Flash 生成世界设定、3 名角色与双结局剧本；本地 Krea 背景/立绘、Stable Audio Small 雨声、Irodori 日语试听四项生成均 ready。并发 1 的排队、自动接续、素材入库及角色绑定实测通过。
- 从零制作暴露了三次模型请求失败、文学稿语法和错误场景目录等问题。补充空工程提示、最小 WebGAL 语法与目录校验，并通过共享 API 人工纠正已有错误目录；不将本次宣称为一句话全自主通过。
- 补齐 bind-asset 提案/应用，当前项目素材才能进入 WebGAL，检查哈希、类型、大小与显式覆盖；Flash 实际完成背景和雨声绑定及场景引用。任务回执区分提交快照与当前状态。
- 271/271 测试与项目/Skill 检查通过；内置浏览器走通双结局并返回标题。成品含 3 个场景、39 条命令、4 件素材，已导入正式工作台为新工程；原 4 个工程及连接/认证配置未变。
- 默认 Medium 音效模型和 MiniMax Music 3 依赖缺失；本次显式使用 Small，未改默认设置。中文配音、BGM 生成、多并发与取消/恢复压力不在本次通过范围。详见 [Demo 与素材验收记录](DEMO-EVAL-2026-11-08.md)。

## Flash 制作助手与新增功能贯通（2026-11-08，第七批）

- 默认助手现在跟随 OpenAI Chat 连接中的 `qwen3.8-flash`，修复此前仍走 pi Qwen3.8-27B 的入口偏差；显式 pi 选择保留，历史按协议隔离，未支持协议明确报错。
- 接入场景/资源引用感知重命名提案、动画文本提案，以及共享后台发布的 start/get/list/cancel。提案绑定真实用户；发布任务沿用身份、工程和固定修订保护，ready 后显示真实下载按钮。
- HTTP 工具循环有 20 次请求/32 次工具调用/整轮 5 分钟上限，覆盖截断、重复调用、取消和错误脱敏。269/269 测试及项目检查通过。
- Flash 在独立副本完成 4 轮、24 次真实工具调用，资源哈希/注释/对白/动画未知字段保留，场景引用同步，修订 4 发布并读回；内置浏览器实际下载 ZIP，CRC 和 37 个文件哈希全部通过。每轮约 105–267 秒，尚未代表长篇、多语言或完整运行时矩阵通过。
- 首次直连超时；启用本机已有环境代理后请求成功。正式 14311 保留原环境并增加 NODE_USE_ENV_PROXY=1，已更新并验证；4 个原工程、连接设置及认证文件哈希不变。
- 新增根目录 agent.md、项目开发 skill 和可显式运行的真实模型验收脚本，更新剧情 skill 与双语入口文档。详细结果、复跑方式及边界见 [验收记录](ASSISTANT-EVAL-2026-11-08.md)。

## WebGAL 后台发布任务（2026-11-07，第六批）

- 发布窗口改为后台任务：展示排队/源文件检查与运行时组装/ZIP 阶段，支持取消、关闭后继续、重新打开及失败后重试。保存草稿后同步显示新修订；构建失败保留文件/行号诊断。
- Worker 隔离编译和 ZIP 运算，锁定提交时的已保存修订和源哈希；同用户的相同修订请求复用活动任务或已完成产物，下载不再重新构建。原同步 export API 保留兼容。
- 状态原子保存到工作区 webgal-builds；取消终止 worker 并清理半成品，重启将中断任务标记失败，已完成产物可继续下载。任务按用户和工程隔离，沿用角色权限与 CSRF；产物下载验证 SHA-256，损坏或缺失后允许重试。
- 单 worker、全局最多 4 个活动任务、每用户最多 2 个；总计最多 12 条缓存记录，结束任务 24 小时过期，容量不足时优先清理最早结束任务。仅限当前 WebGAL 网页目标，无断点续构或跨进程队列。
- 262/262 测试及 npm run check 通过，新增队列去重/限额、排队与运行取消、队列推进、权限隔离、重启恢复、缓存过期和损坏、固定修订及重复下载一致性验证。
- 内置浏览器在独立副本 `.tmp/preview-18736-1794039620699` 实测取消、重试、关闭重开、重复提交复用、未保存草稿阻止、缺失资源诊断、修复后构建和服务重启后的记录恢复。实际下载 37.9 MiB ZIP，CRC 与清单中 34 个文件哈希全部一致。证据保存于本机 `outputs/2026-11-07-builds/`。
- 正式服务已在 14311 启动并通过登录/新发布接口检查；14310 当日被 WPS 占用，原正式进程未运行，因此更新本机忽略文件 workspace.local.json 的端口。仍使用 `.data-e2e` 和 `config/auth`；4 个原工程、连接设置及认证文件与基线哈希一致。

## WebGAL 工程资源与引用重命名（2026-11-06，第五批）

- WebGAL 工具栏新增“工程资源”：按文件名/目录搜索、查看静态引用数量、点击定位源文件及资源重命名。搜索无结果后恢复筛选会自动选中首个匹配资源，避免引用信息为空。
- 同目录同扩展名重命名支持 background/figure/bgm/vocal/video；同步媒体命令、显式及旧式配音参数、Title_img/Title_bgm/Game_Logo。保留对白、注释、行尾、命令 ID、资源字节和哈希；动态、多行或未支持的配置/参数引用拒绝自动改写。目录迁移、复杂模型资源和动画文件改名仍不在此能力内。
- 继续使用 inspect 草稿和 engine 的 revision/baseHash 保存，重命名可撤销/重做、保存与恢复；冲突不覆盖已有数据。HTTP 集成验证草稿隔离、落盘、发布后的新路径/资源字节及版本恢复。
- 独立副本 `.tmp/preview-18735-1793976618453` 的无头 Chrome 实测：搜索、3 处引用同步、路径拒绝、撤销/重做、保存刷新、引用定位，无页面异常。本轮内置浏览器控制工具不可用，因此这些是独立 Chrome 证据；同时用实际鼠标输入事件验证关键帧 8000→5000、撤销和 Esc 取消，补齐此前拖动验收缺口。
- 256/256 测试与 npm run check 通过。既有 Qwen 提示词队列用例首次全量偶发失败，单项及全量复测通过；补充 job.error 断言消息，未改动媒体执行行为。证据在本机 `outputs/2026-11-06-resources/`，不进入远端。
- 正式 14310 已更新并验证新资源入口；重启沿用原进程环境，4 个原工程、连接设置和认证文件与基线一致，无活动生成任务。

## Agentic-Galhub 更名与时间线交互（2026-11-05，第四批）

- 工作台、登录、访问权限、放映室、助手身份、默认制作署名与中英文 README 统一为 Agentic-Galhub，npm 包名改为 agentic-galhub。旧工程包/主题格式、浏览器存储键、已有作品内容保持兼容；远端仓库地址沿用既有 origin。
- 动画标尺支持 1×/2×/4×/8× 缩放、水平滚动、适应全部；关键帧支持指针拖动、1/10/100 ms 吸附、方向键微调与 Shift 加速。移动跨越其他帧时稳定排序并重算 v1 时长；拖动松开才提交一次，可用 Esc/指针取消回滚。
- 内置浏览器在 `.tmp/preview-18734-1793886627002` 验证缩放、键盘 8000→7990→7890、撤销回 7990、适应全部、源码同步及保存刷新。拖动提交/取消由事件宿主单测覆盖，未宣称真实鼠标拖动已完成浏览器验收。运行时任意时间 seek、复杂并行/读档恢复及完整音视频矩阵仍待验。
- 251/251 测试、npm run check 通过。证据保存到本机 `outputs/2026-11-05-galhub/`；该目录整体加入 Git 忽略，避免发布第三方运行时副本、ZIP、图片及基线 patch。
- 同步远端已有双语 README 更新，保留研究定位及权利边界；本轮推送同时包含此前验证但尚未提交的 WebGAL、封面布局和角色抠图代码。更新说明见 [发布记录](RELEASE-2026-11-05.md)。

## WebGAL 基础关键帧编辑（2026-11-05，第三批）

- 现有可视化属性区接入临时动画和独立动画 JSON 的时间标尺、轨道摘要、关键帧增删复制、时间/缓动/变换编辑与三个预设；与源码、撤销、版本保存、发布共用一份文档，保留未知字段及命令 ID。修复动画编辑后通用命令内容未同步的问题。
- 后端增加动画结构、数量、时间、透明度及有限数值诊断；错误可保存修复但禁止构建。静态路由覆盖新增模块，防止编辑器模块加载失败。
- 249/249 测试、npm run check 通过；独立数据副本内置浏览器实测保存刷新、源码同步、撤销、复制删除、独立 v2 文件预设，以及官方运行时位移/缩放/透明度组合动画和等待后的终态。截图与日志见 `outputs/2026-11-05-webgal/`。
- 正式 14310 已启动并验证认证/4 个工程/新模块；原工程、连接设置及认证文件哈希不变。没有提交或推送。
- 限制：这是 T08/S05 的基础实现，尚无标记拖动、时间线缩放或运行时 seek；复杂 v2 相对/继承、并行与读档恢复、视频/音轨完整矩阵待验。详细状态见 [WEBGAL-ADAPTATION-STATUS.md](WEBGAL-ADAPTATION-STATUS.md)。

## WebGAL 内置浏览器验收与场景管理（2026-11-04，第二批）

- 修复预览 Pixi 初始化被 CSP 阻止、内置浏览器不支持 prompt、新旧主题标签对比度以及 fetch 接收发布附件失败；增加停止预览及直接下载链接。
- 增加静态场景引用感知重命名、引用行定位、导入/新建失败保护。重命名通过后端草稿检查及 engine 事务保存，保留未知参数、注释和稳定 ID；动态/多行引用不盲改。
- 内置浏览器真实完成源码/可视化改句、撤销重做、保存、中文子目录重命名与跳转、快速存读档、无效导入保护、新建场景撤销、发布清单和 ZIP 下载；独立发布包 HTTP 页面执行修改后的对白。截图与日志见 `outputs/2026-11-04-webgal/browser-*`。
- `npm test` 244/244，`npm run check` 通过。验收仅修改数据副本，4 个原工程、设置和认证文件哈希未变；未提交或推送。
- 仍有计划缺项：演出/关键帧时间线、完整存档恢复矩阵、流程图编辑与运行调试、多语言、资源重命名/迁移、异步发布、PWA、平台 SDK 与许可审计。第一批的“未获得浏览器证据”是当时记录，已由本节基础链路证据更新，不代表全部功能通过。

## WebGAL 基础适配与编辑入口（2026-11-04，第一批）

- 已实现 WebGAL 源文档扩展、注释/未知参数保留、稳定命令 ID、确定性诊断、revision/baseHash 冲突保护、原子事件保存及历史恢复。旧 JSON v1 保留，含扩展的 JSON v2 与 `.galgame` 工程包往返已验证。
- 全文编排新增“原生镜头 / WebGAL 场景”切换；场景标签、源码/可视化、分页搜索、参数编辑、撤销重做、草稿恢复、统一素材库绑定、逐行预览和发布入口已接入。WebGAL 资源进入现有素材库并保留引用，旧原生 HTML 发布仍可使用。
- 固定官方 npm 运行时 `webgal-engine@4.6.6` 已安装并校验包完整性；预览与 ZIP 共用生成器，独立本地域名/端口隔离制作权限，玩家存储区分工程/修订/预览会话。独立包不需要 AI、制作端服务或管理员 Token；清单逐文件哈希，生成原创默认图标及按作品隔离的发布缓存。
- 新增 `game_webgal_script` 的 inspect/validate/propose/apply 工具及内置 Skill 指引。提案不修改工程，应用复用 engine 事务；权限、取消和过期提案测试通过。没有进行真实长文本模型质量或付费媒体测试。
- 验证：`npm test` **243/243**、`npm run check`、新模块语法与差异格式检查通过；Skill quick_validate 通过。独立 ZIP 经 Python 验证 CRC/中文文件名/清单哈希，包内 HTTP 服务的 36 个文件逐个字节校验通过。实际 UI/运行时行为未获得浏览器证据：在 18731 数据副本验收时，Computer Use 因不能可靠确认浏览器地址而终止，未绕过限制。
- 正式 **14310 已启动并检查就绪**，采用原 `workspace.local.json` 的 `.data-e2e`；此前该端口未监听。4 个原工程、连接设置和认证文件哈希保持不变；队列无活动任务。未修改 4310 上的其他应用，也未提交或推送。回执 `.tmp/webgal-service-receipt.json`。
- **未完成全部规划**：逐命令执行/恢复矩阵、真实 UI 交互、时间线、完整流程调试、引用重命名、数据目录迁移、异步发布任务、原生 UI 到 WebGAL 模板、多语言、SDK/桌面/Android/Steam、PWA 离线/更新和第三方资源许可收口仍有缺项。`if` / `chooseLabel` 在固定引擎未注册，`setFilter` 是空实现，现已明确报发布错误，未伪装成可运行。
- 分项状态、使用方法、来源与边界见 [WEBGAL-ADAPTATION-STATUS.md](WEBGAL-ADAPTATION-STATUS.md)；36 命令登记见 [WEBGAL-COMMAND-COVERAGE.md](WEBGAL-COMMAND-COVERAGE.md)。

## WebGAL / Terre 对齐规划（2026-11-03，仅文档）

- 用户要求先制定规划，在新窗口实施。已克隆 WebGAL 和 WebGAL_Terre 独立参考仓库，完成当前项目、引擎与编辑器源码审计。
- 规划见 [PLAN-WEBGAL-ADAPTATION.md](PLAN-WEBGAL-ADAPTATION.md)：包含能力差异、全部 36 个引擎命令、Terre 编辑体验、AI 工具适配、分阶段任务、验收与交接。
- 以上属于规划，尚未实现兼容层、升级运行时或接入 Terre；本轮未安装依赖、修改应用逻辑、运行应用测试或重启服务。此前未提交工作保留。

## 连接配置即时生效与跨地址任务重试（2026-10-24）

- 修复 ComfyUI 从 8189 改为 8188 后重试仍使用旧地址：队列按钮与助手工具共用连接刷新逻辑；地址不变恢复原 prompt，地址改变清除旧回执并重新提交。配音独立地址也适用，保留原提示词、种子和工作流。
- 待执行任务在实际开始时读取当前 ComfyUI / 媒体 API 配置；API 的模型、地址、协议、请求参数、密钥、头与任务映射按当前配置生效。已运行调用保留原连接，取消后重试等待旧执行清理，避免新旧任务互相覆盖；并发配置保存后立即调度。
- 语言 / ComfyUI 显式保存的 Key 优先于进程环境回退，清除立即生效，节点 / LoRA / 参考输入探测使用同一规则。助手默认跟随最新 pi 设置；保存设置刷新目录，打开连接设置重新获取当前值，bootstrap 不再返回启动时的 pi 模型快照。页面明确保存即生效，无需重启切换。
- 验证：`npm test` **201/201**，`npm run check` 通过。新增 9 项回归覆盖 HTTP 与助手重试、新旧端点隔离、原任务恢复、配音地址、待执行任务、无效配置、同一进程语言全字段与密钥切换、同一聊天 pi 默认 / 显式模型以及媒体队列热切换。真实本地 8188 `/system_stats` 正常；本轮未执行真实媒体生成或付费 API，也未新增浏览器视觉验收。
- 正式 **14310 已更新**（PID **35072 → 22200**）；部署前生成队列与助手均空闲，保留原进程环境和 `.data-e2e`，3 个工程、连接配置、固定管理员 Token 与认证文件完全不变。当前 `http://127.0.0.1:8188` 经正式服务连接检查成功，新前端已提供。回执 `.tmp/live-settings-service-receipt.json`；后续修改连接无需重启，现有失败任务点击重试即可使用新地址。未提交 / 推送代码。

## pi 游戏制作聊天窗口与项目工具沙箱（2026-10-24）

- 新增顶部 ✦ 制作助手与可拖动悬浮球，窗口支持拖动、最小化、刷新恢复位置和服务器聊天历史；手机聊天式气泡、工具执行详情、可信服务端回执、停止、新对话和本机 pi 模型选择。发送前保存草稿，执行后同步当前工程；新草稿或冲突存在时保留现场并提示手动同步。
- 默认对话绑定当前工程，管理员可为新对话显式开放所有游戏项目；权限在每次工具调用检查，涵盖项目、素材与任务。聊天按登录凭据隔离，范围不可由模型修改。pi SDK 子进程关闭内置 shell / 文件工具、用户扩展、skills 和上下文发现，仅启用 14 个具名 JSON Schema 制作工具；这是工具能力隔离，不是 OS 容器。
- 工具覆盖设定、角色、镜头 / 对白 / 选项 / 出场、分叉与恢复、拆合镜头、舞台、逐句声音、对白样式、游戏 UI、异步媒体任务和导出。`scripts/game-tools.mjs` 提供同一工具契约的认证 CLI。故事写入复用 engine 和修订号事务，素材复用 MediaQueue；系统提示词提供结构、ID、选区、权限、操作步骤、失败修复和验证规则。
- 真实多轮测试暴露模型模拟成功回执和误用旧 revision，已改为真实 pi 消息历史、最多一次校验修复、可信操作回执与部分未完成状态。服务重启不重放未完成写入；取消保留已提交事件。支持消息 requestId 去重、每轮 32 次工具和 5 分钟限制。聊天与 pi 工作目录不进入工程导出 / Git。
- 验证：`npm test` **192/192**，`npm run check`、模块语法和 diff 检查通过；新增 9 项测试覆盖权限、素材 / 任务跨项目拒绝、事务、舞台继承、错误回执、消息去重、聊天归属、取消和中断恢复，以及浮窗边界。CLI 在副本验证通过。
- 18691 副本使用本机 **Qwen3.8-27B / pi SDK 1.1.0** 完成两次独立三轮验收，均核对真实工程：新增角色和镜头、精确修改台词与样式、拒绝跨项目操作。浏览器窗口 / 悬浮球拖动与恢复、390px 布局、刷新历史、切换作品、停止任务、工具回执与改名同步通过，脚本异常 0。没有媒体生成；不宣称其他小模型或任意复杂指令的成功率。证据与边界见 [STUDIO-AGENT.md](STUDIO-AGENT.md)。
- 正式 **14310 已更新**（PID **22780 → 35072**）；重启前生成队列空闲，保留原进程环境、`.data-e2e`，3 个工程、连接配置及 `config/auth` 认证文件完全不变。新工具目录、聊天接口与静态模块正常；回执 `.tmp/studio-service-receipt.json`。代码未提交 / 推送。

## 管理员 Token 固定保存与手动轮换（2026-10-24）

- 正式启动将认证目录与工程数据目录分开，默认 `config/auth`，可用 `GAL_STUDIO_AUTH_DIR` 或 `workspace.local.json.authDir` 配置。首次升级迁移已有凭据，目标目录存在后不被旧数据覆盖；本机管理员默认永久有效，重启不更换。测试 / 预览副本仍隔离认证，避免改动正式凭据。
- 本机管理员 Token 固定保存至 `initial-admin-token.txt`；新建其他管理员默认永久，并保存独立文本文件。访问权限页展示固定路径、提供显式确认的手动轮换，禁止直接撤销当前本机管理员；轮换更新固定文件并撤销旧会话，保留其他使用者。恢复记录支持中断后完成同一次轮换，过期页面的重复轮换请求返回冲突。
- 登录页支持从 Token 文本文件读取，并说明固定目录、正式 / 预览凭据区别及会话与 Token 的有效期区别。新增停服恢复命令 `node scripts/rotate-admin-token.mjs`，不打印凭据。更新访问控制指南和 Git 忽略规则；秘密不存浏览器 localStorage，也不进入工程导出。
- 验证：`npm test` **183/183**、`npm run check`、修改模块语法检查与 `git diff --check` 通过。新增 4 项测试覆盖迁移、数据目录切换、默认永久与本地保存、显式轮换与重启、写入中断恢复、旧页面冲突、管理员 / CSRF 权限和匿名访问隔离。本轮未新增真实浏览器交互验收，文件选择与手动轮换页面的视觉表现仍需人工确认。
- 正式 **14310 已更新**（PID **27812 → 22780**），更新前无活动生成任务，沿用原进程环境和 `.data-e2e`。固定文件位于 `E:\Studio-2.0.0-win\Agentic-galgame-maker\config\auth\initial-admin-token.txt`；验证原 Token 内容未变、仍可登录、永久有效，3 个工程和连接设置前后完全一致，登录 / 访问权限页面及模块响应正常。未对正式 Token 执行轮换。回执 `.tmp/token-service-receipt.json`；代码未提交 / 推送。

## 第三方语言与多媒体 API 适配（2026-10-24）

- 语言模型保留原有四种 HTTP 协议及 pi，新增自定义请求路径、额外参数与私密请求头。媒体新增 OpenAI Images / Speech、Gemini 生图、ElevenLabs 配音 / 音效 / 音乐、Runway 视频、fal.ai、Replicate、自定义 HTTP 协议。模型、网关、音色、认证、模板、响应路径、轮询状态与期限可配置，按素材类型选择默认服务。
- `server/providers.mjs` 统一导出适配器；媒体执行复用 `server/comfy.mjs` 队列与挂载事务。异步 ID 与同步 URL / Base64 回执先落盘再下载，下载失败 / 重启后重试继续原任务；明确远端失败后允许重新提交。API 任务直接使用原提示词，第三方配音可直接使用原文。
- 密钥和私密请求头留在服务端配置，环境变量优先；管理员响应仅返回是否已保存，编辑者仅收到安全服务描述。任务列表隐藏配置快照与远端 URL；认证请求不跨源或跟随重定向，CDN 下载不带认证头；上游原始错误不回显。
- 补齐视频类型、MP4 / WebM 素材服务、素材库预览与下载、目录管理与工程包导入导出。全文编排布局的素材画廊新增生成入口，显式音频分类可查看音频。现有 ComfyUI 专用透明 UI / 艺术字 / 半身工作流保留。
- 验证：`npm test` **179/179**、`npm run check`、`git diff --check` 通过。新增 10 项测试使用本地 HTTP 模拟服务，覆盖认证脱敏、同步 / 异步结果、multipart 参考图、轮询期限、取消、失败重试不重复提交、任务重启恢复、视频入库与工程打包、管理员 / 编辑者配置权限。
- 浏览器在 `scripts/preview-copy.mjs` 创建的 **18690 数据副本**验收：连接设置、创建视频 API、保存默认服务、自定义字段表单、素材生成入口与视频服务自动选择；未调用付费生成。过程中修复了打开媒体设置误触发旧语言参数校验、旧设置缺省字段，以及全文编排隐藏素材生成入口。截图 `.tmp/media-api-settings.jpg`、`.tmp/media-api-generation.jpg`；副本配置未回写主工作区。
- 正式服务实际使用 `workspace.local.json` 的 **14310 / .data-e2e**。系统检查确认 4310 被 QQ 占用，因此保留 QQ，在确认队列空闲后更新项目服务 **PID 28272 → 27812**，保留原进程环境、现有连接配置及全部 3 个工程文件哈希，验证认证与新模块可用。回执 `.tmp/media-service-receipt.json`。代码未提交 / 推送。
- 边界：未用真实第三方账号进行付费生成或模型质量验收；协议测试不代表所有厂商 / 模型均已实测。视频暂不作为剧情过场；不含 Webhook、流式进度、远端取消或多输出选择。同步二进制传输中断或提交未收到 ID 时，仍需先检查厂商控制台再重试以避免重复计费。详细配置、官方来源和限制见 [THIRD-PARTY-API.md](THIRD-PARTY-API.md)。

## 本轮验收与提交（2026-10-09）

- 用户手动验收后反馈“没问题了”，并授权将本轮 UI、功能按钮、分栏与动态立绘透明背景修复提交并推送到仓库。下方各节“未提交 / 推送”描述的是当时交付状态。
- 提交前验证沿用本轮最新结果：`npm test` 156/156、`npm run check` 通过；正式服务 4310 已重启。本地数据、连接配置与 `.tmp` 验收文件不纳入提交。

## 关灯主题动态立绘白底修复（2026-10-09）

- 根因：动态播放器文档固定 `color-scheme: light`，宿主 iframe 原先继承编辑器深色主题；嵌入双方配色模式不一致时，浏览器按 CSS Color Adjustment 规则绘制不透明 Canvas 背景。WebGL 已启用 alpha 且使用透明清屏，无需修改角色素材。
- 在共享 `createPortraitStage` 创建 iframe 时显式设置浅色配色模式与透明背景，覆盖编辑舞台及离线导出；保留主题切换时的模型实例与动画连续性。同步记录 vendor 集成契约。
- 验证：`npm test` **156/156**、`npm run check`、`git diff --check` 通过。新增 hosted / srcdoc 两条回归，检查深浅主题切换时 iframe 配色契约、实例保留、动态开关重建及定时器清理。
- 正式 **4310 已重启**（PID 597186 → 682959），生成队列空闲；原环境与 `.data` 保留，项目和连接设置哈希未变，登录及页面 / 模块资源正常。回执 `.tmp/restart-4310-dark-portrait-receipt.json`。
- **验收边界**：遵照用户要求未运行浏览器；自动测试验证嵌入契约，不替代真实浏览器 / WebGL 透明像素验收。需手动检查关灯 / 开灯、动态开关及重新导出的 HTML；旧导出文件需要重新生成。未提交 / 推送代码。

## 功能按钮栏独立定位、共用对白样式与可拖动分栏（2026-10-09）

- 修正上一轮“小屏固定像素多行按钮栏被翻到对白上方”的根因：标准功能栏使用 1280 参考画布的单行同比缩放，默认保持底部停靠；不再根据剩余高度自动翻到画面中部。按钮最大宽度可设置，越界时按实际显示尺寸限制在舞台内。
- 新增全局对白样式 `controls`（独立字体颜色、x/y、最大宽度）和 `uiScale`（50–200%）。按钮栏与对白共用背景颜色、不透明度、字体及字号 / 内边距缩放；文字颜色可独立覆盖。对白框矩形仍通过原有位置 / 尺寸字段编辑。编辑器、发布预览及离线导出使用相同参数，事件持久化与工程包恢复保留配置；旧样式缺省兼容。
- “拖动功能按钮栏”进入编辑状态，可拖动或方向键微调；拖动时隔离播放按钮点击，自动播放暂停。按钮位置纳入全局对白草稿恢复、“保存对白与按钮”和顶部一键保存；提供底部停靠复位和撤销未保存修改。
- 全文 / 游戏画面之间新增真正的网格分隔线，支持鼠标 / 触屏拖动、方向键、双击复位。左右与上下比例分别保存在当前工作区浏览器偏好中；取消拖动恢复先前比例，并设最小区域约束。UI / Live2D 专用工作区不显示分隔线。
- 验证：`npm test` **154/154**、`npm run check` 通过。覆盖小屏到全屏的同比停靠、透明皮肤与独立文字颜色、拖动边界、分隔线拖动 / 取消 / 键盘 / 比例恢复、无效参数拒绝，以及跨分支 / 新镜头 / 工程包 / HTML 导出保留新样式。
- **验收边界**：遵照用户此前要求，未运行浏览器；实际拖动手感、小屏按钮可读性、全屏和多比例视觉表现仍由用户手动验收。旧 HTML 需要重新导出。正式 **4310 已重启**（PID 168012 → 597186），新能力 `playbackControlsStyle` 已生效，登录与 22 个页面 / 模块资源正常；原环境和 `.data` 保留，项目及连接设置哈希未变，生成队列空闲。回执 `.tmp/restart-4310-controls-split-receipt.json`。未提交 / 推送代码。

## 播放控制归位、重复入口清理与响应式布局修复（2026-10-09）

- 编辑舞台与独立导出统一使用游戏内控制栏：对称上一句 / 下一句、自动、声音、动态立绘、存读档、全屏集中于对白附近；根据控件实际高度为默认对白留空间，自定义对白位置保持不变，控制栏优先放在其下方或上方。动态开关只在当前画面有关联模型时显示。
- 工程保存状态移回编辑器状态行，不再混入游戏存档按钮。移除重复的“编排舞台”、编辑类型切换及侧栏备份入口；项目管理归入更多菜单，背景 / 角色入口明确标为素材筛选。导航会展开对应设置，Alt 数字顺序与实际可见入口一致。
- 修复全文布局行数和滚动区分配；UI 编辑时将侧栏与属性栏移回专用工作区，退出后恢复全文两栏。统一顶栏内容高度、窄屏纵向布局、弹窗与按钮换行，手机端不沿用过窄的桌面左右布局；对白字体提供 11px 可读性下限，编辑与导出一致。
- 自动播放按钮提供真实开关状态，手动翻句 / 开编辑弹窗时停止，首末句和空存档有禁用状态；快捷键不穿透命令面板。自定义 HUD 仅替换相同操作的默认按钮，不再因一个自定义按钮隐藏整条控制栏；预览和离线导出共用实现。
- 验证：`npm test` **149/149**、`npm run check` 通过。新增窄屏 / 宽屏 / 全屏尺寸下控制栏边界与自定义对白坐标不变测试，以及部分自定义 HUD、自动末句停止、声音点击不翻页、空存档禁用回归。
- **验收边界**：用户明确要求本轮不运行浏览器，未做截图、真实视口视觉对齐、触屏 / 全屏浏览器验收；这些需要用户手动检查，不能将 DOM 与布局计算测试视为视觉通过。现有自定义 UI 元素本身若互相重叠，其保存坐标未自动改写；铺满画面的自定义对白无外部空位时，控制栏只能停靠画面底部。旧独立 HTML 需重新导出。
- 正式 **4310 已重启**（PID 3756089 → 168012），原环境、允许主机配置及 `.data` 保留；重启前队列空闲，重启后登录与 20 个页面 / 模块资源均正常，项目和连接设置哈希未变。回执 `.tmp/restart-4310-ui-layout-receipt.json`。本轮未运行浏览器，隔离副本 18676 已关闭；未提交 / 推送代码。

## 编辑器配色令牌化、强调色可读性兜底与 Windows 写盘稳定性（2026-10-09）

- 编辑器界面样式表按令牌重写：`style.css`、`theme.css`、`assets.css`、`projects.css`、`effects.css`、`text-workspace.css`、`live2d.css`、`dialogue-tools.css` 里原先写死的编辑器颜色改成皮肤变量，现在 10 张表共 1269 处 `var(--…)` 皮肤令牌引用，界面配色整套跟随皮肤。游戏舞台与放映层按白名单保持原样（`#stage`、`.stage-*`、`.dialogue*`、`.chapter-label`、`#scene-*`、`#asset-status`、`.player-*`、`.hud*`、`.live2d-*`、`:exported`、`game-ui`），离线导出只嵌 `ui.css`，不受影响。迁移后刻意保留的字面色：`style.css` 28、`theme.css` 29（含 `:root` 兜底 10）、`assets.css` 11、`projects.css` 1（工程缩略图深色画稿遮罩）、`effects.css` 1、`studio.css` 19（含 `:root` 兜底 17）、`auth.css` 15（含 `:root` 兜底 13）；纯黑纯白只用于阴影、遮罩和强调色填充上的描边。
- 强调色当文字颜色是亮色皮肤的主要可读性坑。新增派生令牌 `--accent-safe` / `--accent-2-safe`（`web/skins.mjs`）：`readableAccent` 沿 OKLab 把强调色一档档压向正文色，取在面板、卡片以及强调色自己压出的选中 / 悬停 / 徽章底色上都仍达到 5:1 的最大强调比例；`readableInk` 在作者给的按钮墨色压不住强调色渐变时退回白 / 近黑。混色换算与样式表一致用 OKLab——先前用 sRGB 近似时把实测只有 4.36:1 的配色判成了合格，`test/editor-skins.test.mjs` 现在用中灰和端点原样返回钉住这套换算。
- 清扫 106 条 `color:` 声明：只把混色来源从 `var(--accent)` / `var(--accent-2)` 换成安全令牌，保留每条规则自己的浓淡比例；混色的两个端点在表面亮度同侧，因此混合结果不会比更差的端点更难读。`test/chrome-tokens.test.mjs` 加了守护用例，禁止编辑器界面再用裸强调色当文字颜色，只剩 3 条舞台画稿内规则（`.stage-gizmo .actor-name` 等）继续用自身颜色。内置皮肤重新取色：`morning-paper` 重调 muted / accent / accent2 / danger / success，`sage-tide` 的强调色由 `#457a5e` 加深到 `#3d6f53`。
- 顺带修掉四个页面每次加载都请求 `/favicon.ico` 造成的 404：改成内联 SVG `rel="icon"`，不加服务端路由，CSP 已有的 `img-src … data:` 覆盖。
- **Windows 写盘稳定性**：`Store.atomic` 用临时文件改名替换目标，Windows 上杀软或索引器短暂打开文件就会返回 `EPERM: operation not permitted, rename`；一次失败会让任务记录永远停在 `running`，也是 `test/sfx-workflow`、`test/ui-cover`、`test/live2d`、`test/media-workflows`、`test/music-enhancement`、`test/voice-workflow` 偶发失败的共同根因（Linux 上不出现）。现在写入与改名都按退避重试（最多 50 次、累计约 1.9 秒）并在最终失败时清理临时文件；上述三个测试改成轮询持久化后的任务记录，因为 `Store.put` 落库与内存状态翻转之间本来就允许滞后。
- **验证**：`npm test` 147/147、`npm run check`、`git diff --check` 通过，全量套件连跑 8 轮 0 失败（改动前 6 轮里有 3 轮偶发失败）。新用例覆盖 OKLab 混色换算、内置皮肤每个文字角色在自身表面上 ≥4.5:1、`--accent-safe` 在选中 / 悬停底色上达标、`readableInk` 兜底与尊重作者原值、界面不得再用裸强调色当文字。
- **浏览器**：`node .tmp/accept-theme.mjs`（CDP + Chrome 154.0.8037.98 无头）在 **18700** 端口和 `.tmp/preview-18700-…` 数据副本上 **53/53 通过**：未登录跳转与初始管理员登录、六个内置皮肤逐个生效并真的换掉编辑器配色、7 个舞台元素在 6 个皮肤下自身背景 / 背景图 / 圆角逐字节一致、每个皮肤最差文字对比度 4.61–5.27:1、实时预览与取消恢复、自定义荧光绿 `#22ff88` 强调色下正文最差 5.32:1、主题缓存刷新首屏无闪色、皮肤只写浏览器不写工程与服务端、开关灯切换、命令面板过滤与关闭、五个面板配色与文字可读、项目管理卡片走面板令牌、390 / 760 / 820 px 无横向溢出、登录页与访问权限页沿用同一皮肤且说明文字 7.51:1、`pageerror` 0、失败网络请求 0、控制台异常 0（已排除登录前的 `/api/bootstrap` 401）。证据 `.tmp/theme-acceptance/`（`result.json` 与截图）。复制数据未回写正式工作区。
- **正式交付**：4310 在这台 Windows 机器上被 QQNT（`C:\Program Files\Tencent\QQNT\QQ.exe`，本轮 PID 13564，同时监听 4001 / 4301 / 4310 / 5283 / 9210）占住；按用户「不会结束 QQ 进程」的前提，没有动 QQ，改用本机配置 `workspace.local.json`（已被 `.gitignore` 忽略）把端口设为 **4311**、数据目录 `.data`。要回到 4310 只需退出 QQNT 或改回这个文件。这台机器上原本没有 `.data`，所以这次是**新建工作区**而不是原地重启：服务端新建了 `projects / workflows / jobs / assets / pi-run` 和新的 `initial-admin-token.txt`（134 字节，Windows 上只能报 0666）；早前记录里的 4310 数据（Linux 侧的工程与素材、ComfyUI `/mnt/Comfyui`、8189 / 8190 连接与允许主机环境变量）都不在本机，没有做任何迁移，也没有正在跑的生成任务被打断。就绪验证：未登录 `/` 返回 303 跳 `/login`、匿名 `/api/bootstrap` 401、初始管理员登录 200（`role=admin`）、登录后 `/api/bootstrap` 200 且带 1 个种子示例工程、退出 200 后同一会话再取回 401；`/theme.css`、`/studio.css`、`/style.css`、`/skins.mjs` 登录后均 200 且带新令牌与修正后的 OKLab 换算；四个页面内联 favicon 生效，不再请求 `/favicon.ico`。服务以 `npm start` 后台运行在 http://127.0.0.1:4311。
- **交付实例冒烟**：`node .tmp/smoke-4311.mjs` 直接打在 http://127.0.0.1:4311 上，13 项里 12 项通过：登录、编辑器骨架、四个皮肤（夜樱 / 晨光纸页 / 鼠尾草 / 深海）逐个生效且最差文字对比度 4.61–5.00:1、6 个舞台元素在四个皮肤下自身颜色一致、放映室与访问权限页可访问、无 404 静态资源、`pageerror` 0。唯一未过项是一个**本轮之前就存在**的缺陷：放映室的 `<iframe>` 播放失败时（新工作区的示例工程「潮汐来信 · 初始世界线」没有镜头，接口按设计返回 400 `请先制作至少一个镜头`），错误响应带的是全站 CSP `frame-ancestors 'none'`，浏览器直接拒绝把这份 JSON 渲染进 iframe，于是页面停在「正在加载作品…」，只在控制台留下 `Framing ... frame-ancestors 'none'` 与一条资源 400。修法是在错误分支上沿用播放成功时那套 `frame-ancestors 'self'`（`server/index.mjs` 第 124 行的响应头只在成功路径设置），涉及鉴权与 CSP 路径，本轮没有改动。截图 `.tmp/smoke-4311/`。
- **边界与遗留**：`--accent-safe` / `--accent-2-safe` / `--accent-ink` 是推导值，主题工坊里的色块可能与最终生效值不同，只在原值达不到对比度时才替换；`studio.css dialog::backdrop` 改用 `color-mix(in oklab,var(--bg) 70%,transparent)`，弹窗遮罩跟随底色，与迁移前始终深色的遮罩不同，是新外壳的刻意选择。Windows 不能对 `access.json`、`initial-admin-token.txt` 施加 0600（Node 的 `mode` 在 Windows 上只建模只读位），`test/access-control.test.mjs` 按平台分别断言。验收只用无头 Chrome 一种浏览器，且未覆盖 Live2D 编辑弹窗、UI 编辑器、效果编排、对白翻译工具等重弹窗界面，也没有带真实素材的工程；合成 Esc 不触发 `<dialog>` 的原生关闭动作，验收改用遮罩点击验证关闭。`.tmp/` 下的迁移与验收脚本、`test/chrome-tokens.test.mjs`、`test/editor-skins.test.mjs` 尚未提交。

## 登录 Token、角色权限与共享访问（2026-10-07）

- 新增强制登录，管理员 / 编辑者 / 只读访客三种角色，所有本机和 Tailscale 代理请求统一校验。未登录不能读取编辑器模块、初始化数据、工程、任务、素材和工作流。权限规则在服务端执行，API 默认拒绝未知非管理员操作。
- 管理员通过顶部「访问权限」创建命名 Token、选择角色和期限、撤销 Token；Token 使用强随机值，创建时仅显示一次，权限数据持久写入 `access.json`，仅存摘要。初始管理员凭据写入数据目录 `initial-admin-token.txt`（0600），不输出日志、不加入 Git、不进入工程导出。受限恢复与轮换说明见 [ACCESS-CONTROL.md](ACCESS-CONTROL.md)，计划见 [PLAN-ACCESS-CONTROL.md](PLAN-ACCESS-CONTROL.md)。
- 登录会话存于服务端内存，浏览器使用 HttpOnly / SameSite=Strict Cookie，HTTPS 登录设置 Secure；每会话独立 CSRF 校验、保留 Host/Origin 检查、登录限流及小请求体限制。会话最长 12 小时，Token 过期/撤销、退出登录、服务重启均使相应会话失效。保护最后一个永久管理员，防止误撤销锁死。
- 编辑者保留工程制作、Live2D、画布数值、生成和导出，隐藏管理入口；初始化只返回工作流用途与必要参数，不下发节点图、连接地址、CLI 路径，参考容量和任务回执也减少配置披露。编辑者剧情生成强制禁用 pi 本地文件/命令工具。访客通过独立放映室播放未归档作品及分支，不接触编辑器与工程备份接口；播放复用离线 HTML 运行时，不调用模型。
- **验证**：`npm test` 133/133、`npm run check`、`git diff --check` 通过。新测试覆盖匿名/角色越权、跨源与跨会话 CSRF、Cookie 标记、文件权限、工作流字段过滤、持久撤销、并发最后管理员保护、Token 过期、12 小时会话到期、重新登录/退出/重启、登录节流和编辑器兼容。现有 HTTP 测试用临时管理员 Token 正常登录，没有为测试关闭认证。
- **浏览器**：18677 使用 `.tmp/preview-18677-1791379427331` 数据副本、禁用远程生成；验证三角色界面、Token 创建/撤销、管理员设置入口、编辑者实际工程修改、访客加载背景与双角色立绘并推进对白、退出、会话 Cookie、不存 localStorage、820px 管理页无横向溢出，pageerror=0。截图与结果在 `.tmp/access-control/`。复制数据未回写正式工作区。
- **正式交付**：4310 已按用户要求重启（PID 3322125 → 1063911），原进程环境和允许主机配置保留，生成队列空闲。匿名请求返回 401、初始管理员登录成功、管理与播放资源 HTTP 200、`accessControl: true`，工程及连接配置前后哈希一致；验证会话已退出。回执 `.tmp/restart-4310-access-receipt.json`。
- **边界**：权限覆盖整个工作区，尚无逐项目授权、MFA/SSO 或任务额度限制；编辑者仍是能修改所有工程、消耗算力的可信合作者。没有把目录或提示词当成 OS 沙箱；管理员 pi 工具仍需可信使用。已下载的代码/素材不可收回，访客播放数据可保存，不能承诺防逆向。代理访客可能共享登录限流桶；前台播放采用内嵌素材，继承 HTML 导出 150 MiB 限制。未进行外部渗透测试、真实模型质量测试或其他浏览器验收。

## 镜头效果控件、角色动画与正式重启（2026-10-05）

- 沿用全文选区「添加属性」增加转场 / 角色动画，镜头标题也有「效果」入口。效果按镜头保存，提供列表、开关、复制、删除、延迟/时长/缓动/幅度/方向/重复次数、播放暂停和可拖动时间条。内置交叉溶解、黑/白场、方向擦除，以及角色抖动、跳动、呼吸、淡入淡出、滑入滑出；不实现任意关键帧曲线。计划 `docs/PLAN-SCENE-EFFECTS.md`，用法 [SCENE-EFFECTS.md](SCENE-EFFECTS.md)。
- `scene.effects.saved` 经 engine 事务写入，修订冲突拒绝覆盖；事件回放、分叉、故事回退/恢复、工程包及 HTML 保留效果。动画和静态编排分开，位移相加、缩放/透明度相乘，镜头之间不继承效果；目标不在舞台时跳过，切句/普通重绘不重复触发，重入镜头重新播放。
- 编辑器与离线 HTML 共享确定性时间采样及运行时。静态/动态立绘均可叠加动画；转场不复制或重载动态 iframe，上一镜头离场画面和小预览使用静态立绘快照。实测修复转场遮罩的层级，使高层角色也正确淡入黑/白场。
- **验证**：123/123 测试、`npm run check` 通过；覆盖输入边界、采样组合、结束状态、分支隔离、回退恢复、工程包和导出。浏览器验收属性管理、真实鼠标时间拖动、开关、播放/暂停、刷新、双动态角色、切句连续性、离场清理、返回重播、760px 布局；最终 file:// 回放 pageerror=0、HTTP 请求 0，动态播放器没有因转场重载。证据 `.tmp/scene-effects/`，最终预览 **18673** 使用 `.tmp/preview-18673-1791177757831` 副本，没有修改正式项目的舞台/效果。
- **正式服务**：按用户要求重启 4310，`sceneEffects: true`，五个生图工作流同时获得上一轮 LoRA 配置（默认关闭）。原环境及允许主机配置保留，主要新资源 HTTP 200，项目与连接设置前后哈希一致，生成队列空闲，ComfyUI 未重启。回执 `.tmp/restart-4310-scene-effects-receipt.json`。本轮源码未提交/推送；旧 HTML 需重新导出。
- **限制**：本轮实测桌面 Chromium 两个动态模型；移动端触摸、其他浏览器和大量角色性能未覆盖。转场离场快照不冻结上一帧实时 Live2D 姿态，采用其关联静态图；不保证跨模型美术连续性。

## 生图工作流可选 LoRA 与 Krea2 Granblue 实测（2026-10-05）

- 内置 Krea2、Qwen Image 2.1 生图/编辑/透明立绘/UI 工作流新增模型 LoRA 开关、后端模型下拉和强度。默认关闭，旧工作流只补配置，保留原参数。保存及新任务提交校验文件与加载节点；关闭完全绕过节点。一个模型挂载位，不改变 CLIP；当前不提供多 LoRA 串联。用法见 [LORA.md](LORA.md)。
- 工作流配置作用于各项目之后的新任务；已排队任务及重试保留原快照。LoRA 配置进入任务回执、缓存键与素材工作流哈希，开关/替换不会误复用旧结果；任务提示词记录可查看本次 LoRA。工坊卡显示当前选择，点击工坊自动展开制作工具，避免入口落入折叠区域。
- **真实验证**：本机 ComfyUI 8189 已有 Krea2 Turbo 与 `granblue_krea2.safetensors`，元数据声明 Krea2。通过副本界面替换/关闭/开启并保存后，工作台提交同一提示词、同一种子 1635343860 的两张 1024×1024 图，8 步 / CFG 1 / Euler / simple，关闭提示词润色；关闭 LoRA 用时 13.284 秒，开启 Granblue 强度 0.8 用时 11.688 秒。两张均成功，历史 API 图确认实际挂载与相同种子，图片不同且已目视检查。耗时为这两次 ComfyUI 执行记录，不作为速度对比结论。
- **回归与界面**：120/120 测试、`npm run check` 通过；覆盖开关接线、缓存前挂载、缺失文件拒绝、关闭不存在模型、旧配置保留、队列快照、重试与缓存隔离。浏览器验证更换模型/开关/强度/保存重开/刷新，760px 无横向溢出，pageerror=0；最终前端调整另通过语法和浏览器检查。证据 `.tmp/lora-test/`（两张 PNG、设置截图、任务与 ComfyUI 历史）。
- **交付环境**：LoRA 验收预览 **18670**，数据副本 `.tmp/preview-18670-1791176081396`；验收时正式 4310 与 ComfyUI 均未重启，正式项目未写入测试素材。随后镜头效果任务按用户要求重启 4310，LoRA 配置已一并启用，见上方记录；源码未提交/推送。
- **边界**：目前一组真实 Krea2/Granblue 开关样本；Qwen 路径验证接线，未作本轮真实 LoRA 出图。下拉只确认模型存在，不保证架构兼容或画风质量；未评估多种子、更多强度、身份一致性和透明背景。所选示例为不透明背景的角色插画。

## 正式 4310 加载编辑改进与远端交付（2026-10-03）

- 按用户明确要求重启正式 4310，沿用原进程环境与 `.data`，新增 `studioEditing: true` 已启用；世界书分段生成、动态立绘播放能力保持启用。主要页面、故事树与 Live2D 资源均 HTTP 200。
- 重启前任务队列空闲，重启前后工程与连接设置哈希一致，允许主机配置保留；未导入副本验收数据，未重启 ComfyUI。回执 `.tmp/restart-4310-studio-editing-receipt.json`。
- 本次交付汇总 Live2D 制作/播放、世界书固定模板与分段恢复、五项编辑与导出改进；验证沿用最终 116/116 测试、`npm run check` 与复制数据浏览器验收。源码、节点适配器、上游运行时及许可证纳入 main；本地配置、工程数据、模型权重和验收文件不进入提交。远端目标为 `origin/main`，采用正常推送，不改写历史。

## 五项编辑与导出改进（2026-10-03）

- 先创建 `docs/PLAN-STUDIO-EDITING.md`，再按计划修改并逐项验收。修复导出忽略舞台草稿、UI 导航落在版本号后的问题；新增可恢复故事树、项目素材删除、对白框布局/颜色与前镜头角色位置吸附。
- 导出可保存当前作品各镜头草稿及全局对白/UI，再下载自包含 HTML；未绑定背景会明确提示，占位图不会显示为「已保存编排」。真实双角色与背景草稿经界面保存导出、刷新保持一致，离线两模型加载 ready、静态切换通过。
- 故事树支持展开/折叠、选中定位、分叉、改名、回退、单镜头删除、分支及子树删除、恢复。恢复点引用追加式事件日志，回退恢复状态，分支互不覆盖；删除素材保留共享物理文件、隐藏本项目历史和生成来源引用，恢复点不会绕过移除记录。工程包兼容新恢复点与素材记录。动态模型可删除恢复，旧 UI 皮肤所有引用均清理。
- 全局对白支持百分比位置/宽高、拖拽/缩放、背景色、保存和撤销。角色匹配前镜头使用角色 ID 优先、精确图片次之，保持当前素材；12px 拖动吸附、辅助线、Alt 绕过、撤销均实测。
- **验证**：116/116 测试、npm run check、git diff --check 通过。真实素材浏览器验收、故事/素材增删恢复、760px 导航布局均通过，pageerror=0。证据 `.tmp/studio-editing/`，详见计划文档。主要验收服务 18666，最终副本 **18668**（`.tmp/preview-18668-1791041943053`）；没有在正式工程中写入测试编排或分支。
- 最终副本浏览器补验通过：动态模型删除/恢复、故事树加载、自定义游戏 UI 的对白框位置/尺寸/颜色、双动态角色播放，pageerror=0，记录为 `.tmp/studio-editing/final-result.json`。
- **服务状态**：实施及验收期间未重启正式 4310，新增能力首先在复制数据的 18668 加载。随后用户明确要求重启，正式 4310 已加载新后台，见上方交付记录；旧 HTML 需重新导出。
- **限制**：尚未覆盖移动端触摸拖动、低性能 WebGL 与数千节点树性能；普通素材恢复不自动覆盖删除后重新选用的角色默认图/动态关联。

## 世界书分段生成与导出默认立绘修复（2026-10-03）

- 用户反馈 16384 上限与固定模板后仍会截断。代码确认旧版先调用模型、再进入 JSON 修复，模型 `finish_reason=length` 在 provider 层直接抛出，无法触发原修复；全文一次请求也没有长度隔离。此次同题旧版复测未复现截断，但仍发生一次全文语义修复（初次 12339 / 修复 9030 completion tokens，108.56 秒），不能将上一轮单次成功当作稳定性证明。
- 世界书改为五段固定模板：背景地点、人物、变量大纲、两批各五条世界书。每段独立字段与语义校验，后续只读前段已确定内容，最后组装完整世界书；API 每段预算沿用至少 16384。截断按错误码识别并精简重试当前段，结构/引用错误也只修复当前段，每段最多一次；连接/鉴权错误不盲目重试。重复失败指出段落，不返回残缺书，不替换旧草稿。回执保留各段用量、重试原因；界面提示需要几分钟。
- 真实 Qwen3.8-27B 首轮分段测试：五次分别 2729 / 2763 / 4865 / 2621 / 3239 completion tokens，均正常结束、无需修复，87.45 秒得到 3 角色、3 阶段、4 结局、10 条目。证据 `.tmp/worldbook-recovery/staged-result.json` 及逐段用量/原文；正式作品未应用任何验收结果。
- 导出立绘缺失已在当前《潮汐来信》真实数据复现：角色卡有默认立绘与动态关联，四个镜头均无 composition，旧导出收集 0 个舞台角色 / 0 个动态模型。统一舞台解析改为未编排时根据当前镜头说话角色加载默认立绘；已有编排及显式空舞台继续优先。导出按解析后的舞台收集图片和 PSD，编辑器/发布/离线共用规则，不在未出场时无条件显示全部角色。
- 独立预览 **18664** 使用副本 **`.tmp/preview-18664-1791038786246`**。真实导出现在包含 1 位默认角色与关联模型，file:// Chromium 验收可见动态/静态图、加载状态 ready、开关、对白切换与刷新记忆均通过，pageerror=0；已目视查看截图。证据 `.tmp/worldbook-recovery/fixed-export.html`、`export-after.png`、`export-static.png`。旧下载文件需要重新导出。
- 回归：**npm test 112/112**、**npm run check**、`git diff --check` 通过。新增局部截断恢复/次数上限、非 token incomplete 区分、连接错误不重试、取消、跨段重复 ID/变量修复、默认出场及空舞台优先、默认素材与 PSD 嵌入测试。跨提供方真实输出仍只验证当前 Chat 模型；故事内容一致性与移动设备 WebGL 未形成通用质量保证。浏览器完整链路第二轮真实测试在人物段遇到 length / 16384 completion tokens，自动仅重试人物段后成功（2436 tokens）；大纲一处空字段也局部修复，最终 4 角色、3 阶段、10 条目，总耗时约 210 秒。模拟失败确认旧草稿不变，正式及副本项目修订未修改、pageerror=0；证据 `browser-evidence.json` / `browser-result.json`。编辑舞台和 HTTP 发布预览的默认立绘与 CSP 下动态加载亦通过。

- **正式部署**：副本验收后沿用此前 4310 重启授权加载代码，bootstrap 已返回 `worldbookStaged: true`。重启前后项目与设置文件哈希一致、任务队列空闲、界面资源 HTTP 200；ComfyUI 未重启。回执 `.tmp/restart-4310-worldbook-recovery-receipt.json`。

## 世界书输出截断与固定 JSON 模板（2026-10-03）

- 用户报告世界书生成截断。正式 4310 配置为 OpenAI Chat 兼容接口 / Qwen3.8-27B / maxTokens=4096，旧世界书流程最低为 10000。已通过设置 API 将正式输出上限改为 16384，即时生效且保留其他配置。仅提高上限的首次真实测试又遇到 JSON 格式错误，未将其报告为生成成功。
- 按用户要求新增 `prompt/worldbook-template.json`，从固定模板构造严格 JSON Schema。当前 Chat 接口生成请求声明字段类型、必填字段、禁止额外字段、枚举和主要数组数量，并使用 temperature=0.3；服务端再检查固定字段和原有语义契约。世界书调用最低 16384 token。普通聊天/润色请求不附加该 schema；旧世界书导入仍使用兼容校验。生成回执记录模板哈希、格式和实际预算，界面显示固定模板校验标识。
- **真实验证**：以当前《白夜行者》的雾都设定生成，初次响应 12804 completion tokens（用量同时报告 reasoning_tokens=2142），JSON 和字段结构有效，但大纲引用了未声明 bond。一次修复后完整通过：3 角色、3 阶段、4 结局、14 条目；修复响应 10002 completion tokens，两次总耗时 113.54 秒。真实结果在 `.tmp/token-limit/structured-result.json`，没有应用到正式工程。此前故意包含半角双引号的短压力请求在本地模型出现空白重复并达到上限，不能声称 schema 消除所有模型退化；正式模板提示正文引用使用「」，任何失败依旧明确报错。
- **回归**：npm test 108/108、npm run check 通过；新增固定模板缺字段/多字段/错类型/空数组项类型、严格 API 请求、预算与普通聊天不受影响的验证。浏览器复用本次真实生成草稿验证固定模板标识、大纲预览和项目修订不变，pageerror=0。新服务 **18662** 使用副本 `.tmp/preview-18662-1791037642446`；18661 是前期仅提高预算的旧流程副本。随后沿用用户刚才对 4310 的重启授权加载正式后台，`worldbookTemplate: true`，模板与 16384 配置均已在正式服务生效。重启前后工程与连接设置哈希一致，未导入验收世界书，ComfyUI 未重启；回执 `.tmp/restart-4310-worldbook-template-receipt.json`。
- **边界**：模板约束不证明人物动机、时间线、数值平衡或秘密揭露质量。跨提供方仅当前 Chat schema 做过真实验证；pi、Responses、Anthropic、Gemini 仍是提示模板加本地校验，不宣称原生结构化输出覆盖。

## 正式 4310 启用动态舞台播放（2026-10-03）

- 按用户随后明确要求重启正式 4310，沿用原环境与 `.data`，已返回 `live2dPlayback: true`。关联保存、动态舞台开关、发布预览及动态 HTML 导出的新版后台现已生效。
- 重启前队列空闲，重启前后工程 JSON 与连接设置哈希一致，允许主机配置保留，主要界面/播放器资源均 HTTP 200。未重启 ComfyUI，未导入副本验收数据。回执：`.tmp/restart-4310-live2d-stage-receipt.json`。

## 动态立绘关联与游戏舞台播放（2026-10-03）

- Live2D 栏目新增「关联静态立绘」。选择角色自动填入其默认原图，支持作品立绘/差分；新拆层模型自动记录源图关联，旧拆层模型兼容读取 provenance.sourceImage，无需重新生成。关联按图片文件精确匹配，角色限制防止误替换其他角色。显式解除关联、同图模型转移均通过 engine 事务与事件持久化，保留旧模型与调整。
- 工作台舞台与发布播放器共用动态渲染管理器：稳定保留每个角色节点，切对白不重建动画；透明 Anime2.5D 播放器应用已保存参数、自动动作、图层与锚点，继承静态编排的位置、大小、旋转、镜像、透明度和层次。开关关闭或移除角色时释放播放器。加载时保留原静态图，PSD/WebGL 失败有可见提示，不伪装生成成功。
- 工作台工具栏和游戏内均增加「动态立绘：开/关」，记住本浏览器选择。发布预览及独立 HTML 内嵌所用 PSD、调整、脚本、样式和 MIT 许可；无外部模型/CDN 请求，离线解析复用上游直读路径。播放禁用摄像头、麦克风、OBS 通信；随机口型只对保存配置启用且当前正在说话的关联角色运行，未实现语音音素对齐。
- **验证**：npm test 106/106、npm run check、语法与差异格式检查通过。新增关联精确匹配/转移/解绑/旧数据兼容和离线播放器打包测试，更新原发布玩家回归调用。真实“澪”“樱”双模型浏览器验收：连续动画、对白切换不重载、开关与刷新恢复、关联解绑/重绑持久化、动态角色 X 位置修改保存、透明叠加、发布预览与本地 file:// HTML 播放均通过；离线页面 HTTP 请求 0，pageerror 0。另拦截 PSD 请求验证失败提示与静态恢复。
- **交付环境**：新预览 **http://127.0.0.1:18660** 使用 **`.tmp/preview-18660-1791035327888`** 数据副本，生成提供方禁用；验收复用正式工程已生成 PSD，未调用模型或修改正式 `.data`。证据与可直接打开的 `game.html` 在 `.tmp/live2d-stage/`。按 AGENTS.md 未重启用户已有 4310 / ComfyUI 服务；4310 可读取新前端并按原源图关联播放，但只读 bootstrap 确认其旧后台尚无 live2dPlayback capability，新增显式关联保存与动态导出须在加载新后台后生效。旧后台遇到不支持的关联修改会明确阻止，不会静默丢字段。
- **限制**：仅实测桌面 Chromium 双模型，未声称六模型或低性能移动设备帧率保证；模型大幅转头、眼口和遮挡质量依赖拆层及人工调整。沿用 Anime2.5D 参数动画，不输出或运行 Cubism moc3/cmo3。

## See-through 本机安装与真实制作链路（2026-10-03）

- 按用户要求，正式 4310 当前连接的 ComfyUI 8189 已安装并启用 `ComfyUI-See-through`（`98d754bf04f668647919ab750eccb0e0640faa81`）和本仓库 PSD 输出节点。沿用原 Python 环境、GPU 5、Irodori 节点与离线配置；原 940 个节点全部保留，增加 8 个节点。8189 使用独立 `user/comfyui_8189.db`，未操作此前待授权恢复的共享数据库，8190 未重启。
- LayerDiff v0.0.2、Marigold v0.0.1 权重已放入 `/mnt/Comfyui/models/SeeThrough/layerdifforg/`，LaMa 已缓存到 `/home/user/.cache/torch/hub/checkpoints/lama_large_512px.ckpt`。网络多次截断后使用分段续传，新下载的大权重与 LaMa 均校验官方 SHA-256；现有完整 Hugging Face 缓存复用后实际加载成功。首次真实执行发现上游额外读取 JuggernautXL 调度器 JSON，已补入 8189 实际使用的离线缓存，无需关闭离线模式。
- 用户确认只需要当前作品立绘范围：保留角色原图、立绘差分和作品立绘素材；没有扩大到背景或其他作品。浏览器未复现已有立绘不能选中的问题，增加选中缩略图及刷新列表按钮，刷新保持选中项；环境缺少节点/模型的问题已解决。正式 4310 只读检查 `/api/live2d/health` 返回 ready=true，最新前端资源可用。
- **真实验收**：通过浏览器选择已有“樱”立绘，1024px / 30 步 / seed 42，关闭自动下载。prompt `1eca586c-3f3d-4a93-8fff-2814bc1c74cf` 在 49.93 秒完成真实 GPU 推理与后处理，输出 22 个语义层、4,973,894 字节 PSD。编辑器载入后 23 层，朝向 X=0.28、前发幅度=0.65 保存并刷新恢复成功，工程记录保存事件，浏览器 pageerror=0。截图目视确认透明背景与完整角色可见；只验收一个样本，眼口、遮挡补全和大幅转头质量仍需作者调整与评审。
- **验证与隔离**：npm test 104/104、npm run check 通过。交互验收服务 **http://127.0.0.1:18658**，复制数据 **`.tmp/preview-18658-1791032294166`**；正式 `.data` 未写入测试模型。本轮未重启 4310；8189 为启用用户请求的节点而重新加载。证据在 `.tmp/live2d-live-test/`，包含安装回执、任务结果、浏览器保存恢复结果及 `generated-editor.png`。
- **范围**：已证明“已有立绘 → See-through → PSD → Anime2.5D 编辑 → 保存恢复”可运行；尚未接入剧情舞台动态播放，也不输出 Cubism moc3/cmo3。此前首版“权重下载中”的记录现由本节实际结果更新。

## 正式 4310 启用 Live2D 栏目（2026-10-03）

- 按用户明确指令重启 4310，沿用原进程环境及正式 `.data`，新进程已返回 `live2d: true`；首页、编辑栏目与内嵌编辑器/PSD Worker 均 HTTP 200。
- 重启前队列空闲，重启前后全部工程 JSON 与连接设置哈希一致，原允许主机配置保留。回执：`.tmp/restart-4310-live2d-receipt.json`。本次仅重启工作台，未操作前述待授权的 ComfyUI 数据库恢复。

## See-through + Anime2.5DRig 首版接入（2026-10-03）

- main 新增独立「Live2D」栏目，内嵌本地固定版本 Anime2.5DRig，保留作者的 PSD 自动绑定、参数、表情、图层、锚点、撤销重做与导出交互；新增中文标签、角色关联、作品保存与未保存保护。仅在后端声明能力时加载，旧服务仍可使用原界面。
- 模型保存包含源 PSD、调整 JSON 与 `live2d.model.saved` 历史，通过 engine 事务校验修订号。完整工程支持打包恢复；兼容 ZIP 携带 `config/live2d.json` 与模型资产。PSD 不混入普通立绘素材库。
- 自动拆层通过 comfy 队列提交 See-through 三阶段工作流；新增 `GalgameSaveLayeredPSD` 输出节点，以本 prompt 的输出字段取回唯一 PSD，保留语义层名称、裁剪坐标、透明度和深度排序。失败不替换演示资源，下载重试沿用原 prompt ID，重复附件不新增模型。
- **已验证**：npm test 103/103、npm run check；作者 sample2.psd 在浏览器实际载入 20 层，转头/前发参数保存刷新恢复；中文搜索、未保存切换拦截、切换栏目保留状态、真实节点健康检查、390px 无横向溢出，浏览器 pageerror 0。Python 适配器输出用真实 ag-psd 解析验证图层顺序、Unicode、透明度、裁剪坐标、合成像素和独立任务命名。测试与截图在 `.tmp/live2d-acceptance/`，作者示例 PSD 不进入源码。
- **预览**：http://127.0.0.1:18656，数据复制目录 `.tmp/preview-18656-1791008634071`；连接独立 ComfyUI 18657（GPU 5，`.tmp/live2d-comfy`，显式内存数据库），不重启正式工作台/ComfyUI 服务。正式 `.data` 未写入验收项目或模型，代码尚未提交/推送。现有 4310 只读浏览器检查 pageerror 0，仍显示旧功能集合，新栏目在副本预览中可用。
- **真实模型验收进行中**：See-through 所有必需节点实际注册成功；512px / 4 步任务已提交（prompt `10d45827-c8be-4f9b-8014-d50b79f6f994`），深度模型已实际加载，拆层主模型首次下载中，尚未取得拆层图，不能把模拟远端测试当作生成质量结论。
- **环境副作用待用户授权恢复**：首次启动独立 ComfyUI 18655 时，其上游自动迁移将 `/mnt/Comfyui/user/comfyui.db` 改名为 `comfyui.db.bak`，复制到验收目录。原 `.bak` 文件仍在（151552 字节，inode 169937352，SHA256 `e498dafd3079fcad70d92cb574163e9e2ea8271703a1bcd7a94d49c44bf212c5`）；只读检查发现现有进程仍持有该 inode，未进行文件替换。原位恢复命令被自动审批以“涉及项目外共享数据库、需明确授权”为由拒绝，已向用户询问，未绕过。18655 已停止，18657 显式使用内存数据库防止再迁移。未停止用户已有服务。
- **范围/待验收**：本版是 Anime2.5D 的 PSD + JSON 制作编辑流程，不输出 moc3/cmo3；未接剧情舞台动态播放或离线 HTML。摄像头/麦克风实机、视频录制、跨浏览器兼容、大型复杂 PSD 与高质量拆层眼口/遮挡仍待实测。使用与安装见 [LIVE2D.md](LIVE2D.md)，上游版本与许可证见 `web/vendor/anime25/INTEGRATION.md`。

## Live2D 制作集成调研（2026-10-03，前序调研记录）

- 对照当前引擎源码与 [ComfyUI-See-through](https://github.com/jtydhr88/ComfyUI-See-through)、[PSD2Live](https://github.com/tsunehimatoi/psd2live) 的公开源码/文档：前者可提供语义图层与深度，后者提供自动绑定、MCP 编辑及 CMO3/MOC3 文件族导出；组合具备集成基础，但未验证本项目素材上的端到端质量。
- 接口缺口：`server/comfy.mjs` 当前只接收一个图片/音频文件；SeeThrough_SavePSD 保存 PNG 与图层 JSON，PSD 由浏览器生成，前端通过共享 `seethrough_psd_info.log` 读取最近结果。自动化需增加按任务返回的图层清单、多文件资产与后端 PSD 打包，避免并发任务取错结果。
- 编辑缺口：[PSD2Live CLI](https://github.com/tsunehimatoi/psd2live/blob/master/docs/zh/guide/DEVELOPMENT.md) 直接生成导出文件但不保存 `.psd2live` 工程；持续自动编辑需要桌面工作区/MCP、状态版本协调及工程保存验证。[上游能力实测](https://github.com/tsunehimatoi/psd2live/blob/master/docs/zh/STATUS.md) 中头发拆分与遮挡补全的三个样本评价为不可用，不能把接口存在视为专业建模质量保证。
- 播放缺口：角色舞台与离线导出仍按图片资产处理。标准 Live2D 路线需要模型文件族清单、Web 运行时、参数/动作事件和离线资源解析；媒体入口继续集中于 comfy，模型调用走 providers，角色/剧情绑定与演出修改走 engine，重放/导出只读取已保存产物。
- 候选补充：[See-through 原生 CLI](https://github.com/shitagaki-lab/see-through) 可直接生成 PSD；[Anime2.5DRig](https://github.com/852wa/Anime2.5DRig)、[StretchyStudio](https://github.com/MangoLion/stretchystudio)、[PNGAL](https://github.com/1mm-module/PNGAL) 可评估网页动态立绘或动画素材制作，但不能等同于已验证的标准 Cubism 模型导出。[Bunraku](https://github.com/SparcAI-Inc/Bunraku) 本次可见仓库只有 README，尚不能作为可运行依赖。
- 验证边界：本轮仅静态调研，未安装节点/模型、未执行 GPU 推理或 PSD2Live、未启动预览或改动正式服务与数据。待验收拆层保真、眼口/头发遮挡、工程保存重开、Cubism 加载、动作/口型、离线播放及失败恢复；发行前分别核对 PSD2Live GPL-3.0、See-through 代码/权重及 Cubism SDK/Core 的许可。

## 正式 4310 更新与本轮代码交付（2026-10-02）

- 按用户明确指令重启正式 4310，uiAuthoring、textWorkspace、dialogueTools 均已启用。首页及新增模块 HTTP 200，重启前后全部项目 JSON 与 settings.json 哈希一致，没有活动任务被中断。
- 本次 main 交付汇总多语言对白翻译与管理、自适应全文 / 画面双栏、嵌套音频属性、UI 提示词模板、原图比例导入和全局对白样式，并包含对应测试与使用说明。
- 验证沿用本轮最终 99/99 测试、npm run check 及真实生成 / 浏览器 / 离线导出证据；发布前再次检查差异格式和提交文件范围。工作区、模型、生成素材、依赖、验收副本、服务环境与凭证均不进入提交。
- 目标远端为 origin/main（222222222l/Agentic-galgame-maker）；使用当前登录的 GitHub 凭证正常快进推送，不改写已有历史。

## UI 生成模板、原图比例与全局对白样式（2026-10-02）

- 透明 UI 入口改为可编辑弹窗，整套 / 单界面（模块）/ 单组件分别保存提示词模板，支持作品名、风格、界面、组件、设计要求和尺寸变量，实时查看实际提交内容。整套范围提交开始界面、游戏内界面两项独立任务。模板保存通过 engine 的 ui.templates.configured 事件持久化，完整工程包保留；生成任务保存展开提示词与模板快照，跳过润色，不追加旧固定图集合同。
- 新模板任务使用中性尺寸参考图和现有 Qwen 原生透明工作流，保留原图，不将自由布局套进旧切片坐标；旧图集 API 行为保持兼容。单组件可输出非正方形画布；整套共享文本风格，尚未验证两张模型输出的精确视觉一致性。
- 图片放入 UI 画布时读取自然宽高，按 1280 × 720 基准画布换算；超大图片等比缩小，默认锁定比例，提供恢复原尺寸。宽高输入和拖动缩放都支持锁定比例，显示采用 contain，源文件不改写。400 × 100 测试图片与 768 × 256 真实生成图片均验证原始比例和尺寸保存。
- 新项目级 dialogueStyle 通过 dialogue.style.configured 事件持久化。全局透明度、字体、字号、正文 / 角色名颜色、描边、行距等优先覆盖旧镜头样式，适用于所有章节、分支和后续台词；默认对白框与自定义 UI 对白区域都生效。草稿独立保留，需点击“保存并应用到整个作品”；发布预览提示未保存的全局草稿。完整工程包和独立 HTML 保留全局设置及字体依赖，兼容 ZIP 携带 config/dialogue-style.json（外部引擎尚未验收）。
- **真实生成**：通过副本浏览器提交用户可编辑的单组件模板，Qwen ComfyUI prompt `7b615e6e-becf-4e45-aa41-c325d3af6a7a` 输出 768 × 256 PNG，素材 `8c052c30caa1140d9f5b11785157d092b49c59d459b20c3b66cae3373024f304.png`。59,159 个全透明像素、94,990 个半透明像素；外圈 16px 没有 alpha > 30 的像素。浏览器实际显示深蓝金边按钮，四周透明，按原尺寸放入画布。仅做一个单组件质量样本，不将模拟的整套任务测试当作美术质量验证。
- **验证**：npm test **99/99**、npm run check、语法检查与 git diff --check 通过。新增测试覆盖模板隔离 / 变量、双任务提交、原文不追加固定图集提示、不误切单组件、非透明输出失败、等比放置缩放、全局样式覆盖旧镜头 / 分支 / 新台词 / 导入导出及修订冲突。浏览器验证模板保存重开、尺寸恢复、全局样式换分支与刷新、自定义对白及离线 HTML，以及 390px 模板窗口；运行错误 0。
- **交付环境**：预览 **http://127.0.0.1:18651**，复制目录 **.tmp/preview-18651-1790952967373**，证据 **.tmp/ui-authoring-acceptance/**。验收期间未改动正式服务，正式 .data 未写入验收项目 / 素材。随后用户明确要求重启并更新远端，正式 4310 已沿用原环境正常重启，uiAuthoring: true；项目与连接配置哈希一致、队列空闲，回执 .tmp/restart-4310-ui-authoring-receipt.json。此轮源码纳入 main 的统一功能交付。未做长篇文本样式全浏览器回归、全部组件模型生成质量或复杂跨屏成套设计评审。

## 全文编排、音频范围属性与自适应双栏（2026-10-02）

- 新制作界面为「全文编排 / 游戏画面」两栏，默认宽屏左右、1100 px 以下上下；提供自动 / 左右 / 上下选择并记住布局。文本按世界线、章节、镜头和句序显示，可搜索与切换语言版本；点击同步定位预览，Shift 连选、原生拖选和选整段可创建连续句范围。手机保留正文最低可用高度，较短屏幕通过工作区与栏内滚动浏览。
- 「添加属性」统一提供生成配音、复用配音素材、背景音乐与独立音效；移除顶部本句配音、重播配音等冗余入口。范围属性可编辑起止句、名称、音量、音效循环，支持上传文件；多个音效使用独立通道。外层背景音乐覆盖整段，较小内层范围优先，退出后恢复外层曲目。右栏负责背景、角色立绘和游戏 UI，原制作设置折叠保留。
- 新声音范围变更集中于 engine，记录 audio.region.saved / removed 事件；修订号和原文身份检查拒绝过期 / 不连续范围。修改范围内原文或说话人解除该属性，分叉截断到保留镜头；素材引用、完整工程包和离线 HTML 保留范围与资源。兼容 ZIP 携带 audio-regions.json，未声称其他引擎支持范围回放。
- 浏览器真实验证一段 5 句外层音乐、内层 2 句音乐、同句配音 + 两个独立音效同时播放；退出内层恢复外层、范围结束停止、独立删除保留其他属性、背景素材编排，以及导出 HTML 中相同范围行为。音频复用上轮真实生成的 WAV，本轮只验证播放和编辑交互，不新增模型质量结论。Shift 连选、原生文本拖选、760 / 390 px 响应式、强制左右 / 上下及刷新记忆均通过；追加验证游戏 UI 模式、范围 / 音量 / 循环修改保存及搜索定位，页面错误为 0。
- 验证：npm test **95/95**、npm run check、语法检查和 git diff --check 通过。新增回归覆盖嵌套音乐、同文件多音轨、重绘不重播、范围停止、分支截断、空工作区导入导出、改文失效、过期和不连续范围拒绝。
- 验收服务 **http://127.0.0.1:18650**，复制目录 **.tmp/preview-18650-1790948216155**；证据 **.tmp/text-workspace-acceptance/**。交互验收在副本完成，未向正式 .data 写入测试工程。随后用户明确要求重启 4310，已沿用原环境和正式 .data 正常重启，新进程返回 textWorkspace: true；重启前后工程文件及连接设置哈希一致，活动任务为 0。回执 .tmp/restart-4310-text-workspace-receipt.json。该轮源码随后与 UI 模板和全局样式一起纳入 main 的统一功能交付。
- 限制：配音每句仍为一个主要语音通道，可同时叠加音乐与多个音效；拖选按完整句扩展，不提供句内词语的时间轴。背景音乐恢复从文件开头播放，尚无交叉淡化和被打断进度恢复。语言稿用于制作，发布仍显示原文。未做数万行文本性能压测、移动触屏拖选或全部浏览器回归；范围编辑单次最多 500 句，每世界线最多 500 个范围。

## 多语言配音制作与段落声音（2026-10-02）

- 配音稿与情绪说明分别支持中 / 英 / 日输入，停顿后通过当前接入文字模型翻译成日语，左右对照并允许手工修改。模型调用仍在 providers 边界内；不回退演示翻译。旧请求不能覆盖新输入或手工稿，失败阻止配音排队但允许保存原文。素材库独立生成入口也提供同样翻译能力。
- 配音素材默认按输入原文命名，下载名跟随名称并清理禁用字符；内部哈希文件名保持不变。新增多语言文本面板，依世界线、章节 / 镜头、句子原始顺序显示，支持筛选、搜索、批量提取、三种语言编辑、定位原文和打开对应配音窗口；已有配音与新日语稿不同时提示更新。
- 新增逐段背景音乐 / 循环环境音与一次性音效绑定、自定义文件上传、停止点和移除设置。编辑器与独立 HTML 共用声音定位逻辑，前后跳转可恢复该处音乐，一次性音效在进入该句播放。声音与多语言稿记录为工程事件，分支 / 完整包保留；修改原文或说话人解除过期引用，历史保留。
- 真实 Qwen3.8-27B 完成中文对白、英文对白、中英文情绪四种翻译；Irodori prompt `996028cf-f4dc-4cbf-9da6-80344846972e` 输出 3.04 秒 / 48 kHz 单声道日语 WAV，入库名为“欢迎回来，我一直在等你。”。浏览器验证提取、排序、搜索编辑、定位、命名、声音上传触发停止与导出离线回放；页面运行错误 0。首次音效验收遇到关闭弹窗旧控件与异步加载的竞态，已增加加载状态隔离并完成复验。
- 验证：`npm test` 93/93、`npm run check`；新增覆盖翻译失败、乱序返回、手工修改保护、语言稿与声音事件持久化、分支 / 工程包、改文失效、文件命名、逐段音乐继承与音效触发。浏览器模拟模型失败确认没有提交配音任务且仍能保存输入；模拟结果不作为真实翻译质量证据。
- 最终预览 **18649**，复制数据 `.tmp/preview-18649-1790944381547`；真实生成前期预览 18648，证据 `.tmp/dialogue-acceptance/`。随后按用户明确指令重启正式 **4310 / .data**，`dialogueTools: true` 和新增静态资源均已返回；项目 JSON 与连接设置重启前后哈希一致，队列空闲。新增入口已在正式服务启用；本地回执 `.tmp/restart-4310-dialogue-receipt.json`。用法见 [VOICE.md](VOICE.md)。
- 限制：目前语言面板管理中文 / 英文 / 日文及已编排的对白，不从尚未落地的大纲猜测台词；未做长篇母语审校、术语词典或超大文本列表压测。兼容 ZIP 携带段落声音块，但其他引擎解释行为未实测；已验证完整工程包与独立 HTML。

## Irodori 配音接入引擎（2026-10-02）

- 新增独立“对白配音”素材类型与内置 Irodori Anime 工作流，literal 台词、caption 与可选声音参考分开绑定。配音绕过润色和自动翻译；支持独立 ComfyUI 地址，不替换图像/音乐服务配置。节点包、固定上游源码/许可证/哈希、模型下载器及 3 套 ComfyUI 画布/API 示例随仓库提交，权重与本机生成素材排除。
- 舞台“本句配音”支持日语配音稿与中文画面对白独立保存。生成音频先进入 common / 对白配音，再绑定句索引和原文/说话人；同文多句不会合并目标。台词修改自动清除旧绑定，生成期间发生修改则音频留库并提示。素材库支持音频导入、试听、复用/解除绑定及跨项目调配。
- 新增逐句播放通道；换句、换项目、静音与发布预览中断旧声音，自动播放等待语音完成。分叉/完整工程包/自包含 HTML 保留绑定与实体音频，回放导出不调用模型；兼容 ZIP 增加 voiceUri，但未声称外部引擎兼容性实测。
- 真实浏览器经引擎上传参考音频并生成 4.04 秒、48 kHz 单声道日语 WAV，prompt `1cc31b89-aa98-4d2d-8e81-cedf638c6a7e`，确认入库、自动绑定、中文文本保持、HTML 内嵌播放与换句停止。素材重绑/解除、配音连接设置和库中生成表单验证通过，页面运行错误 0。随后经引擎 API 完成 INT8 / 24 步 / 无参考声音实测，输出 5.36 秒、48 kHz 单声道日语 WAV 并成功绑定；prompt `5c4d0532-f687-4884-8f88-e430d7a5f4b5`。
- 最终预览 **18647** / `.tmp/preview-18647-1790928333856`，使用复制数据；原 4310 和 8190 未重启，正式 `.data` 没有写入验收工程。4310 下次加载新版后可用新功能，当前以复制预览验收。参考文件属于 ComfyUI input，迁移服务后需重新上传，成品配音仍随工程迁移。
- 验证：引擎 89/89、`npm run check`、节点 9/9；覆盖缓存/重试、不同台词目标、旧文本保护、持久事件、工程包/分叉、跨项目音频复制与播放中断。完整用法与证据见 [VOICE.md](VOICE.md)。引擎首版按句单候选；高级批量/LoRA 等保留在完整节点工作流中。
- 远端交付：此前因 GitHub 令牌过期导致的认证阻塞已解除；用户重新登录后，GitHub 账号与远端 main 读取检查通过。功能提交 `81e02ba` 包含引擎集成、ComfyUI 自定义节点和全部示例工作流；模型权重、音频、凭证和本地工作区不进入仓库。

## Irodori Anime 日语 ComfyUI 节点（2026-10-02）

- 新增 `comfyui_nodes/ComfyUI-IrodoriTTS`：8 个节点、固定官方 `infer.py` 全部 54 项参数、3 套画布/API 工作流、直连魔搭且校验 SHA-256 的下载器、日语批量台词与 WAV/生成回执保存。
- 完整 Anime、INT8 与 Japanese DACVAE 已下载至 `/mnt/Comfyui/models/irodori_tts/`。原样保留固定版本上游 runtime；局部退出 ComfyUI 推理上下文后加载 TorchAO，解决量化张量跨设备迁移错误。独立 Torch 2.10 / TorchAO 0.16 / TorchCodec 0.10 测试环境可读取参考音频。
- 专用 ComfyUI `127.0.0.1:8189` / GPU 5 实际生成 9 段日语、合计 44.80 秒、48 kHz 单声道，覆盖无参考设计、同参考四句台词、INT8 双候选、latent 参考、多段 AUDIO 参考及三种 CFG 模式，全部启用官方水印。原 8190 服务/环境未修改；生成结果没有导入正式游戏素材库。
- 音频在 `/mnt/Comfyui/output/irodori_galgame/`；本地试听页及 ZIP 在 `.tmp/irodori-artifacts/`。详细参数、prompt ID、测试环境、来源与限制见 [IRODORI-TTS.md](IRODORI-TTS.md)。
- 验证：节点测试 9/9、项目测试 86/86、`npm run check`；浏览器工作流导入和原生音频预览验证。尚未实测 LoRA/speaker embedding、其余量化格式、compile、其他硬件或长篇角色一致性。未作母语人工听感和 ASR 评审；一条 PCM16 台词有 1 个满幅样本，未自动改响度。

## 正式服务更新与仓库交付（2026-09-29）

- 按用户本轮明确指令重启正式 **4310 / .data** 服务。重启前队列无 queued/running 任务，旧进程正常退出；新进程沿用原环境、数据目录、模型连接及 Tailscale 允许主机配置。
- 正式 `/api/bootstrap` 已返回 `projectManagement: true` 与 `audioDuration: true`；完整工程导入导出、项目管理和跨项目素材调配现已在正式服务生效。重启前后全部工程 JSON 哈希与 `settings.json` 哈希一致，未导入隔离预览中的验收作品；回执仅保存在 `.tmp/restart-4310-receipt.json`。
- 本次提交汇总完整工程包/项目管理/素材复用及此前 Stable Audio 3 工作流、下载/试验脚本和相应验证文档。仅提交源码、测试、文档和工作流模板；本地工程、音频、模型、连接配置和验收副本继续由 `.gitignore` 排除。

## 项目管理、完整工程包与跨项目素材（2026-09-29）

- 顶部「项目管理」和 Ctrl / ⌘ K：搜索并按 Enter 打开作品、新建、改名、置顶、完整复制、归档与恢复。切换停止旧项目自动播放和音频，恢复各作品的世界线、镜头、工作区位置及独立草稿；归档项目在管理列表可恢复，当前归档作品仍可明确识别。
- 新增 `.galgame` 完整工程包（版本化 gzip JSON），包含全部分支事件、世界书、角色差分、UI、目录、历史/未使用素材与引用字体。补收旧版未入库的成功生成资源；资源按 SHA-256 校验。导入预检展示统计，校验版本/结构/依赖/授权/大小/路径后创建新 ID 工程，保存来源事件，不覆盖同 ID 原作品。不携带模型、工作流配置、服务设置、密钥或队列，也不调用模型。
- 旧事件 JSON 允许恢复，但依赖文件须已在当前工作区；缺失明确拒绝。工程包与兼容 ZIP、游戏 HTML 在导出面板中区分。兼容 ZIP 补齐原始立绘与差分，修复中文文件名 UTF-8 标记，规整章节文件名并校验资源哈希。既有 UI 测试 PNG 的占位哈希同步改为实际内容哈希。
- 「素材 → 跨项目素材」按来源作品、类别、名称筛选，可预览图片/试听音频，多选复制到目标 common / 章节。重名编号，重复跳过并保持既有位置；源工程和镜头不变，目标保存可追溯事件。物理素材共享内容寻址文件，项目内名称/目录独立。素材索引补齐当前与历史 UI 布局引用。
- 后端项目变更集中于 `server/engine.mjs`，包处理在 `server/project-package.mjs`；新界面按 `capabilities.projectManagement` 懒加载，旧进程继续使用原入口，不误调不存在的新 API。
- 验证：`npm test` **86/86**、`npm run check`、语法检查、`git diff --check` 通过。新增 7 项测试覆盖空工作区往返、分支/历史/未使用资源、字体授权、旧备份缺依赖、篡改/路径/版本/异常历史 UI 拒绝、修订冲突、复制独立性、批量调配/重名/去重、HTTP 令牌与持久化，以及兼容 ZIP 中文路径与立绘实体。
- 最终浏览器预览 **http://127.0.0.1:18645**，复制目录 `.tmp/preview-18645-1790689046759`。完成搜索/快捷键切换、复制、位置与输入草稿恢复、工程包下载与回导、归档/恢复/置顶、新建项目及章节调配。将 4 个音效复制至「素材接收验收 / 第一章 · 夜雨 / 声音效果」，立即在画廊可见；独立获取并 Web Audio 解码其中一段，HTTP 200、2.972 秒、双声道。浏览器运行错误 0。
- 本地证据：`.tmp/project-management-evidence/browser.json`、`browser.mjs`、`roundtrip.galgame`、`manager.png`、`transfer.png`、`import.png`、`completed.png`、`copied-library.png`。前期 18642–18644 是本轮迭代副本；最终交付以 18645 为准。
- 边界与未覆盖：本轮未将验收工程写入原 `.data`，未停止/重启原 4310；正式旧进程需要下次加载新版服务端代码后获得这些新 API。预览为复制数据、离线设置，未开启真实生成。包处理采用有上限的内存打包（资源 160 MiB、包体及解压 JSON 256 MiB），未做大型工程流式迁移/压力测试；字体须允许嵌入并附授权。未应用浏览器草稿及 Agent 临时工作文件不属于工程包。磁盘写入失败可能留下未引用的资源，但不会发布半个项目。归档不删除实体或取消后台任务；未验收其他商业引擎运行兼容 ZIP。

## 生成音效导入当前作品（2026-09-29）

- 用户反馈正式素材文件夹没有生成结果。原因是此前音效留在隔离验收副本，正式工作区只启用了模型，没有导入测试素材。
- 已通过 4310 的 `library-upload` API，将官方 Medium 实测的三段音效导入《潮汐来信》`common / 声音效果`：木门敲击 · Medium、雨夜环境 · Medium、走廊脚步 · Medium。工程修订 10 → 13；素材库事件已落盘，原剧情 sessions 内容保持一致。
- 回读正式 `/api/assets` 确认三段音频属于当前作品的 common 目录；音频下载成功、SHA256 与生成原件一致。导入来源为 upload，原始 ComfyUI prompt ID、种子、工作流哈希保存在 `.tmp/sfx-research/medium-library-import.json`，可追溯到原验收报告。此次未改代码或重复推理。

## Medium 官方工作流正式启用（2026-09-29，后续接入）

- 按用户确认选择 Medium：将采样子图与固定版本 Comfy-Org `audio_stable_audio_3_medium.json` 对齐（空文本负向 CLIPTextEncode、8 步 LCM / simple / CFG 1、VAEDecodeAudio），移除上一版 Medium 额外的时长条件节点，由官方 SA3 latent 路径推导时长；SaveAudioAdvanced 选择无损 FLAC。可直接导入的 API 图见 `resources/workflows/stable-audio3-medium.api.json`。Qwen 提示词润色仍沿用工作台现有可选流程。
- 正式编辑器 **4310 / .data** 已注册 `builtin-stable-audio3-medium`（模板 v2），通过现有设置 API 将其设为默认音效，ComfyUI 地址由 8190 改为已实测的 8189；其他素材的工作流选择保留。设置已写盘并通过 bootstrap 回读确认。原工程文件哈希前后一致，没有添加测试镜头或重启用户服务。非敏感激活回执记录在 `.tmp/sfx-research/medium-activation.json`。
- 新工作区默认音效改为 Medium。新服务通过 `capabilities.audioDuration` 声明单任务时长支持；旧进程加载新前端时只显示工作流默认时长说明，防止用户输入被旧后端忽略。4310 可通过工坊参数面板调整默认时长；新预览支持单次时长覆盖。
- 新验收服务 **18641**，复制数据 `.tmp/preview-18641-1790686878409`。Medium 真实项目 `f5dad88c-b6d2-449b-8fc5-5b5d4ad7b3dd`；敲门 / 雨声 / 脚步耗时 3.043 / 2.062 / 2.026 秒，输出 44.1kHz 双声道 FLAC，实际时长 2.972 / 7.988 / 5.016 秒。独立解码确认有限值、非静音、无满幅削波，并导出自包含 HTML；证据 `.tmp/sfx-evidence/medium-1790686915966/`。
- 验证：`npm test` 79/79、`npm run check`、修改模块语法与 `git diff --check` 通过。18641 浏览器确认默认 Medium、单次时长输入可用、运行错误 0，截图 `.tmp/sfx-research/medium-official-form.png`。真实生成仅在复制工程中进行；未新增人工听感或 Woosh 盲测结论。

## 音效模型接入与真实生成（2026-09-29）

- 查阅 Sony Woosh、TangoFlux、Stable Audio 3 官方仓库、模型卡及论文。Stable Audio 3 Medium 在供应方 BBC 5 秒音效对照中的 FAD、CLAP、人工均值高于 Woosh Flow；Small SFX 客观指标更好，人工评分并非全面领先。该结果不等同于本地盲测。许可与证据见 [SFX-WORKFLOWS.md](SFX-WORKFLOWS.md)。
- 新增 Small SFX / Medium 原生 ComfyUI 音效预设、默认时长和单次时长输入（1–120 秒）。时长条件与 latent 长度同步、任务内快照和缓存隔离；复用现有队列、素材库、事件绑定及离线回放。无新增运行依赖或自定义 Python 节点。
- 下载脚本支持固定修订、SHA256 校验、断点续传与魔搭直连。按用户要求禁用代理；魔搭模型文件哈希与官方一致。先前 Hugging Face 单连接中断、并发传输约 2–3.5 MiB/s；魔搭直连约 22–23 MiB/s。仅调整本轮下载工具，没有更改推理精度、服务配置或 GPU 进程。
- 实测 ComfyUI 0.37.0，8189（H100 80GB，测试前队列空）完成 Small SFX 三个样本；项目原有 8190 配置与服务未修改。节点和模型可动态发现，无需重启。
- 独立预览 `http://127.0.0.1:18640`，复制数据目录 `.tmp/preview-18640-1790684991299`；原 `.data` 工程未写入测试数据。Small SFX 实测工程 `bb54eea3-301a-4696-86ef-e7d7e66a7366`，证据 `.tmp/sfx-evidence/small-sfx-1790685327104/`。
- Small SFX 敲门 / 雨声 / 脚步的项目端到端耗时为 6.055 / 2.040 / 2.027 秒（包含加载、轮询、下载与持久化，不是纯 GPU 推理速度）。44.1kHz 双声道 FLAC，实际时长 2.972 / 7.988 / 5.016 秒；独立 SoundFile 检查有限值、非静音、无满幅削波。已导出包含三段音频的自包含 HTML。
- Medium 及其共用编码器全部从魔搭直连完成并通过官方 SHA256 校验；本轮安装三个文件总计 12,679,765,603 字节。Medium 敲门 / 雨声 / 脚步端到端耗时为 4.036 / 3.035 / 2.029 秒，44.1kHz 双声道、时长同上，有限值/非静音/无满幅削波检查通过。独立工程 `8c4c18a5-b3b8-49e6-b4ff-47f4bedb9e8e`，证据 `.tmp/sfx-evidence/medium-1790685686180/`（含 1,889,949 字节自包含回放）。两模型共六个主样本，加浏览器生成门铃共七次真实任务。
- 浏览器实际从生成弹窗提交额外 3.5 秒门铃音效，素材库播放成功（实际 3.529 秒），三段主样本 Web Audio 解码通过，页面运行错误 0。离线 HTML 的三段音频均可解码，HTTP 网络请求 0、运行错误 0。证据 `.tmp/sfx-research/browser-acceptance.json`、`library-after.png`、`replay-acceptance.json`。
- 验证：`npm test` 78/78、`npm run check`、修改模块语法与 `git diff --check` 通过。新增测试覆盖时长边界、默认时长同步、共享预设隔离、失败后复用远端任务、音频持久化、不同长度缓存隔离及导出不调用模型。
- 尚未覆盖：未在本机生成 Woosh 作同提示词盲测，未进行人工听感/语义准确率评审，也未验证中文 Qwen 润色音效的真实效果、无缝循环或所有设备的 FLAC 播放兼容性。现有正式编辑器进程未重启，新服务端代码以本轮独立预览为验收依据。

## 仓库整理、README 补齐与首次上传（2026-09-28）

- README 重写为可交接文档：能力总览、快速开始、`workspace.local.json` 与环境变量表、按文件的模块边界、`.data` 数据布局、HTTP 接口与项目子动作、六种模型接入、六套内置工作流、提示词润色分流、验证与隔离验收命令、安全与隐私边界、已知限制、文档索引、第三方许可（OFL 字体 / Comfy-Org 模板 / 官方提示词模板 / `ssh2`）与英文摘要。README 中每一项结构性描述都对照代码核对过：数据目录来自 `store.mjs` 与 `join(store.root, …)` 的实际用法，接口来自 `index.mjs` 路由，工作流数量与 `supportedKinds` 来自 `BUILTIN_WORKFLOWS`。
- 上传前扫描：全部待提交内容做过密钥与 PII 扫描（token、私钥、密码字段、公网地址、本机绝对路径、Windows 用户名）。清理掉两处真实泄漏——`docs/STATUS.md` 里 GPU 主机的公网地址端口与 `cd E:\...` 绝对路径改为描述性文字；`scripts/comfy-tunnel.cjs` 原来在按别名找不到主机会回退到硬编码的公网 IP 与端口，现改为只按别名匹配，并在报错中列出本地可用别名，主机、端口与凭据只留在本地 DSH 配置文件。
- 仓库收口：`.gitignore` 覆盖 `.data/`、`.data-*/`、`.tmp/`、`node_modules/`、`workspace.local.json`、`.env*`、`*.log`、`test-results/` 与编辑器 / 系统噪声目录；`.gitattributes` 给源码固定 LF、脚本 CRLF，`*.txt` 固定 LF 保证提示词模板跨平台字节一致，字体与图片音频标记 binary。
- 首次提交 96 个文件推送到 `main`（私有仓库）：`server` 24、`web` 22、`test` 20、`docs` 7、`scripts` 6、`prompt` 5、`resources` 5、`skills` 1、根配置 6。不含 `.data*`、`.tmp`、`node_modules`、`workspace.local.json` 与任何日志；远端树复核过一遍禁用路径为空。
- 决策与遗留：两款内置思源字体（42 MB，OFL 1.1）连同许可证一起入库，保证 clone 后字体库开箱可用；仓库暂未附加开源许可证（私有），对外发布前需先加 `LICENSE`。git 身份用 GitHub 的 noreply 邮箱写在该仓库的 local config，未改动用户的全局配置。
- 验证：npm test 76/76、npm run check 通过；`node --check scripts/comfy-tunnel.cjs` 通过（隧道脚本改动只影响别名解析与报错文案，未做实机隧道重测，主机配置仍需在装有 DSH SSH 配置的机器上按 `npm run comfy:tunnel` 验证）。

## Qwen Image 2.1 官方提示词润色接入（2026-09-28）

- `prompt/` 成为 Qwen Image 2.1 润色的系统提示词来源：`system_prompt_t2i.txt`、`system_prompt_edit.txt` 两份官方模板按原文单独作为系统提示词发送，一字未改，连结尾那句 "The user's edit instruction to rewrite is:" 都由后面的数据 JSON 直接回答。项目差异另写进新增的 `galgame-runtime.md`（补 `negative` 字段、声明模型看不到参考图、逐字保留画面文字、背景默认无人物、立绘单角色）与 `galgame-runtime-no-negative.md`（CFG 1 时把负向要求转写成正向描述），作为运行时要求放在用户消息开头，其后紧跟待改写的数据。
- `server/prompt-templates.mjs` 按文件 mtime 热加载，改模板下一个任务生效、无需重启；`GAL_STUDIO_PROMPT_DIR` 可指向别处。文件缺失或异常简短时任务直接报错，不静默退回旧提示词。
- 分流：图工作流的图里出现 `TextEncodeQwenImage21` 且本次无参考图 → 官方文生图模板；带参考图 → 官方编辑模板；Krea 2、MiniMax Music 3 与自定义工作流继续用原通用润色。音乐、艺术字与整套 UI 的行为不变。
- 输入侧补齐模型看不到的信息：参考图数量、按文件名推断的画幅（明确标注仅供参考）、项目画风、原提示引号内的画面文字清单、角色既定外观、透明差分的原生透明背景要求。
- 输出侧解析 `rewritten_prompt` / `wh_ratio` / `ratio_follow` / `negative`。官方模板此前被丢弃的画幅判定现在会落到输出画布：按约 1 MP 吸附到工作流自身的宽高控制（Qwen 预设为 256–2048、32 的倍数），超过 5:1 的异常比例、无效比例与 `ratio_follow` 沿用工作流保存的宽高；用户在本次任务手填宽高时优先。任务记录模板、判定画幅与最终输出像素，`workflowHash` 随画布更新。
- 润色器版本升到 `media-qwen-3`，旧任务的已润色缓存不会绕过新模板。
- 验证：npm test 76/76、npm run check、全部改动模块语法检查通过。新增官方模板契约、模板热加载与缺失即失败、官方 t2i／edit 分流、`rewritten_prompt`／`negative` 映射、单图不强制 `<imageN>` 而双图丢标记失败、非法 JSON 与改写歌词失败、画幅吸附与用户尺寸优先、Krea 不误用官方模板，以及队列端到端把 `wh_ratio` 提交成画布像素的测试。
- 真实模型联调（本机 pi / sglang-qwen38 / Qwen3.8-27B，两次调用）：文生图任务返回 1698 字符英文观察式描述、`wh_ratio` 2:3、`negative` "extra text, people"，官方模板要求的开场媒介句、方位短语、"The lighting is …" 与整体收尾句都在，站牌文字 `"末班车 22:40"` 按中文原样保留，并按项目硬约束写明画面无人物；编辑任务按官方语言决策返回中文指令、`ratio_follow` `<image1>`、`"夏日特惠"` 逐字保留，并在 CFG 1 下把负向要求改写成正向的“仅一个角色、其余为透明像素”。这证明返回信封与语言决策被真实模型遵守。
- 缺口：本轮没有真实 ComfyUI 与 GPU 生成，长描述在 Qwen 编码器中的实际截断、以及画幅被官方判定改变后的编辑一致性均未实测；CFG 1 下 `negative` 仅作记录，真正的排除依赖“无独立负向通道”增补改写进正向描述。官方模板自身仍要求文生图输出英文描述，中文项目画风只作为固定输入传入。

## 拖动裁切与参考图编辑的输出尺寸（2026-09-27）

- 裁切改成图片内拖出选框，支持框内移动、八个边角缩放、重新框选、全选、方向键 / Shift 微调和实时预览；坐标按原图像素映射。保存为独立命名素材，保留原图和现有 UI 关联。已验证 RGBA PNG 使用服务端无损像素裁切；其他浏览器可解码图片经 Canvas 输出 PNG。
- 原因：Qwen 的 KSampler 直接使用 TextEncodeQwenImage21 第 3 个输出，其潜空间尺寸来自首张参考图；resolution 是参考图面积预算，不是目标宽高。另外封面队列硬编码 Krea 1536×864，覆盖了保存的工作流尺寸。
- Qwen 预设现在保留编码器正确的 64 通道零潜空间，增加核心 LatentUpscale，再送采样器。官方核心该节点按 width/8 解读而 Qwen 2.1 按 16 解码，因此节点宽高使用目标的一半，面板仍显示真实输出像素。此路径不依赖新版本 EmptyLatentImage 的空间下采样 metadata 转换。源码契约核验：Comfy-Org/ComfyUI commit 4ef23c34d950eecc37040a21ee1741a49d2e44b1，nodes.py LatentUpscale、comfy/sample.py、comfy/latent_formats.py QwenImage21。
- 封面和标题弹窗可直接设置本次输出宽高，也可取消自定义、沿用工作流参数；封面表单默认 1536×864，艺术字 1536×512。Qwen 宽高支持 256–2048、32 的倍数。参考图输入与参考图预算保留原逻辑，不拉伸原参考图或生成完成后缩放结果。
- 旧内置模板仅迁移已知采样连接，保留模型、步数、参考编码设置和已有任务快照；用户自行改接的图不覆盖。Krea 队列不再强制重写已保存尺寸；本次覆盖仅写入任务快照，缓存区分尺寸。
- 验证：npm test 67/67、npm run check、所有前后端模块语法检查通过。新增缩放坐标 / 反向框选 / 八方向缩放 / 边界 / 原始像素与 Alpha / 裁切 HTTP 持久化，以及尺寸转换、参数往返、模板幂等迁移、Krea 覆盖隔离；10 张参考的封面及艺术字 API 测试检查目标画布连接。
- 没有新增浏览器自动化或真实 GPU 推理。排查期间真实 ComfyUI 本地入口 8189 连接拒绝；源码与模拟接口验证不能代表真实输出尺寸及编辑质量已实测。改变画幅后仍需人工检查人物位置和编辑一致性。
- 按用户偏好从 14318 已保存工程与连接配置复制新服务，不停止或重启原服务；未保存浏览器草稿仍属于原端口。

## 参考图节点容量读取恢复（2026-09-27）

- 用户在 14318 报告「无法读取节点容量」。排查时四个 Qwen 工作流接口均已恢复为 HTTP 200；真实 TextEncodeQwenImage21 节点声明 16 张输入。没有保留截图当次请求错误，不能断定其具体异常或持续时间。
- 确认原实现每次拉取完整 object_info：当前 3614 个节点、5,594,786 字节；失败后前端停留在错误状态，只能手动重试，详细错误还位于参考图区域底部。
- 改为按需读取 LoadImage / TextEncodeQwenImage21 单节点定义（当前合计约 11 KB），合并并发相同请求，不缓存过时容量；仅对明确不支持单节点路由的旧代理回退完整目录。
- 前端短暂失败自动重试一次，切换工作流后忽略旧请求；最终错误直接显示在区域顶部，保留已选图片和手动重试入口，不猜测容量或静默改成单图。
- 用现有真实 ComfyUI 连接验证封面编辑与艺术字节点读取，分别约 215 ms / 163 ms，均返回 16；未发起生成。npm test 59/59、npm run check、前端语法检查通过。
- 按用户偏好从 14318 的已保存数据复制新服务供测试；旧服务和未保存浏览器草稿保留。本轮只读取一次当前浏览器状态，没有反复浏览器操作。

## UI 分离、发布预览、素材树与音乐命名（2026-09-27）

- 演出与 UI 编辑分开；开始/游戏内独立画布，拖放后手动关联功能，默认空布局。Krea 2 封面与 Qwen Image 2.1 原生透明艺术字为独立素材。
- 封面/标题参考图支持素材库多选、本地导入、逐张原图上传；容量按 ComfyUI 实际 object_info 读取并通过独立 LoadImage 连接，覆盖 10 / 16 输入和自定义固定映射。没有把参考文字当文件名或使用拼图替代多图节点。
- 「回放」入口改成编辑器内发布预览，独立 iframe 从标题进入游戏，含当前 UI 草稿；使用同一离线导出播放器，测试存档与编辑状态隔离。新增专用可嵌入预览路由与前端模块路由；不会改工程或调用模型。
- 选择跳转仅覆盖已记录且与选择动作匹配的世界线；未编排选项明确禁用。继续游戏读取最近存档；修复自动/快进切换；增加持久化音量/间隔；单击对白只前进一步。
- common / 章节 / 类型素材树可折叠，不按镜头划分。生成导入入口集中为独立对话框，支持命名、改名和移动目录；同目录重名自动编号。新任务仅入库，手动应用到镜头。旧替换上传与历史生成重新纳入素材库，物理哈希引用不改动。
- 音乐默认勾选 Qwen 润色（单任务可关闭），保留歌词原文并在失败时阻断；任务重试保留原选择。名称独立于提示词，避免同名音频自动替换当前镜头造成丢失印象。
- 验证：npm test 55/55；npm run check；全部前后端 JavaScript 语法检查。新增预览 API、实际播放器 DOM 事件、分支跳转、存读档、目录持久化、同名音乐、历史素材和润色阻断测试。未新增真实模型推理或音乐质量结论。
- 遵循用户要求，不反复做浏览器自动化。最新原工程为修订 48；用独立副本启动新服务供人工体验，不重启旧进程。接入真实工程数据的预览组装已验证 8 镜头、10 张/段嵌入资源，约 9.5 MB，工程修订不变。视觉布局与外部模型效果仍由用户手测。
- 操作说明见 docs/UI-EDITING.md。下文各旧阶段测试数量、服务端口与重启限制为历史记录，不代表本轮状态。

## 文字排版与字体库（2026-09-26）

- 新增字体、正文／角色名字号、字重、行距、字间距、颜色、斜体、对齐和描边控制，沿用自动草稿、撤销及镜头事件保存；回放与导出共享比例排版函数。
- 内置离线 Noto Sans SC／Noto Serif SC（OFL 原文与固定源提交随库附带）；支持导入、试写、搜索、改名、分类、授权备注及停用／恢复。
- 已验证库资料和字体文件磁盘持久化、字体哈希、已有镜头停用兼容、导出按需嵌入与许可阻断。npm test 37/37、npm run check 通过。
- 浏览器实测隔离副本的样式调整、草稿刷新恢复、镜头保存、库管理及真实 TTF 导入；独立导出宋体以 data URL 正确渲染，无控制台错误。正式 14310 已由用户重启并确认新能力和界面。
- 使用、存储、备份与维护说明见 FONT-LIBRARY.md。测试未修改正式作品的文字风格；系统默认字体仍依赖设备，静态字体的合成粗斜体需预览确认。

日期：2026-09-25。

## 舞台图层快捷切换与对白框透明度（2026-09-26）

- 角色选中框内增加左右差分按钮，按当前角色可用原图/差分循环切换，复用撤销与草稿保存；保留位置、大小、旋转、镜像、透明度和层次，并同步右侧下拉框。少于两张时不显示角色切换按钮。
- 右侧增加背景图层选择入口，画面空白区域也可选中背景。背景选中框与右侧提供上一张/下一张，范围跟随当前作品/整个工作区；不足两张时禁用并说明，不改变前景角色。
- 右侧舞台编排增加对白框透明度滑杆和数值输入，0% 不透明、100% 全透明，只改变底板、边框、阴影和模糊，文字保持可见；调整会自动显示对白框。dialogueOpacity 进入编排校验、事件持久化、分支快照、继承、固定回放和 HTML 导出，旧工程默认不透明度 0.94。编辑器与离线导出共用 dialogueStyle。
- 自动测试 32/32 与 npm run check 通过；新增透明度边界/旧工程默认/后续镜头继承测试，扩展 HTTP 保存、磁盘事件、分支隔离与离线导出测试。
- 14310 实际浏览器验证：王磊担忧→微笑、原图循环及返回；背景图层点击、整个工作区三张背景切换与撤销；角色 DOM 变换/素材与操作前一致。对白框 50% 和 100% 实际底板 alpha 分别为 0.5 和 0，文字仍可见，刷新后 50% 草稿恢复。没有提交这些测试编排到原工程。
- 本轮角色/背景功能是静态前端更新。对白框字段需要新后台：bootstrap 声明 dialogueOpacity capability；旧后台保存会明确阻断并保留草稿，避免静默丢字段。
- 用户确认重启后，14310 已返回新 capability。按用户“继续验证”的授权，将当前 50% 透明度编排保存到《星屑与蝉鸣》首幕（修订 18），刷新恢复成功，两个角色的素材/变换与背景均未改变。固定回放和独立导出的 HTML 浏览器实测都显示底板 alpha=0.5，文字可见；导出内嵌 4 个素材，3 张图片加载成功。验收文件 .tmp/dialogue-verified-replay.html；用于渲染验证的临时 14313 页面已关闭。

## 刷新恢复与保存说明（2026-09-26）

- 已复现实际 14310 服务的前后端版本不一致：/assets.mjs、/staging.mjs、/assets.css 和 /api/assets 返回 404，ES module 导入失败令界面整体初始化中断。实际磁盘 .data-e2e 保留 3 个工程和 17 个素材文件；不是刷新删除已提交内容。
- 增加 workspace.local.json 启动配置（忽略入 Git），本机固定 .data-e2e / 14310，避免下次 npm start 误开空白 .data。环境变量仍优先；bootstrap 返回当前目录与工作区标识，数据页展示实际保存位置。
- 自动恢复当前作品、世界线、镜头 ID、对白位置、制作/回放模式和工作区标签。项目读取和任务轮询防止跨作品迟到响应覆盖当前选择。窄于 800px 的窗口继续显示作品切换器。
- 剧本编辑、舞台编排与自由行动输入自动保留浏览器草稿。待应用与已保存工程分开显示；显式保存后删除草稿，失败时保留，存储配额/访问异常明确提示。服务端生成结果依旧走原有原子写入和事件事务；未改变生成或回放逻辑。
- 页面模块导入失败时显示重启服务提示，不再只留下一个空界面。
- 新增 6 项回归测试；npm test 31/31、npm run check、前端与服务语法检查通过。集成测试覆盖服务完整重启后剧本/上传素材/目录恢复和所有关键模块的 200 JavaScript 响应。
- 实际浏览器验收使用独立 .tmp/recovery-preview-data / 14312：恢复剧本草稿及第 2 句、恢复林知夏微笑透明立绘和 X=31/旋转=12、显式保存后刷新维持编排、切换潮汐来信/调查线后刷新维持选择、窄窗作品选择可见。3 个工程均可读取，素材目录 17/17 文件 HTTP 200。原 .data-e2e 的 20 个工程/素材文件 SHA-256 全部未改变（.tmp/recovery-before-hashes.json）。
- 部署尚有阻塞：本轮停止并重启旧 14310 进程的命令再次被自动审批以 blocked by policy 拒绝，整条命令未执行。没有绕过停止操作；仅启动隔离验收服务。需用户在原服务终端 Ctrl+C 后于项目目录执行 npm start，再刷新原 14310 页面。验收副本不是正式工作区，不应在其中继续创作。
- 保留边界：浏览器草稿不是磁盘工程备份；清理站点数据、换浏览器或换端口不会自动迁移未应用草稿。角色卡等未提交模态表单及刷新发生在模型请求中途的未完成结果未新增恢复保证。自动最小化跳过：无独立干净 Git 基线，人工审核本轮改动，不触碰已有实现。

## 世界书 Skill 增量

- 新增实际加载的 skills/gal-worldbook/SKILL.md；支持当前 pi / API 文字提供方，一句提示生成可审阅背景、关系、地点、三至五幕规划、多结局和世界书条目。
- 世界书工坊沿用米白与鼠尾草绿样式，提供三个预览标签页、条目编辑、完整 JSON 编辑/导出、激活测试、应用当前作品或新建作品；草稿失败不覆盖工程。
- 后续生成按最近消息检索中文关键词，支持常驻、四种辅助逻辑、概率、字符预算、插入位置与有限递归；生成记录保存命中条目 ID 和预算用量。
- npm test：13/13 通过；npm run check 通过；Skill quick_validate 通过。HTTP 集成测试覆盖草稿不落库、修订冲突、角色应用、初始变量、实际提供方请求上下文、历史保持、备份及回放导出。
- 浏览器与真实 pi / Qwen3.8-27B 联调：一句“大学天文社的毕业旅行……”生成《星屑与蝉鸣：毕业前的最后夏天》，含 4 角色、4 地点、3 阶段、4 结局、10 条目。预览成功、3 条关键词激活成功、新建应用成功，首幕《锈迹与蝉鸣》由真实模型生成，命中 entry_core_rule / entry_wang_lei / entry_obs_dome，共 417/6000 字符，repaired=false。示例保存在当前 .data-e2e；原《潮汐来信》仍为修订 4。
- 实测也发现结构正确的草稿仍有语义问题，包括单一信任变量混用于不同角色、真实天文日期不准确，以及首幕称呼自身、把今晚写成明晚。已加强 Skill 约束，并在示例首幕中人工修正称呼与时间。尚未证明这些模型语义错误可以被自动完全消除，生成内容仍是作者需评审的底稿。
- 本功能实现酒馆世界书检索的明确子集，不声称完整酒馆格式兼容；结局条件为编剧规划，不是确定性规则执行器。详见 WORLDBOOK.md。

## 本轮界面方向

参考了 [Sips and Sonnets 的 Ren'Py 界面改造](https://ellipsea.online/) 的粉彩、水彩和高可读性快速菜单，[NovelGame Collection 的视觉小说案例](https://novelgame.jp/games/show/7779) 的轻量阅读界面，以及 [Gpark 编辑器界面说明](https://learning.gpark.fun/Tutorial/editor-main-ui.html) 的资源库、对象管理和创作工作区分层。当前实现将这些方向收敛为米白底、鼠尾草绿主色、暖橙强调色、卡片式资源和清晰的编辑/预览分栏。

## 已验证

- Node.js 静态语法检查：server/*.mjs、web/app.mjs、scripts/comfy-tunnel.cjs 通过。
- npm test：4/4 通过，覆盖场景校验、模型 JSON 围栏、Comfy API 工作流输入映射和事件投影。
- npm run check：离线合同检查通过。
- HTTP 端到端：创建项目、设置离线演示、推进回合、从镜头前分叉、导出自包含 HTML 成功。
- pi 实测：provider sglang-qwen38，model Qwen3.8-27B 返回“潮汐来信，真实模型连接成功。”，usage 为 73 tokens；这是一次真实本地配置联调，不是 fixture。
- SSH 实测：复用 DSH `%USERPROFILE%\.dsh\dsh-ssh.json` 中已保存的 `h100-2000` 主机配置（地址与端口属本机私有配置，不入库），隧道映射远端 127.0.0.1:8189；本地 http://127.0.0.1:8189/system_stats 返回 ComfyUI 0.37.0、Python 3.12.3、NVIDIA H100 80GB。
- 引擎 HTTP 真实联调：切换到 pi/Qwen 后生成一回合，结构化输出 4 句对白、2 个选择和四类素材提示词，repaired=false。
- 工作台 UI 联调：新增日式小清新主题、剧本工作区、项目级素材总览、变量/快速存档/世界线面板；通过本地浏览器检查导航、素材、数据、剧本和 ComfyUI 健康检查，页面返回 200，远端 H100 ComfyUI 显示已连接。

## 官方素材工作流实测（2026-09-25）

- 内置三套固定来源的官方模板，提供后端模型文件选择、参数设置、参考图上传和原文/润色结果查看；保留用户自定义参数。
- 手动与自动素材任务统一先通过 pi / sglang-qwen38 / Qwen3.8-27B 润色；失败不提交原文，重试复用已润色结果。
- H100 后端三套工作流均完成真实生成：Krea 2 输出 1024×1024 PNG；Qwen Image 2.1 用该图编辑为夕照，输出 1024×1024 PNG；MiniMax Music 3 输出 MP3，浏览器解码时长 11.993107 秒（测试上限 12 秒，已恢复默认 60 秒）。未做音乐听感评审。
- 示例工程《夏日工坊 · 官方模型联调》保存在 .data-e2e；两幕分别使用午后原图与夕照编辑图。详情与模板来源见 BUILTIN-WORKFLOWS.md。
- npm test：16/16 通过；覆盖模板连接、输入边界、Qwen 润色失败阻断、重试复用及素材缓存。
- npm run check 与前端语法检查通过。真实示例导出的 HTML 为 5,015,991 字节，内嵌两张 PNG 和一个 MP3，无模型网络调用或后端地址；浏览器已验证模型检查面板及提示词原文/结果对照。

## 角色立绘与可选润色（2026-09-26）

- 已新增角色介绍立绘插槽、列表缩略图及生成/更换入口；角色任务可在没有镜头时运行，生成结果通过工程事务绑定角色并记录替换事件。修改文字设定保留服务端立绘引用。
- 工坊与连接设置提供可保存的自动润色开关；关闭时新任务跳过 Qwen，使用原文；创建后的任务与重试固定使用原设置，缓存隔离。
- 《星屑与蝉鸣：毕业前的最后夏天》的林知夏、陈悦、王磊、苏菲已由 H100 上的 Krea 2 实际生成 1024×1024 PNG 并绑定。此次任务均为关闭润色模式，图像是浅色实底，未做透明抠图。
- 苏菲首版裁到半身，随后使用 Qwen Image 2.1 参考图编辑补成全身、修正异色瞳；已目视检查新图并自动替换角色插槽，旧图记录仍保留。
- npm test 17/17 与 npm run check 通过；覆盖关闭后不调用增强器、排队中切换不改变任务、设置持久化与错误类型拒绝、无镜头角色绑定、文字修改保留图片。浏览器验证了角色图展示、开关开/关及状态反馈。

## Qwen 原生透明差分

- 按用户纠正改为 Qwen Image 2.1 原生 RGBA 编辑，当前透明差分预设不包含任何抠图节点。先前 RMBG 试验失败，保留失败记录作诊断，不作为已完成差分。
- 四位角色各生成微笑/担忧两版，共 8 张 1024×1024 原生透明 PNG；全部经过服务端 Alpha 校验和独立 Pillow 验证，四角 Alpha 均为 0，并在深色背景合成图上目视检查。
- 每位角色的 portraitVariants 保存独立差分，原始 portrait 不覆盖；角色插槽提供原图/差分切换，保存角色文字保留差分，替换差分留事件记录。提示词自动润色仍关闭。
- npm test 20/20 与 npm run check 通过；新增透明/不透明/损坏 PNG 区分、原生解码输出路径、差分替换历史及角色编辑保留差分测试。模型原生 Alpha 的柔边保持原样，未声称像素级姿势对齐或所有发丝边缘均可直接用于最终发布。

## 素材画廊、多角色编排与直接操作

- 新增统一素材目录 API，覆盖角色原图、透明差分、历史角色版本、镜头绑定和已完成生成任务；按物理文件去重并保留来源及使用位置。支持当前作品 / 工作区筛选、分类、搜索、详情、试听和下载。
- 舞台支持 6 个独立角色、差分替换、位置、大小、旋转、不透明度、镜像、层次与重置；提供画面内拖动、旋转 / 缩放手柄、透明像素穿透选取、键盘微调、撤销重做及隐藏对白框。
- 所有编排先作为页面草稿预览，保存后写入 stage.composed 事件，支持修订冲突检查、快照分叉与固定回放。背景、BGM、SFX 可从素材库直接试听和放入游戏画面。回放模式排除未保存草稿。
- 独立 HTML 导出内嵌编排引用的素材，并复用编辑器的场景解析和变换函数，支持多角色旋转 / 缩放 / 镜像及音量。测试同时补上布尔镜像字段的完整往返校验。
- npm test 25/25、npm run check 通过。1280×720 浏览器真实检查了双角色透明立绘、位置 50→32.64、缩放 100→85、旋转 0→16.92、撤销 / 重做、差分保留变换、精确数值、镜像、保存修订 17；导出回放确认 3 张内嵌图片加载成功及 11.993 秒 BGM 播放，变换一致。
- 本轮运行验证使用 .tmp/stage-preview-data 工程副本，未向 .data-e2e 的真实工程写入测试编排。验收摘要 .tmp/stage-acceptance.json，自包含回放 .tmp/stage-evidence.html。操作说明见 docs/STAGING.md。
- 部署边界：自动审批拦截了停止并重启现有 14310 服务，返回 blocked by policy；未绕过。已请求用户手动重启。新代码已落盘，原服务仍是旧进程（/api/assets 返回 404），不能将隔离测试通过等同于现有 14310 已更新。旧页面在重启前也可能遇到新静态文件与旧 API 不匹配。

## 尚未覆盖的边界

- 尚未做完整浏览器自动化回归；工作台仍需要人工确认编辑、分叉、回放、导出在目标屏幕尺寸下的视觉细节。
- 本轮已覆盖主要工作区及真实素材卡片的浏览器级冒烟验证；仍未覆盖窄屏/高 DPI 下的完整交互回归。
- ssh2 只用于本地开发隧道脚本，生产部署仍需要明确的凭据隔离、断线策略和多用户安全边界。
- Qwen 输出质量仍需代表性剧本数据集和人工评审；一次成功请求不能证明长期一致性、事实连续性或结局多样性。

## 当前可复现命令

在本项目根目录执行：

npm install

npm test

npm run check

npm run comfy:tunnel

npm start

## 2026-10-05 · 媒体精确控制与未保存状态

- 效果目标使用当前世界线实际舞台编排，覆盖浏览器中的未保存编排和继承编排；静态 / 动态立绘均按舞台实例 ID 选择，不要求角色发言。保存效果时将有变化的当前舞台与效果在同一修订事务中保存；目标校验失败不会留下部分编排。其他镜头的草稿保持待保存。
- 生成 / 导入素材与角色立绘生成入口增加图像比例预设、输出宽高数值；按选中工作流暴露的范围、步长和像素映射校验。Krea / Qwen 等图像任务的画布只来自显式输入或已保存工作流，润色返回的 wh_ratio 不再更改画布。任务记录 canvas / canvasSource，缓存策略隔离旧自动画幅任务。
- 舞台工具条直接显示选中立绘缩放百分比，可输入到 0.01%；提供上一镜头缩放数值及“匹配上镜头大小”，仅改变 scale。原有完整位置匹配、拖动、撤销和保存保持可用。
- 全文编排与素材画廊增加“音量管理”，覆盖本项目音乐、音效、配音和上传音频；支持 0–100% 滑杆 / 数值、试听、逐素材保存。项目 audioVolumes 保存素材基础音量，和范围 / 舞台 / 播放器音量相乘；编辑器、发布预览和离线 HTML 使用同一规则，工程包校验与还原保留设置，旧工程默认为 100%。
- “保存位置”按钮显示“有未保存更改 / 已保存”，旁边列出待保存类别；计入各镜头的舞台 / 剧本草稿、游戏 UI、对白样式、动态立绘以及打开的效果 / 音量编辑。500ms 内更新，浏览器恢复草稿和保存失败保持提示。该按钮仍只保存播放位置，不将工程草稿标记为已保存。

验证：`npm test` 125/125 通过；`npm run check`、新增模块语法检查、`git diff --check` 通过。新增回归覆盖无台词角色的原子效果保存、非法目标回滚、精确缩放、三类音频音量的修订冲突 / 非法输入 / 工程包还原与导出。

交互验收：使用 `scripts/preview-copy.mjs 18674 .data --settings-from .data`，副本目录 `.tmp/preview-18674-1791184309053`；浏览器证据在 `.tmp/media-precision/`。已验证新加入且尚未保存的第二角色可选择并保存效果、117.35% 缩放与上一镜头 123.45% 匹配、跨镜头未保存提示、刷新恢复、409 保存失败保留提示、“保存位置”不清除草稿、820px 窄屏、实际生图表单请求 width=768/height=512。

实际外部证据：副本任务 `45402c31-a1d1-49d2-9227-11b8d20547ce` 通过现有本地 ComfyUI / Krea 完成；PNG `fa7793d59d276798d1d62bdb09a0ba84662643925abbbdacb88ee60a2951dbae.png` 解码尺寸确为 768×512，canvasSource=manual。本次关闭润色以隔离尺寸链路，不声称验证了新的润色模型质量。

离线 HTML 浏览器验收：音乐 20%×属性 80%=16%，音效 35%×属性 80%=28%，配音 50%；真实 HTMLMediaElement 音量符合预期，双角色及背景正常，无 HTTP 请求或脚本错误。音频使用有效 WAV 测试夹具，验证播放增益，不声称新生成音频的听感质量。素材音量是作品内该音频所有使用位置的基础增益；单范围差异仍使用现有声音属性音量。当前未为未提交的通用生成提示表单增加工程草稿状态。

正式 4310 服务与原始 `.data` 未为本次验收重启或修改；新后端能力在 18674 副本服务生效，正式服务需下一次正常重启加载。本次未提交或推送远端仓库。

## 2026-10-05 · 正式服务更新

按用户明确要求重启正式 4310：旧进程 1175731，新进程 2782830；沿用原进程环境、允许访问的主机配置与 `.data`。重启前生成队列为空，重启后 `sceneEffects`、`mediaPrecision` 均已启用，新音量面板及效果模块等 15 个资源响应 200；项目 JSON 与 settings.json 前后哈希一致。回执保存在忽略目录 `.tmp/restart-4310-media-precision-receipt.json`。

发布前再次执行 `npm test`（125/125）、`npm run check` 和 `git diff --check`，全部通过。此次代码发布包含 LoRA 挂载、镜头效果、舞台角色 / 精确缩放、显式生图尺寸、声音音量和未保存状态提示；本地工程、素材、连接配置、密钥及验收副本不纳入提交。

## 2026-10-05 · 一键保存、逐句配音音量、关灯主题

- 顶部与弹窗标题栏增加“一键保存所有改动”，支持 Ctrl / ⌘ S。统一保存当前工程所有镜头的剧本文字、舞台编排、两套游戏 UI、对白样式、当前 Live2D、效果、声音范围、配音音量、多语言文本、已有角色与作品设定，以及已手动修改的世界书。新增项目 / 新角色的创建、连接配置、工作流配置、模型生成和未手动编辑的生成提案仍走原有明确操作，不由保存按钮触发模型或创建工程。
- 保存协调器串行提交并跟进修订号，防止重复点击造成重复提交。某项失败时停止后续写入，明确显示失败项与已完成项；未提交及保存期间的新修改保留。保存期间阻止切换作品。UI 保存检查领域基线以避免其他类型保存引起的无效版本冲突。
- 效果、声音属性、语言文本、已有角色 / 作品设定等窗口关闭后保留当前会话草稿，后续可统一保存；效果保存时重新读取最新舞台，避免旧窗口覆盖较新的编排。跨镜头 / 分支的已有持久草稿继续纳入。尚未落盘的会话草稿或动态模型调整在离开页面时触发浏览器提示；这些新增窗口草稿目前不保证浏览器崩溃后的恢复，不声称“关闭窗口”与“关闭浏览器”是同一持久化级别。
- 移除全文和素材画廊的音量管理列表。选中单句已绑定配音后，在选区属性就地调整 0–100% 音量并试听，配音编辑弹窗提供同一控件。新增 `voice.volume.saved` 事件按世界线、镜头、行号及音频绑定保存；同一素材用于不同台词可设不同音量。保留旧 `audioVolumes` 作为没有逐句值时的兼容默认；分支、工程包、编辑器和 HTML 使用同一优先规则。BGM / SFX 继续在对应段落范围的属性内调整，可由统一保存提交。
- 新增“☾ 关灯 / ☀ 开灯”，暗色以深绿背景、鼠尾草绿控件和暖色强调呼应亮色。覆盖编辑器侧栏、全文、素材 / UI 编辑面板、弹窗、效果与 Live2D 外层；偏好只存本机，刷新恢复。保持原 CSP，不使用 unsafe-inline/unsafe-eval；不滤镜处理图像，不改写舞台样式或向游戏导出编辑器主题。

验证：`npm test` 127/127；`npm run check`、相关模块语法和 diff 空白检查通过。新增测试验证顺序保存 / 重复点击 / 失败保留 / 项目隔离 / 保存期间新编辑，以及逐句音量的复用隔离、静音、旧值兼容、错误输入、过期绑定、分支、工程包和 HTML。

交互验收端口 **18675**，复制目录 `.tmp/preview-18675-1791188408418`，demo 连接，正式 `.data` 和 4310 未为验收重启或写入。证据 `.tmp/unified-save/`：一次保存同时提交剧本、两个舞台、UI、对白、关闭的效果、两句配音和声音范围；409 失败保留并通过 Ctrl S 重试；弹窗内统一保存已有作品 / 角色设定，关闭的语言草稿、手动世界书 JSON，以及真实已有 Live2D 模型调整。浏览器脚本异常 0。离线 HTML 同一 WAV 在两句分别使用 25%、67% 音量，无 HTTP 请求；该证据验证播放规则，不代表新音频生成质量。亮暗主题切换 / 刷新、舞台内联样式不变、820px 无横向溢出均通过。

本轮代码未提交 / 推送，正式服务的新增逐句音量接口需正常重启加载。当前旧后台会显示明确的逐句音量升级提示，不暴露无效音量保存操作。

## 2026-10-05 · 一键保存版本上线与默认重启偏好

按用户要求重启 4310：旧进程 2782830，新进程 3322125；`unifiedSave: true`，一键保存与逐句音量后台已加载，暗色主题相关资源正常。重启前队列为空；保留原环境、允许主机配置和 `.data`；项目 JSON 与连接配置前后哈希相同，16 个页面 / 模块资源 HTTP 200。回执 `.tmp/restart-4310-unified-save-receipt.json`。

发布前复核 `npm test` 127/127、`npm run check` 与 `git diff --check`。本次提交包含统一保存、逐句配音音量、暗色主题及验证文档，不含本地工程、连接配置、凭证、素材或验收副本。

用户明确更新工作方式：以后完成修改和验证后默认重启正式 4310，不再逐次确认。原禁止重启约束源自 Windows 开发时的权限问题，现已更新 AGENTS.md；对正式数据有写入的交互验收仍隔离到副本，副本不能代替最终在 4310 交付。推送依用户具体指令执行，不将默认重启授权扩大为默认推送。

## 2026-10-22 · 分镜节点与自动出场

全文编排中的故事树默认显示分镜节点图，可切换回列表。每条世界线具有独立起点、顺序镜头和分叉来源连线；点击镜头同步游戏画面与文本选区，点击世界线起点切换到该线末尾，支持定位、编辑以及节点菜单中的分叉 / 回退 / 删除 / 恢复。新增分叉保存 `forkTurnId`，父线删除更早镜头不会改变分叉来源；来源镜头已删除时不伪造连线。旧分叉从自身复制前缀推导来源。节点切换保留按世界线 / 镜头隔离的舞台草稿。

模型镜头支持可选 `cast`（角色 ID、已有差分 ID、auto / left / center / right 站位），由 engine 校验并随镜头事件持久化；不提供时按对白发言人推导，空数组表示空镜。每个未手工编排的镜头重新确定登场人物，移除离场角色；同一组人物保持站位，人物变化时自动分布，继续登场者保持尺度。旁白不占人物位；可显式包含静默角色、排除画外音。当前镜头手工编排优先，包括手工清空；后续镜头恢复自动出场。旧的单镜头立绘仍兼容，显式出场名单优先于旧立绘附件。背景 / 音乐继承规则保留。

素材与舞台设置新增「设置镜头出场人物」「按镜头出场名单自动放置」。名单可保存、恢复为随对白推导；自动重排进入原有撤销 / 草稿 / 保存流程，手工舞台需点击重排才能应用新名单。缺少立绘会明确列出人物，不会替换成其他角色或自动发起收费生图。编辑器与独立 HTML 使用同一确定性解析函数，回放和导出不调用模型。

验证：`npm test` **162/162**，`npm run check`，`git diff --check` 通过。新增测试覆盖模型响应到事件持久化、出场名单校验、空镜与静默角色、差分、手工覆盖、稳定分叉来源、分支隔离、独立导出的内联解析器及资源 HTTP 路由。浏览器验收使用 **18676** 和复制目录 `.tmp/preview-18676-1792669405642`，未为验收写入正式 `.data`；节点预览 / 切线 / 分叉 / 编辑、自动出场、缺图提示、名单与编排保存、跨线草稿隔离、列表切换、刷新和 820px 无整页横向溢出通过，页面脚本异常 0。证据位于 `.tmp/story-nodes/acceptance.json`、`desktop.png`、`narrow.png`。

限制：本轮未调用外部真实故事模型，模型语义上的出场识别质量尚无 live 证据；固定响应只证明数据链路。自动放置依赖角色卡已绑定的立绘，最多同框 6 人；没有出场名单时无法仅凭对白区分画外音或静默角色，可通过出场设置修正。节点图表示已记录的顺序与分叉，不支持任意拖线改写剧情或合并世界线；未做超大项目节点数量压力测试。

正式 **4310 已重启并就绪**：旧 PID 682959，新 PID 2933035，保留原进程环境和 `.data` 数据目录；重启前无排队 / 执行中的素材任务，HTTP 服务优雅退出。首次验证遇到重启后的登录会话失效，重新认证后 `storyNodes` / `automaticCast` 均为 true，8 项页面 / 模块资源 HTTP 200，队列为空；正式项目文件与验收前副本哈希一致。回执 `.tmp/story-nodes/restart-receipt.json`。代码未提交或推送。

## 2026-10-22 · 可拖动节点、共享前缀与作者分镜边界

节点图支持拖动节点、拖动空白画布平移和「自动排布」。节点坐标按作品保存在本浏览器，刷新后恢复；移动节点不会改写故事顺序或带动其他节点。相同的继承前缀只渲染一组节点，共享节点的预览 / 管理跟随当前世界线；世界线标记位于分叉点之后，只在其后绘制新增内容。独立修改过的历史快照保留为分支自己的前缀，放在世界线标记之前，避免错把历史画成新分支后续。

全文编排每段对白下提供「在此段后拆分镜头」，已有边界提供「移除此边界 · 合并下一镜头」。AI 生成的回合仅作为初始边界，作者可反复拆分 / 合并；作者镜头支持最多 500 段，模型单次生成仍限制为 16 段。操作前提交未保存草稿，失败时不继续重组；engine 在修订号事务内保存新的镜头快照与恢复点，父子世界线互不覆盖。

逐句配音及音量、多语言文本、声音提示和跨镜头音效范围随段落重新映射；稳定段落来源用于重组后的分支选择匹配。合并保留原画面 / 转场 / 角色 / 地点和剧情选择为段落属性，拆分可重新分离这些属性；已有素材不会因边界变化被替换。事件回放、HTML 和兼容工程导出使用确定性投影，内部播放段不改变作者镜头的进度计数；工程包保留重组快照和恢复点。无跨段属性的拆分镜头可继续增删对白；含跨段画面 / 选择属性时，原始剧本编辑器允许修改文本，增删段落需先在相应属性处拆分，以免属性索引错位。

验证：`npm test` 166/166，`npm run check`、`git diff --check`；覆盖媒体迁移、选择路径、状态顺序、反复重组、恢复点、分支隔离、长镜头、共享图布局、工程包往返及导出。浏览器使用 **18677**、复制目录 `.tmp/preview-18677-1792672169182`：节点拖动与刷新恢复、移动不影响其他节点、自动排布、画布平移、共享历史切线、未保存剧本自动保存、段落拆分 / 合并 / 再拆分、恢复、人物及地点切换和 820px 布局通过，脚本异常 0。离线 HTML 人物 / 地点切换通过，HTTP 请求 0。证据：`.tmp/shot-boundaries/browser-result.json`、`pan-result.json`、`offline-result.json` 及截图。

边界：布局坐标是当前浏览器的作品偏好，不同步到其他设备；相同内容与不同历史快照会区别显示，重组不会合并实际故事事件。段落按现有对白条目划分，不拆开一句话内部的字符。未调用真实外部模型，这些验证证明作者操作和回放的数据完整性，不代表生成模型质量；尚未做超大节点图压力测试。

正式 **4310 已更新并就绪**：旧 PID 2933035，新 PID 3725460；保留原环境及 `.data`，重启前队列为空，项目文件与模型连接配置前后哈希一致。`shotBoundaries`、`storyNodes`、`automaticCast` 均已启用，8 项页面 / 模块资源 HTTP 200。回执 `.tmp/shot-boundaries/restart-receipt.json`；代码未提交或推送。

## 2026-10-22 · 节点画布缩放与内部面板分隔线

节点视口改为缩放 / 平移画布：滚轮以鼠标位置为锚点缩放（15%–300%），左键拖动空白处或中键拖动平移；节点拖动按当前倍率换算坐标，连线实时跟随。新增「查看全图」、百分比按钮恢复 100%，「定位当前节点」使用视图居中；画布聚焦后方向键平移，＋ / － 缩放、0 恢复倍率、Home 查看全图。节点位置与作品视图分别保存在当前浏览器，刷新和切换列表后恢复。缩放 / 平移不使用画布滚动条，不改写故事内容。

节点区域与正文之间增加水平分隔线，可拖动调整高度、上下方向键微调、Shift 加速、Home / End 调到可用边界、双击恢复默认比例。比例跨刷新保留，与原有全文 / 游戏画面分隔线独立；保留正文和节点区域的最小可用高度。上下布局增加全文区域最小高度，避免窄屏底部选区工具和续写入口被裁切。

验证：`npm test` **169/169**、`npm run check`、`git diff --check` 通过。新增鼠标锚点数学不变量、异常视图恢复、分隔线拖动 / 取消 / 键盘 / 重置测试。真实浏览器在 **18678**、复制目录 `.tmp/preview-18678-1792681572409` 验收鼠标位置缩放、无视口滚动、中键 / 空白处左键平移、缩放下节点拖动、节点选择与视图定位、坐标 / 视图 / 面板比例刷新恢复、分隔线拖动与键盘，以及 820px 工具入口可达、390px 无整页横向溢出；脚本异常 0。证据：`.tmp/graph-viewport/browser-result.json`、`desktop.png`、`narrow.png`、`mobile.png`。本轮未调用外部模型；尚未验证多指捏合与超大节点图性能，不承诺 ComfyUI 全部快捷键一致。

正式 **4310 已重启并就绪**：旧 PID 3725460，新 PID 2151122，保留原进程环境与 `.data`，重启前活动素材任务 0；项目和模型连接配置哈希前后相同，11 项页面 / 模块 / 样式 HTTP 200。回执 `.tmp/graph-viewport/restart-receipt.json`。按用户本轮指令，将节点分镜、自动出场、作者镜头边界及本次画布交互一并纳入提交；本机工程、密钥、素材和验收副本不进入仓库。


## 2026-10-24 自定义工作流导入修复

- YUE2 原文件为合法 API 图；旧界面没有映射建议，后端要求正向提示词，且顶部统一保存不提交导入，导致解析后难以完成保存。
- 新导入器支持文件读取、拖放、BOM、prompt 包装，沿输入连接识别上游 Primitive 文本的用途。YUE2 建议 54/value 为 prompt、53/seed 为 seed；歌词默认保留，显式映射时才由请求替换。
- 保存操作置于列表上方并吸顶，顶部保存与快捷键转交当前导入。就地显示校验错误，修改 JSON 后清空过期映射；保存成功但默认配置失败时重试不重复创建同一工作流。
- 206/206 测试通过，npm run check 通过；用户原始 16 节点 YUE2 文件在 preview-copy 数据副本中完成 HTTP 导入、设默认及磁盘读回验证，原图及歌词完整保留。
- 边界：本次验证导入持久化，不代表 YUE2 模型在当前后端已部署或音乐生成已实测。ComfyUI 画布 JSON 仍需导出 API 格式，界面提供具体操作提示；复杂任意中继或多义连线需手动核对映射。


## 2026-10-24 标准 JSON 剧本与长文本导入

- 新增 galgame-script v1：角色、旁白/角色 messages、完整世界线路径、父线与分叉镜头/选项入口。JSON 校验和导出不调用模型；导入在 engine 的单事务中追加，不覆盖现有剧情，修订冲突和角色 ID 冲突会阻止写入。
- 外部 TXT 最多 60,000 字符/600 段，通过当前 LLM 或所选本机 pi 模型生成索引计划，逐段覆盖与顺序校验后回填原文；结构失败最多修复一次。界面提供文件读取、模型选择、JSON 预览/修改、校验与追加导入。
- 导出保留段落 origins 并展开合并镜头的内部剧情节点，验证重组镜头后的分支链接仍能往返。格式说明 docs/SCRIPT-JSON.md，示例 resources/scripts/example.json。
- pi Qwen3.8-27B 真实测试两次：11,888 字/131 段，3 角色、5 世界线（含二级分支），第一次 24 镜头/30.8 秒，第二次 HTTP 全流程 25 镜头/52.6 秒；两次均原文覆盖 100%、署名对白角色 72/72、JSON 往返一致、全部世界线可达。验收使用数据副本，无正式剧情修改。
- 全量 213 项测试和 npm run check 通过。验收资料保存到 test-results/script-import-qwen-20261024（Git 忽略）。
- 限制：明确标记样稿验证不代表无标记小说的语义识别质量；分镜有模型随机性，需人工确认。文本保留姓名前缀和标题；此格式是剧本文本交换，不包含素材/UI/世界书/音频和翻译轨道，完整备份仍使用工程包。


## 2026-10-24 剧本 Skill、新项目导入与音频素材入口

- 内置 skills/gal-script-json/SKILL.md，包含角色/旁白格式、完整世界线路径、选项入口、嵌套分支、段落来源和校验注意事项。文本分析实际读取 Skill，并明确切换至内部索引计划模式。导入窗口可阅读、复制、下载 Skill 和标准 JSON 示例。
- 顶部更多菜单增加固定剧本导入导出入口，避免文本工作区隐藏原右侧入口。新建项目页面提供“从已有剧本导入”：TXT 分析或 JSON 校验均不先建项目，确认后在 engine 中完整组装并单次持久化，无空项目残留。
- 音频不可见的两个原因已修复：文本工作区 CSS 隐藏了 bgm/sfx/voice 分类，全部素材的筛选又排除了音频。现在音乐/音效/配音均有分类、计数、卡片播放器及“试听 / 详情”，不需要先绑定对白或镜头。
- Skill quick_validate 通过；218/218 测试与 npm run check 通过，覆盖音频筛选、Skill 提示注入、示例合法性、新项目单次写入、无效输入不落盘和 HTTP 路由。此次未重新进行万字模型质量评测。


## 四区分栏与主题背景修复

- 右侧改为独立上下分栏：游戏预览/素材与制作工具，左侧仍为节点画布/正文；中间分隔条调整左右比例，两侧各自调整上下比例。复用分隔条实现，保存独立 preview-tools-split 偏好，支持键盘、双击复位和取消拖动回滚。
- 预览在可用区域内保持16:9；下方面板独立滚动。原对白布局工具归入下方，避免占用额外网格行。UI/Live2D 模式不套用四区网格。
- 自定义主题背景改由 body 的背景层绘制，避免负 z-index 伪元素被不透明背景遮挡；主要文本/工具面板适度透明，游戏画面不透出编辑器背景。设置、移除及主题切换会同步 data-backdrop。
- 独立数据副本上的无头 Chrome 实测通过：1600×1000 布局、键盘调整、真实鼠标拖动、刷新恢复、左侧不联动、游戏画面尺寸不溢出、主题图片绘制及移除。220/220 测试及 npm run check 通过。

## 工坊与素材面板精简

- 画面属性与对白布局按钮移到上方游戏预览区，工具区独立限高滚动，保留四区分隔条。
- 生成队列仅工坊可见；工作流按创建时间倒序，队列沿用后端倒序，默认各显示最近三条，其余以限高折叠列表展示，不丢弃旧任务。折叠状态在当前页面切换与重绘时保留。
- 工坊移除重复剧本检查器；数据面板的剧本编辑与导入导出入口保留。素材舞台编排、场景与声音、对白与文字默认折叠，保存/还原按钮保持独立。
- 220/220 测试、npm run check 通过。独立数据副本无头 Chrome 实测上方按钮位置、预览高度、3+7 工作流、3+5 队列折叠、切换后折叠状态保留、素材分组及队列可见性通过；报告在 .tmp/panel-organization-browser.json。

## 进一步收敛工作区入口

- 游戏画面标题与创作模式并排，布局选项、对白与按钮工具默认折叠。预览最小高度同步调整，上下布局的画面区保留足够空间。
- 故事轨迹只在数据页保留为折叠历史，工坊及其他制作页不再展示；故事页移除重复剧本检查器，节点图“编辑当前分镜”改为打开数据页。数据页状态变量只显示一份。
- 去掉各页重复项目标题/宣传文字、素材侧栏重复生成入口、文本工作区重复角色缩放/保存快捷条；素材画廊保留唯一生成入口，删除/恢复/刷新收进素材管理菜单。
- 220/220 测试及 npm run check 通过。副本无头 Chrome 验证 1600×1000 同行布局、1000×800 无横向溢出且预览可见、工坊队列/历史隔离、数据页历史及剧本保留、对白调整/撤销、素材管理弹窗、UI 页切换均通过，无运行时异常。报告：.tmp/compact-studio-browser.json。


## 海报 / 封面区域布局与当前语言模型（2026-11-03）

- 游戏 UI 新增唯一「区域布局 · 海报 / 封面生图」入口：框选任意区域填写提示词、拖入角色立绘、拖动 / 缩放 / 数值定位、横竖及方形画布、保存草稿和随工程包导入导出。布局不混入运行时游戏按钮。
- 支持当前封面草稿的多模态 bbox 识别（Gemini 或 OpenAI Chat 兼容协议）。识别上传 1280 像素上限的压缩副本，原图不改；框按原图尺寸与画布 contain 留白换算。识别源框持久化，移动时导图清除原区并搬移裁片，提示词明确补全腾空背景、避免重复主体。原封面改变后须重新识别。
- 使用仓库现有 Qwen-Image 2.1 官方改写模板；bbox 转为确定性空间描述，加上布局导图和角色身份参考，保留编号顺序。输入总预算在调用前校验，输出与队列统一长度上限。转换缓存随项目、布局、封面或立绘变化失效。输入失焦不会吞掉第一次保存点击。
- 提示词润色跟随主语言模型，取消停用的 Qwen3.8-27B 硬编码限制；实际凭据在执行时读取，任务只保存非敏感模型身份。429 / 503 有限重试并显式失败，无假输出或静默换模型。
- 本机主连接已切换为用户指定的 OpenAI Chat 兼容接口和 qwen3.8-flash，私密配置存本地被 Git 忽略的数据目录。开启 enable_thinking=false，经过现有本机代理。Gemini 官方模型查询曾返回 200，但生成持续 503；中转真实简单对话、完整官方模板改写、正式工作室编译接口均成功。正式接口返回 493 字符、16:9，三张参考编号和左右位置范围均通过校验；证据 .tmp/layout-api-live.json。未调整独立 pi 制作助手的模型注册配置。
- 验证：227/227 测试、npm run check 通过；副本浏览器验证框选、移动、缩放、角色拖入、首次点击保存、刷新恢复、竖版显示，无异常。控制器集成测试验证当前封面草稿、留白坐标、源人物清除、裁片移动及上传顺序，排队使用替身，不声称实际图片质量。未执行真实 Qwen-Image 成图质量验收。
- 主服务 14310 已更新（29148 → 27844），4 个项目仍在 .data-e2e，原管理员 Token 可登录，ComfyUI 8188 健康，公开响应无密钥。回执 .tmp/layout-main-receipt.json。代码未提交 / 推送。使用说明见 [IMAGE-LAYOUT.md](IMAGE-LAYOUT.md)。

- 真实视觉验收：压缩封面经正式 `/image-layout-detect` 接口调用 qwen3.8-flash 返回 3 个有效区域；证据 .tmp/layout-vision-api.json。另一次诊断返回两个原图人物框，经人工对照位置吻合。此前完整图及部分压缩图请求发生 TLS / 502，线路仍有波动，不宣称稳定成功率。


## Krea2 立绘独立抠图、越界半身布局与框内提示词（2026-11-03）

- 现场检查 8188：BRIA_RMBG_ModelLoader_Zho / BRIA_RMBG_Zho 已加载，F:/ComfyUI-aki-v1.3/custom_nodes/ComfyUI-BRIA_AI-RMBG/RMBG-1.4/model.pth 已存在（176,718,373 字节）。另有 Easy-Use RMBG-1.4 / BEN2；原生背景移除模型列表为空。使用已安装的 BRIA 四节点图，无下载和环境修改。
- 新增独立内置 RMBG 工作流与专用角色抠图路由，复用工坊队列、当前连接、失败恢复和真实 Alpha 校验。角色卡及布局选中角色提供入口，源图在执行时上传；不走语言模型或扩散生成。完成后保留原图和透明差分，等待期间原立绘变化时只保存结果、不覆盖新立绘。
- 区域位置允许负数，宽高可到 400%，支持跨画布拖动、半身放大及数值调整。渲染与导图都裁去画布外部分，最终空间提示词按可见范围生成并禁止缩回全身。额外区域在框内显示转义后的具体提示词，输入时实时更新，导图不带这些文字。
- 验证：231/231 测试、npm run check、diff 检查通过。新增回归覆盖无 LLM 抠图、源图上传、Alpha、原图留存、陈旧结果保护、越界坐标与裁切提示；独立副本浏览器验证放大、越界拖动、负坐标保存刷新、输入后首次保存、提示词展示与注入转义、抠图入口均通过，无运行时异常。
- 副本真实 Krea2 立绘抠图成功并人工检查；随后处理当前工程布局中的林知夏、陈悦、苏菲三张立绘，均生成 1024×1024 有效透明 PNG，原图保留为差分，gameUI 布局完全不变。证据 .tmp/rmbg-live.json、.tmp/rmbg-current-result.json。未声称所有发丝 / 半透明配饰都能完美保留，也未执行新的 Qwen-Image 成图质量测试。
- 正式 14310 已更新（27844 → 30900）；重启时项目、连接设置、认证文件及环境保持不变，之后仅按本次要求更新上述三名角色立绘。回执 .tmp/rmbg-main-receipt.json。代码未提交 / 推送。


## 原画裁切契约（2026-11-12）
已有 designPortrait 时使用 game_portrait_crop / 角色素材面板的原画裁切入口。像素坐标、原尺寸和源文件写入 stageCrop；不进行扩散生成或缩放。默认先用 Easy-Use BEN2 对完整原画移除背景，再裁切；add_background=none、refine_foreground=true（用户指定默认优化前景），保持原尺寸且不调用扩散模型。优化前景可调整边缘 RGB，不能宣称 RGB 完全不变。独立抠图与生成后自动抠图也默认 BEN2。缺少节点/权重时明确失败，不回退 RMBG 或白色阈值清除。仍需目视检查手指、白衣和发丝，不将 Alpha 非空等同于质量合格。更换基底会清除旧脸框，旧异步任务不能覆盖新基底；旧场景显式引用需通过 game_stage 更新，并清除不适配的新基底的旧表情补丁。需要新姿态/重绘时才显式使用 game_media.redrawStage=true。

初版裁切验证通过；实测 BRIA RMBG-1.4 误删白衣白发，连通白底法漏掉封闭孔洞，均已停止作为默认。后续按用户指定统一改为 BEN2 并开启优化前景，保留实际节点参数与目视验收记录。

BEN2 默认优化前景（用户最终指定）：已接入独立抠图、自动抠图和原画裁切；refine_foreground=true/add_background=none，旧 v1 BEN2 预设升级为 v2。副本实测 DeepSeek 发丝空隙 Alpha 0/1、围裙254、手部250。新增 opt-in 精确镜头引用同步，回归验证保持其他素材/布局/音量并隔离归档。313 项测试与项目检查通过。


## 2026-11-13 — 内容优先的镜头预编排

- 已实现：`game_scene_sequence` / `POST /api/projects/:id/scene-sequence`，1–50 镜头批量预检查与原子提交，公共配置继承、四种确定性演出预设、渐进自动入场、旁白保留角色、边界转场、瞬时音效、实际镜头 ID 回执。只复用现有事件和播放器，不调用模型。
- 已实现：助手 schema / system prompt / HTTP 权限 / CLI 目录 / 前端回执贯通；未知素材、缺立绘、无效差分、过期 revision 和选项入口错误阻止提交。
- 验证记录与 Librian 源码分析见 [SCENE-SEQUENCES.md](SCENE-SEQUENCES.md)。未进行付费模型制作或真实视觉审美验收，不将接口次数减少等同于实测费用降低。
- 最终验证：`node --test`（与 npm test 相同脚本）327/327 通过；`scripts/check.mjs` 使用隔离数据目录通过；`git diff --check` 通过。正式服务按现有 workspace.local.json 在 14311 启动并认证读回新工具；8 个原工程与 settings.json 内容哈希均未改变。4310 属于 QQ，未操作该进程。未做本次 UI 回执的浏览器交互实测。

## Carbon 示例本地续作（2026-11-14，已交付）

正式项目 e2f6bac7-13bc-4b92-b312-eb3badd9d492《回车之前的心跳草稿》，服务14311，数据目录.data-e2e。revision230恢复、498交付：28个镜头、487条中文对白均未改写，96条独立日语女主配音全部生成并覆盖210个对白位置；无缺失背景/BGM或未绑定分支。ChatGPT34条、Claude33条、DeepSeek29条，共约1204秒，重复公共对白共用同一录音。

Gemini Carbon 实际生成夜展封面、编排6个标题入口及11个游戏HUD、补齐BGM、基于当前BEN2立绘重做每位微笑/害羞共6个表情并绑定镜头（326次出现），完成日语译稿和声线候选。Codex修复制作工具及播放器、调整三人标题构图与鉴赏显示，调用现有队列批量执行Carbon译稿并复用公共台词，验证与打包。原画与历史素材保留，身体未扩散重绘。

用户否定DeepSeek尖细版本和后续偏成熟版本后，试听选择B「轻盈俏皮」的活泼可爱少女感声线。最终seed318808，参考198f08785c7e11ed9ff4607e3a0a9332da4f790bef565e2e315244869adf707c.wav。全部29条当前配音均匹配最终档案指纹；旧候选只留历史，不在当前对白中播放。

制作工具增加明确UI字段、有效值提示、空写入拦截及鉴赏分页。传统设置模板、逐字/淡入/淡出后淡入、声音与角色配音开关、自动/已读快进、共享快存快读槽、回想、独立姓名牌已接入共享播放器。菜单使用作品主题。完整历史资源上限375MiB、工程包512MiB，导出前检查V8字符串与UTF-8预算；前端导入同步512MiB，HTML资源上限200MiB。

验证：333/333测试（test-concurrency=4）、npm run check通过。最终完整剧情的共享播放器走通3个结局，快存快读、设置通过；浏览器验证开始、设置即时显示、手动存档/推进/读档恢复及早先快存快读。浏览器验收页为同剧情同播放器、媒体外置到隔离副本的轻量页面，解决大内嵌页面的自动化消息上限；未把它冒充独立HTML。96个PCM录音通过格式、时长、非静音及来源/档案匹配检查，未声称逐句主观听感验收。

交付outputs/2026-11-14-carbon-polish/heart-draft.html（261643076字节、媒体全内嵌）和heart-draft.galgame（336781399字节）。工程包内原始项目与生产完全一致；独立目录导入后镜头、配音、舞台、角色、UI及全部历史一致。导入器仅将三个结局的显式continuation:false规范化为缺省，语义不变，已单独核对。正式服务更新PID14364，8个原工程、连接设置、认证文件重启前后哈希不变，队列已清空。代码未提交/推送。详细证据见final-content-verification.json、export-verification.json、player-check.json、browser-menu-verification.json、main-service.json及final-title.png。

## YuE2 纯音乐默认流程与 Carbon 全部 BGM 重制（2026-11-14）

根因是用户导入的工作流仅绑定风格与种子，未绑定 lyrics，遗留模板英文歌曲歌词。现统一默认 instrumental，只有显式 theme-song 才允许人声歌词；前端、制作助手和队列契约一致。接入官方 yue2-music/instrumental 固定版本 0495110587a44ed00278929a63cb14a618da8992 的转谱/验证工具：YuE2 规划 ABC，真实转移 Vocal 音符到 Ins、保留不冲突的器乐与和声，固定转换后 ABC 渲染，清空歌词，保存原谱/新谱/报告。默认单个 Instrumental 段标记，避免旧四段歌曲标签诱导长曲。沿用本地 int8 ComfyUI 模型和 fp16 listeningVAE，不宣称等同官方 24GB 原生精度运行环境；Comfy 节点未提供原生规划截断标志。

Carbon（gemini-4-carbon）实际调用制作工具重制两首 BGM：阁楼暖灯与未发送草稿 56.96 秒、旧书夜展的温柔回声 196.16 秒。早期被旧 120 秒上限截断的候选未采用，保留历史；317 秒候选在渲染前拦截。最终夜展曲原谱约 200 秒，Carbon 显式调用 game_job retry durationSeconds=240，仅提高该任务上限并复用原谱，不修改共享预设。超长谱默认拒绝渲染，允许显式提高单任务上限重试。统一队列串行使用同一 YuE2 后端，失败和取消保留可恢复回执。

正式项目 revision530：替换 16 处镜头编排、10 个音频区间，逐一核对全部 487 个对白位置的音乐引用。原 28 镜头、剧情、角色、210 个配音位置及其音色均不变；鉴赏仅显示采用的两首新版 BGM，旧素材仍保留。音频通过格式、时长、非静音检查；官方转谱通过 Vocal=0 检查。这些检查不等于逐段听感确认，未声称听审保证绝无人声。

为保留约 385.9MiB 历史资源，完整工程增加 v2 gzip JSONL 分记录编码，避免 V8 单字符串限制；小工程仍输出 v1，旧 v1 导入继续支持。资源/压缩包上限 512MiB，解压上限 768MiB，逐资源校验保持不变。v2 工程包需要本次更新后的制作工具导入。

验证：336/336 测试、npm run check、git diff --check 通过。三个结局及快存快读、设置验证通过。outputs/2026-11-14-yue2-instrumental/heart-draft.html 为全部媒体内嵌文件（261003589 字节）；heart-draft.galgame 为 v2 完整工程（364302659 字节）。实际独立导入验证原项目历史、镜头、配音、舞台、角色、UI 和资源一致，生产源数据未改变。证据为同目录 bgm-replacement.json、audio-verification.json、export-verification.json、tests.log；试听文件 bgm-1.flac、bgm-2.flac。新版轻量验收页 http://127.0.0.1:18756/game.html?revision=530，已打开的旧页面需要刷新。

## GPT Image 封面、结局 CG 与紧凑鉴赏（2026-11-14）

用户要求替换旧开源模型封面和三张结局 CG。实际使用内置 image_gen（GPT Image），以旧图作人物/剧情参考，以新封面统一画风，共生成四张完整插画。封面 title-cover.png 将三人放在同一光照与场景中，标题/菜单移入右侧留白，移除原有三张独立标题立绘与旧背景层。三张结局分别保留 ChatGPT 牵手告白、Claude 挽臂与银杏书签/同行券、DeepSeek 雨窗热可可与牵手。图片经过目视检查，不以采样步数或分辨率代替质量验收。生成提示词和素材保存于 outputs/2026-11-14-gpt-cover；最后一张默认 C 盘保存遇到空间耗尽，已从工具返回的原始图片数据完整保存至 E 盘项目目录，未清理用户文件。

正式项目 revision540，三张 CG 替换 3 处结局编排、17 个对白位置；全部 487 个对白位置核对背景映射、音乐与角色，剧情和配音不变。旧素材/历史保留，鉴赏中隐藏旧 CG，显示三张新版；封面通过 ui-upload/ui 接口、CG 通过 library-upload/compose/ui 接口接入，没有直接修改工程 JSON。

共享鉴赏投影默认隐藏设计原画（仍可在编辑器显式显示）；本项目三张白底设定图显式隐藏。角色按 characterId 合为一卡，基础/微笑/害羞可用左右箭头与键盘切换，栏目计数显示角色数；切换栏目和详情返回保留所选差分。独立无角色归属的立绘不混组。统一顶部栏放标题、关闭和详情返回；设置、存读档共用紧凑顶部栏。样式限定在运行时面板，修正导出页 nav/h3 等通用样式干扰，三列卡片等高对齐并支持窄屏。基底图片按原比例缩放，表情补丁共享同一坐标框。

验证：338/338 测试（test-concurrency=4、test-timeout=30000）、npm run check、diff 检查通过。首次全套测试旧 workflow-lora fixture 挂起，终止该测试进程后独立复验 4/4 通过，完整套件重跑 338/338；没有修改 LoRA 业务。内嵌浏览器工具两次初始化报本机路径错误，改用项目已有方式启动独立无头 Chrome 验收隔离媒体副本：1600×900 三卡同高同顶、无面板纵向溢出、补丁位置正确、详情顶部返回/关闭、700px 窄屏无横向溢出、设置与读档入口通过，无浏览器异常。三结局、快存快读及设置再次通过。

最终试玩 http://127.0.0.1:18756/game.html?revision=540；输出目录内 heart-draft.html 为全媒体内嵌游戏，heart-draft.galgame 保留全部历史。实际导出/独立导入结果以 export-verification.json 为准；CG 映射见 cg-replacement.json，界面证据见 browser-verification.json 和 title/gallery/gallery-smile/gallery-cg-detail/gallery-narrow.png。代码未提交或推送。

## Carbon 本地 UI 组件、结局完成页与 CG 解锁（2026-11-14）

正式作品更新至 revision547。Gemini Carbon 通过真实 game_media 调用本地 Qwen Image 2.1，生成 titleDecoration/buttonSkin/hoverSkin 三张独立 1024×256 RGBA 组件，并通过 game_ui 应用；普通和悬停按钮使用同一参考构图。首轮两张横向图误走旧 atlas 切片而失败，失败回执保留，没有计作完成。补齐助手 uiComponent/uiScreen 参数后复用原 UI 组件生成器，三张新任务实际 ready。参考图片不再被中性导图覆盖；缓存键保留真实参考差异。原封面与剧情/配音/音乐/角色保持不变。Codex 后续调整标题文字排版、清除装饰层编辑标签、更新制作署名，生成和最终排版的责任分别记录于 UI 回执。

标题菜单、游戏内按钮与剧情选择共享普通/悬停皮肤，文字独立渲染。修复 theme.hoverSkin 此前未被渲染器使用、剧情选项固定浅色样式未接主题的问题。皮肤内边距适配窄小按钮，键盘聚焦和鼠标悬停可见。

共享 createGameUIActions 增加 completeEnding，发布播放器与编辑器回放仅在结局最后一句显示完整后触发，明确展示结局名、END 达成、制作信息与返回标题页。停止自动/快进，阻止越过结局。完成页允许关闭留在结局；重开游戏可重新触发。窄屏固定保留结局标题和返回操作，制作信息区域独立滚动。

CG 鉴赏以稳定条目 ID 与 sourceFilename 关联真实演出背景，只有 ingame 渲染时解锁，支持逐句 shotCue 与继承背景。标题页、界面编辑不解锁。未解锁项只创建占位卡，不创建图片/详情入口，也不提前展示结局名称；已解锁和锁定卡片同高。解锁保存在浏览器本地，项目内各路线共享，编辑回放、试玩、发布相互隔离，新游戏不清除；存储不可写时当次会话仍可用。鉴赏替换图仍跟随原剧情素材解锁。此功能是阅读进度体验，不是加密或防止提取离线资源；已读历史不回填新解锁状态，旧存档载入对应演出时即可解锁。

验证：341/341 测试、npm run check、git diff --check 通过。新增结局/进度测试与助手单组件生成回归；真实 Carbon / Qwen 生成回执 ui-receipt.json。独立无头 Chrome 在隔离媒体副本及独立浏览器资料目录走完三条真实路线，验证各自 END、制作信息、返回标题、CG 1→2→3 解锁、刷新恢复与正常/悬停图片切换；1600×900 和 700px 宽无横向溢出，无浏览器脚本异常。最终浏览器证据位于 outputs/2026-11-14-ui-ending/browser-verification.json 和截图；导出/独立导入证据见同目录 export-verification.json。正式14311服务使用原环境与.data-e2e；重启前确认无活动任务，原工程/配置/认证哈希保持一致。试玩18756为外置媒体隔离验收页，需刷新旧页面；正式源码和 UI 配置已更新。

代码未提交或推送。跨设备恢复检查发现本机 sync-project-state、agentic-project-development 与记忆仓库版本不同，features.memories 配置也存在差异；没有自动覆盖技能/配置，当前脏工作区未宣称可完整跨机恢复。

用户后续指出游戏内功能按钮残留纯色底板、标题装饰偏小。已将图片皮肤按钮的 background-color 设为 transparent，清除透明像素后的旧矩形底色；标题底饰由24.5%×17.5%放大至27.5%×19.5%，中心不变。浏览器验证实际 HUD 计算背景色为透明、标题与三条路线/CG状态仍正常；最终HTML为236849914字节，完整工程为375853528字节，v2工程独立导入保留28帧和210处配音绑定。


## 名牌主题、本地MiniMax H3与40秒720p宣传片（2026-11-14）

当前作品revision551。角色名牌使用项目深蓝底、淡金描边；全局speakerColor改为象牙白，保留原有字形与舞台/剧情/配音。主题变量同时进入编辑器舞台、共享UI与独立HTML，修复名字原默认白底/绿色字与夜展主题不协调的问题。浏览器实际名牌背景rgb(21,38,61)、文字rgb(255,246,229)、描边rgb(215,182,121)，截图及数值回执在outputs/2026-11-14-promo。

本机ComfyUI8188已安装MiniMaxH3ImageToVideo等核心节点、H3 int8视频模型、Qwen3VL文本编码器、视频/音频VAE及四步LightX2V LoRA。新增两个独立内置API工作流并设video默认入口为20步基线；普通20步仅通过依赖检查，实际生成使用四步LoRA。源于已安装comfyui-workflow-templates-json 0.1.132，固定模板SHA256记录在source中，扁平化API图随仓库保存；没有冒填无法核实的Git提交号。修复共享Comfy队列不接收视频输出、未映射视频时长的问题，新增单任务samplingSteps与旧模板控件迁移，不覆盖模型或用户原图参数。

Gemini Carbon新制作聊天实际读取本作素材并提供40秒、8镜头的分镜和中文文案，然后通过game_media生成第一条512×288/4步、5.167秒小样（job 9be6883f-653f-40a7-aeaf-e2257a69b075），约54秒ready。用户要求720p、8步并明确保留现有四步模型后，Carbon重新提交job 1759f11d-c044-4b47-a628-550cc076a154：实际1280×736、124帧、24fps、8步、现有四步LoRA，约200.5秒ready。首次高清提交因旧工作流缺steps控件被拒，未创建任务；迁移修复后单条成功，没有通过旧512输出放大冒充高清。

高清素材抽帧目视检查人物、衣饰及场景，并裁去16像素到720p。最终宣传片为40.000秒、1280×720、24fps、H.264/AAC，18698934字节；约前5秒使用H3原生高清生成视频，其余镜头依Carbon计划用现有背景/透明立绘、代码镜头运动、独立中文排版和现有纯音乐剪辑。渲染由开发者执行，不宣称Carbon具备未开放的shell或独立渲染工具。成片已通过library-upload保存到当前项目视频素材库，剧情/声音绑定/角色/原UI配置保持一致。代码渲染器和分镜均可复现；不把整个40秒宣称为视频模型生成。

验证：343/343测试、npm run check、Python语法检查通过。视频回归覆盖真实助手参数→共享队列→参考上传→单任务8步/尺寸/时长映射→MP4持久化、拒绝PNG替代、旧控件迁移与保留既有参数。Chrome真实播放最终MP4并在1.5/12.5/22.5/37.5秒seek解码通过，视频/音频轨均存在；角色名牌、三结局/返回标题和CG渐进解锁再验通过，无浏览器脚本错误。未对普通20步、高并发、超过5秒H3片段或更高分辨率作真实生成承诺；单次性能不是通用基准。未进行独立听感评审。

证据：outputs/2026-11-14-promo内carbon-plan.json、carbon-plan-receipt.json、minimax-generation-720.json、heart-draft-trailer.receipt.json、application-receipt.json、video-browser-verification.json、nameplate-verification.json、tests.log、check.log。最终可玩HTML和工程包往返证据以同目录export-verification.json为准。代码未提交或推送。


## 宣传片运镜抖动修复（2026-11-14）

用户指出数个镜头/场景抖动。对原片8个镜头逐帧解码，用排除字幕和淡入淡出的特征点光流/RANSAC相似变换检查运动；第2/4/6平移镜头出现接近1像素的间歇跳变，第3/5/7推近镜头也有明显高频跳动。原片960帧、24fps，帧时间连续（间隔0.041666–0.041667秒），没有发现拼接或时间戳丢帧。根因是FFmpeg zoompan慢速裁切坐标/色度对齐取整，原先2倍预放大仍无法消除跳阶。

scripts/render-promo.py改为Pillow逐帧浮点仿射/一次bicubic采样，保留亚像素坐标，使用连续缓入缓出；文字/装饰固定叠加，不随相机缩放。编码显式恒定帧率、每镜头120帧，最终验证960帧与24fps。原高清8步H3开场及音乐保留，生成开场的解码运动指标与旧版一致；本次修复针对代码运镜，不冒称去除了模型局部形变。

修正版40秒、1280×720、24fps、H.264/AAC，21078937字节。第2–7代码镜头的逐帧运动加速度RMS由0.6692降至0.02146像素（此检测口径降低96.79%），时间戳无倒退或长帧。Chrome真实播放与1.5/12.5/22.5/37.5秒seek解码无错误。两项实际像素回归测试验证亚像素平移单调无反向跳变、文字层固定；343/343 Node测试与npm run check通过。修正版通过原生Store事务/registerLibraryAsset保存并记录事件（超过现有HTTP base64上传容量，未修改上传限制），revision552，剧情/声音/UI/角色不变。

证据及新版：outputs/2026-11-14-promo/jitter-fix/heart-draft-trailer-smooth.mp4；before-audit.json、after-audit.json、comparison.json、camera-tests.log、video-browser-verification.json、library-receipt.json。旧版保留供比对。代码未提交或推送。

## PR 1 本地验收与章节开发计划（2026-11-14）

拉取PR #1（原head e3ae77b），审查并修复预设硬编码样式覆盖自定义主题、审计忽略实际对白面板、显式文字色被!important覆盖、视觉检查页空白及窄屏控件挤压。原生预设在600px以内使用三列标题菜单和44px横向HUD；独立播放器为阅读保留高度并分开分支选项，旧作品无预设时不套用新布局。全局图片skin保持优先。

349/349 Node测试、npm run check和git diff --check通过。Chrome验收五预设10个检查页组合与6个实际导出案例，覆盖1280×720、1920×1080、390px窄屏、长台词/选项/设置/存档菜单和快存快读；无脚本异常、无外部HTTP请求，主题/元素字色/图片skin计算样式符合配置。

在隔离副本使用现有gemini-4-carbon完成两轮真实UI制作：选预设并读回审计；收到外部截图反馈后把菜单移到封面右侧留白。未生成新媒体，未改正式作品，原样本哈希保持一致。此结果不等于助手具有自动视觉理解，也不证明跨模型审美优势；usage零值不作为免费证据。范围、复验和证据见[验收记录](PR1-UI-VALIDATION.md)。

新增[沉浸角色扮演与章节发行开发计划](PLAN-IMMERSIVE-EPISODES.md)，将即时互动、可恢复回合、章节冻结/独立分发和剧集链接归档设为主线，传统制作能力按依赖补齐；小说改编非主目标。明确章节待续不等于世界线ending，内置体验先行、外部包系统后置。除UI-01外均为规划，不冒称已实现。



## pi 供应商、章节规则与玩法面板（2026-11-14）

本地 pi 目录从仅自定义 models.json 扩展到 SDK 可用目录、配置供应商和本地缓存模型；有超时、短缓存与配置变化失效，支持配置的 CLI。Windows Vertex 复用已有 gcloud ADC/活动项目，凭据不返回前端、不复制进工程。模型下拉标明供应商并增加刷新。服务的 --use-env-proxy / --no-use-env-proxy 传递到 SDK 和 CLI 子进程；模型报错按网络、权限、额度、型号归类，不回退演示输出，远端失败不再触发无效工具修复重试。本机发现18模型，其中16个Vertex；使用正式服务环境的合成数据实测 Vertex gemini-4-hydrogen 成功完成1次只读工具调用。不声称全部目录模型均已真实调用。

章节成为 scene.chapter/chapterEnd 数据，贯通助手写镜头、连续序列、手写表单、生成和导入提示词、读回、剧本文档分章标题及JSON往返。规则以完整叙事单元优先，通常4–9镜、尽量不超过10；未闭合的冲突不机械切断，超长章节提示复核。没有自动重写现有作品；真实长篇生成的章节质量尚未独立评审。

状态面板改为独立全宽「玩法与数值机制」，移除重复剧本、舞台监视器、工程存储及播放位置信息。可选同时添加多个数值、enter/choice变化规则、all/any组合阈值、目标世界线/镜头或命名结局，含显示开关、范围限制、规则启停与优先级。HTTP和game_mechanics共用engine修订事务及持久事件；game_inspect mechanics/chapters可读回；工程包校验配置和引用。发布预览与HTML共用确定性求值器、数值HUD、跨路线存档和结局界面；数值跳转目标加入导出可达闭包。

验证：363/363 Node测试、npm run check、git diff --check通过；覆盖多系统增减/设值/夹取、组合条件、坏引用、权限与过期修订、包往返、章节JSON保留、数值专属选项、结局、跨路线读档与新游戏、重绘去重及Windows认证环境优先级。浏览器仅在14312数据副本操作，验证双数值添加、变化规则、组合条件保存、独立状态页，无正式作品数据修改。证据：outputs/2026-11-14-gameplay/status-panel.png、tests.log、check.log、vertex-smoke.json、main-service.json。新机制仅用于原生镜头的发布预览/HTML；外部源文件工程和其他引擎运行时未移植。不将单次只读工具连接实测等同完整作品生成效果验证。

NovelAI 协议依据为 [官方 API Schema](https://image.novelai.net/docs/doc.json)、[官方 Effort 文档](https://docs.novelai.net/en/image/effort/) 和 [NekoAI-JS 参数序列化](https://github.com/Nya-Foundation/NekoAI-JS/blob/main/src/utils/metadata-utils.ts)。本项目按协议独立实现适配。

## OrgOS 外部试玩验收（2026-11-23）

新增可选命令 `npm run verify:orgos-relay`，以 Galhub 当前提交调用 Foundation 复核《山口中继站》的两版离线导出。在主线 `82cf454` 上，断网重开及快读后四次结局均符合预期。开发分支可用同一命令回归。接入写入审批与回执对账列入后续 D2.1。[兼容记录、前置环境与复跑命令](ORGOS-RELAY-INTEGRATION.md)
