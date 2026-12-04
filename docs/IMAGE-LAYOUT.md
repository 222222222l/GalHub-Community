# 海报与封面的区域布局

入口：左侧「游戏 UI」→「区域布局 · 海报 / 封面生图」。

1. 选择横版、竖版或方形画布，填写整体画面描述。
2. 点击「框选提示词区域」后在画布拖出矩形；选择区域填写人物、动作、背景、留白等提示词。拖动矩形移动位置，拖右下角改变大小，也可输入百分比。
3. 从左侧拖入角色。已有立绘会进入布局导图并单独作为身份参考；无立绘时使用角色描述。
4. 可启用「编辑当前封面」保留原封面背景，或用当前视觉模型识别已设置封面的主体框，再手动校正。识别将替换当前区域，可用 UI 撤销恢复。
5. 保存布局到项目，然后转换并预览提示词，点击「按布局生成图片」。结果在工坊队列与素材库中查看，需要手动设为封面。

布局保存在 `gameUI.imageLayout`，随项目工程包导入导出；它是制作元数据，不作为游戏 UI 按钮显示。区域坐标为左上角起算的 `x/y/width/height` 百分比。图像识别返回的 `box_2d` 使用 `[ymin,xmin,ymax,xmax]`、0–1000，服务端验证后转换。识别同时保存源框与原图尺寸；画布留白会自动换算。拖动识别主体时，导图清除源框并搬移裁片，提示词要求补全原处背景、避免复制人物。原封面变化后需重新识别。整体与区域描述总长限制为 6500 字（含生成时的参考图说明），超限会在模型调用前拒绝。区域可重叠，后加入的角色在布局导图中绘制于前层。

## 提示词与参考图

- 第 1 张为布局导图；编辑模式第 2 张为原封面；之后按区域首次出现顺序放入角色立绘。参考图容量不足会停止提交，不会丢图或改变编号。
- 使用项目内 `prompt/system_prompt_t2i.txt` / `system_prompt_edit.txt` 官方改写模板及现有运行时补充。输出信封为 `rewritten_prompt`、`wh_ratio`、`ratio_follow`（编辑）和 `negative`。
- 框坐标转换成自然语言位置与占比描述，服务端在润色后保留这些确定性约束；布局导图辅助视觉构图。没有假设 Qwen 支持未公开的 bbox 控制 token，也不保证像素级锁定。导图不绘制框线或编号，最终提示词明确排除规划标记。
- 默认润色跟随「连接设置」中的语言模型，已取消 Qwen3.8-27B 硬编码限制。密钥只在执行时从服务端设置读取，任务记录只存 provider/model 等非敏感信息。

官方依据：[Qwen-Image 2.1](https://github.com/QwenLM/Qwen-Image-2.1)、[文生图改写模板](https://github.com/QwenLM/Qwen-Image-2.1/blob/main/prompt_rewrite/prompts/system_prompt_t2i.txt)、[编辑改写模板](https://github.com/QwenLM/Qwen-Image-2.1/blob/main/prompt_rewrite/prompts/system_prompt_edit.txt)、[Gemini 3.8 Flash 模型 ID](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash)。

## 网络与失败处理

Gemini 官方接口使用 `https://generativelanguage.googleapis.com/v1beta`、模型 `gemini-3.8-flash`。网络需代理时，可在支持该参数的 Node 版本中使用 `node --use-env-proxy server/index.mjs`，设置 `HTTPS_PROXY`，并让 `NO_PROXY` 包含 `localhost,127.0.0.1,::1`，避免本地 ComfyUI 走代理。密钥在工作室连接设置中填写，不放进启动命令、版本库或工程包。

429/503 最多重试两次；仍失败则显示原因，不提交生图。区域定位和最终图片效果须以真实模型输出检查，单元测试只验证格式、边界和数据流程。

OpenAI 兼容的多模态模型通过 Chat Completions 的 `image_url` 数据 URI 接收封面图片。例如中转接口 `https://api.laozhang.ai/v1`、模型 `qwen3.8-flash`。文字改写和 bbox 识别均跟随当前连接；所选模型必须实际支持图片输入。不会因为视觉调用失败而悄悄只发送文字。

本机验收采用 `enable_thinking=false` 进行直接回答，使用连接设置的额外 JSON 参数传递；参数依据 [Qwen 官方深度思考说明](https://www.alibabacloud.com/help/en/model-studio/deep-thinking)。识别仅上传最长边 1280 像素的 JPEG 副本，原素材保持不变。


## 透明立绘与半身构图

- 选择画布上的角色，在右侧点击「抠图当前角色 · 保留原图」；角色卡的「生成 / 更换角色立绘」里也有相同操作。独立 `RMBG 1.4 · 立绘独立抠图` 工作流只处理现有图片，不重新生成角色或调用语言模型。完成后更新角色插槽，并保留「抠图前原图」与「透明抠图」差分。若等待期间立绘被更换，结果只保存为透明差分，不覆盖新立绘。
- 本地使用 `BRIA_RMBG_ModelLoader_Zho → BRIA_RMBG_Zho → SaveImage`，源图由 `LoadImage` 读取。需要已有自定义节点及其 `RMBG-1.4/model.pth` 权重；工作室不会自动下载安装。任务执行时按当前 ComfyUI 地址重新上传源图，失败可在工坊重试。
- 「构图调整」可放大为半身、放大 25% 或缩小 20%。可直接拖出画布，位置允许负数，宽高最多 400%；至少保留一小部分在画布内。画布和生成导图使用相同裁切，提示词使用可见范围并要求保留截断构图、不缩回全身。
- 额外框选的提示词直接显示在框内；右侧输入时实时预览。框内文字只用于编辑提示，不烘焙进生成参考图。
