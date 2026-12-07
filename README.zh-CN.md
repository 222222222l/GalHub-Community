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
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>&#127760; 线上作品广场（8 部即点即玩）</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>&#127916; 观看宣传与实录视频</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#catalog"><strong>&#127918; 在线 / 离线试玩</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>&#128640; 快速开始</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="docs/COMMUNITY-PREVIEW.md"><strong>&#128214; 玩家与作者教程</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="LICENSE"><strong>&#9878;&#65039; Apache-2.0</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>556 / 556 自动测试通过</code> &nbsp;
  <code>RTX 4070 Ti 12GB 实测</code> &nbsp;
  <code>中日双语双配</code> &nbsp;
  <code>13 套内置 UI 预设</code> &nbsp;
  <code>4 款轻玩法插件</code> &nbsp;
  <code>单文件离线 HTML</code>
</p>

---

> **零安装、免显卡立即体验：** 直接访问 **[线上作品广场](https://galhub-catalog-601687902275.us-central1.run.app/community)** 在浏览器中免费试玩全部 **8 部精选作品**（支持桌面与手机端），或双击本仓库 [`examples/acg-showcase/`](examples/acg-showcase/) 下的任意 `.html` 断网畅玩。

---

<a id="videos"></a>

## &#127916; 宣传片与全流程实录

三部成片均采用 **PyTorch CUDA `float32` 亚像素双三次重采样**（彻底消除 `zoompan` 缩放抖动，`30 fps` `H.264 High` / `BT.709` / `-14 LUFS`），全片使用真实 C 端工作台录屏，并包含**无旁白遮挡的中文 / 日语动画声优实机音轨对比**。点击封面即可在线预览或下载：

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="横屏完整功能演示（1080p，03:59）" width="100%" />
      </a>
      <br />
      <strong>横屏完整功能演示（16:9）</strong><br />
      <sub><code>03:59</code> &middot; <code>1920&times;1080</code> &middot; <code>39.7 MB</code> &middot; <code>-14.0 LUFS</code></sub><br />
      <sub>沉浸模式 &amp; <code>/meta</code>、实机中日双配对比、节点世界线、12G 显存 + 第三方 API、4 款插件 + 8 套皮肤、长程标杆与真实线上广场。</sub><br />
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
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="竖屏社交平台宣传短片（9:16，01:59）" width="100%" />
      </a>
      <br />
      <strong>竖屏社交宣传短片（9:16）</strong><br />
      <sub><code>01:59</code> &middot; <code>1080&times;1920</code> &middot; <code>23.9 MB</code> &middot; <code>-14.2 LUFS</code></sub><br />
      <sub>适配 B 站 / 小红书 / 抖音 / YouTube Shorts &mdash; 白霜与陆沉舟开场拉扯、实机日语 CV、轻玩法换肤与手机端广场。</sub><br />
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

### 2. &#128483;&#65039; 原生多语言字幕 &amp; 中日双配音轨实时混搭
导出的单文件离线 HTML 原生内置 **字幕与配音音轨独立切换**，支持 **`中字中配`** / **`中字日配`** / **`日字日配`** 一键预设，断网照常秒切。

- 点击对白框右上角浮动 **`#lang-toggle`** 芯片（与左侧角色名牌同基线对齐）或进入 `设置 &rarr; 阅读 / 声音`，立即同步切换对白、说话人名、标题、地点、结局、选项与全部 11 枚预设 HUD 按钮文案，并即时重播对应声优音轨。
- 单语作品自动隐藏语言入口，界面零冗余。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="《魔药店打烊后》实时切换日字日配与日语预设 HUD" width="100%" />
      <sub><strong><code>velvet-gilt</code> + 实时「日 / 日配」</strong> &mdash; 语言浮层展开，全套 11 枚鎏金底栏按钮自动本地化为日语。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-neon-zh.jpg" alt="《霓虹夜班》亮调奶霜丝带主题与浮动语言芯片" width="100%" />
      <sub><strong><code>sugar-ribbon</code>（亮调）+「中 / 中配」</strong> &mdash; 草莓奶霜胶囊名牌、对白框、浮动切换键与底栏风格完全统一。</sub>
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
      <sub><strong>长程精品标杆</strong> &mdash; 《回车之前的心跳草稿》（非官方非商业同人，3 条完整路线、28 镜头位、96 句日语配音）。</sub>
    </td>
  </tr>
</table>

---

### 6. &#127760; 双主题社区作品广场 &amp; 单文件离线分发
完成作品一键导出为**单个自包含 `.html` 文件**（双配短篇 `2.2&ndash;10.4 MB`，回放零模型调用，手机/断网均可直接打开收藏）。改版后的作品广场提供**暗夜剧场**与**晴昼画册**一键切换、Hero 缩略图坞、分类筛选、个人账号、点赞收藏、**保留原分享链接的新版投稿**与随时撤回。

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

<a id="catalog"></a>

## &#127918; 精选可玩作品目录

### 新增 5 部中日双配示范作品（仓库内置离线版 + 线上即点即玩）

以下全部作品均位于 `examples/acg-showcase/`，同时提供**自包含离线 `.html`** 与**可导入精修的 `.galgame` 工程包**，内置「中字中配 / 中字日配 / 日字日配」实时切换与独立 UI 预设：

| # | 作品 | 类型与简介 | 配音 | UI 预设 &amp; 插件 | 离线文件 / 工程包 | 在线试玩 |
| :-: | --- | --- | --- | --- | --- | :-: |
| 01 | **《魔药店打烊后：请负责喝下这瓶真话水》** | 奇幻轻喜剧 &middot; **零预设角色**全流程沉浸实录（傲娇精灵芙蕾雅 &times; 腹黑魅魔莉莉丝，双结局） | `zh/ja` <br /><sub>9 中 + 9 日</sub> | `velvet-gilt` <br /><sub>`/meta` 魔药浸湿差分</sub> | [HTML (`10.37 MB`)](examples/acg-showcase/potion-after-hours/potion-after-hours.html) <br />[`.galgame` (`30.69 MB`)](examples/acg-showcase/potion-after-hours/potion-after-hours.galgame) | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/1c1abcf41b0683a34776d04e24ad6d60) |
| 02 | **《打烊后九分钟》** | Galgame &middot; 暴雨停电黑胶酒馆，高冷反差女店长白霜双结局拉扯 | `zh/ja` <br /><sub>4 中 + 4 日</sub> | `soft-romance` <br /><sub>`signal-calibration@1.1`</sub> | [HTML (`2.71 MB`)](examples/acg-showcase/nine-minutes/nine-minutes.html) <br />[`.galgame` (`1.90 MB`)](examples/acg-showcase/nine-minutes/nine-minutes.galgame) | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/e9410b9977a290c74c386beb35217c93) |
| 03 | **《绯色禁令：23:59》** | 恋爱与乙女 &middot; 60 秒顶层书房搜证，禁欲上司陆沉舟共犯真结局 | `zh/ja` <br /><sub>3 中 + 3 日</sub> | `ink-noir` <br /><sub>`investigation-puzzle@1.1`</sub> | [HTML (`2.21 MB`)](examples/acg-showcase/crimson-protocol/crimson-protocol.html) <br />[`.galgame` (`1.57 MB`)](examples/acg-showcase/crimson-protocol/crimson-protocol.galgame) | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/d27907f05c985dfd8c7d5fb297cc434a) |
| 04 | **《霓虹夜班：心动营业中》** | 叙事 RPG &middot; 兔耳看板娘星野蜜，三晚赛博甜品屋轻策略经营排班 | `zh/ja` <br /><sub>4 中 + 4 日</sub> | `sugar-ribbon`（亮） <br /><sub>`light-slg@1.1`</sub> | [HTML (`2.75 MB`)](examples/acg-showcase/neon-shift/neon-shift.html) <br />[`.galgame` (`1.98 MB`)](examples/acg-showcase/neon-shift/neon-shift.galgame) | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/40d7cd3153a1bbf7691f0b609c0be718) |
| 05 | **《星轨防线：零点誓约》** | 互动影游 &middot; 与冷艳舰长绯夜并肩三回合 AP 轨道守点对抗 | `zh/ja` <br /><sub>4 中 + 4 日</sub> | `graphite-slate` <br /><sub>`turn-holdout@1.1`</sub> | [HTML (`2.51 MB`)](examples/acg-showcase/starrail-holdout/starrail-holdout.html) <br />[`.galgame` (`1.86 MB`)](examples/acg-showcase/starrail-holdout/starrail-holdout.galgame) | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/d41070e397b3b695c3f40c517373fc58) |

