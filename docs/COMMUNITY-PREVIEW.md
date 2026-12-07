# 从一句回答到一部作品

[2 分钟竖屏宣传片](social/GalHub-ACG-Promo-Vertical.mp4) · [4 分钟横屏完整演示](social/GalHub-ACG-Showcase-Landscape.mp4) · [《魔药店打烊后》从零实录纪录片（2 分 11 秒）](social/GalHub-Potion-Immersive-MakingOf.mp4) · [线上作品广场（8 部精选）](https://galhub-catalog-601687902275.us-central1.run.app/community) · [旧版《雾频来信》教程视频](media/fog-radio/GalHub-Fog-Radio-Tutorial.mp4) · [按功能看实录和截图](media/fog-radio/README.md)

## 新增五套中日双配二次元示范作品（`examples/acg-showcase/`）

参照主分支《精灵幻想》生产工作流（`Krea 2 Turbo` 场景 + `Qwen-Image 2.1 Turbo` 像素锁定差分与多图参考 CG + `RMBG-2.0` 透明抠图 + `BreezeTTS2` 中文配音 + `Irodori-TTS-v4.1-Anime` 日语动画声优配音 + `YuE2` 原创配乐；本地 `RTX 4070 Ti 12GB` 显存实测稳跑，亦支持按功能接入各类第三方文字/图像/语音/音乐 API），每套均提供自包含离线 `.html`（`2.20–10.36 MB`，零显卡断网可玩）与可导入精修的 `.galgame` 工程，并在本机练习场（`node scripts/community-practice.mjs`）自动预置。全部五作原生支持右下角 **「中字中配 / 中字日配 / 日字日配」** 实时字幕与配音音轨切换；全部四款 `v1.1.0` 轻玩法插件均已升级为成熟 Galgame 美学面板（8 套亮暗皮肤 + 左右避让立绘 + 6 种边框雕饰），玩家可在右上角「`✦ 风格`」或「`设置 → 显示`」实时切换：

| 作品 | 类型与氛围 | 语言 / 标题与对白 UI 预设 / 玩法插件 | 目录 / 线上试玩 |
| --- | --- | --- | --- |
| **《魔药店打烊后：请负责喝下这瓶真话水》** | Galgame · 奇幻轻喜剧（从零沉浸实录） | `zh/ja` 9 中 + 9 日双配 · UI 预设 `velvet-gilt`（丝绒鎏金）· `/meta` 魔药浸湿 RGBA 差分 · 双结局 16:9 CG | `examples/acg-showcase/potion-after-hours/` · [在线试玩](https://galhub-player-601687902275.us-central1.run.app/play/1c1abcf41b0683a34776d04e24ad6d60) |
| **《打烊后九分钟》** | Galgame · 雨夜酒馆姐系反差 | `zh/ja` 4 中 + 4 日双配 · UI 预设 `soft-romance`（暮色蔷薇）· `signal-calibration@1.1.0` | `examples/acg-showcase/nine-minutes/` · [在线试玩](https://galhub-player-601687902275.us-central1.run.app/play/e9410b9977a290c74c386beb35217c93) |
| **《绯色禁令：23:59》** | 恋爱与乙女 · 顶层书房禁欲共犯 | `zh/ja` 3 中 + 3 日双配 · UI 预设 `ink-noir`（纸墨叙事）· `investigation-puzzle@1.1.0` | `examples/acg-showcase/crimson-protocol/` · [在线试玩](https://galhub-player-601687902275.us-central1.run.app/play/d27907f05c985dfd8c7d5fb297cc434a) |
| **《霓虹夜班：心动营业中》** | 叙事 RPG · 甜酷赛博甜品屋 | `zh/ja` 4 中 + 4 日双配 · UI 预设 `sugar-ribbon`（奶霜丝带·亮调）· `light-slg@1.1.0` | `examples/acg-showcase/neon-shift/` · [在线试玩](https://galhub-player-601687902275.us-central1.run.app/play/40d7cd3153a1bbf7691f0b609c0be718) |
| **《星轨防线：零点誓约》** | 互动影游 · 轨道舰桥守点誓约 | `zh/ja` 4 中 + 4 日双配 · UI 预设 `graphite-slate`（石墨中立）· `turn-holdout@1.1.0` | `examples/acg-showcase/starrail-holdout/` · [在线试玩](https://galhub-player-601687902275.us-central1.run.app/play/d41070e397b3b695c3f40c517373fc58) |

## 经典示例：先替凛回答一次

解压 Windows x64 包，双击 `docs/雾频来信.html`，再点「戴上耳机」。你是雾港电台的见习报务员。替凛接起呼叫，会收到一颗橘子糖。把话筒递给她，会一起等到日出。结局页点「换一句回答」可以走另一条路线。图片、对白、选项和结局都在同一个 HTML 里，断网也能玩。两条路线是预写剧情，游玩不需要模型账号。

## 把故事改成自己的

双击 `Start.cmd` 打开个人创作工作室，或用 `Install.cmd` 安装。默认端口占用时，启动器会选择空闲端口。也可运行 `Start.cmd -Port 4311` 或指定其他空闲端口。使用启动窗口显示的本机 Token 文件进入工作台。

按 **Ctrl + K** 打开「项目管理」，点「导入工程」，选择 `app/examples/fog-radio/雾频来信.galgame`。预检会列出三条世界线（一条共用开场、两条结局）、一个角色和三份素材。确认导入后可以在分镜编辑对白和背景，使用「发布游戏」导出当前工程。

如果只想研究文字结构，在剧本 JSON 导入入口选择 `app/examples/fog-radio/story.json`，可以编辑凛的台词与世界线。该文件是可编辑的文字剧本。教学成品的画面排版和图片在同目录的 `index.html`、`rin.jpg`、`station.jpg` 和 `dawn.png`。修改前先复制示例目录。打开复制后的 index.html 即可预览。要打包自己的改编，从解压目录运行下面的命令。把第一个路径改成你复制的示例目录。打开导出的单文件复玩，再用它投稿。如果修改的是工作台中的剧本，使用工作台「发布游戏」导出当前工程。

```powershell
.\runtime\node\node.exe .\app\scripts\fog-radio.mjs ".\我的改编" ".\我的雾港.html"
```

## 让 ComfyUI 画结局

固定工作流在 `app/examples/fog-radio/dawn.api.json`。节点依次加载模型、编码正反提示、采样 1152 × 640 的潜空间、解码并保存 PNG。它使用 chenkinnoob-0.42.safetensors、种子 7640501、24 步和 CFG 6。模型权重需自行按提供方条款安装。人物及电台插画使用 OpenAI 图像生成，日出结局来自实际本机 ComfyUI。

打开监听 127.0.0.1:8188 的 ComfyUI。将上述 JSON 拖进空白工作流，确认模型文件后点击运行。也可从解压目录运行下列命令，控制台会给出任务号、文件和 SHA-256。命令将图片写入新文件，已存在的输出名会被拒绝。把新图复制进自己的示例目录并命名为 dawn.png，再点开第二个结局查看效果。

```powershell
.\runtime\node\node.exe .\app\scripts\generate-fog-dawn.mjs .\my-dawn.png
```

## 从本机投稿到上架

1. 双击 `Community-Practice.cmd`。保留启动窗口，浏览器中带有「本机练习场」标志。搜索「雾频」、点开作品详情，可以试玩、收藏或下载 HTML。练习链接只在本机本次运行有效。
2. 点「上传作品」，第一次使用先注册。练习时用自选用户名、练习密码及示例邮箱，如 `rin@example.test`。验证码显示在启动窗口。正式社区的验证码通过邮件发送。
3. 登录后选 `docs/雾频来信.html`，填上自己的作品名和简介，选类型并确认分发权，点「上传并送审」。在「查看我的投稿」核对版本和「待审核」状态。此时玩家还看不到新投稿。
4. 在练习窗口输入 `list`，核对标题和完整版本号，输入 `approve 完整版本号`。刷新作品库即可看到该版。正式社区由审核员操作。
5. 回到账号的「我的投稿」，点击「投稿新版本」即可保留作品链接，标题也可以修改。旧版在新版审核期间仍可试玩。「撤回此版」需要再次确认，撤回后该版的在线试玩和下载关闭。已下载的 HTML 可以继续离线使用。
6. 关闭启动窗口会清空练习账号、投稿和审核记录。已保存到磁盘的 HTML 可以保留。

正式投稿从工作台「社区」或 HTML 导出完成页的「上传到作品社区」进入。需要已部署的目录、独立播放器、对象存储及账号服务。正式服务版本由运营方维护，新增按钮随服务部署生效。

## 作品发布规范

- 网页投稿接收非空、自包含的 .html 或 .htm，上限为 50 MiB。标题 1–120 字，简介最多 600 字，作者昵称来自登录账号。建议写清玩家身份、操作和一轮时长。《雾频来信》可写作「扮演见习报务员，选一句回答，约一分钟读完一个结局」。
- 送审前关闭网络，逐条试玩分支，核对移动屏幕上的文字、按钮和结局。将玩法依赖的图像、声音和字体嵌入文件。不要提交工程包、外链素材、账号或私有提示。
- 作者需拥有作品、角色、字体、图片、声音的分发权，并说明 AI 或第三方素材来源。工作室的 Apache-2.0 授权范围见 licenses/NOTICE，作者自行决定其作品的许可和署名。
- 更新已经发布的作品从「我的投稿 → 投稿新版本」进入。重新选择文件，重新核对标题、简介和授权。管理员对照版本、字节大小和 SHA-256 检查原件、试玩所有路线，再批准上架。发现内容或授权问题可撤回指定版本。上架、撤回与本机收藏是独立状态。

源代码运行入口为 `node scripts/community-practice.mjs`。源代码中的示例位于 `examples/fog-radio/`。
