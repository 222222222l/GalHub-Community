<p align="center">
  <img src="docs/social/media/hero-banner.jpg" alt="Agentic-Galhub" width="100%" />
</p>

<h1 align="center">Agentic-Galhub</h1>

<p align="center">
  <strong>聊着天，就能把脑洞演成带配音、多结局的离线 Galgame。</strong><br />
  开源、本地优先的 AI 二次元互动叙事工作台、作品广场与插件市场。
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp;&middot;&nbsp;
  <strong>简体中文</strong> &nbsp;&middot;&nbsp;
  <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>线上广场</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins"><strong>插件市场</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>宣传视频</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#features"><strong>核心功能</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#plugins"><strong>插件生态</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>快速开始</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>12G 显存本地可跑</code> &nbsp;
  <code>支持任意第三方 API</code> &nbsp;
  <code>中 / 英 / 日三语</code> &nbsp;
  <code>单文件离线 HTML</code> &nbsp;
  <code>Apache-2.0</code>
</p>

<p align="center">
  <a href="https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0"><strong>下载 Windows x64 正式版 v0.2.0</strong></a>
  &nbsp;&middot;&nbsp;
  QQ 交流群：<strong>1134051085</strong>
  &nbsp;&middot;&nbsp;
  <a href="https://discord.gg/69X9ZbBt"><strong>加入 Discord</strong></a>
</p>