### 线上广场保留的高完成度作品

| # | 作品 | 说明与署名 | 体积 | 在线试玩 |
| :-: | --- | --- | :-: | :-: |
| 06 | **《回车之前的心跳草稿》** | 长程标杆：3 条路线、28 个镜头位、96 句日语配音。**非官方、非商业同人作品**，标题页保留 ZipZipPipe、上善无形、立绘制作改动及原帖许可署名。 | `29.14 MB` | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/24679d372810c91fe8da450cb07b79c7) |
| 07 | **《壶中问道》** | 角色一致性电影风短篇 &middot; 6 幅分镜、12 句普通话配音、双结局 | `21.74 MB` | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/1a2d76b81103f6d0a67843763d612b04) |
| 08 | **《今晚不用看时间》** | 欧·亨利《麦琪的礼物》现代改编 &middot; 6 幅分镜、14 句普通话配音 | `23.75 MB` | [**立即开演 &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/b500e91139619ce0341e80d0f8041cb0) |

> **经典入门教学包：** [`examples/fog-radio/`](examples/fog-radio/)（《雾频来信》）提供极简双结局 Apache-2.0 工程、可编辑 JSON 剧本与固定 ComfyUI 工作流（`dawn.api.json`）。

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

启动**本机隔离社区练习场**（自动预置 5 部双配示范作 + 《雾频来信》，控制台打印模拟邮箱验证码，关闭窗口自动清理临时数据）：

