<p align="center">
  <img src="docs/social/media/hero-banner.jpg" alt="Agentic-Galhub" width="100%" />
</p>

<h1 align="center">Agentic-Galhub</h1>

<p align="center">
  <strong>Roleplay it once. Export a voiced, multi-ending visual novel.</strong><br />
  Open-source, local-first AI Galgame studio, community plaza &amp; plugin marketplace.
</p>

<p align="center">
  <strong>English</strong> &nbsp;&middot;&nbsp;
  <a href="README.zh-CN.md">简体中文</a> &nbsp;&middot;&nbsp;
  <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>Live Plaza</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins"><strong>Plugin Market</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>Videos</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#features"><strong>Features</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#plugins"><strong>Plugins</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>Quick Start</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>12 GB VRAM Local</code> &nbsp;
  <code>Any Cloud API</code> &nbsp;
  <code>CN / EN / JP</code> &nbsp;
  <code>Offline .html Export</code> &nbsp;
  <code>Apache-2.0</code>
</p>

<p align="center">
  <a href="https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0"><strong>Download v0.2.0 (Windows x64)</strong></a>
  &nbsp;&middot;&nbsp;
  QQ Group: <strong>1134051085</strong>
  &nbsp;&middot;&nbsp;
  <a href="https://discord.gg/69X9ZbBt"><strong>Discord</strong></a>
</p>

