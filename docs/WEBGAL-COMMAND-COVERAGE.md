# WebGAL 命令覆盖登记

基线：WebGAL 4.6.6，源码对照提交 `15173bc21339a65da34b78463fca8a304e4d503a`。

**以下样例仅用于命令识别和源文本往返，不是对应语义已在浏览器运行的证明。所有命令的实际执行、存档恢复、并行/阻塞组合仍未完成专项验收。**

源码中出现的未知参数会保留并提示。参数帮助当前不是完整 schema；不能把下表参数列表当作上游全部参数。后续应按实际游戏脚本与参数读取函数逐项扩展。

| 命令 | 当前参数帮助（均含 next / when） | 编辑/保留验证 | 执行状态与语义待验 |
| --- | --- | --- | --- |
| `say` | `speaker` / `vocal` / `volume` / `fontSize` / `fontColor` / `concat` / `notend` / `unlockname` | 注册识别、原文保留 | 依赖官方 runtime；实际 对白 行为未验收 |
| `intro` | `hold` / `fontSize` / `fontColor` / `backgroundColor` / `animation` | 注册识别、原文保留 | 依赖官方 runtime；实际 全屏文字 行为未验收 |
| `miniAvatar` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 小头像 行为未验收 |
| `filmMode` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 电影模式 行为未验收 |
| `setTextbox` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 文本框 行为未验收 |
| `getUserInput` | `title` / `buttonText` / `default` | 注册识别、原文保留 | 依赖官方 runtime；实际 玩家输入 行为未验收 |
| `changeBg` | `transform` / `duration` / `ease` / `animation` / `enter` / `exit` | 注册识别、原文保留 | 依赖官方 runtime；实际 背景 行为未验收 |
| `changeFigure` | `id` / `left` / `right` / `center` / `zIndex` / `transform` / `animation` / `enter` / `exit` / `motion` / `expression` | 注册识别、原文保留 | 依赖官方 runtime；实际 立绘 行为未验收 |
| `changeFigureDiff` | `id` / `left` / `right` / `center` | 注册识别、原文保留 | 依赖官方 runtime；实际 立绘差分 行为未验收 |
| `bgm` | `volume` / `enter` / `unlockname` / `series` | 注册识别、原文保留 | 依赖官方 runtime；实际 背景音乐 行为未验收 |
| `playVideo` | `skip` | 注册识别、原文保留 | 依赖官方 runtime；实际 视频 行为未验收 |
| `playEffect` | `id` / `volume` / `loop` | 注册识别、原文保留 | 依赖官方 runtime；实际 音效 行为未验收 |
| `pixiPerform` | `id` | 注册识别、原文保留 | 依赖官方 runtime；实际 粒子 / 扩展 行为未验收 |
| `pixiInit` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 清除粒子 行为未验收 |
| `setComplexAnimation` | `target` / `duration` | 注册识别、原文保留 | 依赖官方 runtime；实际 组合动画 行为未验收 |
| `setFilter` | `target` / `duration` | 注册识别、原文保留 | 固定版空实现；发布错误 |
| `setAnimation` | `target` / `keep` / `parallel` / `transformFrom` / `writeDefault` / `writeFullEffect` | 注册识别、原文保留 | 依赖官方 runtime；实际 持续动画 行为未验收 |
| `setTempAnimation` | `target` / `keep` / `parallel` / `transformFrom` / `writeDefault` / `writeFullEffect` | 注册识别、原文保留 | 依赖官方 runtime；实际 临时动画 行为未验收 |
| `setTransform` | `target` / `duration` / `ease` / `keep` / `parallel` / `transformFrom` / `writeDefault` / `writeFullEffect` | 注册识别、原文保留 | 依赖官方 runtime；实际 变换 行为未验收 |
| `setTransition` | `target` / `enter` / `exit` | 注册识别、原文保留 | 依赖官方 runtime；实际 转场 行为未验收 |
| `applyStyle` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 样式 行为未验收 |
| `changeScene` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 切换场景 行为未验收 |
| `choose` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 选项 行为未验收 |
| `end` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 结束 行为未验收 |
| `label` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 标签 行为未验收 |
| `jumpLabel` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 跳转标签 行为未验收 |
| `chooseLabel` |  | 注册识别、原文保留 | 固定版未注册；发布错误 |
| `setVar` | `global` | 注册识别、原文保留 | 依赖官方 runtime；实际 变量赋值 行为未验收 |
| `if` |  | 注册识别、原文保留 | 固定版未注册；发布错误 |
| `callScene` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 调用场景 行为未验收 |
| `showVars` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 变量调试 行为未验收 |
| `wait` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 等待 行为未验收 |
| `return` |  | 注册识别、原文保留 | 依赖官方 runtime；实际 返回 行为未验收 |
| `unlockCg` | `name` / `series` | 注册识别、原文保留 | 依赖官方 runtime；实际 解锁 CG 行为未验收 |
| `unlockBgm` | `name` / `series` | 注册识别、原文保留 | 依赖官方 runtime；实际 解锁音乐 行为未验收 |
| `callSteam` |  | 注册识别、原文保留 | 需要外部宿主；网页发布错误 |

自动化：`test/webgal.test.mjs`。语法样例：`resources/scripts/webgal-command-samples.json`。完整基础源文档：`resources/scripts/webgal-example.json`。高级真实作品样本仍待补齐。

明确差异源码：`packages/webgal/src/Core/parser/sceneParser.ts` 未启用 if / chooseLabel；`packages/webgal/src/Core/gameScripts/setFilter.ts` 仅 createNonePerform；内置 Pixi 名为 rain / snow / heavySnow / cherryBlossoms。
