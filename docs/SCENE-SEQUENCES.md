# 面向内容的预编排制作 / Content-first scene sequences

本次把“对白 → 舞台 → 转场”的重复制作步骤合并为一个确定性事务。Agent 提供公共配置和内容差异；引擎展开为原生事件。没有新增运行时、模型调用、资源生成或第二份剧情主数据。

## Librian 实现分析

分析来源：RimoChan/Librian master，2026-11-13 读取实际代码；以下是设计借鉴，未复制其实现或素材。

| 源文件 | 实现逻辑 | 本项目采用方式 |
| --- | --- | --- |
| [readme.md](https://github.com/RimoChan/Librian/blob/master/readme.md) | Liber 剧本结合背景、出场组、人物表情和对白 | 公共 defaults + 仅含差异的 shots，继续沿用现有 JSON 工具协议 |
| [讀者.py](https://github.com/RimoChan/Librian/blob/master/librian/librian本體/librian虛擬機/讀者.py) | 解释语句、推进到对白/选项，再导出演出快照；导出后清理音效等临时状态 | 编译为现有 turn.committed / stage.composed / scene.effects.saved；SFX 不继承 |
| [鏡頭.py](https://github.com/RimoChan/Librian/blob/master/librian/librian本體/librian虛擬機/鏡頭.py) | 角色组映射镜头；列表按人数查默认站位，字典允许显式坐标 | 复用 resolveStage；自动站位，保留同场角色，不要求 Agent 写 x/y/scale |
| [角色.py](https://github.com/RimoChan/Librian/blob/master/librian/librian本體/librian虛擬機/角色.py) | 角色映射衣服/表情图层，省略时选默认项 | 复用角色卡、portraitVariants 和已有局部表情贴片 |
| [箱庭.py](https://github.com/RimoChan/Librian/blob/master/librian/librian本體/librian虛擬機/箱庭.py) | 剧本栈支持跳转、调用和选项 | 复用现有世界线和 entryChoice；不建立第二套跳转解释器 |
| [演出.coffee](https://github.com/RimoChan/Librian/blob/master/librian/librian本體/前端/src/演出.coffee) | 前端消费快照；比较当前背景/BGM，避免无变化的重复切换 | 同一演出使用已存在的播放器；仅场景边界自动转场 |

值得借鉴的是作者只声明创作意图，默认行为由引擎承担。Librian 的 Python exec、前端 eval 和 pickle VM 存档不迁入本项目；当前 JSON 事件、修订控制和离线播放已有明确边界。也没有为了模仿语法新增 Liber 解析器及同步转换成本。

## 已交付接口

- Assistant / CLI: game_scene_sequence。
- HTTP: POST /api/projects/:id/scene-sequence，仍需既有认证、编辑权限和 CSRF。
- engine: writeSceneSequence；HTTP、HTTP 模型与 pi 工具走同一函数。
- operation=preview：完整展开和检查，不改变项目或 revision，不返回 ok=true。
- operation=append：一次修订保存整组镜头；任何一项无效整批回滚，返回实际 turnId 与可读编排回执。
- 每次 1–50 镜头，总计最多 2000 句、100000 字符；不拆成多次后台收费任务。

## 最小调用示例

先用 game_inspect 取得 revision、sessionId、角色和实际素材 filename。以下 filename 是占位说明，不可原样执行。

~~~json
{
  "revision": 12,
  "sessionId": "已有世界线ID",
  "operation": "append",
  "defaults": {
    "location": "雨后的车站",
    "cast": [{"characterId": "mio"}, {"characterId": "rin"}],
    "background": "已读取的背景filename",
    "bgm": "已读取的音乐filename",
    "preset": "dialogue"
  },
  "shots": [
    {"title": "重逢", "lines": [{"speaker": "mio", "text": "你终于来了。"}]},
    {"title": "等候", "lines": [{"speaker": "narrator", "text": "她把信收进了口袋。"}]},
    {"title": "回应", "lines": [{"speaker": "rin", "text": "这次不会再走了。"}]},
    {"title": "微笑", "cast": [{"characterId": "mio", "variantId": "已存在的差分ID"}], "preset": "closeup", "lines": [{"speaker": "mio", "text": "说好了。"}], "ending": "重逢"}
  ]
}
~~~

不确定编排时把 operation 换成 preview；检查通过后用同样内容 append。preview 不生成 proposal，也不锁定修订；项目变化后必须重新读 revision。不要为了取得镜头 ID 再读取完整工程，append 已返回每个实际 turnId。

CLI 复用现有工具目录与执行器：

~~~text
node scripts/game-tools.mjs list
node scripts/game-tools.mjs call --project <ID> --tool game_scene_sequence --input <JSON文件> --url http://127.0.0.1:14311
~~~

## 继承与预编排规则

| 字段/情境 | 规则 |
| --- | --- |
| location / background / bgm / bgmVolume / preset | defaults 设置一次；镜头覆盖后沿用到本次序列后续镜头 |
| background / bgm 空字符串 | 明确清空；与省略不同 |
| 未提供 cast | 按对白角色首次出现入场；同地点旁白保留已在场人物；换地点重置；不会提前展示后续人物 |
| 显式 cast | 完整名单替换并沿用，关闭隐式入场；空数组保持空镜/画外音 |
| variantId | 仅使用已有差分；省略/空字符串使用角色基底；更换名单时需保留仍想使用的差分 |
| sfx | 只影响当前镜头，不继承；持续环境音用已有 game_story_batch audio 范围 |
| 自动转场 | 序列首镜头、地点/背景/预设变化时应用；连续对白不重复播放 |
| transition | auto / none / dissolve / black；仅覆盖当前镜头 |
| 前镜头有 choices | 下一镜头必须 entryChoice；不猜选项；其他路线继续 game_branch |
| ending | 结局后禁止追加；结局不能同时带 choices |
| 缺立绘 | preview 返回缺项，append 拒绝；纯文字草稿仍用原 game_scene_write |
| 素材归属 | 只绑定当前项目已有资源；跨项目先显式复用入库 |

预设：dialogue 默认构图、0.35 秒淡入；closeup 单人居中、scale=1.15、0.45 秒淡入；cg 隐藏全部人物、0.6 秒淡入且必须有背景；cut 无自动转场。近景切回普通预设时恢复标准缩放。预设版本在创建时记录为 1，实际数值写入快照；后续代码修改不重算旧编排。

defaults 只在本次调用内生效，不是新的项目全局配置。后续调用仍可继承现有舞台的背景/BGM和同地点已保存 cast；预设名称不会跨调用隐式继承。修改既有镜头继续使用 game_scene_write / game_stage / game_story_batch，避免另建覆盖机制。

## 成本与验证边界

对 N 个需要写对白、绑舞台和配转场的镜头，过去可能需要 N 次写镜头 + N 次舞台写入 + 一次批量转场；现在是 1 次 append，或 preview + append 两次。以 10 镜头的这一特定工作流计算，21 次工具写入降为 1 次；这是接口操作数量对比，不是已测 token、费用或模型成功率。

已测试：自动入场、同场旁白、显式空镜、差分继承、近景/CG/转场、音乐清空、瞬时音效、预览不写入、过期修订、整批回滚、项目权限/素材隔离、选项入口、结局边界、分支快照、HTTP 共用事务、HTML 离线导出。测试素材是夹具，证明工程契约，不证明真实画面和模型审美。

未新增：自然语言剧本解析、复杂动作自动导演、镜头级配音批量生成、任意自定义预设编辑器、WebGAL 源语法转换。没有付费模型实测，也未以单测宣称创作质量提升。

## English summary

The new game_scene_sequence tool compiles shared defaults and per-shot content into existing native events in one atomic revision. Deterministic presets handle framing, cast continuity, background/music binding and transitions. Preview performs no writes or model calls. Append returns actual shot IDs and resolved staging. Runtime, branching and offline export remain on the existing event pipeline. This is an original implementation inspired by Librian's script-first design; no Librian code or assets were copied. Operation-count savings are structural, not measured token or billing savings.

验证结果：327/327 测试通过，包含 7 项新增序列测试；离线 check 通过。正式工作台 http://127.0.0.1:14311 已认证读回 game_scene_sequence；原 8 个工程与连接配置哈希未变。本次前台新增回执未做浏览器交互实测。
