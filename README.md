# Agentic-Galhub

**首次体验**　打开发行包里的 `docs/雾频来信.html`，选一句话回应凛。双击 `Community-Practice.cmd` 可以跟着[玩家与作者教程](docs/COMMUNITY-PREVIEW.md)在本机练习投稿。 [50 秒竖屏实录](docs/social/GalHub-Roleplay-Short.mp4)

项目开发统一按[开发总计划](docs/DEVELOPMENT-PLAN.md)领取。先完成回合制守点战；素材精修与无限生成画布归入素材制作，企业 Demo 单独排期。

Windows 内测发行包提供一键安装、独立用户数据目录和随包运行时。安装步骤见 [Windows 安装教程](docs/INSTALL-WINDOWS.md)，功能验收见 [内测清单](docs/BETA-TEST-CHECKLIST.md)；维护者构建契约见 [Release 说明](docs/RELEASE.md)。

[中文](README.md) · [English](README.en.md)

本地优先的视觉小说制作工作台。以事件日志保存故事与编辑操作，支持分支剧本、角色/素材管理、自然语言制作助手、媒体生成队列、工程包迁移和独立 HTML 播放导出。它是持续开发的内部工具；不把单次联调或自动测试数量表述为商业生产就绪。


## 架构与能力

- `server/engine.mjs` 统一故事变更；编辑器与播放器读取事件投影。
- `server/providers.mjs` 隔离语言模型协议；`server/comfy.mjs` 管理媒体任务、取消、重试和素材落盘。
- Node.js 原生 ESM / DOM，文件存储，无数据库或前端构建步骤；`ssh2` 仅用于开发隧道。
- 导出与回放不调用模型。外部服务失败需保留真实状态，不能静默替换成演示输出。

项目为独立实现；既有商业软件仅作为交互参考，不归本项目所有。开发约束见 [AGENTS.md](AGENTS.md)。

开发与助手入口：[项目 Agent 指南](agent.md)、[项目开发 skill](skills/agentic-galhub-dev/SKILL.md)、[制作助手与 CLI](docs/STUDIO-AGENT.md)。助手支持已配置 OpenAI Chat 模型及显式选择的 pi 模型；真实模型验收需在工程副本中单独执行。

## 本地启动

Node.js ≥22：

```bash
npm install
npm start
npm test
npm run check
```

以控制台的实际地址和数据目录为准，默认回环 `http://127.0.0.1:4310`。可用被忽略的 `workspace.local.json` 指定目录与端口。管理员凭据保存在本机认证目录；不要复制到仓库、浏览器持久存储或导出包。完整设置见 [访问控制](docs/ACCESS-CONTROL.md)与[第三方接口](docs/THIRD-PARTY-API.md)。

## 新增制作能力

- WebGAL：全文编排可切换“WebGAL 场景”，导入源文件、校验、保存、独立预览及固定修订 ZIP 发布。先执行 `npm run webgal:install` 安装固定官方运行时；普通启动不联网安装。关键帧支持缩放时间线、拖动/键盘微调、吸附和撤销。范围与剩余项见 [适配状态](docs/WEBGAL-ADAPTATION-STATUS.md)及[规划](docs/DEVELOPMENT-PLAN.md#spec-webgal)。
- 海报/封面：[区域布局](docs/IMAGE-LAYOUT.md)支持框选提示词、人物参考及越界构图；提示词润色跟随当前语言模型。角色抠图复用媒体队列，保留原图并验证透明通道。
- 产品名统一为 **Agentic-Galhub**；为保持旧工程、主题和浏览器草稿兼容，已有交换格式与存储键仍保留原标识。已有作品名称不随产品更名批量修改。

## 验证与使用边界

[STATUS.md](docs/STATUS.md)按日期记录测试、实机联调和未完成项；早期 README 的固定测试数和功能限制可能已过期，应按最新对应记录核对。模拟 HTTP 服务验证协议，不证明真实供应商、媒体生成质量或任意小模型均可用。已接入 Live2D/动态展示的具体范围也应按功能文档判断，不沿用早期笼统限制。

交互验收使用隔离副本，保护正在运行的任务：

```bash
node scripts/preview-copy.mjs 14320 .data-e2e --settings-from .data-e2e
```

生产服务是否需要重启遵循当前 [AGENTS.md](AGENTS.md)和任务授权。工程包、完整故事回放与单世界线 HTML 是不同制品，见 [项目管理](docs/PROJECT-MANAGEMENT.md)。模型一致性、故事质量和长期可用性需独立用户验收。

## 权利与公开边界

原创 C 端代码及《雾频来信》教学示例按 [Apache-2.0](LICENSE) 授权。具体范围和第三方权利见 [NOTICE](NOTICE)。用户自己的作品保留各自的授权条件。
