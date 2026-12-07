<p align="center">
  <img src="docs/social/media/hero-banner.jpg" alt="Agentic-Galhub — 开源本地优先 AI 二次元视觉小说工作台与作品广场" width="100%" />
</p>

<h1 align="center">Agentic-Galhub</h1>

<p align="center">
  <strong>把一次心动 Roleplay，直接演成有配音、多结局、断网可玩的单文件 Galgame。</strong><br />
  开源、本地优先的二次元视觉小说创作工作台 &amp; 暗夜 / 晴昼双主题作品广场。<br />
  纯 Node.js（&ge; 22）原生 ESM &middot; 零数据库 &middot; 零前端构建 &middot; 实测 <strong>12G 显存</strong> 稳跑全流程 &middot; 自由接入各类第三方 API。
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp;&middot;&nbsp;
  <strong>简体中文</strong> &nbsp;&middot;&nbsp;
  <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>&#127760; 线上广场 &amp; 插件市场</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>&#127916; 观看宣传与实录视频</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#plugins"><strong>&#129513; 插件生态与开发规范</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>&#128640; 快速开始</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="docs/COMMUNITY-PREVIEW.md"><strong>&#128214; 玩家与作者教程</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="LICENSE"><strong>&#9878;&#65039; Apache-2.0</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>578 / 578 自动测试通过</code> &nbsp;
  <code>RTX 4070 Ti 12GB 实测</code> &nbsp;
  <code>中英日三语界面与配音</code> &nbsp;
  <code>13 套内置 UI 预设</code> &nbsp;
  <code>22 款官方插件</code> &nbsp;
  <code>单文件离线 HTML</code>
</p>

