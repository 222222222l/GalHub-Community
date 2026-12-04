# 《山口中继站》跨仓验收

Galhub 负责作品、原生引擎、单文件 HTML 导出与玩家存档。OrgOS Foundation 维护业务验收用例，比较对白原版和更换中继台背景的版本，并将断网试玩结果归档。新增命令供 Galhub 主线及开发分支按需复验。素材处理插件、草稿反馈和候选采用继续依照 Galhub 计划推进。[Foundation 对照记录与开发边界](https://github.com/222222222l/OrgOS-Lite-Foundation/blob/7a7c4afa79d58778eba1c83e17eabb4410cf3b7f/demos/galhub/INTEGRATION.md)

## 运行

在待验证的 Galhub 工作树中运行下列命令。需要受信任的 Foundation 检出、Git、Node.js 和 Foundation 试玩工具链。本次使用 Node.js 24 与本地 Chrome。默认素材生成环境及所需依赖见 [Foundation 使用说明](https://github.com/222222222l/OrgOS-Lite-Foundation/blob/7a7c4afa79d58778eba1c83e17eabb4410cf3b7f/demos/galhub/README.md)。

```powershell
npm run verify:orgos-relay -- --foundation "E:/OpsPilot AI"
```

复用现有 PNG/WAV 时，追加 `--assets "<素材目录>" --asset-rights "<真实来源及使用依据>"`。命令记录 Galhub 的完整 HEAD，以该提交归档原生工程与引擎，并在 Foundation 的 `.orgos-local/galhub-relay-<短提交号>-<随机后缀>/` 写入两版 HTML、导出清单和 `replay-report.json`。回归失败会返回非零退出码。要测试开发分支，请先提交待测改动，再在该工作树运行命令。

## 首次兼容结果与后续动作

2026-11-23 使用主线 `82cf45462bf19a3b9f13cd91001e8f433423d56f` 与 D2.0 的同一套示例素材实测。原版、换镜版各自完成「救援已应答」「静默守候」，共四次。Chrome 断网重开后可读回快存，外部请求和页面错误均为零。原始录屏仍属于 D2.0 基线。工程验证与工作台人工签收分别记录。

D2.1 的候选联动是一个带预览、版本前置条件和可查询回执的镜头写入动作。Foundation 管审批和重试，Galhub 管工程权限、版本与实际写入。媒体队列接收和最终产出需分别取证。这些接口属于后续开发卡。