> **Try with zero install:** Play community demos or browse extensions on the **[Live Plaza & Plugin Market](https://galhub-catalog-601687902275.us-central1.run.app/community)**, or open any standalone `.html` in [`examples/acg-showcase/`](examples/acg-showcase/) offline (starter kit: [`examples/fog-radio/`](examples/fog-radio/)).

---

<a id="videos"></a>

## 🎬 Demo Videos

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="Full Feature Showcase" width="100%" />
      </a><br />
      <strong>Feature Showcase (16:9 · 04:08)</strong><br />
      <sub>Immersive roleplay, <code>/meta</code> directing, trilingual UI &amp; voice switching, node graph, plugins &amp; community market.</sub><br />
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">Watch</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4?raw=true">Download</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.zh-CN.srt">SRT</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">
        <img src="docs/social/media/video-thumb-makingof.jpg" alt="From-Zero Making-Of" width="100%" />
      </a><br />
      <strong>From-Zero Making-Of (16:9 · 02:11)</strong><br />
      <sub>Creating a voiced dual-ending game live from scratch with zero preset characters on a 12 GB GPU.</sub><br />
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">Watch</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4?raw=true">Download</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.zh-CN.srt">SRT</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="Short Promo" width="100%" />
      </a><br />
      <strong>Short Promo (9:16 · 02:14)</strong><br />
      <sub>Quick highlight cut with live JP/EN voice demos, 8-skin gameplay panels &amp; mobile plaza.</sub><br />
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">Watch</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4?raw=true">Download</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.zh-CN.srt">SRT</a>
    </td>
  </tr>
</table>

---

<a id="features"></a>

## ✨ Core Features

### 1. Immersive Roleplay & `/meta` Directing
Jump straight in without writing scripts or preparing characters first. Type actions like a roleplay partner to drive dialogue and branches; use `/meta` commands anytime to change expressions, outfits, or scene mood while keeping character faces consistent.

<p align="center">
  <img src="docs/social/media/feat-potion-diff.jpg" alt="Consistent portrait, expression variant, outfit variant and ending CGs" width="100%" />
</p>

### 2. Full Trilingual UI & Mix-and-Match Voices
Studio, the community hub, and exported games support **Chinese, English, and Japanese** (plus installable language packs for Studio). Players can click the corner language button on the title screen or inside dialogue to switch the full interface—title, buttons, menus, settings, subtitles—and independently mix voice tracks (`EN/EN`, `EN/JP`, `CN/JP`, etc.) completely offline.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-en.jpg" alt="English UI and voice switcher" width="100%" />
      <sub>Live switch to English UI, buttons &amp; voice</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="Japanese UI and voice switcher" width="100%" />
      <sub>Same offline file switched to Japanese</sub>
    </td>
  </tr>
</table>

### 3. 13 Galgame UI Presets (Desktop & Mobile)
Pick from 13 built-in dark and light title/HUD presets tailored around cover art, with automatic responsive bottom docks on mobile screens.

<table>
  <tr>
    <td width="33.3%"><img src="docs/social/media/title-potion.jpg" alt="velvet-gilt preset" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-nine.jpg" alt="soft-romance preset" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-crimson.jpg" alt="ink-noir preset" width="100%" /></td>
  </tr>
  <tr>
    <td width="33.3%"><img src="docs/social/media/title-neon.jpg" alt="sugar-ribbon preset" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-starrail.jpg" alt="graphite-slate preset" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/feat-immersive-live.jpg" alt="Immersive mode choices" width="100%" /></td>
  </tr>
</table>

### 4. Zero-Code Gameplay Plugins & Live Style Switcher
Drop interactive minigames directly into any story branch. Click **✦ Style** during play to swap between 8 light/dark visual novel skins, 4 sprite-safe placements, frame styles, and opacity without losing progress.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-puzzle.jpg" alt="Investigation puzzle" width="100%" />
      <sub>Room investigation &amp; clue synthesis</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-skins.jpg" alt="8-skin customizer" width="100%" />
      <sub>In-game 8-skin panel customizer</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-slg.jpg" alt="Shift management SLG" width="100%" />
      <sub>Light shift / resource management SLG</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-holdout.jpg" alt="Turn-based defense" width="100%" />
      <sub>Turn-based AP squad defense</sub>
    </td>
  </tr>
</table>

### 5. Worldline Node Graph, Flexible Models & One-File Export
- **Visual branching**: Rewind to any turn to fork a new timeline, or organize scenes, drag-connect routes, and polish long multi-ending stories in the node graph.
- **One-file offline play**: Export as a single self-contained `.html` (zero API calls, plays offline in any browser) or a lossless `.galgame` project file.
- **Local or cloud generation**: Connect OpenAI-compatible, Gemini, or custom APIs per role—or run locally with ComfyUI (verified on a 12 GB GPU). API keys stay strictly on your local server and never enter exports.
- **WebGAL, Live2D & Asset History**: Supports WebGAL import/export, Live2D portraits, branching asset edit history (with optional workflow JSON export), and revocable project-scoped [MCP access](https://github.com/222222222l/GalHub-Community/blob/main/docs/PROJECT-MCP.md) for external CLI agents.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-node-graph.jpg" alt="Worldline node graph" width="100%" />
      <sub>Visual story &amp; worldline node graph</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-heart-draft.jpg" alt="Multi-route showcase" width="100%" />
      <sub>Long-form multi-route example (unofficial fan work; credits: ZipZipPipe, 上善无形)</sub>
    </td>
  </tr>
</table>

---

<a id="plugins"></a>

## 🧩 Community Plaza & Plugin Market

One page hosts both playable games (dark/light themes, likes, bookmarks, versioned updates keeping the same URL) and the **Plugin Market**—download official `.galhub-plugin` bundles, upload your own, or share open-source GitHub repositories.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-market-en.jpg" alt="Community Plugin Market" width="100%" />
      <sub>Unified Plaza &amp; Plugin Market (CN / EN / JP)</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-studio-plugins.jpg" alt="Studio Plugin Manager" width="100%" />
      <sub>Studio Plugin Manager with explicit admin import</sub>
    </td>
  </tr>
</table>

### Official Plugins (22)

| Category | Included Plugins |
| --- | --- |
| **Gameplay (4, built-in)** | `signal-calibration` (tuning), `investigation-puzzle` (clue search), `light-slg` (scheduling), `turn-holdout` (turn-based combat) |
| **Asset Tools (3, built-in)** | `image-refinery` (PNG editor), `media-trim` (audio/video clipper), `native-portrait-crop` (avatar/sprite crop) |
| **Authoring (4)** | `studio-assistant`, `prompt-enhancer`, `live2d-studio`, `project-mcp` |
| **Language Packs (3)** | `locale-ja` (日本語), `locale-zh-tw` (繁體中文), `locale-ko` (한국어) |
| **Media APIs (8)** | `openai-media`, `gemini-media`, `novelai`, `elevenlabs`, `fal`, `replicate`, `runway`, `custom-media` |

### Building & Publishing Custom Plugins
- **Format**: Pack as a single UTF-8 JSON `.galhub-plugin` file (standard JS extension or `gameplay/v1` minigame), or package local folders via `node scripts/package-plugins.mjs ./dist/plugins`.
- **Publish**: Open **[Plugin Market → Submit a plugin](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)** to upload a `.galhub-plugin` bundle or submit a public GitHub repo link.
- **Safety**: Third-party imports in Studio are admin-only and require explicit confirmation; nothing auto-installs from the marketplace. See **[`docs/PLUGIN-AUTHORING.md`](docs/PLUGIN-AUTHORING.md)** for the full schema.

---

<a id="quick-start"></a>

## 🚀 Quick Start

Requires **Node.js ≥ 22** (zero database, zero frontend build step):

```bash
git clone https://github.com/222222222l/GalHub-Community.git
cd GalHub-Community
npm install
npm start          # Opens Studio at http://127.0.0.1:4310
```

- **Windows Portable ZIP**: Download **[v0.2.0](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)**, extract, and double-click `Start.cmd` ([guide](docs/INSTALL-WINDOWS.md)).
- **Local Practice Plaza & Market**: Run `node scripts/community-practice.mjs` (temporary data auto-cleans on exit).
- **Tests**: `npm run check && npm test` (media tests require Python 3 and FFmpeg on `PATH`).

---

## 📚 Docs & License

- [Plugin Authoring Spec](docs/PLUGIN-AUTHORING.md) &middot; [Community Guide (ZH)](docs/COMMUNITY-PREVIEW.md) &middot; [Third-Party APIs](docs/THIRD-PARTY-API.md)
- [Windows Install](docs/INSTALL-WINDOWS.md) &middot; [Status & Validation Log](docs/STATUS.md) &middot; [Development Plan](docs/DEVELOPMENT-PLAN.md)

- **Community & Support**: QQ Group **1134051085** &middot; [Discord](https://discord.gg/69X9ZbBt) &middot; [Windows v0.2.0 Release](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)

Licensed under **[Apache-2.0](LICENSE)** (see [NOTICE](NOTICE) for exceptions). Independent original implementation; user-created works keep their own licenses.