**[下载 Windows x64 正式版 v0.2.0](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)** · QQ 交流群 **1134051085** · [加入 Discord](https://discord.gg/69X9ZbBt)

素材修改后会生成可预览的新状态，可以从任一已保存状态分叉或回退，导出成品时可附带工作流 JSON。[项目 MCP 接入](docs/PROJECT-MCP.md)可为外部 CLI 助手签发按工程限定、可撤销的连接。

---

> **零安装、免显卡立即体验：** 直接访问统一的 **[线上作品广场与插件市场](https://galhub-catalog-601687902275.us-central1.run.app/community)**（[直达插件市场 &nearr;](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)）免费试玩精选作品或获取扩展插件，也可双击本仓库 [`examples/acg-showcase/`](examples/acg-showcase/) 下的 `.html` 断网畅玩（入门示例见 [`examples/fog-radio/`](examples/fog-radio/)）。

---

<a id="videos"></a>

## &#127916; 宣传片与全流程实录

三部成片均采用 **PyTorch CUDA `float32` 亚像素双三次重采样**（彻底消除 `zoompan` 缩放抖动，`30 fps` `H.264 High` / `BT.709` / `-14 LUFS`），全片使用真实 C 端工作台录屏，包含**无旁白遮挡的中 / 英 / 日三语角色实机原声对比**、游戏内全套三语界面切换以及**统一社区插件市场（21 款官方插件）**实录。点击封面即可在线预览或下载：

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="横屏完整功能演示（1080p，04:08）" width="100%" />
      </a>
      <br />
      <strong>横屏完整功能演示（16:9）</strong><br />
      <sub><code>04:08</code> &middot; <code>1920&times;1080</code> &middot; <code>40.3 MB</code> &middot; <code>-14.1 LUFS</code></sub><br />
      <sub>沉浸模式 &amp; <code>/meta</code>、实机中英日三语全套 UI 与原声对比、节点世界线、12G 显存 + API、4 插件 + 8 皮肤、长程标杆与三语统一广场 / 21 款插件市场。</sub><br />
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">查看 MP4</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4?raw=true">直接下载</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.zh-CN.srt">中文字幕 SRT</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">
        <img src="docs/social/media/video-thumb-makingof.jpg" alt="《魔药店打烊后》从零全流程实录纪录片（1080p，02:11）" width="100%" />
      </a>
      <br />
      <strong>从零全流程实录纪录片</strong><br />
      <sub><code>02:11</code> &middot; <code>1920&times;1080</code> &middot; <code>23.2 MB</code> &middot; <code>-13.6 LUFS</code></sub><br />
      <sub>仿《精灵幻想》流程，<strong>零预设角色</strong>实时录制新作《魔药店打烊后》（RTX 4070 Ti 12GB 稳跑 23/23 任务），含真实遇错即修闭环。</sub><br />
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">查看 MP4</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4?raw=true">直接下载</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.zh-CN.srt">中文字幕 SRT</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="竖屏社交平台宣传短片（9:16，02:14）" width="100%" />
      </a>
      <br />
      <strong>竖屏社交宣传短片（9:16）</strong><br />
      <sub><code>02:14</code> &middot; <code>1080&times;1920</code> &middot; <code>26.7 MB</code> &middot; <code>-14.3 LUFS</code></sub><br />
      <sub>适配 B 站 / 小红书 / 抖音 / YouTube Shorts &mdash; 白霜与陆沉舟开场拉扯、实机三语 UI + 日/英 CV 原声、轻玩法换肤与手机端广场 / 插件市场。</sub><br />
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">查看 MP4</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4?raw=true">直接下载</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.zh-CN.srt">中文字幕 SRT</a>
    </td>
  </tr>
</table>

> 早期基础教学归档：[《雾频来信》完整操作教程](docs/media/fog-radio/GalHub-Fog-Radio-Tutorial.mp4) &middot; [按功能查看实录与截图](docs/media/fog-radio/README.md)

---

## &#10024; 核心亮点

### 1. &#127917; 沉浸模式 Roleplay + `/meta` 导演指令（零预设直接开演）
不用先啃枯燥脚本。打开**沉浸模式**直接打字与角色自由拉扯，想改立绘表情、服装状态或镜头氛围，一句 **`/meta`** 导演指令当场重演。

告别传统 SDXL 抽卡换头问题，内置参照《精灵幻想》跑通的一致性管线：
`Krea 2 Turbo`（基础立绘与绘本风背景）&rarr; `RMBG-2.0`（自动透明抠图）&rarr; **`Qwen-Image 2.1 Turbo INT8`**（像素锁定表情差分、原生 RGBA 全身透明换装/浸湿差分、多图参考 16:9 双人结局 CG）&rarr; `BreezeTTS2`（中文配音）+ `Irodori-TTS-v4.1-Anime`（日语动画声优）&rarr; `Stable Audio 3`（音效）&rarr; `YuE2`（原创纯器乐配乐）。

<p align="center">
  <img src="docs/social/media/feat-potion-diff.jpg" alt="零预设建角 -> 像素锁定脸红 -> /meta 魔药浸湿透明差分 -> 双人 16:9 结局 CG" width="100%" />
</p>
<p align="center">
  <sub>《魔药店打烊后》本机 RTX 4070 Ti 12GB 实机产出：原创基础立绘 &rarr; 像素锁定羞红差分 &rarr; <code>/meta</code> 原生 RGBA「魔药浸湿」完整全身差分 &rarr; 两张多图参考 16:9 双女主结局 CG。</sub>
</p>

---

### 2. &#128483;&#65039; 全套中 / 英 / 日三语界面、字幕与配音实时混搭
工作台、社区广场与插件市场（支持 `简中 / English / 日本語` 及可安装多语言包），以及**前 5 部示范作品离线 HTML** 均原生支持**全套界面、字幕与声优音轨独立切换**，内置 6 组一键混搭预设（**`中字中配`** / **`中字日配`** / **`中字英配`** / **`日字日配`** / **`EN / EN`** / **`EN / JP`**），断网照常秒切。

- 点击**标题页右上角**或**对白框右上角**浮动 **`#lang-toggle`** 芯片（与左侧名牌同基线对齐），或进入 `设置 &rarr; 阅读 / 声音`，立即同步切换**全套 UI 与内容**：标题/副标题（`titleVariants` / `subtitleVariants`）、6 枚标题按钮、对白、人名、地点、结局、选项、11 枚底栏 HUD 按钮、玩法 `✦ 风格` 换肤浮层、存档/读档、回想、鉴赏、制作名单（`creditsVariants`）与实时重绘的设置面板，并即时重播对应声优音轨（中文/英语 `BreezeTTS2` + 日语 `Irodori-TTS-v4.1-Anime`；英语脚本由本机 `pi / openai/gpt-6.2-sol` 完成本地化）。
- 单语作品自动隐藏语言入口，界面零冗余。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-en.jpg" alt="《魔药店打烊后》实时切换英语全套界面、11 键底栏与 6 组混搭预设" width="100%" />
      <sub><strong><code>velvet-gilt</code> + 实时「EN / EN」</strong> &mdash; 6 组混搭语言浮层展开，全套 11 枚鎏金底栏按钮（<code>Q.Save</code> &hellip; <code>Config</code> &hellip; <code>Full</code>）与对白同步切为英语。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="《魔药店打烊后》实时切换日字日配与日语预设 HUD" width="100%" />
      <sub><strong><code>velvet-gilt</code> + 实时「日 / 日配」</strong> &mdash; 同一离线 HTML 一键切至日语字幕、<code>Irodori-TTS</code> 配音与日语底栏按钮。</sub>
    </td>
  </tr>
</table>

---

### 3. &#127912; 13 套内置成熟 Galgame UI 设计预设（桌面 + 竖屏自适应）
内置五大类共 **13 套原创 Galgame 视觉预设**（偏可爱、偏高级、偏中性、偏诡异、题材经典，覆盖亮 / 暗双极性），配套 `auditGalgameUIDesign()` 几何与 WCAG 对比度预检，以及 `<= 600px` 移动端自动 3&times;2 底部菜单坞。以下 5 部示范作按各自封面构图与色温匹配了 5 套不同预设，全部零遮挡人物面部：

<table>
  <tr>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-potion.jpg" alt="velvet-gilt 丝绒鎏金标题页" width="100%" />
      <sub><code>velvet-gilt</code> &middot; 丝绒鎏金（暗）</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-nine.jpg" alt="soft-romance 暮色蔷薇标题页" width="100%" />
      <sub><code>soft-romance</code> &middot; 暮色蔷薇（暗）</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-crimson.jpg" alt="ink-noir 纸墨叙事标题页" width="100%" />
      <sub><code>ink-noir</code> &middot; 纸墨叙事（暗）</sub>
    </td>
  </tr>
  <tr>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-neon.jpg" alt="sugar-ribbon 奶霜丝带亮调标题页" width="100%" />
      <sub><code>sugar-ribbon</code> &middot; 奶霜丝带（亮）</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-starrail.jpg" alt="graphite-slate 石墨中立标题页" width="100%" />
      <sub><code>graphite-slate</code> &middot; 石墨中立（暗）</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/feat-immersive-live.jpg" alt="沉浸模式实录界面" width="100%" />
      <sub>沉浸模式实录 &middot; 避让眼部选项条</sub>
    </td>
  </tr>
</table>

---

### 4. &#127918; 4 款零代码轻玩法插件 + 8 套亮暗皮肤实时换肤
不止纯文字！四款 `v1.1.0` 轻玩法面板全部对齐成熟 Galgame 美学（保留 `v1.0.0` 向后兼容，Chromium 跨亮暗背景 **70/70 项 WCAG AA 对比度通过**，`5.42:1`&ndash;`17.4:1`）。作者可在工作台预设，玩家也能在游玩中途点右上角 **`&#10022; 风格`** 实时切换 **8 套亮暗皮肤**、**4 种避让立绘布局**（靠左 / 居中 / 靠右 / 紧凑）、**6 种边框雕饰**与不透明度，不丢失当前玩法进度。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-puzzle.jpg" alt="investigation-puzzle 书房搜证插件" width="100%" />
      <sub><strong><code>investigation-puzzle@1.1.0</code></strong> &mdash; 可交互平面图热点搜证与证据组合（<code>noir-dossier</code> 绯夜档案）。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-skins.jpg" alt="8 套皮肤实时自定义浮层" width="100%" />
      <sub><strong>实时 <code>&#10022; 风格</code> 浮层</strong> &mdash; 8 套亮暗皮肤、边框雕饰、左右站位与透明度即时生效。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-slg.jpg" alt="light-slg 轻策略调度插件" width="100%" />
      <sub><strong><code>light-slg@1.1.0</code></strong> &mdash; 三晚经营排班与数值结算（<code>sugar-ribbon</code> 亮调奶霜丝带）。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-holdout.jpg" alt="turn-holdout 回合制守点插件" width="100%" />
      <sub><strong><code>turn-holdout@1.1.0</code></strong> &mdash; 双人小队 AP 三回合攻防对抗（<code>astral-tactical</code> 星轨战术）。</sub>
    </td>
  </tr>
</table>

---

### 5. &#128376;&#65039; 剧情与世界线节点图：快做轻量 AVG &harr; 长程打磨精品
沉浸模式里聊偏了，随时打开历史回放跳回任意镜头分出新世界线；切回制作台即可在**可视化节点图**上缩放画布、拖拽连线、框选成组、校验多结局路由。同一套事件日志工程，既能几分钟快速导出轻量短篇，也能长程精修三线全配音大作。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-node-graph.jpg" alt="工作台剧情与世界线节点图" width="100%" />
      <sub><strong>世界线节点图</strong> &mdash; 《魔药店打烊后》真实双线 4 路由分叉，点击节点同步右侧舞台监视器。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-heart-draft.jpg" alt="《回车之前的心跳草稿》非官方同人长程标杆" width="100%" />
      <sub><strong>长程精品标杆</strong> &mdash; 《回车之前的心跳草稿》（非官方、非商业同人作品，3 条完整路线、28 镜头位、96 句日语配音；标题页保留 ZipZipPipe、上善无形、立绘制作改动及原帖许可署名）。</sub>
    </td>
  </tr>
</table>

---

### 6. &#127760; 统一双主题作品广场、插件市场 &amp; 单文件离线分发
完成作品一键导出为**单个自包含 `.html` 文件**（三语配音短篇 `2.58&ndash;11.7 MB`，回放零模型调用，手机/断网均可直接打开收藏）。社区页面在同一入口下整合了 **「作品广场」** 与 **「插件市场」**（`?tab=plugins`），提供**暗夜剧场**与**晴昼画册**一键切换、Hero 缩略图坞、分类筛选、个人账号、点赞收藏、**保留原分享链接的新版投稿**、作品与插件统一投稿管理与随时撤回。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/plaza-dark.jpg" alt="线上 Cloud Run 作品广场暗夜剧场主题" width="100%" />
      <sub><strong>暗夜剧场（默认深色）</strong> &mdash; 线上 Cloud Run 8 部精选实拍。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/plaza-light.jpg" alt="线上 Cloud Run 作品广场晴昼画册浅色主题" width="100%" />
      <sub><strong>晴昼画册（浅色切换）</strong> &mdash; 零外链 CDN / 零第三方字体。</sub>
    </td>
  </tr>
</table>

---

### 7. &#128268; 开放内容生成生态：第三方 API 自由接入 + 12G 显存本地稳跑

| 生产环节 | 第三方云端 API（按功能独立路由） | 本机 ComfyUI 实测管线（`RTX 4070 Ti 12GB`） |
| --- | --- | --- |
| **剧情 / 对白大模型** | 任意 OpenAI 兼容接口、`pi`（`Gemini` / `Claude` / `GPT`）等 | 本地 OpenAI 兼容推理服务 |
| **基础立绘与背景** | 可按需接入第三方绘图 API（如 GPT-Image / Gemini） | `Krea 2 Turbo` + `RMBG-2.0` 自动透明抠图 |
| **差分与一致性 CG** | 支持自定义图生图 / 编辑工作流 | `Qwen-Image 2.1 Turbo INT8`（像素锁定差分 &amp; 原生 RGBA 透明） |
| **角色多语配音** | 第三方 TTS API | `BreezeTTS2`（中文音色克隆）+ `Irodori-TTS-v4.1-Anime`（日语声优） |
| **音效与纯器乐配乐** | 第三方音频 / 音乐 API | `Stable Audio 3`（音效）+ `YuE2`（原创纯器乐） |
| **成品导出与游玩** | **零模型调用** &mdash; 密钥严格仅存服务端 | **0 显存占用** &mdash; 任意现代浏览器断网畅玩 |

---

<a id="plugins"></a>

## &#129513; 内置与可选插件生态 &amp; 自定义插件开发规范

> 全部在线示范作品请直接前往 **[线上作品广场](https://galhub-catalog-601687902275.us-central1.run.app/community)** 浏览试玩（离线 `.html` 与可编辑 `.galgame` 工程包存放于 [`examples/acg-showcase/`](examples/acg-showcase/) 与 [`examples/fog-radio/`](examples/fog-radio/)）。在同一社区页顶部切换 **[插件市场](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)**，即可下载官方 `.galhub-plugin` 扩展包、上传自定义插件包或分享开源 GitHub 仓库。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-market.jpg" alt="合并后的社区插件市场：支持官方可选包、内置模块、社区上传 .galhub-plugin 与 GitHub 开源仓库" width="100%" />
      <sub><strong>统一社区插件市场</strong> &mdash; 同屏展示官方 SHA-256 扩展包、内置可选标识、社区上传的 <code>.galhub-plugin</code> 与 GitHub 开源仓库外链。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-studio-plugins.jpg" alt="升级后的工作台插件管理页面：双列网格、分类计数、搜索与一键直达社区插件市场" width="100%" />
      <sub><strong>工作台插件管理页</strong> &mdash; 全皮肤自适应双列网格、分类 / 安装状态筛选与搜索、一键直达 <code>/studio?tab=plugins</code> 及管理员显式确认导入。</sub>
    </td>
  </tr>
</table>

### 官方插件全景（共 `22` 款 &middot; `Engine API v1`）

#### 内置可选插件（`resources/plugins/`，共 `7` 款 &mdash; 随桌面版内置，工作台一键启停）

| 插件 ID | 版本 | 分类 | 能力 ID | 功能说明 |
| --- | :-: | --- | --- | --- |
| `signal-calibration` | `1.1.0` | 轻玩法 | `gameplay.calibration` | 进度与行动调频小游戏（`gameplay/v1` + 8 套皮肤） |
| `investigation-puzzle` | `1.1.0` | 轻玩法 | `gameplay.investigation` | 可交互平面图热点搜证与线索合成（`gameplay/v1` + 8 套皮肤） |
| `light-slg` | `1.1.0` | 轻玩法 | `gameplay.light-slg` | 多回合资源 / 经营排班调度（`gameplay/v1` + 8 套皮肤） |
| `turn-holdout` | `1.1.0` | 轻玩法 | `gameplay.holdout` | 回合制 AP 小队攻防对抗（`gameplay/v1` + 8 套皮肤） |
| `image-refinery` | `1.0.1` | 素材处理 | `asset.image-edit` | 裁片 / 魔棒 / 套索精修并保存 PNG（*仅限官方发行包*） |
| `media-trim` | `1.0.0` | 素材处理 | `asset.media-trim` | 音视频试听预览并截取 WAV / MP4（*仅限官方发行包*） |
| `native-portrait-crop` | `1.0.0` | 素材处理 | `portrait.crop` | 角色制作面板内原生框选裁切立绘与头像区域 |

#### 随发行版提供的可选扩展包 (`extensions/`, 15)

| 分类 | 包含插件（`id@version` &rarr; 能力） |
| --- | --- |
| **创作增强（`4`）** | `studio-assistant@1.0.2`（`studio.assistant` 制作助手）、`prompt-enhancer@1.0.0`（`prompt.enhance` 提示词润色）、`live2d-studio@1.0.1`（`live2d.author` Live2D 动态立绘制作，含 `face_mesh/` 资源） · `project-mcp@1.1.0` (`project.mcp`) |
| **界面语言包（`3`）** | `locale-ja@1.0.2`（`studio.locale.ja` &middot; 日本語）、`locale-zh-tw@1.0.2`（`studio.locale.zh-tw` &middot; 繁體中文）、`locale-ko@1.0.2`（`studio.locale.ko` &middot; 한국어） |
| **媒体接口（`8`）** | `openai-media@1.0.0`（图像与语音）、`gemini-media@1.0.0`（生图）、`novelai@1.0.0`（生图与额度）、`elevenlabs@1.0.0`（语音 / 音效 / 音乐）、`fal@1.0.0`（队列）、`replicate@1.0.0`（队列）、`runway@1.0.0`（视频）、`custom-media@1.0.0`（自定义 HTTP 接口） |

### 自定义插件制作与发布规范

完整字段、安全规则与打包说明请阅读 **[`docs/PLUGIN-AUTHORING.md`](docs/PLUGIN-AUTHORING.md)**。`.galhub-plugin` 为 **UTF-8 JSON** 单文件包（上限 `32 MiB`，命名为 `<id>-<version>.galhub-plugin`）：

```json
{
  "manifest": {
    "id": "my-custom-plugin",
    "name": "我的自定义插件",
    "version": "1.0.0",
    "engineApiVersion": 1,
    "description": "简要说明插件用途与适配场景。",
    "platforms": ["*"],
    "capabilities": [{ "id": "authoring.my-custom", "name": "自定义能力" }]
  },
  "source": "export function activate(host) {\n  return {};\n}\n",
  "assets": {}
}
```

- **支持两种形态**：标准 ES 模块扩展（导出 `export function activate(host)`，离线语法检查）**或**声明式轻玩法包（`format: "gameplay/v1"`，提供 `<= 256 KiB`、`export default function <标识符>(` 开头且不含 `</script` 的 `playerSource` 或 `assets["player.mjs"]`）。官方扩展目录可通过 `node scripts/package-plugins.mjs ./dist/plugins` 一键打包。
- **双模式社区发布**（`?tab=plugins` &rarr; **发布插件**）：① 直接上传 **`.galhub-plugin` 插件包**（自动解析清单与 SHA-256，服务端二次校验并独立存于 `registry/plugins.json`）；② 提交 **`https://github.com/<owner>/<repo>`** 开源仓库链接（可选发行 Tag 与许可证，服务端零远程抓取 / 零 SSRF）。支持同 ID 迭代新版并在「我的投稿」中随时撤回。
- **安全与权限边界**：第三方插件禁止冒用 22 个官方插件 ID、`asset-processor/v1` 或保留能力（`studio.assistant` / `prompt.enhance` / `live2d.author` / `project.mcp` / `portrait.crop` / `asset.*`）。工作台导入接口 `POST /api/plugins/import` **仅限管理员**且必须勾选显式信任确认；从 `/studio?tab=plugins` 发送安装包**绝不静默自动执行**。官方扩展自动走 `PUT /api/plugins/:id` 校验官方 SHA-256。

---

<a id="quick-start"></a>

## &#128640; 快速开始

### 方式 A：零配置离线试玩
下载或克隆本仓库后，直接双击 `examples/acg-showcase/` 下的任意 `.html` 即可游玩，无需 Node.js、网络或独立显卡。

### 方式 B：从源码启动个人工作台与本机练习场（`Node.js >= 22`）

```bash
git clone https://github.com/222222222l/GalHub-Community.git
cd GalHub-Community
npm install
npm start          # 启动本地创作工作台（默认 http://127.0.0.1:4310）
```

启动**本机隔离社区练习场与插件市场**（自动预置示范作品与全部 22 款官方可选插件，控制台打印模拟邮箱验证码，关闭窗口自动清理临时数据）：

```bash
node scripts/community-practice.mjs
```

运行离线契约与全量测试（媒体/导出测试需 `PATH` 中包含 Python 3 与 FFmpeg）：

```bash
npm run check      # 静态与提示词离线契约检查
npm test           # Node 原生全量测试（578 项）
```

在不影响正式数据的隔离副本中进行交互验收：

```bash
node scripts/preview-copy.mjs 14320 .data-e2e --settings-from .data-e2e
```

> **Windows 免安装便携包：** 解压 Windows x64 发行包（见 Releases）后双击 `Start.cmd`（或 `Community-Practice.cmd`）。按启动窗口提示读取本机 Token 文件登录，可用被忽略的 `workspace.local.json` 自定义端口与数据目录。详见 [docs/INSTALL-WINDOWS.md](docs/INSTALL-WINDOWS.md)。

---

## &#127959;&#65039; 架构与工程约束

- `server/engine.mjs` 统一故事与编辑事件日志；编辑器与播放器只读取事件投影，完成上报前先持久化。
- `server/providers.mjs` 隔离语言模型协议；`server/comfy.mjs` 管理媒体生成队列、回执、取消、重试与素材去重。
- 纯 Node.js &ge; 22 原生 ESM / DOM + 文件存储，无数据库与前端打包步骤（`ssh2` 仅用于可选开发隧道）。
- 导出与回放**绝不调用模型**；外部模型或绘图失败保留真实状态，**绝不静默替换演示输出**。
- 密钥与管理员凭据严格保存在本机服务端认证目录或环境变量中，不进入导出包、浏览器 `localStorage`、测试或日志。
- 支持 **WebGAL** 源工程导入、关键帧时间线编辑与独立 ZIP 导出（首次运行 `npm run webgal:install`）及海报区域布局（[docs/IMAGE-LAYOUT.md](docs/IMAGE-LAYOUT.md)、[docs/WEBGAL-ADAPTATION-STATUS.md](docs/WEBGAL-ADAPTATION-STATUS.md)）。

---

## &#9989; 验证记录与已知边界

> GalHub Community v0.2.0 为 Windows 正式版。 [GitHub Release](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)

- **自动化测试**：`npm run check` 通过；`npm test` **578 / 578 通过**（`0` 失败、`0` 跳过）。
- **界面与对比度**：5 作 `auditGalgameUIDesign` **5 / 5（0 问题）**；`v1.1.0` 轻玩法插件跨亮暗背景 Chromium 审计 **70 / 70 项 WCAG AA 通过**（`5.42:1`&ndash;`17.4:1`）。
- **12G 显存实录证据**（《魔药店打烊后》，`RTX 4070 Ti 12GB` / `ComfyUI 0.47.0` / `pi / gemini-3.8-flash`）：**23 / 23** 项画面、语音与音效任务全部就绪；因本机未安装 `builtin-minimax-music3` 权重，4 次默认配乐任务如实返回 `HTTP 400 failed`（未静默替换，终版打包时显式导入原创 `YuE2` 纯器乐 BGM）。
- **实录中即时修复的真实缺陷**：语言/风格浮层 DOM 重建导致的点击冒泡误推进（`web/published-game.mjs`）、沉浸模式选项条遮挡双女主眼部（`web/immersive.css`）、以及预设 11 键 HUD 下浮动 `#lang-toggle` 联动。
- 切换到没有镜头的工程时，加载遮罩下可能短暂显示上个工程的背景。

---

## &#128218; 文档索引

- [玩家与作者社区教程 / 发布规范](docs/COMMUNITY-PREVIEW.md)
- [Windows 安装教程](docs/INSTALL-WINDOWS.md) &middot; [内测清单](docs/BETA-TEST-CHECKLIST.md) &middot; [Release 说明](docs/RELEASE.md)
- [实施与验收状态日志](docs/STATUS.md) &middot; [开发总计划](docs/DEVELOPMENT-PLAN.md)
- [访问控制](docs/ACCESS-CONTROL.md) &middot; [第三方接口](docs/THIRD-PARTY-API.md) &middot; [项目管理](docs/PROJECT-MANAGEMENT.md)
- [制作助手与 CLI](docs/STUDIO-AGENT.md) &middot; [开发约束 AGENTS.md](AGENTS.md) &middot; [云端试点运维](cloud/gcp/README.md)

---

## &#9878;&#65039; 开源许可与署名

原创 C 端应用代码、发行/练习脚本及《雾频来信》教学示例按 **[Apache-2.0](LICENSE)** 授权，具体范围、模型权重与第三方权利例外见 **[NOTICE](NOTICE)**。

本项目为独立原创实现；既有商业软件仅作交互参考，不归本项目所有。用户自行创作的作品保留各自的许可与署名条款。

---

<p align="center">
  <strong>这一次，心动由你执导 &mdash; 本地优先、完全开源、离线即玩。</strong><br />
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community">访问线上广场</a> &nbsp;&middot;&nbsp;
  <a href="README.md">English</a> &nbsp;&middot;&nbsp;
  <a href="README.ja.md">日本語版</a>
</p>