```bash
node scripts/community-practice.mjs
```

运行离线契约与全量测试（媒体/导出测试需 `PATH` 中包含 Python 3 与 FFmpeg）：

```bash
npm run check      # 静态与提示词离线契约检查
npm test           # Node 原生全量测试（556 项）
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

> **本项目为持续开发的社区预览版**，不将单次联调或自动测试通过数等同于商业生产就绪。完整按日期记录见 [docs/STATUS.md](docs/STATUS.md)。

- **自动化测试**：`npm run check` 通过；`npm test` **556 / 556 通过**（`0` 失败、`0` 跳过，`14.98s`）。
- **界面与对比度**：5 作 `auditGalgameUIDesign` **5 / 5（0 问题）**；`v1.1.0` 轻玩法插件跨亮暗背景 Chromium 审计 **70 / 70 项 WCAG AA 通过**（`5.42:1`&ndash;`17.4:1`）。
- **12G 显存实录证据**（《魔药店打烊后》，`RTX 4070 Ti 12GB` / `ComfyUI 0.47.0` / `pi / gemini-3.8-flash`）：**23 / 23** 项画面、语音与音效任务全部就绪；因本机未安装 `builtin-minimax-music3` 权重，4 次默认配乐任务如实返回 `HTTP 400 failed`（未静默替换，终版打包时显式导入原创 `YuE2` 纯器乐 BGM）。
- **实录中即时修复的真实缺陷**：语言/风格浮层 DOM 重建导致的点击冒泡误推进（`web/published-game.mjs`）、沉浸模式选项条遮挡双女主眼部（`web/immersive.css`）、以及预设 11 键 HUD 下浮动 `#lang-toggle` 联动。
- **已知轻微现象**：切换到 0 镜头空工程进入沉浸模式时，首幕落盘前的加载遮罩下会短暂保留上一工程的 SVG `#bg`；线上修订 `galhub-catalog-00013-hdk` 托管 8 部作品（8/8 封面 `HTTP 200` 有效 JPEG），人工验收状态按仓规记录为待验收。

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
