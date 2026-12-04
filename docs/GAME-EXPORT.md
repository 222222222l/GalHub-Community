# 原生 HTML 游戏导出

顶部发布与项目管理的 HTML 导出共用后台任务。先保存剧本、舞台、UI、图片精修、对白样式及表单草稿，再固定工程修订和世界线；可到达分支一并导出。构建不调用模型，不改写原素材。

正常启动的默认目录为 `outputs/games`，`GAL_STUDIO_EXPORT_DIR` 可覆盖；隔离 createApp 默认在自身数据目录的 exports。ready 后显示完整文件路径、字节数、下载按钮和最近记录；浏览器下载副本的位置仍遵从浏览器设置。

## 压缩选项

配音、立绘、背景/CG、BGM、SFX、鉴赏库可分别包含或排除。背景和立绘独立设置 WebP 质量与最长边；透明通道保留，局部表情补丁及基底保持尺寸，UI 和动态 PSD 保持原样。

配音和 BGM 独立设置编码、目标码率与单声道：

| 预设 | 配音 | BGM |
| --- | --- | --- |
| 原画质 | 原音频 | 原音频 |
| 均衡 | MP3 96 kbps，单声道 | MP3 160 kbps，保留声道 |
| 轻量 | MP3 64 kbps，单声道 | MP3 96 kbps，保留声道 |

可选码率为 32、48、64、80、96、128、160、192、256、320 kbps。码率越低，压缩通常越强；不是固定压缩百分比。重新编码不会提升低质量源音频，若结果更大则保留较小的原编码。SFX 不重编码。结果分别列出配音/BGM 的原大小、导出大小、压缩项数。只变换导出副本，完整工程包保持原素材。

WebP 依赖可选本地 Python/Pillow；MP3 依赖带 libmp3lame 的本地 FFmpeg。编码器缺失时界面禁用对应选项，原素材导出仍可用。FFmpeg 按 `GAL_STUDIO_FFMPEG`、`FFMPEG_PATH`、忽略文件 `workspace.local.json` 中的 `ffmpegPath`、PATH 顺序查找；路径只由服务器本地配置，不能通过模型参数传入。取消会终止编码并清理临时文件。

## HTTP / 助手

`POST /api/projects/:id/game-export` 参数为 `{revision,sessionId,options}`。`GET` 同路径带 `?id=…` 查询，不带 id 列最近记录。`POST game-export-cancel` 用 `{id}` 取消；ready 才能 GET `game-export-download?id=…`。任务绑定认证用户和固定修订，产物进行哈希校验，重启中断保留失败回执。渲染器版本加入复用键，修复播放器后重新导出不会复用旧版 HTML；历史文件仍按原样保留。

助手共用 `game_export format=html operation=start|get|list|cancel`，不是第二套队列。`options` 示例：

```json
{
  "preset": "light",
  "voices": true,
  "bgm": true,
  "gallery": false,
  "voiceAudio": {"format": "mp3", "bitrate": 64, "mono": true},
  "bgmAudio": {"format": "mp3", "bitrate": 96, "mono": false}
}
```

只有 get 返回 ready 才能交付 `downloadUrl` / `outputPath`。实际统计在 `report.audio.voice` 和 `report.audio.bgm` 中。旧 GET `/export` 与 `format=package` 保持兼容。

## 画面回归（2026-11-15）

标题页数值 HUD 由显式 display 状态隐藏，进入游戏才显示，返回标题再次隐藏。预设保留对白字体类别，长标题按真实字体、换行和字距适配固定框，并在画面缩放和字体载入后重新测量。对白工具在可用时浮出显示五个真实入口，避免挤小舞台；界面编辑模式隐藏空外壳。

406 项自动化测试、项目检查通过；浏览器 13 套预设 × 4 宽度 × 中英文长标题共 104 项文字边界检查通过。实际副本全语音轻量包由 56,972,539 字节降至 10,772,490 字节，其中配音 28,117,404 → 2,355,486 字节，BGM 10,297,214 → 1,409,089 字节。Hydrogen 实际执行 inspect → start → get 并核对统计；独立 HTML 验证封面状态、透明立绘与 MP3 配音解码。证据在忽略目录 `outputs/2026-11-15-export-audio-layout`。未进行各设备的主观音质评分或浏览器全平台认证。
