# 文字模型来源与功能路由

工坊「按功能分配模型」提供三种常规文字来源：

- **继承本地 pi 设置与认证**：读取 `PI_CODING_AGENT_DIR` 或默认 pi 目录中的默认服务商/模型，由已安装 SDK 按 pi 自身规则解析可用模型。若未固定默认模型，界面明确显示 pi 的自动选择结果。每次新请求解析当前默认值，不继承另一个终端会话的临时选择。
- **本地 pi · 指定服务商和模型**：从本机 pi 模型目录选择，包括 `google-vertex`。复用 pi 的模型配置、认证和现有 gcloud ADC；不需要把 Vertex 改写为 OpenAI API。也可在高级连接中指定 pi CLI 路径。
- **单独配置 API 连接**：直接填写协议、地址、模型和 Key。支持 OpenAI Chat / Responses、Anthropic 和 Gemini。API 设置与 pi 分开保留；切换到 pi 不会清空 API 地址、模型或密钥，Key 留空保留已有值，清除需显式勾选。

沉浸导演和制作助手分别可跟随常规默认、直接继承本地 pi、指定 pi 模型，或使用独立保存的 API 连接并指定模型 ID。API 选项必须采用 API 协议，不再受常规连接当前是否为 pi 影响。制作助手的 HTTP 工具协议仍要求 OpenAI Chat；图像/声音工作流独立配置。

「保存并测试常规文字模型」先保存，再经过与 AI 续写/文本处理相同的 `generate` 调用，显示实际返回的服务商与模型。保存/测试期间锁定该表单，跨界面刷新仍保留等待状态，避免误改或重复提交；切换面板后完成也不会误报失败。任务开始时固定解析出的模型，后续设置变化只作用于新请求。

## 实现字段

`provider=pi, piMode=inherit` 继承本地；`piMode=model` 使用 `piProvider/piModel`。缺少 piMode 的旧工程配置保持原显式模型行为。独立 API 的协议通过 `apiProvider` 保留；API 地址、模型、私密请求头和 Key 继续使用已有服务端字段。`modelRouting.<feature>.transport` 支持 `pi-local/pi/api`，null 跟随常规默认。显式 pi 功能不受全局继承模式覆盖。

本地默认信息仅返回模型 ID、名称、服务商和来源；不返回 auth.json、API Key、ADC 内容或私密请求头。仅在服务端解析和使用认证。工程包、HTML 与角色/剧情数据不包含这些连接配置。

## 验证

419 项测试与离线检查通过。定向测试覆盖继承默认更新、API/默认 pi 混用、显式 Vertex CLI 参数、私密字段不进入 UI、保存和测试状态锁定、离开面板后测试完成。

隔离副本以独立复制的 pi 配置将默认值固定为 `google-vertex/gemini-4-hydrogen`，浏览器选择继承后，真实返回 `google-vertex / gemini-4-hydrogen` 和“潮汐来信，连接成功。”。原本的 pi 配置未修改；这不代表所有模型或所有网络出口都已验收。证据在 `outputs/2026-11-15-pi-routing`。
