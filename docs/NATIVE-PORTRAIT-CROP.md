# 引擎原生立绘裁切

2026-11-15。`game_portrait_crop` 与 HTTP `character-crop` 共用本地 MediaQueue，处理器为 `native-rgba-crop-v1`。裁切不再发送 ComfyUI 请求，也不生成其 `LoadImage/ImageCrop/SaveImage` 图。

旧实现的 `LoadImage` 图像输出为 RGB，裁切只接 IMAGE 通路，丢失了透明通道。原透明黑像素因此成为可见黑底；旧测试模拟返回 RGBA，未覆盖真实节点行为。现在直接解码 PNG、复制矩形内每行 RGBA 字节、编码透明 PNG，半透明与隐藏 RGB 都保持原值。标准 8-bit RGB/RGBA PNG 无需外部依赖；Windows JPEG 用系统自带解码器转 PNG 后同样由 Node 裁切，不依赖 ComfyUI。

工具要求当前角色 `designPortrait` 的真实 filename 和整数像素矩形。裁切不重绘、不缩放、不填背景。`removeBackground` 默认 false；兼容旧客户端传 true 时，已有透明源直接保留，不透明源会提示先独立抠图。单张源图/裁片上限 1600 万像素。任务返回 `backend:local`、`processor`、`crop.pixelExact`、`crop.hasTransparency` 与实际 Alpha 统计；队列“裁切记录”展示选区、尺寸和棋盘格预览。裁框仍需按图片检查头顶、手部和饰物，文件透明不等于构图合格。

需要抠图时，先调用 `game_portrait_matte portraitPurpose=design` 处理完整设定原图，查询 ready，再原生裁切。立绘自动抠图和独立抠图首选 RMBG-2.0；只有明确选择 `model=BEN2` 才用备用。现有 BEN2 预设保留为备用，本机 Easy-Use 新节点默认同步为 RMBG-2.0。模型加载失败会报告错误，不私自更换模型。

本地裁切不等待 GPU 空闲，不读取 ComfyUI 连接。取消与失败保留任务记录；旧 ComfyUI 裁切任务重试改用本地处理器，并保存原工作流标识/哈希与远端回执。完成绑定核对原图和旧基底，过期结果只入库；更换基底清除失效面框，保留声线。明确选择同步舞台时只替换未归档镜头中对旧基底的直接引用，历史显式差分不改。

验收证据：`outputs/2026-11-15-native-crop/`。覆盖逐像素 RGBA 对比、透明和半透明保留、零 ComfyUI 请求、无连接/GPU 忙时本地裁切、旧任务恢复、Windows JPEG，以及设计原图独立抠图的过期保护。Hydrogen 实际调用时将副本 ComfyUI 地址设为不可达，仍获得 ready 的本地透明裁片。全量 398 项测试与项目检查通过；一次旧静态测试碰到 Node fetch 禁用的随机端口，定向复跑和全量复跑通过，原失败日志保留。

正式《精灵幻想》已用原始全身图重新做 RMBG-2.0 透明层，再分别原生裁切希尔薇（704×864）与克蕾雅（736×832），均从 y=0 保留头顶并覆盖双手。9 个项目保留，只有目标项目更新图片绑定；两条世界线的剧情事件、世界观、声线及 306 条旧任务文件均保持不变。旧图片继续保留。
