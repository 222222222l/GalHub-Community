# 商业视觉小说界面案例与取舍（2026-11）

样本是“受到用户认可且具销售/活跃规模的作品”，不是 UI 美学的严格因果实验。销量受剧情、角色、发行、价格、推广、历史 IP 等因素共同影响；不得用销量直接证明某个按钮样式更有效。以下设计观察为对公开展示图的定性拆解，不是开发者官方设计主张。

| 游戏 | 可核验证据 | 值得借鉴的 UI 机制 | 不应照搬 |
| --- | --- | --- | --- |
| NEKOPARA（猫娘乐园） | 官方网站历史说明系列超 600 万，2026 年新作公告称超 700 万套： https://nekopara.com/en/introduction_en | 蛋糕店世界观贯穿标题、菜单与圆润面板；角色立绘是最强视觉主体，文字放于底部相对安静的区域 | 原角色、猫耳图标、专有花饰 |
| Doki Doki Literature Club | Team Salvato 公布超过 2000 万下载，发行方 2024 新闻稿称 3000 万玩家（多数为免费用户，不是售出 3000 万份）： https://teamsalvato.com/games | 看似普通的明快校园界面与后续元叙事相联系；UI 本身可以成为剧情机制 | 粉色圆点、原始菜单系统、故障动画照抄 |
| Slay the Princess | 开发商 2026-02 公告 100 万份： https://steamcommunity.com/app/1989270/announcements/ | 黑白手绘和文字分支高度统一；减少装饰，把视觉注意力留给令人不安的原画与选项 | 原插画、选择项文字与角色 |
| Summer Pockets | Steam 多语言评价长期“好评如潮”： https://store.steampowered.com/app/897220/Summer_Pockets | 海边、天空、夏日光线成为标题页构图基底；清爽留白与单列菜单协调 | 直接复制封面布局、Logo |
| CLANNAD | Steam 多语言评价“好评如潮”： https://store.steampowered.com/app/324160/CLANNAD/ | 情感叙事与朴素的对白优先原则，避免工具栏干扰立绘 | 旧引擎的低分辨率/小字体问题 |
| STEINS;GATE | Steam 多语言评价“好评如潮”： https://store.steampowered.com/app/412830/STEINSGATE/ | 科技元素应为故事设定服务，局部设备/信息界面可以强化世界观 | 满屏仿手机 UI、过量噪声 |
| Aokana（苍之彼方的四重奏） | Steam 英文评价“好评如潮”： https://store.steampowered.com/app/1044620/ | 明亮场景里低干扰对白带、在关键时刻把选项独立浮出；色彩和光线服从 CG | 原有品牌设计和校园服装元素 |
| VA-11 HALL-A | Steam 英文评价“好评如潮”： https://store.steampowered.com/app/447530/ | 复古终端语言与调酒交互一致；深色底、精确网格和少量高饱和状态色 | 产品内游戏机制/独特原 UI |

基础方法参考 Anthropic frontend-design：https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md 。新 skill 独立写作，不复制源文件、外部游戏 UI 图包或受保护字体。

可访问性阈值原始资料：
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
- https://gameaccessibilityguidelines.com/use-an-easily-readable-default-font-size/

调研后可验证的结论是：高识别度来自“作品题材→视觉材质→排版规律→游戏交互”的稳定映射，而不是任意叠加渐变、霓虹边框、玻璃卡片、复古字体。进一步证明“这些设计提高销量”需要用户测试或 A/B 实验。
