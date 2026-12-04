# Qwen3.8 Flash 制作助手验收（2026-11-08）

结论：在独立副本中，当前连接的 `openai-chat / qwen3.8-flash` 完成 4 轮定向制作任务、24 次工具调用；工程读回及真实 ZIP 校验通过。这是近期新增功能的验收，不是长篇剧情、所有模型或完整 WebGAL 演出矩阵的可靠率测试。

## 发现与修复

- 原助手仅走 pi，实际使用 `sglang-qwen38 / Qwen3.8-27B`，没有跟随已接入的 Flash HTTP 连接。现在默认跟随 OpenAI Chat 设置，发送真实 tools/tool_calls 和工具结果；显式 pi 选择继续保留，两种历史格式隔离。不支持的协议明确提示，不静默换模型。
- 助手缺少近期场景/资源改名和后台发布入口。补充 `game_webgal_script` 的 `rename-resource`、`rename-scene` 提案；动画编辑沿用文本提案；补充 `game_webgal_publish` 的 start/get/list/cancel。助手、CLI 和发布窗口共享一个发布管理器、用户身份和修订检查。
- 提案绑定创建者与工程；发布只有 ready 返回真实下载链接。前端显示可点击的 ZIP 下载按钮和服务端状态回执，不把排队当成完成。取消聊天不会自动取消已经提交的发布任务。
- HTTP 工具循环限制 20 次模型请求、32 次工具调用和整轮 5 分钟；截断、重复调用 ID、取消及上游错误均有确定性检查。

## 网络诊断

首次真实验收因直连上游超时失败，尚未执行工具，失败轨迹保留。机器已配置 HTTP_PROXY/HTTPS_PROXY，但当时 Node fetch 没有启用环境代理。使用本机 Node 24.19.0 的 `--use-env-proxy` 后，普通请求与工具请求均返回 HTTP 200，响应模型名为 `qwen3.8-flash`。没有修改模型密钥或代理地址。

正式进程保留原环境，仅增加 `NODE_USE_ENV_PROXY=1`。下次手动启动需保留此变量，或在支持该参数的 Node 上使用 `node --use-env-proxy server/index.mjs`；先用 `node --help` 核对，保留 NO_PROXY 中的 localhost/127.0.0.1。

## 真实模型结果

副本端口 18738，目录 `.tmp/preview-18738-1794113364624`；只修改新建合成工程，未使用原工程验收写入。

| 任务 | 结果与读回依据 | 用时 | 工具次数 |
| --- | --- | --- | --- |
| 背景资源改名 | 引用和配置同步；对白、注释及资源 SHA-256 保留 | 151 秒 | 9 |
| 动画及场景修改 | 关键帧 duration=1200、alpha=0.6，未知字段保留；场景及 callScene 同步改名 | 267 秒 | 9 |
| 后台发布 | 使用共享任务接口构建已保存修订，返回真实状态 | 124 秒 | 3 |
| 发布读回 | ready、修订 4、sourceHash 与当前工程一致，返回下载地址 | 105 秒 | 3 |

四轮供应商回报 total_tokens 合计 548313，包含多次请求重复输入的历史和工具上下文；不据此推断价格。响应偏慢、上下文开销偏大，后续可针对工具目录与历史裁剪继续优化；本次没有额外进行付费压力测试。

内置浏览器确认默认模型、工具记录和下载按钮，实际下载 39,753,378 字节 ZIP；Python zipfile CRC 及清单 37 个文件的 SHA-256 全部一致。ZIP SHA-256：`fa2f44bf82aa6ea5b8e724aa1886e15120db8b43badab80d8f7d7f28948310a4`。页面错误日志为空。

本机证据（忽略、不提交）：`outputs/2026-11-08-assistant/live-evidence.json` 保存首次失败；`proxy-run/live-evidence.json` 保存成功轨迹；`assistant-verified.png` 保存 UI；`tests.log` 保存测试结果。副本和证据可能含私有工程上下文，不随仓库公开。

## 可重复验证

先在空闲端口通过 `scripts/preview-copy.mjs` 建立副本，仅在需要复用连接时添加 `--settings-from`。确认副本路径后执行：

```sh
node scripts/eval-studio-assistant.mjs --run-live --url http://127.0.0.1:<副本端口> --token-file <副本Token文件> --model qwen3.8-flash --output outputs/<本次验收>
```

该命令会真实调用付费模型；普通 `npm test` 不会调用它。脚本拒绝正式工作区，检查实际模型，创建合成项目并校验状态，输出文件不包含密钥。

确定性测试 269/269 与 `npm run check` 通过；覆盖 HTTP 协议、错误脱敏、整轮超时、截断和重复调用拒绝、取消、提案身份、修订冲突及共享发布权限。跨用户拒绝、取消和超时由确定性测试覆盖，本次没有声称 Flash 自然语言取消、多语言、长篇制作、媒体生成或运行时完整演出恢复已通过。

正式 14311 已更新并核对助手 provider/model/工具目录；4 个原工程、连接设置及认证文件与基线哈希一致。项目级指南见 [agent.md](../agent.md)，开发流程见 [agentic-galhub-dev](../skills/agentic-galhub-dev/SKILL.md)。
