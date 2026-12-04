# 第三方 API 配置

入口：右上角「更多操作 → 连接设置 → 第三方图像 / 视频 / 音频 API」。管理员可添加、编辑、删除多个配置，并为背景、立绘、UI 图片、视频、配音、音效、音乐分别选择默认服务。在「素材 → 生成 / 导入素材」也可以按任务选择服务。默认留空继续使用原 ComfyUI。

## 已实现的协议

| 协议 | 用途 | 交互方式 |
| --- | --- | --- |
| OpenAI Images / 兼容接口 | 生图、单参考图编辑 | `/images/generations` JSON；`/images/edits` multipart；URL 或 Base64 返回 |
| Gemini generateContent | 生图、单参考图编辑 | 内联图片输入与输出 |
| OpenAI Speech / 兼容接口 | 配音 | `/audio/speech`，二进制音频 |
| ElevenLabs | 配音、音效、音乐 | text-to-speech、sound-generation、music；二进制音频 |
| Runway | 文生 / 图生视频 | text_to_video / image_to_video；任务状态轮询、下载 MP4 |
| fal.ai | 图像、视频、配音、音效、音乐 | 按模型路径提交；status_url / response_url 队列协议 |
| Replicate | 图像、视频、配音、音效、音乐 | 官方 `owner/model` 或 `owner/model:version`；prediction 轮询 |
| 自定义 HTTP | 上述所有用途 | POST JSON、同步 URL / Base64 / 二进制，或 GET 轮询异步结果 |

模型 ID 均可修改。厂商兼容网关填写其 Base URL，并保留 `/v1` 等版本前缀。协议相似不代表模型参数相同：OpenAI 兼容接口的尺寸、模型输出格式，以及 fal / Replicate 上的 FLUX、Kling、Veo、Seedance 等模型参数，需按提供商当前模型页面设置。项目不声称覆盖这些模型的全部功能或账号权限。

Runway 预设使用 `gen4.5`；有参考图时调用图生视频，无参考图时调用文生视频。若改为 `gen4_turbo`，需提供参考图。ElevenLabs 配音必须填写 Voice ID。第三方语音直接使用输入原文，不强制翻译日语。

## 自定义请求

普通需求填写名称、协议、Base URL、模型、Key 与音色即可。高级配置是 JSON 对象：

- `params`：厂商额外参数，如 OpenAI Images 的 `size` / `quality` / `output_format`，Runway 的 `ratio` / `duration`。语言模型高级设置采用相同方式，但不覆盖协议必需字段与结构化输出约束。
- `requestTemplate`：自定义 HTTP 的完整请求体，或 fal / Replicate 的模型输入。仅做确定性变量替换，不执行代码。模板完整描述输入；不再自动合并 `params`。
- 可用变量：`{{prompt}}`、`{{model}}`、`{{voice}}`、`{{reference}}`、`{{width}}`、`{{height}}`、`{{duration}}`、`{{seed}}`、`{{lyrics}}`、`{{caption}}`。整个字符串只有变量时保留数值类型；默认宽高 1024、时长 5 秒。按需用模板常量指定自己的默认参数。
- `requestPath`：追加到 Base URL 的提交路径，例如 `/generate`；不含完整域名、查询参数或 Key。
- `responsePath`：点分字段路径，数组用数字，例如 `data.0.url`、`output.video.url`；不是 JSONPath。
- `outputEncoding`：`url`、`base64`、`binary`；`mime` 指定预期格式。支持 PNG、JPEG、WebP、GIF、MP4、WebM、MP3、WAV、OGG、FLAC、M4A，拒绝 HTML / SVG 等不匹配结果。
- 异步接口增加 `pollPath`（如 `/tasks/{id}`）、`taskIdPath`、`statusPath`、`successStates`、`failureStates`；成功后还需查询结果时设置 `resultPath`。
- `pollMs` 为 250–60000 毫秒，默认 3000；`timeoutMs` 为 1000–3600000 毫秒，默认 600000。一次尝试的期限包含提交、轮询与下载。

同步自定义生图示例（需换成服务商实际字段）：

```json
{
  "requestPath": "/generate",
  "requestTemplate": {"model": "{{model}}", "prompt": "{{prompt}}", "width": 1024, "height": 1024},
  "responsePath": "data.0.url",
  "outputEncoding": "url",
  "mime": "image/png"
}
```

异步自定义视频示例：

```json
{
  "requestPath": "/video/jobs",
  "requestTemplate": {"model": "{{model}}", "prompt": "{{prompt}}", "image_url": "{{reference}}", "duration": 5},
  "taskIdPath": "data.id",
  "pollPath": "/video/jobs/{id}",
  "statusPath": "data.status",
  "successStates": ["completed"],
  "failureStates": ["failed", "cancelled"],
  "responsePath": "data.video_url",
  "outputEncoding": "url",
  "mime": "video/mp4"
}
```

