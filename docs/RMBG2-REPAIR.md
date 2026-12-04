# 本机 RMBG 2.0 与默认抠图修复

日期：2026-11-15。证据：`outputs/2026-11-15-rmbg2-repair/`。

Easy-Use 的 RMBG 2.0 分支使用 Transformers `AutoModelForImageSegmentation.from_pretrained()`，读取 `models/rembg/RMBG-2.0` 根目录。修复前该目录只有 `onnx/config.json` 和 `onnx/model.onnx`，不能满足此分支。不是为错误提示随意补一个 `model_type`；需要完整模型配置、代码和权重。

从 [魔搭 briaai/RMBG-2.0](https://modelscope.cn/models/briaai/RMBG-2.0) 补齐 `config.json`、`BiRefNet_config.py`、`birefnet.py`、`model.safetensors`、`preprocessor_config.json`、`configuration.json`，总计 884,971,429 字节。每个文件都与魔搭文件清单 SHA256 校验一致；原 ONNX 文件保留。安装清单保存来源与哈希，不将权重提交 Git。

本机路径为 `F:/ComfyUI-aki-v1.3/models/rembg/RMBG-2.0`。Easy-Use `py/nodes/image.py` 的 `rem_mode` 默认值已从 RMBG-1.4 改为 BEN2，保留 RMBG-2.0 可选项。原文件备份在忽略目录 `.tmp/easy-use-image-before-rmbg2-repair.py`；通过 Manager 重启并读回 `/object_info/easy imageRemBg` 确认默认 BEN2。插件升级后可重新核对此字段，应用的显式 BEN2 参数不依赖插件默认值。

应用自动角色抠图、独立抠图及原图裁切继续明确指定 BEN2、透明背景及前景优化；助手工具说明也明确模型名。已知内置旧 `builtin-rmbg-portrait` 迁移为 BEN2 兼容入口，原 ID 保留。自定义工作流不改写。历史 ready 任务及快照保留；旧自动 1.4 任务可恢复已有远端回执，重新提交会提示新建 BEN2 任务，不重新执行已退役节点。任务接口、助手回执和提示词记录显示从实际图中派生的抠图模型。

验证：Easy-Use RMBG-2.0 冷重启后实际生成 1024×1280 透明 PNG 和蒙版，Alpha 有 627,741 个透明像素；同图 BEN2 也完成。Hydrogen 助手实际调用 `game_portrait_matte` 后查询到 BEN2、ready 和透明资产，查询未新增任务。394 项全量测试及项目检查通过。此验证证明安装、模型选择和执行链路，自动抠图质量仍需按具体图像检查边缘。
