# AI 辅助游戏 3D 角色与场景自动化生产管线：行业案例、开源选型及 Agentic-Galhub 集成计划

> 日期：2026-11-20  
> 状态：研究和实施方案；未执行模型安装、真实推理或引擎构建  
> 目标：围绕「沉浸式交互制作 + 生成式资产」，使当前 2D/媒体生成工作台能够自动输出可验证、可编辑、可导入 Godot / Unity / Unreal 的静态道具、场景和基础动作角色。  
> 相关规划：[跨引擎总计划](PLAN-CROSS-ENGINE-2D-3D.md) · [生成画布](PLAN-GENERATION-CANVAS.md) · [TODO](TODO.md)

## 0. 结论与正确的工作分工

最有性价比的短期路线是：

**Krea/Qwen 参考图 → ComfyUI 官方 Pixal3D/TRELLIS.2 原生 3D 工作流 → ComfyUI 原生 Mesh 清理/PBR 烘焙 → SaveGLB → 格式/画面/面数检查 → 按需 Blender 清理、LOD、碰撞、枢轴 → 项目 3D 候选库 → Godot/Unity/UE 原生资产导入和交互装配 → 回归验收**。

重要的新事实：截至 2026-11-20，ComfyUI 已有**官方 Pixal3D + TRELLIS.2 双模型模板**，其原生节点包括 SaveGLB、RemeshMesh、DecimateMesh、UnwrapMesh、BakeTextureFromVoxel、BakeNormalMapFromMesh、BakeAmbientOcclusion、ApplyTextureToMesh、MeshSmoothNormals。无需默认依赖旧的第三方 Pixal3D 自定义节点；只有本机 ComfyUI 版本/硬件不兼容时，才比较第三方兼容方案。

短期闭环优先级：
1. **P0 静态道具**：家具、门、宝箱、道具、建筑模块。对模型外观、材质、碰撞、位置、引擎导入形成真实闭环。
2. **P1 程序化场景**：优先复用合格道具，按 SceneIR 进行受约束布局、实例化、导航和玩法绑定；AI 只处理缺件与审美选择。
3. **P1 可动角色**：基础网格、PBR、标准骨架、蒙皮、动画重定向与运行时测试。人体/四足、面部、服装分开验收，不把 rigging 成功等同可发布质量。
4. **P2 生成式完整世界**：HY-World/3DGS/大场景重建只做可选研究。模型输出的高观感环境通常缺乏可编辑部件、碰撞、LOD 与规则关联，不直接作为游戏工程。

业务边界：先聚焦文字驱动/轻玩法的交互作品、SLG、轻 RPG、2.5D/3D 叙事，不为了追赶世界模型而重建一个全功能 3D DCC 或商用引擎。

## 1. 行业证据与厂商流程

