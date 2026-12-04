# CG 与自动鉴赏

素材库新增 cg（特殊 CG）类别。支持本地导入、媒体 API 和声明支持 cg 的 ComfyUI 工作流；已有内置通用图像工作流仅补 supportedKinds，不替换模型图。默认服务可在连接设置按 CG 单独指定。

CG 复用舞台背景层：普通“应用到编排”保留角色；“作为 CG 演出”清空演员草稿，保存镜头后生效。助手使用 game_stage background=<CG filename>, actors=[]。

## 自动栏目与 UI

游戏 UI → 鉴赏栏目与素材替换：调整 portraits / cg / backgrounds / bgm 的名称、顺序、显隐，并按稳定 entryId 修改标题、隐藏或替换素材。系统 original- / rmbg- 哈希备份默认隐藏，可在此开启；原文件和素材库保留。立绘差分合成 patch.base 与小图展示。

“添加鉴赏入口到当前画面”添加总鉴赏和四个分类按钮；手动关联功能也可逐个配对。素材卡“替换选中元素”只替换图片及原始尺寸，保留动作、位置、大小、层级和文字。保存游戏 UI 后生效。

## HTTP 与助手接口

- POST /api/projects/:id/library-upload：kind=cg，其他字段沿用素材导入。
- POST /api/projects/:id/asset-metadata：revision、assetId、kind=cg，可给旧的剧情 CG 重新分类，保留演出。
- POST /api/projects/:id/ui：revision、config；config.gallery.sections 为栏目配置数组；config.gallery.entries 为 entryId → {title,hidden,asset}。替代素材必须同类别且属于当前项目，文件地址由服务端规范化。
- game_inspect section=ui 返回自动鉴赏清单及稳定 ID；game_ui 合并 config（数组完整替换）。gallery.entries 中 asset=null 恢复原素材，hidden=false 显示。
- UI action：gallery、gallery-portraits、gallery-cg、gallery-backgrounds、gallery-bgm。

## 发布与验证

编辑器与原生 HTML 共用鉴赏清单和播放器。未上场但入鉴赏的素材也会嵌入离线 HTML；差分包含基底依赖，BGM 独立试听，切栏目/关闭停止试听。CG 的剧情解锁规则见下文；其余栏目按作者配置展示。素材去重及工程包往返均保留类别。

单 HTML 素材总量仍受既有 150MB（编码前）限制，可通过隐藏非正式版本控制体积。兼容工程 ZIP 的外部运行时鉴赏界面尚未实现同等行为，本次验收范围为原生编辑器、发布预览、HTML 与工程备份恢复。

验收：320 项测试、npm run check；18753 隔离浏览器验证分类入口、音乐栏目、鉴赏替换保存和 UI 换图保留动作/坐标。正式项目 3 张终幕 CG 已正确分类；剧情帧未变。证据 outputs/2026-11-12-gallery。

## 剧情解锁

玩家 CG 鉴赏默认锁定。共享播放器只在游戏内实际渲染到 CG 背景时记录解锁，逐句演出按当前 shotCue 判断，不会扫描未来剧情提前解锁。锁定项不显示图片和结局名称；立绘、背景和音乐继续按栏目配置展示。

解锁以条目的稳定 ID 与 sourceFilename 关联，鉴赏替换图片不会导致触发失效。浏览器进度按作品共享所有路线，新游戏不清空，刷新可恢复；编辑回放、试玩、发布分别保存。存储不可用时保留当次会话状态。旧已读记录不会自动兑换解锁，载入旧存档播放到对应 CG 即可。离线包仍内嵌完整资源，本机制不提供资源加密。
