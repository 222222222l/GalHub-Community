# 外部 Agent 接入 GalHub 工程

「项目 MCP 接入」允许用户在自己的 CLI 中操作已打开的 GalHub 工程。客户端负责模型登录、对话和工具确认，GalHub 负责校验工程授权、修订号并保存结果。此插件可以独立安装，宿主须包含本分支新增的路由和设置入口。

## 创建和使用连接

1. 在 GalHub 打开目标工程，以管理员身份进入右上角「⋯ → 外部 Agent · 项目 MCP」。首次使用时在工作区插件管理中安装并启用「项目 MCP 接入」，再打开设置。
2. 选择客户端，查看页面显示的本机用户配置路径，填写连接名称并选择权限。默认只读、7 天有效。点击「创建并接入」，工作台会先备份当前配置，再添加这一项服务。已有连接可以直接点击「将所选连接接入客户端」。重复接入同一条目不会增加备份。
3. 重新加载客户端，按其提示批准 MCP 服务。自动写入在本机管理员页面提供，适用于工作台运行账户的用户配置。其他 stdio 客户端、远程访问和使用不同账户的情况可展开「手动配置」。
4. 在客户端查看工具列表，然后让 Agent「通过 GalHub 的 game_inspect 读取 summary，告诉我当前工程名、修订号和世界线」。进入编辑前核对工程名。
5. 在设置的「已有连接」选择客户端并撤销，再次调用工具即可验证撤销结果。可以为不同工程、客户端、权限分别创建连接。

| 客户端 | 配置位置 | 检查方式 |
| --- | --- | --- |
| Codex CLI | `~/.codex/config.toml`，自定义 `CODEX_HOME` 时放在该目录 | 重启客户端，在 `/mcp` 查看工程工具 |
| Claude Code | 自动写入用户的 `~/.claude.json`，设置 `CLAUDE_CONFIG_DIR` 时写入该目录的 `.claude.json`。手动配置也可以使用工程 `.mcp.json` | 批准工程服务后用 `claude mcp list` 或 `/mcp` 查看 |
| Antigravity CLI | 自动写入 `~/.gemini/config/mcp_config.json`，手动配置也可使用工程 `.agents/mcp_config.json` | `agy mcp list` 查看配置，`/mcp` 查看连接状态 |
| Gemini CLI | 自动写入 `~/.gemini/settings.json`，设置 `GEMINI_CLI_HOME` 时使用该根目录。手动配置也可用工程 `.gemini/settings.json` | 重启后用 `/mcp` 查看 |
| 其他本地客户端 | 在客户端的 stdio 服务配置中分别填写 `command` 与 `args` | 列出工具并调用 `game_inspect` |

客户端官方说明见 [Codex](https://developers.openai.com/codex/mcp/)、[Claude Code](https://code.claude.com/docs/en/mcp)、[Antigravity](https://antigravity.google/docs/mcp/) 和 [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/)。

## 恢复配置

选择客户端，点击「恢复上次配置」可以撤销本工程、本管理员最近一次写入，连续点击可逐次回退。配置文件的原始字节备份保存在原文件旁的 `.galhub-mcp-backups` 目录，页面显示完整路径。原先没有文件时，恢复会移除本次创建的文件。如果客户端后来修改了文件，工作台只移除仍匹配的服务条目，保留其他改动。遇到同名条目内容冲突或无法安全解析时，工作台提示用户核对，保留备份。撤销连接后仍可恢复配置；恢复配置后仍可重新接入有效连接。

## 工具与权限

| 授权 | 可调用工具 | 数据范围 |
| --- | --- | --- |
| 只读 | `game_inspect` | `summary`、`characters`、`worldbook`、`scenes`、`scene`、`playback`、`assets`、`chapters`、`asset_states` |
| 剧情编辑 | 只读工具以及 `game_scene_write`、`game_shot`、`game_stage`、`game_audio`、`game_style` | 当前工程的原生镜头、镜头编排、舞台、对白声音和对白样式 |
| 素材编辑 | 只读工具和 `game_asset_state` | 按状态 ID 从指定版本分叉，执行音视频裁切，或将选定的结果存入素材库。写入携带工程修订号。 |

`tools/list` 返回当前授权下实际可用的 JSON Schema。工程 ID 由服务端绑定，客户端从 `summary.sessions` 选取世界线，再从 `scenes` 取得镜头 ID。每次写入需提供当前 `revision`。写成功后使用回执的新修订号，发生冲突时重新读取并核对改动。连接中断时先读回对应镜头再决定是否重试。纯 WebGAL 源码工程的编辑、素材生成、导出和发布均在本版授权范围之外。客户端自己的终端、文件及其他 MCP 权限由客户端独立管理。

## 传输和连接生命周期

客户端启动设置生成的 Node 命令。桥接程序按行读写 UTF-8 JSON-RPC 2.0，支持初始化协商、`notifications/initialized`、`ping`、`tools/list`、`tools/call` 和请求取消。兼容的协议日期为 2025-11-25、2025-06-18、2025-03-26 和 2024-11-05。工具成功回执是 `content[0].text` 中的 JSON，工具执行失败通过 `isError` 和可读原因返回。stdout 专用于协议消息。[MCP 传输规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

桥接程序只连接签发工作台的本机回环端口。单个请求上限为 256 KiB，桥接进程最多同时处理 16 个请求。客户端配置保存 Node、桥接脚本和专用凭据文件的路径。专用凭据位于工作台认证目录下的 `project-mcp/<工作区标识>/<连接 ID>.json`，服务端单独保存凭据摘要和签发人。配置内没有管理员登录 token。工作台迁移目录或端口后应重新创建连接。

管理接口使用工作台的管理员会话，写入还需要现有的 `X-Studio-Token`。列表和撤销按签发人及工程筛选。

| 方法 | 路径 | 请求或结果 |
| --- | --- | --- |
| GET | `/api/projects/{id}/mcp-grants` | 返回 `grants`，每项含连接 ID、名称、权限、到期时间、命令和参数 |
| POST | `/api/projects/{id}/mcp-grants` | 提交 `name`、`mode`（`read` 或 `edit`）、`days`（1、7 或 30），创建成功返回 201 |
| GET | `/api/projects/{id}/mcp-grants/config` | 返回支持自动配置的客户端、固定目标路径、本工程最近一次可恢复的备份 |
| POST | `/api/projects/{id}/mcp-grants/config` | `install` 传 `action`、`client`、`grantId`，`restore` 传 `action`、`client`、`backupId`。目标路径和命令由工作台生成 |
| DELETE | `/api/projects/{id}/mcp-grants/{grantId}` | 删除所选授权和本地凭据 |

每次调用都检查插件是否启用、授权范围、有效期和签发管理员是否仍然有效。停用插件会暂停全部连接，重新启用后仍有效的连接可以继续使用。要永久断开单个客户端，请撤销对应连接。桥接程序使用内部回环 HTTP 路由访问工作台；外部客户端接入点为 stdio。仅支持远程 HTTP 的云端 Agent 需要另一种传输和授权设计。