| 厂商 / 原始资料 | 已公开事实 | 可复用的生产原则 | 证据边界 |
| --- | --- | --- | --- |
| [Tencent Motus（Gamescom 2026）](https://www.tencent.com/en-us/articles/2202231.html) | 静态角色经自动 rig/skin、文本/视频/关键帧动作及脚滑/穿模等修复，配合实时角色交互 | 拆为独立受检工序；蒙皮和动作质量是角色产线的一部分 | 未公开完整模型权重、所有游戏资产自动化率 |
| [EA 影响报告](https://www.ea.com/impact) | 已披露 AI/ML 参与 150+ 体育场相关产线、11,000+ 球员数字形象和大幅缩短制作周期 | 结构化角色/体育场模板、批量变体、统一 QA 与复用，比单次生成全部组件更经济 | 公开内容没有给出可复现的资产 DAG 或各步产出占比 |
| [Roblox Cube / CubePart](https://github.com/Roblox/cube) | 研究中的 part-aware 3D 生成与部件结构，用于可交互对象 | 游戏对象需可独立操纵的零件、枢轴与语义 ID | 研究权重/代码许可证受限，不能直接成为默认商业资产流程 |
| [Unity AI](https://unity.com/products/unity-ai) | 3D Object Generator 与编辑器上下文集成；官方将若干静态生成定位为占位/原型 | 用户在原生场景中发起生成、预览、选择、替换 | 宣传演示不证明网格已满足目标平台性能指标 |
| [Unity Industry AI Workflows（2026-10）](https://unity.com/blog/unity-industry-product-releases-2026) / [开源代码](https://github.com/Unity-Technologies/industry-ai-workflows) | 实验性 Agent 串联导入、修复、优化、QA render、导出、发布、标记与版本管理 | 极值得复现的完整质量门禁与资产追踪范式 | Pixyz SDK 与部分功能为商业授权；官方明确称 Experimental |
| [Epic MetaHuman](https://www.metahuman.com/) | 规范化人物网格、面部/身体 rig、表演捕捉与动画转移 | 高质量角色需要标准拓扑、骨架、表情系统和动画 QA | 主要为 UE 专有能力，非自由开源基础设施 |
| [NetEase 2025 20-F](https://www.sec.gov/edgar/search/) | 官方年报披露 AI 在美术、动画、测试和场景生产中的应用 | 优先按特定游戏垂类建标准资产库、流程模板与质量标准 | 细节不足以重建完整闭源内部流程 |
| [Unreal PCG](https://dev.epicgames.com/documentation/en-us/unreal-engine/procedural-content-generation-framework-in-unreal-engine) | 以规则/节点生成建筑、生态、地形与大规模场景；MCP/LLM PCG 工具已在官方文档说明 | 大型场景要采用规则化实例与空间约束，而非逐件生成全部几何 | UE 的 PCG 图是引擎专有实现，不直接作为跨引擎 SceneIR |

行业使用率参考：[GDC 2026 State of the Game Industry](https://gdconf.com/article/gdc-2026-state-of-the-game-industry-reveals-impact-of-layoffs-generative-ai-and-more/) 显示 36% 受访从业者工作中使用生成式 AI；在使用者群体内，研究/构思 81%、原型 35%、资产生成 19%。这些口径体现 AI 制作仍以辅助与原型为主，不能将公司展示推导为全部 3D 内容已全自动生产。

## 2. 开源模型与工具选型

### 2.1 几何与 PBR

| 方案 | 能力与特点 | 运行/集成形态 | 许可/工程判断 | 优先级 |
| --- | --- | --- | --- | --- |
| [ComfyUI 官方 Pixal3D/TRELLIS.2 工作流](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/3d_pixal3d_trellis2_image_to_model.json) | 单图→3D，带 PBR、法线、AO、UV 烘焙、网格加工与 SaveGLB | **当前 ComfyUI 执行器直接复用**；需升级可用节点与模型权重 | 首选；官方模板是 UI Graph，需转换/展开为本项目能提交的 API Graph | P0 |
| [TencentARC/Pixal3D](https://github.com/TencentARC/Pixal3D) | 以 pixel-aligned 条件生成 3D，支持单图/多视图，2026 年发布 | 原生 Worker 或 ComfyUI 官方图 | 项目 MIT，第三方依赖/图像编码器单列 | P0 |
| [microsoft/TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | 4B 模型，O-Voxel、较高分辨率几何和 PBR | ComfyUI 官方同图切换或独立 Python Worker | 主项目 MIT，官方要求 NVIDIA 约 24GB+ 显存和 Linux/CUDA 环境，依赖再审 | P0 |
| [VAST-AI-Research/TripoSR](https://github.com/VAST-AI-Research/TripoSR) | 单图快速生成轻量 mesh | 可选 Python Worker | 低显存快速候选；并非完整高质量 PBR/游戏资产 | P0 备选 |
| [Hunyuan3D 2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) | 3D 几何/PBR 贴图 | 独立 Worker/Comfy 图 | 腾讯专用社区许可证有地域/使用约束，**不作为全球默认商业路线** | P1 可选 |
| [AssetFurnace](https://github.com/Bingeljell/image-to-3dlab) | 统一多模型→3D、后处理、自动 rig、动作、GLB、provenance 与 MCP | 可研究其 CLI、manifest、Blender helpers，逐模块复用或用独立 Worker 桥接 | 主程序 Apache-2.0，模型/依赖保留独立许可；部分后端真实硬件覆盖不全，需复测 | P0 参考 |

**AssetFurnace 是最值得直接对标的开源竞争项目**：2026 年 11 月版已串联 Pixal3D、TRELLIS.2、Hunyuan、Blender、角色 Rig、预设动作与 provenance；尤其值得复用的是每件 GLB 自动生成输入/输出哈希、模型来源、参数、授权等级的边车清单。不应复制其整套前端/任务队列，以免与现有 MediaQueue 形成双轨。

### 2.2 骨骼、蒙皮与动作

| 项目 | 可执行能力 | 限制与集成建议 |
| --- | --- | --- |
| [SkinTokens](https://github.com/VAST-AI-Research/SkinTokens) | 网格→骨架/蒙皮，或已知骨架蒙皮 | 研究仓库提供推理权重，约 14GB 显存级要求；需骨架标准化、骨骼比例和权重形变 QA |
| [UniRig](https://github.com/VAST-AI-Research/UniRig) | 通用自动绑定研究路线 | 可做对照基线；权重版本与骨骼/导出格式逐项核验 |
| [AniGen](https://github.com/VAST-AI-Research/AniGen) | 单图直接生成可动画角色，SIGGRAPH 2026 | MIT 主源码，但所含 CUBVH 代码带研究/非商用限制；默认只在研究隔离环境运行 |
| [HY-Motion 1.0](https://github.com/Tencent-Hunyuan/HY-Motion-1.0) | 文本→骨骼动作，标准版/轻量版 | 约 26GB/24GB 显存级模型；腾讯社区许可证与地域约束，需核验完整条款；不能直接代替 Unreal/Unity 的角色状态机 |
| [Blender](https://www.blender.org/) + 标准 IK/约束 | Rig 修订、动作重定向、脚部接触修复、表情/服饰处理 | 首版最后质量关口，极端拓扑/衣物/头发需要人工处理 |

角色生产需要两个独立 QA：
- **Static Asset QA**：mesh、PBR、骨骼结构、蒙皮权重、缩放、中心点、材质。
- **Motion QA**：动画变形、骨骼映射、关节限制、脚部接触、滑步、穿模、动作衔接、根运动、循环性。

### 2.3 场景生产与程序化摆放

| 项目 | 关键能力 | 建议 |
| --- | --- | --- |
| [Mira-Scene](https://github.com/VAST-AI-Research/Mira-Scene) | 单图→实例分割、深度/内参、逐物体 mesh、地面、支撑关系、环境图；阶段可缓存/恢复 | **强烈建议复用其处理逻辑和中间对象定义**；先在实验室做 single-image→SceneIR 对照 |
| [Infinigen 2.0](https://github.com/princeton-vl/infinigen) | Blender 程序化材质、物体和房间 | BSD-3；2026 的 2.0 Preview 室内类型仍有限。适合可控程序化填充与测试 |
| [BlenderProc](https://github.com/DLR-RM/BlenderProc) | 程序化布局、物理/碰撞、灯光、多视图、分割/深度渲染 | 适合离线几何/摆放 QA 与训练样本；GPL 条款独立审查 |
| [Unreal PCG](https://dev.epicgames.com/documentation/unreal-engine/procedural-content-generation-framework-in-unreal-engine) | UE 大场景生成、Shape Grammar、植被/城市规划 | UE 原生适配内使用；不要把 PCG 图当通用 IR |
| [HY-World 2.0](https://github.com/Tencent-Hunyuan/HY-World-2.0) | 3DGS/可探索环境/世界重建 | 多 GPU 且编辑粒度、碰撞/对象关系与工程化弱；P2 研究，主要用途为背景和空间参考 |

**建议的主路线是 LLM 生成受约束的 SceneIR，再利用资产库、程序化规则和 Blender/目标引擎装配。** 生成式完整场景适合作为风格/空间布局输入，Mira-Scene 可用来识别物体/深度/支撑关系，但不要让随机 3D 生成器决定全部物体的业务身份、交互规则与碰撞逻辑。

### 2.4 验证、几何和导出基础设施

| 开源工具 | 直接集成位置 | 用途 |
| --- | --- | --- |
| [glTF-Validator](https://github.com/KhronosGroup/glTF-Validator) | Node 工具链 | GLB/glTF 结构和扩展错误 |
| [glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | Node 工具链 | 网格、材质、贴图、实例、压缩转换 |
| [meshoptimizer / gltfpack](https://github.com/zeux/meshoptimizer) | 独立 CLI/Node | 三角面优化/简化/压缩；选项需保留 named nodes 与 extras |
| [Blender glTF IO](https://github.com/KhronosGroup/glTF-Blender-IO) | Blender batch Worker | .blend↔GLB 基础资产交换 |
| [Three.js GLTFLoader](https://threejs.org/docs/#examples/en/loaders/GLTFLoader) | 3D Studio 可选 Viewport | 多角度预览、PBR/动画/骨架查看 |
| [Godot GLTFDocument](https://docs.godotengine.org/en/stable/classes/class_gltfdocument.html) | Godot Editor Adapter | GLB 引入原生项目并测试 |
| [Unity glTFast](https://github.com/Unity-Technologies/com.unity.cloud.gltfast) | Unity UPM Adapter | 引擎内 GLB 导入/运行时引用 |
| [Unreal Editor Python](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-and-automating-the-unreal-editor) | UE Editor Adapter | GLB/FBX/USD 与原生资源的导入、Actor 赋值、测试 |

## 3. 对当前仓库的差距审计（2026-11-20 main）

代码并未支持 3D 资产的正式创建和往返；下列断点需要先修正：

| 当前代码 | 实际限制 | 最小安全改造 |
| --- | --- | --- |
| server/util.mjs：MEDIA_KINDS | 只有 background/cg/portrait/bgm/sfx/voice/ui/video | 新建 AssetCapability/AssetKind 语义，不将“mesh”简单当图片 kind |
| server/util.mjs：MIME | 不识别 .glb/.gltf 等 3D 类型 | 加受控的 3D MIME + 格式嗅探与大小上限；.blend 源文件另做 DCC 工作件类型 |
| server/comfy.mjs：expectedMediaPrefix | 非音频/视频默认按 image/* 输出处理 | 任务声明 output.portType 与 output.mime，Mesh 输出独立解析 |
| server/comfy.mjs：validateWorkflow | 只接受旧 MEDIA_KINDS，bindings 不包含 mask/multiview/mesh | 版本化 Capability Manifest，兼容现有绑定；前端参数由声明生成 |
| server/library.mjs：registerLibraryAsset | 资产入库类型硬限制旧 MEDIA_KINDS | 支持 mesh3d/material3d/rigged-character 等正式资产与来源追溯 |
| server/assets.mjs | 资产枚举以现有角色、镜头、音视频/图片引用为主 | 扩展 SceneIR entity/mesh/材质/动画/实例关系 |
| server/project-package.mjs：assetName | 正则不含 GLB、glTF、DCC 文件；未知根字段受限 | 新包版本与资源扫描/大小策略；避免直接放宽旧 JSON 全量信任 |
| server/package-records.mjs | 512 MiB 压缩、768 MiB 解压上限 | 内容寻址外置资产或可选 3D Bundle，旧包兼容不变 |
| server/studio-tools.mjs：game_media | 只能根据图片/音视频任务的语义调用 | 增加 3D Typed Actions、QA、场景摆放、引擎导出 |
| docs/PLAN-GENERATION-CANVAS.md | GC 流水线对 2D/视频设计较完整 | 增 Mesh3D / Material3D / Rig / Animation / Scene 输出端口，复用 GC 的历史/比较/确认机制 |
| docs/PLAN-CROSS-ENGINE-2D-3D.md | 已规划 XE-02/03/04/06 等 | 本文件补足“具体开源后端、原生 Comfy 工作流和自动验收门槛” |

不要为了支持 GLB 就直接向旧列表追加一个 kind 而绕过现有输出验证。需要独立命名的 AssetIR/CapabilityIR，和现有 MediaQueue 在任务生命周期层统一。

## 4. 推荐的端到端架构

~~~text
  作者/Agent: “给酒馆增加可开合宝箱与可交互 NPC”
               │
     StoryIR / SceneIR / Asset Manifest
               │
         Capability Resolver
               │
       已有素材库命中？ ─────────── YES ───────┐
               │ NO                           │
     ┌─────────┴──────────┐                    │
     │                    │                    │
  图片生成与参考        Mesh3D 生成             │
  Krea/Qwen           Pixal3D/TRELLIS         │
     │                    │                    │
     └────────────────────┤                    │
                          ▼                    │
                 Mesh Process / Blender        │
                 UV/PBR/LOD/枢轴/碰撞           │
                          │                    │
                     Asset QA                  │
                 GLB/法线/贴图/多视角           │
                          │                    │
                 候选资产 + 人工采用            │
                          └─────────┬──────────┘
                                    │
                          SceneIR + RulesIR
                                    │
                       Godot / Unity / UE Adapter
                                    │
                     编辑器导入、运行和 QA 截图
                                    │
                      可编辑项目/资产发布报告
~~~

### 4.1 工作流元数据与 provenance

每个 TaskAttempt 必须冻结：
- projectId、canvasId、runId、nodeId、attemptId、capabilityId/version；
- 输入资产 SHA256、实际 Seed、宽高/采样步数/材质精度、模型及编码器版本；
- ComfyUI API graph SHA256、内置/第三方节点版本、Blender 与导出工具版本；
- GLB 输出 SHA256、真实面数/顶点数、包围盒/单位/轴、材质/纹理统计；
- 许可清单：模型权重、编码器、预处理、插件、生成素材来源；
- QA 报告、实际执行状态、需要人工复核的问题；
- 已采用/候选状态与正式场景/角色引用。

已有工作流重试按原快照运行；修改 Seed/模型/参数必须新建分支。断线恢复仅读取已持久化任务，不能再生成相同资产并重复绑定。

### 4.2 Capability Manifest 示意

~~~json
{
  "id": "image-to-pbr-mesh",
  "version": 1,
  "inputPorts": [{"name": "reference", "type": "image", "required": true}],
  "parameters": {
    "backend": {"type": "enum", "values": ["pixal3d", "trellis2"]},
    "seed": {"type": "integer"},
    "targetFaces": {"type": "integer", "min": 1000, "max": 100000},
    "textureResolution": {"type": "integer", "values": [512, 1024, 2048]}
  },
  "outputPorts": [
    {"name": "mesh", "type": "mesh3d", "format": "glb"},
    {"name": "qa", "type": "report"}
  ],
  "adapter": {"type": "comfy-api", "workflowId": "builtin-pixal3d-trellis2"},
  "requiredCapabilities": ["SaveGLB", "DecimateMesh", "UnwrapMesh"],
  "licensePolicy": "component-inventory-required"
}
~~~

示例里 outputPorts 的类型不应被旧 image/png 校验吞掉。参数表应从固定的 ComfyUI API workflow 节点映射发现，再经手工审查保存为稳定 manifest，不能让模型猜任意节点 ID。

### 4.3 优先采用官方 ComfyUI 3D 工作流的具体步骤

1. 检测当前 ComfyUI 版本和 GET /object_info 的实际节点能力。优先判断原生 Pixal3DConditioning、Trellis2、SaveGLB、RemeshMesh、DecimateMesh、UnwrapMesh 等是否存在。
2. 将 [官方单图工作流](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/3d_pixal3d_trellis2_image_to_model.json) 的当前版本锁定在仓库引用清单。原模板是前端 UI graph，必须转成 API graph，并保留各阶段模型/采样约束。
3. 提供语义输入：reference、backend、seed、meshResolution/targetFaces、textureResolution；不需要普通创作者理解三阶段采样图。
4. 检查 ComfyUI 模型目录：Pixal3D/TRELLIS.2、DINOv3、MoGe、shape/texture VAE、BiRefNet 等相关权重。模型缺失时以任务诊断报告呈现，不静默下载。
5. 通过已有排队接口 POST /prompt 提交；读取 prompt_id 和 /history 的对应 SaveGLB 产物记录，按 ComfyUI 返回的 filename/subfolder/type 在授权网关下载。
6. 在服务端校验 GLB magic/header、字节数、文件结构、SHA256 和关联任务身份；注册为候选 Mesh Asset。
7. 应用 glTF-Validator 与 glTF-Transform；必要时将 GLB 送 Blender 外部处理。离线渲染固定四视角预览给 VLM/用户检查。
8. 提交给用户采用后才进入正式 AssetIR 和 SceneIR；目标引擎适配器导入并生成真实回执。

备用方案：[Pixal3D-ComfyUI 第三方节点](https://github.com/Saganaki22/Pixal3D-ComfyUI)。它提供 Windows 环境检查与 GLB 导出，但 Torch/CUDA/FlashAttention/NATTEN 二进制必须与 Python、显卡和 ComfyUI 版本对应。只有官方核心节点确实不适用时才选，避免长期承担重复维护成本。

## 5. 三条标准生产链

### 5.1 静态交互道具：宝箱

需求：“制作一个可以被玩家点击打开的中世纪宝箱，包含锁、盖子、箱体，开启动作和音效。”

~~~text
描述 → 资产库查重/复用 → 参考图 → Pixal3D/TRELLIS.2
  → Mesh/PBR 清理 → 拆分部件或采用已有参数化宝箱模板
  → 规范节点名 body/lid/lock/hinge 与 pivot
  → Blender 碰撞体/LOD/动画/开合约束
  → GLB 校验和四视角 QA
  → 场景实体 Chest + Interactable + Animation + State
  → Godot/Unity/UE 导入并执行开合测试
~~~

**关键工程取舍**：普通单图生 3D 无法保证宝箱天然包含可独立打开的盖子。P0 应优先采用“可开合的参数化宝箱模板 + 生成式网格/纹理替换”的路径，做到保真与可靠；研究阶段可尝试 CubePart 语义部件生成，但须单独授权审查和构件测试。不能凭一句 prompt 就承诺成品自动拥有正确铰链或碰撞体。

验收重点：盖子可独立旋转、轴位置准确、开合过程不严重穿模、碰撞体可用、状态存读档一致，Godot 场景运行测试通过。

### 5.2 角色：酒馆 NPC

~~~text
角色卡/风格/服装设定
  → 正/侧/3/4 参考图
  → Pixal3D/TRELLIS.2 几何候选
  → Blender 清理几何、UV、贴图/服装分组
  → SkinTokens 或 AniGen 生成骨架与蒙皮
  → 映射项目标准骨架、身体比例与动作插槽
  → 预设 Idle/Talk/Walk/Interact；必要时 HY-Motion 辅助生成
  → Blender IK/约束修正 + 自动动作测试 + 人工形变验收
  → GLB/VRM（按需） + RigIR + AnimationIR
  → 绑定同一 CharacterIR，与 2D 立绘共用角色身份
  → Godot/Unity 导入与交互/动画实测
~~~

P1 的“自动化闭环”应定义为**自动完成可行步骤并自动停在需要人工确认的质量节点**。任何服装、发丝、手指和脸部质量问题只标记已生成候选，不作为已验收的正式角色。通用角色优先站姿、标准骨架与小规模动作集；高保真人物和复杂服装后置。

### 5.3 场景：叙事酒馆

~~~text
世界观/剧情 → SceneIR：空间/家具/角色/门/灯/交互约束
  → 资产库检索已存在的桌椅/柜子/门/灯
  → 缺件调用图像→3D 生产链
  → 参数化摆放/寻路/支撑关系/玩家出生点
  → Blender/目标引擎碰撞、NavMesh、环境光与实例优化
  → 多镜头截图 + 物理/遮挡/性能检查
  → SceneIR + RulesIR 打包到可编辑引擎工程
~~~

Mira-Scene 可以研究将一张参考场景图拆成物体、深度、相机和地面布局，其推理 DAG 支持断点复用。它适合辅助 SceneIR 的对象清单与初始布局，最终交互、碰撞和资产身份依然由项目统一规则控制。

场景实例化首先考虑已有资产、参数化变化与镜像布局，不应每个物体都独立耗费高精度 3D 模型推理。大型场景宜由 UE PCG 等目标引擎进行实例生成，跨引擎核心只保存能描述的规则和约束。

## 6. Game-Ready 自动验收标准

建议建立四档资产状态：

| 状态 | 所需证据 | 能做什么 |
| --- | --- | --- |
| Draft | 模型完成、GLB 已存、可预览 | 继续编辑/对比 |
| Clean | Validator 通过、拓扑/材质/坐标基本正常 | 进入资产库候选 |
| Game-Ready | 平台预算、LOD、碰撞/枢轴、材质检查及引用关系通过 | 可在目标引擎中实例化 |
| Engine-Verified | 目标引擎真实导入/打开/交互或动画测试通过 | 可进入正式工程 |

自动检查维度：
- 文件：文件头、GLB 合法性、禁止外部绝对路径、缺纹理、空网格、无效顶点索引、NaN/Inf。
- 网格：顶点/三角面预算、过度细分、非流形/自交、重复/退化面、法线/切线、面朝向、分离部件。
- 材质：PBR metallic/roughness/baseColor/normal/AO、alphaMode、色彩空间、贴图分辨率、材质槽数。
- 几何语义：枢轴、地面接触、单位、朝向、对称性、物体分组、碰撞形状与命名。
- 角色：骨架层级、权重非空/归一、骨骼映射、关键动作下的穿模/脚滑、动画时长/循环。
- 场景：对象引用、门和通道宽度、落地/支撑、相交、路径可达、视线与镜头穿透。
- 引擎：Godot/Unity/UE 原生导入、编辑器校验、脚本编译、交互自动测试、渲染截图和性能预算。

预算值由目标平台模板配置，例如 mobile-low、desktop-medium、desktop-high，不要使用一套对所有游戏生效的固定面数/纹理阈值。评审中计算候选接受率、单资产人工修订时间、重试次数、平均 GPU 时长与真正通过目标引擎验收的比例，而不仅是模型成功返回率。

建立资产关卡：
1. 机械式检查通过可自动标记 Clean。
2. PBR/几何截图可由 VLM 做辅助审美/语义评分，但结果只是建议分数。
3. 涉及骨架、复杂碰撞、可交互部件时要显式验收目标对象。
4. 每个自动修复链设置次数上限，超过即生成待修事项和可复现日志；禁止无限自我修复循环。

## 7. 迭代开发切片（对齐 XE/GC）

本节实施卡已并入[开发总计划](DEVELOPMENT-PLAN.md#spec-3d)。

## 8. 开发环境与资源

本项目当前 Windows + Node ESM，3D 需按需安装，普通 2D 一键运行不得要求额外 GPU/Blender。
- 低显存开发者：使用 TripoSR/压缩模型只做 Draft；有条件才做高质量 PBR。
- 24GB+ NVIDIA 或可租 GPU：Pixal3D/TRELLIS 模型、SkinTokens/AniGen 依官方能力分别实测。
- 高显存/多 GPU：人物高质量、批量生成和世界模型作为可选远程 Worker。将模型下载、CUDA 扩展、PyTorch/Blender 依赖与主仓库隔离。
- 推理和后处理用任务阶段回执；所有模型/插件以版本锁安装，不通过任意来源自动下载可执行脚本。

**本机当前是否可运行**尚未对实际 ComfyUI、CUDA、模型文件或 Blender 进行现场探测。本文的“可直接集成”意为当前架构上具有公开可用的组件和明确接口；实际安装与质量须由相应切片完成验证。

## 9. 授权审计重点

1. **主项目许可证 != 全依赖许可证 != 全模型权重许可证**。例如 Pixal3D 与 TRELLIS.2 主源码 MIT，DINOv3 等编码器另有授权；通过官方模板自动下载的 BiRefNet 也应单列。
2. AssetFurnace 主代码 Apache-2.0，不能据此将所调用的 Hunyuan 权重等一律归入宽松商业授权。
3. Hunyuan3D/HY-Motion 采用 Tencent Community 类许可，存在地域/分发限制；设计为可选的、需许可确认的 backend。
4. AniGen 主代码 MIT，但 CUBVH 部分代码带研究/非商用限制；商业引擎打包前需要排除/替代或取得权利。
5. Roblox CubePart 属于研究性资产生成路线，代码的 Research-Only RAIL-MS 许可应与权重 OpenRAIL 分开对待。
6. Blender 本身 GPL，独立子进程/插件应保留相应法律义务；GLB 产物、原模型、用户素材有独立权利来源。
7. 用户导入的人像/授权角色、商业游戏角色模型与 R18 内容需要单独遵守肖像权、版权及目标模型/平台规则，不能因为工具支持生成就自动取得素材发行权。

每个可发布 AssetIR 必须提供 provenance/licenseInventory；许可状态 unknown 时进入人工检查，不能自动归为 unrestricted。

## 10. 最终产品定义

目标用户体验：

> 创作者在酒馆世界中说：“在桌子旁生成一只古铜色宝箱，打开后获得钥匙，另外让女侍者走过来提醒玩家离开。”

系统应自动提出清晰的变更计划，查找已有资产、生成缺件、用 Blender/ComfyUI 完成模型加工、创建 SceneIR 物体与 RulesIR 动作、运行目标引擎校验，然后允许创作者在 3D 视口试玩并选择是否采用。

长期护城河来自：**内容语义与真实资产的绑定、可恢复的生成 DAG、可跨引擎编译的规则、可量化质量门禁，以及从人机协作到游戏发行的可靠闭环**；底层模型可持续替换。

---

## 主要资料与复核入口

官方 Comfy：
- [Pixal3D 官方教程](https://github.com/Comfy-Org/docs/blob/main/tutorials/3d/pixal3d.mdx)
- [TRELLIS.2 官方教程](https://github.com/Comfy-Org/docs/blob/main/tutorials/3d/trellis2.mdx)
- [官方 Pixal3D+TRELLIS 双模型图](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/3d_pixal3d_trellis2_image_to_model.json)
- [Comfy 原生 SaveGLB 节点](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy_extras/nodes_save_3d.py)
- [NVIDIA Comfy 3D 资产教程](https://developer.nvidia.com/blog/how-to-build-run-and-scale-high-quality-creator-workflows-in-comfyui)

模型与生产：
- [Pixal3D](https://github.com/TencentARC/Pixal3D) · [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) · [TripoSR](https://github.com/VAST-AI-Research/TripoSR)
- [SkinTokens](https://github.com/VAST-AI-Research/SkinTokens) · [AniGen](https://github.com/VAST-AI-Research/AniGen) · [HY-Motion](https://github.com/Tencent-Hunyuan/HY-Motion-1.0)
- [Mira-Scene](https://github.com/VAST-AI-Research/Mira-Scene) · [Infinigen 2.0](https://infinigen.cs.princeton.edu/docs/latest/Infinigen2.html) · [AssetFurnace](https://github.com/Bingeljell/image-to-3dlab)

行业与工程：
- [Unity Industry AI Workflows 2026](https://unity.com/blog/unity-industry-product-releases-2026)
- [Unity Industry AI Workflows 源码](https://github.com/Unity-Technologies/industry-ai-workflows)
- [Unreal PCG](https://dev.epicgames.com/documentation/unreal-engine/procedural-content-generation-framework-in-unreal-engine)
- [Unreal MCP + PCG](https://dev.epicgames.com/documentation/unreal-engine/working-with-pcg-and-llms-using-unreal-mcp-in-unreal-engine)
- [GDC 2026 调研](https://gdconf.com/article/gdc-2026-state-of-the-game-industry-reveals-impact-of-layoffs-generative-ai-and-more/)
