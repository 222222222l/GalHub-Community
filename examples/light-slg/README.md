# 潮汐前哨

这是工作区原有 WebGAL 示例《潮汐前哨》的简体中文原生玩法版。沿用原作的开场、三班补给消耗与三个结局，新增独立的「调度」和「结算本班」动作，让玩家可以在确认之前换一种调度或存档。

## 构建与游玩

在仓库根目录运行 `node scripts/build-gameplay-example.mjs examples/light-slg/project.json outputs/g4-slg`。指定新的输出目录即可生成可导入的 `light-slg.galgame` 和独立玩家文件 `light-slg.html`。

双击打开 HTML，点击「开始游戏」，再点两次「下一句」进入调度。若要在工作台预览，启用「轻策略调度」，导入 `light-slg.galgame` 后使用原生预览。这个项目使用 1.0.0 绑定。可用「状态 → 玩法模块」修改初始资源、行动成本、交班次数与结局目标。

1. 第一班点「加固北堤」后点「结算本班」。第二班看到补给 1、堤防 3、信号 0，加固和点灯因补给不足而不可选。
2. 点「取回仓库物资」，暂不结算。点「快存」并关闭提示。关闭页面和浏览器，重新打开同一文件并开始游戏，推进到调度后点「快读」。第二班应恢复已调度的取物与原有资源。
3. 点「结算本班」，第三班补给变为 3。点「点亮信号灯」再结算，抵达「今夜照常靠岸」，最终补给 1、堤防 3、信号 2。
4. 从标题重新开始，按「加固、取物、取物」抵达「堤内的灯」，按「点灯、取物、点灯」抵达「沿坡上行」。每班均需结算。

## 可复验来源

原作保存在项目另一工作区 `experiment/coordination-harnesses` 的本地 `resources/gameplay/slg/entry.json`。其 SHA-256 为 `8d49f7436265eb1d7a738a4eddaf9c80143f51edaed0cdcfb1cf3e2fbcdae857`。原作资源列表为空。这里沿用中文文本、资源规则与结局，提供原生玩家交互。

`node --test test/light-slg.test.mjs` 可验证资源、结果、存档快照和重复动作。可选的 Chromium 实机脚本 `node scripts/verify-light-slg.mjs outputs/g4-slg [preview-copy-directory]` 可用 `GAL_STUDIO_PLAYWRIGHT_MODULE` 和 `GAL_STUDIO_TEST_CHROME` 指向本机的 Playwright 模块与 Chromium 可执行文件。