fal / Replicate 的输入示例：`{"requestTemplate":{"prompt":"{{prompt}}","image_url":"{{reference}}","duration":"{{duration}}"}}`。字段名称必须按该模型修改，配音模型可能使用 `text`；非标准输出可另配 `responsePath`。传了参考图、歌词或单次时长却未映射时，任务会明确报错，避免静默丢失输入。

## 认证与数据边界

- Key 和私密请求头只保存于服务端 `settings.json`。可用 `apiKeyEnv` 指定环境变量；环境变量优先。环境变量值不会下发。
- Key 留空保留，勾选清除才删除；私密请求头空白保留，输入 JSON 替换整个请求头集合。只有 `hasApiKey` / `hasHeaders` 返回浏览器。禁止把密钥放进 `params` / 模板。
- 认证头与前缀可自定义，如 `Authorization` + `Bearer`、`Authorization` + `Key`、`x-goog-api-key` / `xi-api-key` + 空前缀。无认证服务可清空认证头。
- 请求和轮询的认证只发给配置的服务源，拒绝跨源任务地址和认证请求重定向。下载 CDN 素材时不携带 API 认证头；需要专属认证下载的服务暂不支持，需返回签名 URL、Base64 或二进制。
- 任务记录只保存非敏感配置快照与私密远端回执，列表不返回这些回执。素材、项目事件和工程包不包含 Key、请求头或签名下载地址。
- 编辑者可使用管理员配置好的服务，但不能查看服务地址、密钥或修改配置。只有管理员应配置可信网关；服务端需有到该网关和媒体 CDN 的网络访问。

## 队列和限制

- 复用既有媒体队列、并发上限与事件保存，API 任务直接提交原提示词，不依赖本地 Qwen 润色。ComfyUI 工作流不变。
- 异步任务 ID 落盘后才轮询。连接未变时，超时、重启、下载失败后的显式重试继续原任务；同步 URL / Base64 回执也先保存。明确远端失败后重试会创建新任务。
- 所有页面连接配置保存后即时生效，无需重启：语言协议 / 地址 / 模型 / Key / 自定义请求、pi 配置、ComfyUI 主地址与配音地址、第三方媒体配置。新请求和待执行任务读取最新设置；正在执行的调用保留启动时配置。修改默认生成服务只影响后续新任务，既有任务保留选择的工作流 / API 配置 ID。
- 重试读取当前连接。ComfyUI 地址改变，或媒体 API 地址 / 协议 / 模型 / 任务路径改变时，清除原服务的远端回执并重新提交；原远端任务不会被自动取消，可能仍执行 / 计费。新服务器需要具备该任务工作流的节点、模型和参考文件；本应用不会迁移另一台 ComfyUI 的 input 文件。
- 主语言 / ComfyUI 页面保存的 Key 优先于进程环境变量，显式清除会立即禁用该 Key；从未配置时仍支持环境变量回退。第三方媒体的显式 `apiKeyEnv` 继续按页面说明优先，清空变量名即可立即改用页面 Key。
- 同步二进制请求若传输失败，或提交已到达服务商但没收到任务 ID，无法保证未计费；重试前检查控制台。取消只停止本地等待，远端可能继续计费。
- 输出文件上限 100 MiB；参考图 18 MiB；现有工程包资源总量上限仍为 160 MiB。API 编辑支持一张本地参考图，Runway / 通用模板也可使用 HTTP(S) 图片地址；ComfyUI input 文件名不可跨后端复用。
- 视频支持素材库生成、导入、预览、下载、目录管理和 `.galgame` 工程打包。暂不支持剧情视频过场播放、视频剪辑或视频参考输入。
- 透明 UI 图集切分、艺术字标题和半身辅助保留专用 ComfyUI 工作流。API 生成的 UI 图片可先存素材库再手动使用。
- 尚未实现流式进度、Webhook、批量多输出、远端取消、多模态编辑的完整厂商参数表和实时语音。每次任务取首个匹配媒体结果。

## 协议来源与验证

实现依据官方文档（核对日期 2026-10-24）：[OpenAI Images](https://developers.openai.com/api/reference/resources/images/methods/generate)、[OpenAI Speech](https://developers.openai.com/api/reference/resources/audio/subresources/speech/methods/create)、[Gemini 生图](https://ai.google.dev/gemini-api/docs/generate-content/image-generation)、[Runway](https://docs.dev.runwayml.com/guides/using-the-api/)、[fal 队列](https://fal.ai/docs/documentation/model-apis/inference/queue)、[Replicate HTTP](https://replicate.com/docs/reference/http)、[ElevenLabs 配音](https://elevenlabs.io/docs/api-reference/text-to-speech/convert)、[音效](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert)、[音乐](https://elevenlabs.io/docs/api-reference/music/compose)。

Node.js 24 本地模拟 HTTP 测试覆盖请求协议、认证隔离、返回解析、任务恢复、取消 / 期限、视频入库与打包；这些是适配契约证据，不代表真实账号权限、费用、模型质量或全部厂商模型已实测。
