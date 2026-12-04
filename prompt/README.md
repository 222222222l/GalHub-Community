# 提示词润色模板

这里的文件就是润色时真正发给模型的提示词，改完保存即生效（按文件修改时间热加载，下一个素材任务用新版本，不用重启服务）。找不到文件或内容异常简短时，素材任务直接报错，不会悄悄退回旧提示词。

| 文件 | 用在哪 | 说明 |
|---|---|---|
| `system_prompt_t2i.txt` | Qwen Image 2.1 工作流 · 本次没有参考图 | Qwen-Image 2.1 官方文生图改写模板，原样作为系统提示词发送 |
| `system_prompt_edit.txt` | Qwen Image 2.1 工作流 · 本次带参考图 | Qwen-Image 2.1 官方图片编辑润色模板，原样作为系统提示词发送 |
| `galgame-runtime.md` | 上面两种情况都要 | 本项目运行时要求：输出信封、模型看不到参考图、画面文字逐字保留、素材类型硬约束 |
| `galgame-runtime-no-negative.md` | 仅当目标工作流 CFG=1 或没有负向输入 | 把负向要求改写成正向描述（否则负向词不参与采样） |

判定条件只有一个：工作流图里存在 `TextEncodeQwenImage21` 节点。Krea 2、MiniMax Music 3 与自定义工作流不走这里，仍用服务端内置的通用润色规则。整套 UI 图集与艺术字标题是固定布局任务，不做自由润色。

## 官方来源与项目适配

2026-11-16 核对 [QwenLM/Qwen-Image-2.1](https://github.com/QwenLM/Qwen-Image-2.1) 修订 `ab96caa944157ca28a4f36b695c3047549f48f98`：两份现有模板与官方 `prompt_rewrite/prompts/` 文件逐字节一致，未修改。编辑模板 SHA-256 为 `e378fea686a1431581ba4c654d332ae96adad633f144ae738ec8ce9c4fd66439`；文生图模板为 `a77c9a06c59b120741141d9514b95682bb8761d02bec49ca61def7b2b3d9fb99`。

官方仓库该修订未提供独立 Skill。`skills/qwen-image21-edit/SKILL.md` 是本项目原创整理的多图编辑适配指南，按需进入沉浸导演上下文；参考角色/背景收集、上传、编号和真实画布尺寸由代码执行。原文模板仍只供官方增强器协议使用，不用“已内置 Skill”代替实际图片输入。

官方模板保留其上游 [Qwen RESEARCH LICENSE AGREEMENT](https://github.com/QwenLM/Qwen-Image-2.1/blob/ab96caa944157ca28a4f36b695c3047549f48f98/LICENSE)，协议原文保存为 `Qwen-Image-2.1-LICENSE.txt`；它不是 Apache-2.0。来源、原文及适配指南的归属分别保留。

## 调用结构

- 系统提示词 = 对应官方模板文件原文，一字不改（包括结尾那句 `The user's edit instruction to rewrite is:`）。
- 用户消息 = 运行时增补 → 一行「以下为待处理数据」→ 数据 JSON：`素材类型`、`项目画风`、`用户提示词`、`用户负向要求`、`参考图数量`、`已知输入信息`（含按文件名推断的画幅，标注仅供参考）、`必须逐字出现的画面文字`、`项目硬约束`。

## 模型必须返回

```json
{"rewritten_prompt": "...", "wh_ratio": "3:2", "ratio_follow": "", "negative": ""}
```

文生图任务没有 `ratio_follow`。服务端读取方式：

- `rewritten_prompt` → 提交给 ComfyUI 的正向提示词（编辑任务会合并多余换行，长度上限 9000 字符）。
- `wh_ratio` → 用户本次没有手填输出宽高时，按约 1 MP 吸附到工作流的宽高控制上（Qwen 预设为 256–2048、32 的倍数）；超过 5:1、格式错误或缺控制时沿用工作流保存的宽高。
- `ratio_follow` → 不改变画布，沿用工作流保存的宽高。
- `negative` → 负向输入框；模型漏给时原样带回用户填写的负向词。

返回不是合法 JSON、多图任务丢掉 `<imageN>` 标记、或改动了歌词，任务失败且不提交 ComfyUI。

## 自定义位置

设 `GAL_STUDIO_PROMPT_DIR` 指向其它目录即可整体换一套模板（文件名保持不变）。两份官方模板按你放进 `prompt` 目录的原样发送，本项目没有改动它们；如果你要改，建议把项目专属的规则仍然写在 `galgame-runtime.md` 里，方便日后区分官方规则与项目规则。
