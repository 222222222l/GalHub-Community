---
name: agentic-galhub-dev
description: 开发或验收 Agentic-Galhub 制作工具、制作助手与 WebGAL 集成时使用，定位共享事务、工具协议及隔离测试入口；不用于其他项目或普通剧情创作。
---

# Agentic-Galhub 开发

先读仓库根 [AGENTS.md](../../AGENTS.md) 和 [agent.md](../../agent.md)，再按任务读取对应模块。当前端已有功能但助手不能使用时，先对比 `STUDIO_TOOLS`、执行器和 HTTP 路由；给两者连接同一后端服务，避免平行队列或第二份剧情主数据。

## 修改路径

优先复用原生能力；兼容命令清单不是必须照搬的产品路线图。编辑/预览/发布按实际内容选择，使用 `project-content.mjs`，不能依赖当前面板。源工程和镜头工程共用保存、预览、素材及发布入口；不支持的编辑不要假装可用，混合内容不自动转码。

- 剧情与 WebGAL 源文件写入走 engine，保留 revision/baseHash、提案差异和事件。资源重命名使用解析后的引用，不做全文字符串替换。WebGAL 素材绑定使用 bind-asset 提案，验证项目归属、哈希、目录/扩展名和显式覆盖；不要把文件 base64 注入模型历史。
- 新助手能力同时维护 JSON Schema、执行器、system prompt、前端回执和 CLI 文档。权限在服务端校验；提案和发布产物绑定真实用户身份，不能使用模型传入的 owner。
- 模型连接放在 providers 层。核对 info 接口与实际 turn.model；HTTP 与 pi 的消息格式不能混用。工具返回仅包含需要的业务字段，不带密钥、连接配置或资源 base64。
- 异步任务返回 ID 与状态，ready 才显示下载。失败、取消、修订冲突和重启中断都保留真实回执；聊天停止不回滚已提交改动。

- 批量制作沿用 `batchStory` / `updateAssetMetadata`，一次修订原子提交；范围音轨不能降级成逐镜头重播。分组保留原镜头；配音分类从当前绑定派生，翻译配音核对 lineText。写入新增字段后同步助手读回与工程包校验，见 [批量制作说明](../../docs/BATCH-AUTHORING.md)。助手过程只展示公开文本和工具回执，不暴露 thinking、modelMessages 或密钥。

## 验证

用户要求完整作品或迭代完成度时，读取 [完整交付标准](../../docs/COMPLETE-DELIVERY.md)，覆盖全部主要角色的透明完整立绘与明显差分、约定语言配音、BGM、专用封面/UI 和演出绑定。测试稿不等于成品。素材参数须贯通助手和 HTTP 共用队列，不另造生成实现。

先跑改动对应的确定性测试，再运行 `npm test` 和 `npm run check`。工具相关重点是越权、取消、过期 revision、源文件保留、共享任务身份和错误不泄密；不要只断言提示词包含某句文案。

真实模型验收使用 `scripts/preview-copy.mjs`，必要时 `--settings-from` 复制连接。核对副本目录后运行 [真实验收脚本](../../scripts/eval-studio-assistant.mjs)，明确 `--run-live`、模型 ID 和证据目录。先验证连接，失败时区分网络/代理、协议和业务工具，不反复付费重试。Windows 已有代理不代表 Node fetch 自动使用；按 agent.md 核对启动参数。

浏览器变更验收只操作副本。测试完成后按实际端口、进程入口、数据目录更新正式服务，先检查活动任务，并读回原工程/配置哈希。提交前排除 .data、.tmp、outputs、认证与模型配置。

更新 [STATUS](../../docs/STATUS.md) 和 [制作助手说明](../../docs/STUDIO-AGENT.md)，区分单测、真实模型调用和浏览器证据；列明未测能力。此 skill 是项目维护指南，不宣称通过跨模型效果基准。
