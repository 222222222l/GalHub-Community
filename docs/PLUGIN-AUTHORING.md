# GalHub Custom Plugin Authoring & Distribution Spec (`Engine API v1`)

[English](#english) · [简体中文](#简体中文)

---

<a id="english"></a>

## English

GalHub supports two portable plugin archetypes that run on **`engineApiVersion: 1`** with zero mandatory third-party dependencies and strict security isolation.

### 1. Official Plugin Inventory (18 Total)

#### Bundled Optional Plugins (`resources/plugins/`, 7 plugins — `sourceKind: "builtin"`)
Already shipped inside the desktop workspace; enable or disable directly in **More → Workspace Plugin Manager**:

| Plugin ID | Version | Category | Capability ID | Format / Notes |
| --- | --- | --- | --- | --- |
| `signal-calibration` | `1.1.0` | Gameplay | `gameplay.calibration` | `gameplay/v1` · Progress & action tuning minigame + 8 skins |
| `investigation-puzzle` | `1.1.0` | Gameplay | `gameplay.investigation` | `gameplay/v1` · Interactive floorplan hotspot & clue puzzle + 8 skins |
| `light-slg` | `1.1.0` | Gameplay | `gameplay.light-slg` | `gameplay/v1` · Multi-round resource / shift scheduling + 8 skins |
| `turn-holdout` | `1.1.0` | Gameplay | `gameplay.holdout` | `gameplay/v1` · Turn-based AP squad defense + 8 skins |
| `image-refinery` | `1.0.0` | Asset | `asset.image-edit` | `asset-processor/v1` · Crop / magic wand / lasso PNG editor *(trusted release-only)* |
| `media-trim` | `1.0.0` | Asset | `asset.media-trim` | `asset-processor/v1` · Audio / video WAV & MP4 clipper *(trusted release-only)* |
| `native-portrait-crop` | `1.0.0` | Asset | `portrait.crop` | Native portrait & avatar crop frame inside Character Studio |

#### Official Optional Extensions (`extensions/`, 11 `.galhub-plugin` packages — `sourceKind: "package"`)
Downloadable directly from the unified **[Community Plugin Market](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)** with SHA-256 verification:

| Plugin ID | Version | Category | Capabilities |
| --- | --- | --- | --- |
| `studio-assistant` | `1.0.1` | Authoring | `studio.assistant` *(reserved)* |
| `prompt-enhancer` | `1.0.0` | Authoring | `prompt.enhance` *(reserved)* |
| `live2d-studio` | `1.0.0` | Authoring | `live2d.author` *(reserved; includes `face_mesh/` assets)* |
| `openai-media` | `1.0.0` | Media API | `media.openai-image`, `media.openai-speech` |
| `gemini-media` | `1.0.0` | Media API | `media.gemini-image` |
| `novelai` | `1.0.0` | Media API | `media.novelai-image` |
| `elevenlabs` | `1.0.0` | Media API | `media.elevenlabs-speech`, `media.elevenlabs-sfx`, `media.elevenlabs-music` |
| `fal` | `1.0.0` | Media API | `media.fal` |
| `replicate` | `1.0.0` | Media API | `media.replicate` |
| `runway` | `1.0.0` | Media API | `media.runway-video` |
| `custom-media` | `1.0.0` | Media API | `media.custom-http` |

---

### 2. Custom Plugin Package Format (`.galhub-plugin`)

A `.galhub-plugin` file is a **UTF-8 JSON bundle** named `<pluginId>-<version>.galhub-plugin` (maximum **32 MiB**):

```json
{
  "manifest": {
    "id": "my-custom-plugin",
    "name": "My Custom Plugin",
    "version": "1.0.0",
    "engineApiVersion": 1,
    "description": "Concise description of what the plugin adds.",
    "platforms": ["*"],
    "capabilities": [
      { "id": "authoring.my-custom", "name": "My Custom Capability" }
    ]
  },
  "source": "export function activate(host) {\n  return {};\n}\n",
  "assets": {}
}
```

#### Two Supported Archetypes

1. **Standard Extension (`activate(host)`)**
   - `source`: valid ES module string exporting `export function activate(host)`. Verified offline with `node --input-type=module --check`.
   - `assets` *(optional)*: plain object mapping safe relative POSIX paths (`<= 240` chars, no `..`, no backslashes, no leading `/`, no Windows reserved device names, cannot overwrite `manifest.json` or `.galhub-meta.json`, max `2048` entries) to strict canonical Base64 strings. Any entry listed in `manifest.assets` must exist in `assets`.
2. **Declarative Gameplay Module (`format: "gameplay/v1"`)**
   - Set `"format": "gameplay/v1"` and declare valid `gameplay` definitions (see `resources/plugins/signal-calibration/manifest.json` or `light-slg/manifest.json`).
   - When `gameplay.runtime === "package/v1"`, include the self-contained browser player factory either as `playerSource` (UTF-8 string) or as `assets["player.mjs"]` (Base64):
     - Maximum **256 KiB** UTF-8.
     - Must start with `export default function <Identifier>(` (ASCII letter prefix).
     - Must **not** contain `</script` (case-insensitive) for safe offline single-file HTML embedding.
     - Syntax-verified offline via `node:vm` without executing untrusted code.

#### Packaging Helper

Official extensions can be packaged locally via:

```bash
node scripts/package-plugins.mjs ./dist/plugins
```

Each extension directory contains `package.json` (`"galhub": "manifest.json"`), `manifest.json`, its ES module entry, and optional declared `assets`.

---

### 3. Security & Reserved Boundaries

Both the cloud Community Plugin Market (`cloud/gcp/plugin-catalog.mjs`) and local Studio importer (`server/plugins.mjs` / `server/plugin-bundle.mjs`) enforce identical fail-closed rules for third-party plugins:

- **Reserved IDs rejected**: All 18 official plugin IDs listed above (`constructor` / `prototype` also forbidden).
- **Reserved capabilities rejected**: `studio.assistant`, `prompt.enhance`, `live2d.author`, `portrait.crop`, `asset.image-edit`, `asset.media-trim`.
- **Reserved format rejected**: `asset-processor/v1` and `assetNode` capabilities are strictly reserved for trusted official releases.
- **Identity & versioning**: `id` matches `/^[a-z0-9][a-z0-9-]{1,47}$/`; `version` must be valid SemVer (`<= 100` chars); `1–12` unique capability IDs matching `/^[a-z][a-z0-9.-]{1,100}$/`.
- **Admin-only explicit consent**: `POST /api/plugins/import` requires an authenticated `admin` role (`403` for non-admins) and `trustConfirmed: true`. Sending a package from the in-Studio `/studio?tab=plugins` marketplace **never** auto-installs — it opens the confirmation drawer with the verified SHA-256 and an unchecked consent box.
- **Official SHA-256 path**: If a `.galhub-plugin` matches an official release package in `resources/plugin-index.json`, Studio routes installation through `PUT /api/plugins/:id` to enforce the official checksum.
- **No external CDN / No SSRF**: Community GitHub entries store only a validated `https://github.com/<owner>/<repo>` URL (optional safe `releaseTag`). The server never fetches arbitrary GitHub URLs.

---

### 4. Publishing to the Unified Community Plugin Market

Visit **`/community?tab=plugins`**, sign in, and click **「发布插件」 (Publish Plugin)**:

- **Mode A — Upload `.galhub-plugin` Package** (up to `32 MiB`): Client parses `manifest` & computes SHA-256 automatically; uploads directly via resumable `application/octet-stream` URL; server re-verifies exact size, SHA-256, JSON schema, manifest consistency, and syntax before placing the version in `pending` review. Invalid uploads are deleted immediately.
- **Mode B — Submit GitHub Repository Link**: Provide a public `https://github.com/<owner>/<repo>` URL, optional release tag, plugin ID, SemVer version, category, license, capability list, and summary. Enters `pending` review directly.
- **Lifecycle & Quotas**: Up to **16** active plugin listings per member account (**256** site-wide). Updates to an existing listing (`pluginEntryId`) preserve the same plugin ID and replace the live release only after review approval. Authors can withdraw any version anytime under **「我的投稿」**.

---

<a id="简体中文"></a>

## 简体中文

GalHub 插件体系基于 **`engineApiVersion: 1`**，零强制第三方依赖，云端插件市场与本地工作台共用 `server/plugin-bundle.mjs` 同一套 fail-closed 校验逻辑。

### 1. 插件包结构（`.galhub-plugin`）

文件为 **UTF-8 JSON**，命名为 `<pluginId>-<version>.galhub-plugin`，单包上限 **`32 MiB`**：

- **标准扩展（`activate(host)`）**：提供 `manifest`、`source`（导出 `export function activate(host)` 的 ES 模块，经 `node --input-type=module --check` 离线检查）与可选 `assets`（安全相对路径 → 严格规范 Base64，最多 `2048` 项，禁止 `..`、反斜杠、绝对路径、Windows 设备名及覆盖 `manifest.json` / `.galhub-meta.json`）。
- **声明式轻玩法（`format: "gameplay/v1"`）**：声明合法 `gameplay` 能力；若 `gameplay.runtime === "package/v1"`，需提供 `playerSource` 或 `assets["player.mjs"]`（`<= 256 KiB`、以 `export default function <标识符>(` 开头、禁止 `</script`、`node:vm` 离线语法校验通过，确保导出单文件离线 HTML 零依赖运行）。

本地打包官方扩展目录示例：

```bash
node scripts/package-plugins.mjs ./dist/plugins
```

### 2. 安全边界与保留能力

- 第三方插件**禁止**冒用全部 18 个官方插件 ID、`asset-processor/v1` 格式、`assetNode` 入口，以及 `studio.assistant`、`prompt.enhance`、`live2d.author`、`portrait.crop`、`asset.image-edit`、`asset.media-trim` 保留能力。
- 工作台导入接口 `POST /api/plugins/import` **仅限管理员**（非管理员返回 `403`），且强制要求 `trustConfirmed: true`。从工作台内置 `/studio?tab=plugins` 点击「发送到工作台」**绝不静默安装**，只打开携带完整 SHA-256 的显式确认抽屉。
- 若导入的是官方发行包，自动走 `PUT /api/plugins/:id` 强校验 `resources/plugin-index.json` 官方摘要。

### 3. 发布到统一社区插件市场

进入 **[线上插件市场](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)** 登录后点击 **「发布插件」**，支持两种方式：

1. **上传 `.galhub-plugin` 插件包**：浏览器自动解析清单与 SHA-256，经可恢复直传上传；服务端二次核验大小、SHA-256、清单一致性和模块语法，校验失败自动清理残余对象。
2. **提交 GitHub 开源仓库链接**：严格校验 `https://github.com/<owner>/<repo>`（可选 `releaseTag` 与开源许可），服务端不做远程抓取（零 SSRF），外链附第三方代码风险提示。

每位成员最多保留 **16** 个活跃插件条目（全站 **256** 个）；支持沿用同一插件编号迭代新版本，并在 **「我的投稿」** 中统一查看作品与插件审核状态或随时撤回。