> **零安装立即体验：** 前往 **[线上广场与插件市场](https://galhub-catalog-601687902275.us-central1.run.app/community)** 直接试玩示范作品或下载扩展插件，也可双击 [`examples/acg-showcase/`](examples/acg-showcase/) 下的 `.html` 离线游玩（极简入门包见 [`examples/fog-radio/`](examples/fog-radio/)）。

---

<a id="videos"></a>

## 🎬 宣传视频

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="完整功能演示" width="100%" />
      </a><br />
      <strong>完整功能演示（16:9 · 04:08）</strong><br />
      <sub>沉浸模式、<code>/meta</code> 导演指令、三语界面与配音切换、节点世界线、轻玩法插件与社区市场。</sub><br />
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">在线看</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4?raw=true">下载</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.zh-CN.srt">字幕</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">
        <img src="docs/social/media/video-thumb-makingof.jpg" alt="从零全流程实录" width="100%" />
      </a><br />
      <strong>从零全流程实录（16:9 · 02:11）</strong><br />
      <sub>零预设角色，在 12G 显存本机从第一句对话做到双结局带配音成品的完整过程。</sub><br />
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">在线看</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4?raw=true">下载</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.zh-CN.srt">字幕</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="竖屏宣传短片" width="100%" />
      </a><br />
      <strong>竖屏宣传短片（9:16 · 02:14）</strong><br />
      <sub>快节奏亮点剪辑：实机日/英配音对比、8 套插件换肤与手机端社区广场。</sub><br />
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">在线看</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4?raw=true">下载</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.zh-CN.srt">字幕</a>
    </td>
  </tr>
</table>

---

<a id="features"></a>

## ✨ 核心功能

### 1. 沉浸模式 Roleplay 与 `/meta` 导演指令
无需提前写完剧本或准备角色立绘。直接像聊天一样输入行动推进剧情与分支；随时用 `/meta` 导演指令调整表情、换装状态或画面氛围，同时保持角色五官与服装一致。

<p align="center">
  <img src="docs/social/media/feat-potion-diff.jpg" alt="角色一致立绘、表情差分、服装差分与结局 CG" width="100%" />
</p>

### 2. 全套三语界面与声优音轨自由混搭
工作台、社区页与导出游戏均支持 **简体中文 / English / 日本語**（工作台另可安装多语界面包）。游戏内点击标题页或对白框右上角的语言按钮，即可离线同步切换标题、功能按钮、菜单设置与字幕，并自由混搭配音音轨（中字日配、中字英配、全英文等）。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-en.jpg" alt="英语界面与配音切换" width="100%" />
      <sub>实时切换英语界面、底栏按钮与英语配音</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="日语界面与配音切换" width="100%" />
      <sub>同一离线文件一键切换日语界面与配音</sub>
    </td>
  </tr>
</table>

### 3. 13 套内置 Galgame UI 预设（桌面 + 手机自适应）
内置 13 套亮 / 暗色标题与对话框预设，按封面构图避让人物面部，竖屏手机自动折叠为底部菜单坞。

<table>
  <tr>
    <td width="33.3%"><img src="docs/social/media/title-potion.jpg" alt="丝绒鎏金预设" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-nine.jpg" alt="暮色蔷薇预设" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-crimson.jpg" alt="纸墨叙事预设" width="100%" /></td>
  </tr>
  <tr>
    <td width="33.3%"><img src="docs/social/media/title-neon.jpg" alt="奶霜丝带预设" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-starrail.jpg" alt="石墨中立预设" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/feat-immersive-live.jpg" alt="沉浸模式分支交互" width="100%" /></td>
  </tr>
</table>

### 4. 零代码轻玩法插件与 8 套实时换肤
可在任意剧情分支插入互动小游戏。游玩时点击右上角 **✦ 风格**，作者和玩家都能实时切换 8 套亮暗皮肤、4 种避让立绘的站位布局、边框样式与透明度。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-puzzle.jpg" alt="调查解谜插件" width="100%" />
      <sub>平面图热点搜证与线索合成</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-skins.jpg" alt="8 套皮肤自定义" width="100%" />
      <sub>游戏内实时切换 8 套面板风格</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-slg.jpg" alt="轻策略排班插件" width="100%" />
      <sub>多回合排班与数值经营 SLG</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-holdout.jpg" alt="回合制对抗插件" width="100%" />
      <sub>行动点回合制守点对抗</sub>
    </td>
  </tr>
</table>

### 5. 世界线节点图、开放模型与单文件导出
- **节点化分支**：沉浸模式随时回溯任意回合分叉新路线，也可切到节点图拖拽连线、分组管理，轻量短篇与长篇多线都能打磨。
- **单文件离线游玩**：一键导出独立 `.html`（回放零 API 调用，断网免显卡直接玩）或可继续编辑的 `.galgame` 工程包。
- **本地 / 云端自由接入**：文字、绘图、语音、音效与配乐可按需接第三方 API，或直连本地 ComfyUI（12G 显存可稳定运行）；密钥仅存本机服务端，绝不写入导出包。
- **WebGAL、Live2D 与素材历史**：支持 WebGAL 脚本导入导出、Live2D 动态立绘、素材修改历史分叉回退（导出可附带工作流 JSON），以及按工程授权、可撤销的 [项目 MCP 接入](https://github.com/222222222l/GalHub-Community/blob/main/docs/PROJECT-MCP.md)。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-node-graph.jpg" alt="世界线节点图" width="100%" />
      <sub>可视化剧情与世界线节点图</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-heart-draft.jpg" alt="长程多线示例" width="100%" />
      <sub>多线长篇示例（非官方同人作品，署名：ZipZipPipe / 上善无形）</sub>
    </td>
  </tr>
</table>

---

<a id="plugins"></a>

## 🧩 社区广场与插件市场

作品广场与插件市场合并在同一页面（支持暗夜 / 晴昼双主题、点赞收藏、沿用原链接更新版本），可直接下载官方 `.galhub-plugin` 包、上传自定义插件或提交开源 GitHub 仓库链接。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-market.jpg" alt="统一社区插件市场" width="100%" />
      <sub>统一作品广场与插件市场（支持三语切换）</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-studio-plugins.jpg" alt="工作台插件管理" width="100%" />
      <sub>工作台插件管理页与显式确认导入</sub>
    </td>
  </tr>
</table>

### 官方插件（共 22 款）

| 分类 | 包含插件 |
| --- | --- |
| **轻玩法（4，内置）** | `signal-calibration`（调频校准）、`investigation-puzzle`（调查解谜）、`light-slg`（经营排班）、`turn-holdout`（回合制守点） |
| **素材处理（3，内置）** | `image-refinery`（PNG 精修）、`media-trim`（音视频裁切）、`native-portrait-crop`（立绘头像裁切） |
| **创作增强（4）** | `studio-assistant`（制作助手）、`prompt-enhancer`（提示词润色）、`live2d-studio`（Live2D 编辑）、`project-mcp`（项目 MCP 接入） |
| **界面语言包（3）** | `locale-ja`（日本語）、`locale-zh-tw`（繁體中文）、`locale-ko`（한국어） |
| **媒体接口（8）** | `openai-media`、`gemini-media`、`novelai`、`elevenlabs`、`fal`、`replicate`、`runway`、`custom-media` |

### 自定义插件制作与发布
- **打包格式**：单文件 UTF-8 JSON 格式 `.galhub-plugin`（支持标准 JS 扩展或 `gameplay/v1` 轻玩法），本地目录可用 `node scripts/package-plugins.mjs ./dist/plugins` 打包。
- **社区发布**：在 **[插件市场 → 发布插件](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)** 上传 `.galhub-plugin` 包，或提交公开 GitHub 仓库链接。
- **安全机制**：工作台导入第三方插件仅限管理员，且需手动勾选确认，不会静默安装。完整字段规范见 **[`docs/PLUGIN-AUTHORING.md`](docs/PLUGIN-AUTHORING.md)**。

---

<a id="quick-start"></a>

## 🚀 快速开始

需 **Node.js ≥ 22**（无需数据库与前端构建）：

```bash
git clone https://github.com/222222222l/GalHub-Community.git
cd GalHub-Community
npm install
npm start          # 启动工作台：http://127.0.0.1:4310
```

- **Windows 免安装便携包**：下载 **[v0.2.0 正式版](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)** 解压后双击 `Start.cmd`（[安装说明](docs/INSTALL-WINDOWS.md)）。
- **本机隔离练习广场**：运行 `node scripts/community-practice.mjs`（关闭自动清理临时数据）。
- **运行测试**：`npm run check && npm test`（媒体相关测试需本机 `PATH` 含 Python 3 与 FFmpeg）。

---

## 📚 相关文档与许可

- [插件开发规范](docs/PLUGIN-AUTHORING.md) &middot; [社区使用指南](docs/COMMUNITY-PREVIEW.md) &middot; [第三方接口说明](docs/THIRD-PARTY-API.md)
- [Windows 安装指南](docs/INSTALL-WINDOWS.md) &middot; [详细实施与测试记录](docs/STATUS.md) &middot; [开发计划](docs/DEVELOPMENT-PLAN.md)

- **交流与下载**：QQ 交流群 **1134051085** &middot; [加入 Discord](https://discord.gg/69X9ZbBt) &middot; [Windows v0.2.0 正式版](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)

基于 **[Apache-2.0](LICENSE)** 开源（例外条款见 [NOTICE](NOTICE)）。独立原创实现，用户创作内容保留各自版权与许可。
