# Live2D 动态立绘制作与播放

入口：左侧「Live2D」。编辑器基于 [Anime2.5DRig](https://github.com/852wa/Anime2.5DRig)，按作者示例保留画布、右侧参数、图层及锚点交互，增加中文标签与作品持久化。它使用 **Anime2.5D 的 PSD + 调整 JSON**，不输出 Cubism 的 `.moc3` / `.cmo3`。

当前 Windows beta.1 仍随包内置。后续发行将以制作扩展默认不安装为方向，保留原仓库安装入口；包体实测、独立启动命令及与现有工作室适配的边界见 [包体与扩展规划](RELEASE-SIZE-ANALYSIS.md)。

## 编辑和保存

1. 点击「导入 PSD」或拖入分层 RGB/8bit PSD（最大 128 MiB、2400 万画素）。眼口、头发等按语义图层名称自动绑定。
2. 右侧调整朝向、表情、眼口、头发与身体物理。图层可排序、隐藏、调透明度/深度；开启「编辑锚点」后拖动眼口、脸、颈部等基准点。
3. 滚轮缩放、拖动平移；Space 暂停，E 编辑锚点，Ctrl+Z / Ctrl+Shift+Z 撤销重做。调整数值可直接输入，双击滑块恢复默认。
4. 填模型名称，按需关联角色，点击「保存到作品」或编辑器内 Ctrl+S。源 PSD、参数、图层状态与锚点写入工程，刷新后恢复。每次保存记录 `live2d.model.saved` 事件；修订冲突会报错，避免覆盖别处修改。
5. 「导出工程 → 完整工程」携带 PSD、调整和保存历史，可在另一工作区恢复。兼容 ZIP 额外携带 `config/live2d.json` 与模型资源，但外部引擎不保证识别。
6. 编辑器仍支持导出 PNG、精简 PSD、调整 JSON、录制视频；视频/摄像头/麦克风能力受浏览器支持和权限影响。

删除已关联角色前需先解除模型关联。

## 关联静态立绘与舞台播放

「关联静态立绘」选择模型要替换的图片，点击「保存到作品」。选择角色时自动填入该角色的默认立绘；也可选择当前作品中的其他立绘或差分。See-through 新生成模型自动关联源图；此前生成的模型直接沿用已保存的源图信息，不需要重新拆层。同一张静态图只使用一个动态模型，保存新关联会解除旧模型的相同关联并记录事件。选择「暂不关联」并保存即可解除替换。

舞台继续放置原来的静态素材。打开播放工具栏的「动态立绘：开」后，精确匹配图片的模型自动播放保存的待机、眨眼和物理设置；没有匹配模型的差分保持静态。位置、缩放、旋转、镜像、透明度及层次仍由舞台编排控制。对白切换不会重建同一个播放器。随机口型仅在保存配置启用且关联角色正在说话时运行，不是音素同步口型。

点击「动态立绘：关」恢复原静态图，并释放舞台播放器；开关在本浏览器保留。模型加载期间保留静态图，PSD 读取或 WebGL 失败会显示错误提示。播放器不请求摄像头、麦克风或生成模型。

发布预览和独立 HTML 使用相同播放逻辑，游戏内也有动态立绘按钮。HTML 内嵌所用模型的 PSD、保存参数、播放器及许可，可离线打开；导出仍受 150 MiB 素材上限约束。复杂模型首次解析需要时间，低性能设备可关闭动态显示。当前是 Anime2.5D 播放，不是 Cubism 运行时。

## See-through 自动拆层

流程：单张 PNG/JPEG/WebP → LayerDiff 透明语义层 → Marigold 深度 → 分割后处理 → 每任务独立 PSD → 在本栏目打开、自动绑定、人工修正。

在本栏展开 See-through，选已有角色立绘或导入图片，检查节点，设置分辨率/步数/种子后提交。列表只包含当前作品的角色原图、差分和立绘素材；选中后显示缩略图，可点击「刷新立绘列表」读取新素材并保留当前选择。任务完成后点击「打开编辑」，不会覆盖尚未保存的模型。

使用工作台「连接设置」里的 ComfyUI 地址。ComfyUI 必须安装：

- [ComfyUI-See-through](https://github.com/jtydhr88/ComfyUI-See-through)，本次对接版本 `98d754bf04f668647919ab750eccb0e0640faa81`。
- 本仓库 `comfyui_nodes/ComfyUI-Galgame-Layers`：放入同一 ComfyUI 的 `custom_nodes` 目录，使用它原有 Python 环境中的 Pillow 与 NumPy。

安装示例（路径替换成自己的独立 ComfyUI 环境）：

```bash
git clone https://github.com/jtydhr88/ComfyUI-See-through /path/to/ComfyUI/custom_nodes/ComfyUI-See-through
git -C /path/to/ComfyUI/custom_nodes/ComfyUI-See-through checkout 98d754bf04f668647919ab750eccb0e0640faa81
/path/to/ComfyUI/.venv/bin/python -m pip install -r /path/to/ComfyUI/custom_nodes/ComfyUI-See-through/requirements.txt
cp -R comfyui_nodes/ComfyUI-Galgame-Layers /path/to/ComfyUI/custom_nodes/
```

安装后由服务管理者安排 ComfyUI 重新加载节点。工作台不自动安装依赖或重启已有服务。用新 ComfyUI 进程验收时，除了新端口和 `--base-directory`，还应显式指定 `--database-url sqlite:///:memory:`，避免上游旧数据库迁移触及共享目录。

默认模型以当前节点源码为准：

- `layerdifforg/seethroughv0.0.2_layerdiff3d`
- `layerdifforg/seethroughv0.0.1_marigold`（上游 README 仍可能列旧组织名）

权重可手工放入 `models/SeeThrough/` 的 diffusers 目录，或在界面勾选「允许首次下载模型权重」。默认关闭自动下载。节点检查仅验证接口是否注册，不能证明权重存在或拆层质量合格。分组卸载依赖上游支持；`_nf4` 模型自动选择 nf4 加载方式并需要 bitsandbytes。

### 本机已安装环境（2026-10-03）

正式 4310 使用的 ComfyUI 8189 已启用上述两个节点包，保留 Irodori。模型已完整下载，默认 1024px / 30 步已通过实际生成，日常测试无需勾选自动下载。

- LayerDiff：`/mnt/Comfyui/models/SeeThrough/layerdifforg/seethroughv0.0.2_layerdiff3d`，固定模型修订 `4477e6ce529bc6a141732e1a55a4932176db3b89`。
- Marigold：`/mnt/Comfyui/models/SeeThrough/layerdifforg/seethroughv0.0.1_marigold`，固定模型修订 `4f4ffc46050b6feb764b628859968a26e76e6b6a`。
- 后处理 LaMa：`/home/user/.cache/torch/hub/checkpoints/lama_large_512px.ckpt`，来自 `dreMaz/AnimeMangaInpainting` 修订 `2953a4e935bf01ad1471f6cbfd26ab81abeeb92d`。
- 上游还有一个未包含在上述权重目录中的依赖：`frankjoshua/juggernautXL_version6Rundiffusion` 的 `scheduler/scheduler_config.json`，修订 `aadab4c7cb252b83a0e2d6f3386b8c837af23932`。已缓存至本服务 `HF_HUB_CACHE` 指向的 `.tmp/irodori-hf-cache`；无需下载该仓库的完整模型。迁移环境时也要缓存这个文件，否则离线执行会在载入调度器时失败。

本机 8189 的节点白名单包含 `ComfyUI-IrodoriTTS ComfyUI-See-through ComfyUI-Galgame-Layers`，数据库显式指定 `sqlite:////mnt/Comfyui/user/comfyui_8189.db`。手动启动时需保留白名单、原 Python 环境及相应缓存设置。

## 失败与恢复

缺节点、模型未安装、下载失败、显存不足会显示实际错误。不会使用演示图替代。取消等待停止工作台轮询；已交给 ComfyUI 的计算可能继续，避免全局 interrupt 中断其他人的任务。已取得 prompt ID 的任务可恢复查询；远端明确失败后重试才重新提交。

`GalgameSaveLayeredPSD` 从当前执行的 `SEETHROUGH_PARTS` 写出唯一 PSD 文件，将文件名返回本 prompt 的保存节点输出。工作台只读取该节点的 `galgame_psd`，不读取全局最近输出日志。PSD 保留裁剪坐标、透明度、语义名称与深度排序，调整独立保存。

## 验证

```bash
npm test
npm run check
# 可选：真实 Python 输出节点与编辑器 PSD 解析器的兼容测试
COMFY_PYTHON=/path/to/ComfyUI/.venv/bin/python node scripts/check-live2d-psd.mjs
```

自动测试使用临时数据和模拟远端，验证保存恢复、修订冲突、PSD/参数校验、任务关联、下载失败重试与工程迁移；不代表模型生成质量。浏览器与真实模型验收结果见 [STATUS.md](STATUS.md)。

依赖版本、修改范围及署名见 [INTEGRATION.md](../web/vendor/anime25/INTEGRATION.md)。See-through 插件与权重仍分别按各自上游许可使用。

## 默认立绘与离线导出

未保存舞台编排的镜头按该镜头对白中的出场角色加载角色卡默认立绘（最多六人），并播放与原图关联的动态模型。编辑舞台、发布预览与单文件 HTML 使用同一解析规则。保存过的编排（包括显式移除全部角色）继续沿用，不被自动出场覆盖。离线导出按实际解析出的舞台收集静态图及 PSD，默认立绘无需重复拖入每个镜头；未出场角色的图片不额外打包。旧的导出 HTML 需重新导出才能包含修复。
