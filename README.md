<p align="center">
  <img src="docs/social/media/hero-banner.jpg" alt="Agentic-Galhub — Open-Source Local-First AI Visual Novel Studio & Community Plaza" width="100%" />
</p>

<h1 align="center">Agentic-Galhub</h1>

<p align="center">
  <strong>Roleplay it once. Ship a voiced, multi-ending, single-file offline visual novel.</strong><br />
  An open-source, local-first AI Galgame / visual novel studio &amp; dual-theme community plaza.<br />
  Pure Node.js (&ge; 22) ESM &middot; Zero database &middot; Zero frontend build step &middot; Tested on a single <strong>12 GB VRAM</strong> GPU &middot; Open to any third-party API.
</p>

<p align="center">
  <strong>English</strong> &nbsp;&middot;&nbsp;
  <a href="README.zh-CN.md">简体中文</a> &nbsp;&middot;&nbsp;
  <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>&#127760; Live Community Plaza (8 Playable Works)</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>&#127916; Watch Demo Videos</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#catalog"><strong>&#127918; Play in 1 Click</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>&#128640; Quick Start</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="docs/COMMUNITY-PREVIEW.md"><strong>&#128214; Guide (ZH)</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="LICENSE"><strong>&#9878;&#65039; Apache-2.0</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>556 / 556 Tests Passing</code> &nbsp;
  <code>RTX 4070 Ti 12 GB Verified</code> &nbsp;
  <code>CN / JP Dual Audio</code> &nbsp;
  <code>13 Built-in UI Presets</code> &nbsp;
  <code>4 Gameplay Plugins</code> &nbsp;
  <code>Offline .html Export</code>
</p>

---

> **Try it right now with zero install and zero GPU:** Open the **[Live Community Plaza](https://galhub-catalog-601687902275.us-central1.run.app/community)** to play all **8 curated works** directly in your browser (desktop &amp; mobile), or double-click any exported `.html` inside [`examples/acg-showcase/`](examples/acg-showcase/) completely offline.

---

<a id="videos"></a>

## &#127916; Video Showcases

Every master below is rendered at `30 fps` (`H.264 High` / `BT.709` / `-14 LUFS`) with **PyTorch CUDA `float32` subpixel bicubic zooms** (zero `zoompan` jitter), real Studio screen captures, and **unmixed audible Chinese &amp; Japanese voiceover comparisons**. Click any poster to view or download:

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="Full Feature Showcase (1080p, 03:59)" width="100%" />
      </a>
      <br />
      <strong>Full Feature Showcase (16:9)</strong><br />
      <sub><code>03:59</code> &middot; <code>1920&times;1080</code> &middot; <code>39.7 MB</code> &middot; <code>-14.0 LUFS</code></sub><br />
      <sub>Roleplay &amp; <code>/meta</code>, live CN&harr;JP seiyuu comparison, worldline graph, 12 GB VRAM + APIs, 4 plugins + 8 skins, long-form showcase &amp; live plaza.</sub><br />
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">View MP4</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4?raw=true">Download</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.zh-CN.srt">SRT (ZH)</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">
        <img src="docs/social/media/video-thumb-makingof.jpg" alt="From-Zero Live Making-Of Documentary (1080p, 02:11)" width="100%" />
      </a>
      <br />
      <strong>From-Zero Making-Of Documentary</strong><br />
      <sub><code>02:11</code> &middot; <code>1920&times;1080</code> &middot; <code>23.2 MB</code> &middot; <code>-13.6 LUFS</code></sub><br />
      <sub>Building <em>Potion Shop After Hours</em> live from <strong>0 preset characters</strong> on RTX 4070 Ti 12 GB (23/23 visual/voice/SFX jobs), including real bugs caught &amp; fixed.</sub><br />
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">View MP4</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4?raw=true">Download</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.zh-CN.srt">SRT (ZH)</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="Vertical Social Promo Short (9:16, 01:59)" width="100%" />
      </a>
      <br />
      <strong>Vertical Social Promo (9:16)</strong><br />
      <sub><code>01:59</code> &middot; <code>1080&times;1920</code> &middot; <code>23.9 MB</code> &middot; <code>-14.2 LUFS</code></sub><br />
      <sub>Fast-paced cut for YouTube Shorts, Reels, TikTok, X &amp; Bilibili &mdash; Shira &amp; Lucien hooks, live JP voice proof, plugins &amp; mobile plaza.</sub><br />
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">View MP4</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4?raw=true">Download</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.zh-CN.srt">SRT (ZH)</a>
    </td>
  </tr>
</table>

> Older tutorial archive: [Fog Radio Walkthrough Video](docs/media/fog-radio/GalHub-Fog-Radio-Tutorial.mp4) &middot; [Feature Clips &amp; Stills](docs/media/fog-radio/README.md)

---

## &#10024; Key Highlights

### 1. &#127917; Immersive Roleplay &amp; `/meta` Director Pipeline (Zero Preset Characters)
Stop writing rigid scripts before your first scene appears. Jump straight into **Immersive Mode**, type your actions like a roleplay partner, and steer live staging with `/meta` director commands.

Unlike legacy SDXL workflows that lose character identity between shots, the built-in pipeline keeps faces and outfits locked:
`Krea 2 Turbo` (base anchor &amp; painterly backgrounds) &rarr; `RMBG-2.0` (clean alpha cutout) &rarr; **`Qwen-Image 2.1 Turbo INT8`** (pixel-locked expression diffs, native RGBA full-body outfit/wet diffs, and multi-reference 16:9 dual-character ending CGs) &rarr; `BreezeTTS2` (CN) + `Irodori-TTS-v4.1-Anime` (JP) &rarr; `Stable Audio 3` (SFX) &rarr; `YuE2` (instrumental BGM).

<p align="center">
  <img src="docs/social/media/feat-potion-diff.jpg" alt="Zero-preset character -> pixel-locked blushing -> /meta native RGBA wet-potion diff -> two dual-heroine 16:9 ending CGs" width="100%" />
</p>
<p align="center">
  <sub>Real local RTX 4070 Ti 12 GB output from <em>Potion Shop After Hours</em>: original base portrait &rarr; pixel-locked blushing diff &rarr; <code>/meta</code> native RGBA wet-potion full-body diff &rarr; two multi-reference 16:9 ending CGs.</sub>
</p>

---

### 2. &#128483;&#65039; Native Multilingual Text &amp; Dual-Language CN / JP Voice Switching
Every exported offline HTML natively supports **real-time subtitle AND voice-track mix-and-match** &mdash; including **`CN Text + CN Voice`**, **`CN Text + JP Voice`**, and **`JP Text + JP Voice`** presets &mdash; with zero server dependency.

- Clicking the floating `#lang-toggle` chip (aligned flush with the character nameplate when using built-in preset HUDs) or `Settings &rarr; Reading / Sound` swaps dialogue, speaker names, title, location, endings, choices, and all 11 HUD buttons on the spot while replaying the matching voice track.
- Single-language projects automatically hide the language switcher to keep the UI clean.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="Potion Shop After Hours switched live to Japanese text, Japanese voiceover, and Japanese velvet-gilt HUD" width="100%" />
      <sub><strong><code>velvet-gilt</code> + Live <code>JP / JP CV</code></strong> &mdash; floating chip aligned with nameplate, popover open, all 11 HUD buttons localized to Japanese.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-neon-zh.jpg" alt="Neon Night Shift in bright pastel sugar-ribbon theme with floating language switch chip" width="100%" />
      <sub><strong><code>sugar-ribbon</code> (Light) + <code>CN / CN CV</code></strong> &mdash; matching pastel pill nameplate, dialogue region, floating toggle &amp; 11-button dock.</sub>
    </td>
  </tr>
</table>

---

### 3. &#127912; 13 Built-in Galgame UI Design Presets (Desktop + Responsive Mobile)
No raw unstyled buttons dropped across character faces. GalHub ships **13 original Galgame UI archetypes** across five categories (*Cute*, *Luxury*, *Neutral*, *Uncanny*, *Genre Classics* &mdash; both dark &amp; light polarity), backed by `auditGalgameUIDesign()` geometry/contrast preflight and automatic `<= 600px` portrait mobile 3&times;2 bottom docks.

<table>
  <tr>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-potion.jpg" alt="velvet-gilt title screen" width="100%" />
      <sub><code>velvet-gilt</code> &middot; Obsidian &amp; champagne gold</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-nine.jpg" alt="soft-romance title screen" width="100%" />
      <sub><code>soft-romance</code> &middot; Rose-velvet petal corners</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-crimson.jpg" alt="ink-noir title screen" width="100%" />
      <sub><code>ink-noir</code> &middot; Sharp 0 px antique folio</sub>
    </td>
  </tr>
  <tr>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-neon.jpg" alt="sugar-ribbon light title screen" width="100%" />
      <sub><code>sugar-ribbon</code> &middot; Light pastel cream pills</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-starrail.jpg" alt="graphite-slate tactical title screen" width="100%" />
      <sub><code>graphite-slate</code> &middot; Tactical cyan index bar</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/feat-immersive-live.jpg" alt="Immersive Mode live capture" width="100%" />
      <sub>Live Immersive Mode &middot; Face-safe choice dock</sub>
    </td>
  </tr>
</table>

---

### 4. &#127918; 4 Zero-Code Gameplay Plugins + Live 8-Skin Customizer
Drop interactive mechanics directly into any branch exit without writing code (`v1.0.0` preserved for backward compatibility; all `v1.1.0` panels pass **70/70 WCAG AA contrast checks**, `5.42:1`&ndash;`17.4:1`). Both authors and players can click **`&#10022; Style`** mid-game to switch among **8 light/dark skins**, **4 character-avoiding layouts** (`left` / `center` / `right` / `compact`), **6 frame ornaments**, and opacity without losing progress.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-puzzle.jpg" alt="investigation-puzzle plugin in noir-dossier skin" width="100%" />
      <sub><strong><code>investigation-puzzle@1.1.0</code></strong> &mdash; Interactive floorplan hotspots &amp; clue synthesis (<code>noir-dossier</code>).</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-skins.jpg" alt="Inline 8-skin live gameplay style customizer" width="100%" />
      <sub><strong>Live <code>&#10022; Style</code> Customizer</strong> &mdash; 8 light/dark Galgame skins, ornaments, placement &amp; opacity.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-slg.jpg" alt="light-slg plugin in bright sugar-ribbon skin" width="100%" />
      <sub><strong><code>light-slg@1.1.0</code></strong> &mdash; Multi-night shift scheduling &amp; stat targets (<code>sugar-ribbon</code> light).</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-holdout.jpg" alt="turn-holdout tactical RPG plugin in astral-tactical skin" width="100%" />
      <sub><strong><code>turn-holdout@1.1.0</code></strong> &mdash; 3-turn AP squad defense wired to endings (<code>astral-tactical</code>).</sub>
    </td>
  </tr>
</table>

---

### 5. &#128376;&#65039; Worldline Node Graph: Quick AVG Shorts &harr; Long-Form Epics
Rewind to any turn in Immersive Mode to fork a new timeline, or switch to the visual **Story &amp; Worldline Node Graph** to pan, zoom, marquee-select, group shots, wire explicit `storyLinks`, and polish chapters over weeks. Use the **exact same event-sourced engine** for a 2-minute lightweight short or a multi-route 96-voice visual novel.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-node-graph.jpg" alt="Visual branching Story & Worldline Node Graph in Studio" width="100%" />
      <sub><strong>Branching Node Graph</strong> &mdash; real 2-worldline graph of <em>Potion Shop After Hours</em> synced to the live stage monitor.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-heart-draft.jpg" alt="Heartbeat Draft Before Enter unofficial fan visual novel showcase" width="100%" />
      <sub><strong>Long-Form Proof</strong> &mdash; <em>Heartbeat Draft Before Enter</em> (unofficial non-commercial fan work; 3 routes, 28 shot slots, 96 JP voices).</sub>
    </td>
  </tr>
</table>

---

### 6. &#127760; Dual-Theme Community Plaza &amp; Single-File Offline Distribution
Publish finished games as **one self-contained `.html` file** (`2.2&ndash;10.4 MB` for dual-voice shorts; zero runtime API calls; works on phones and airplanes). The redesigned plaza features **Midnight Anime Theater** (dark) &amp; **Pearl Artbook** (light) themes, hero thumbnail dock, genre filters, search, accounts, likes, bookmarks, **versioned updates that preserve the original share URL**, and one-click withdraw.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/plaza-dark.jpg" alt="Live Cloud Run Community Plaza in Midnight Anime Theater dark theme" width="100%" />
      <sub><strong>Midnight Anime Theater</strong> &mdash; live Cloud Run plaza with 8 featured works.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/plaza-light.jpg" alt="Live Cloud Run Community Plaza in Pearl Artbook light theme" width="100%" />
      <sub><strong>Pearl Artbook</strong> &mdash; 1-click light mode toggle, zero external fonts/CDNs.</sub>
    </td>
  </tr>
</table>

---

### 7. &#128268; Open Generation Ecosystem: Any Cloud API + Verified 12 GB Local VRAM

| Capability | Cloud / Third-Party APIs (Per-Role Routing) | Verified Local ComfyUI Stack (`RTX 4070 Ti 12 GB`) |
| --- | --- | --- |
| **Story / Roleplay LLM** | OpenAI-compatible Chat APIs, `pi` (`Gemini` / `Claude` / `GPT`), custom endpoints | Local OpenAI-compatible endpoints |
| **Base Art &amp; Backgrounds** | Plug in third-party image APIs (e.g. GPT-Image / Gemini) | `Krea 2 Turbo` + `RMBG-2.0` auto alpha matting |
| **Diffs &amp; Consistent CGs** | Optional external image-edit workflows | `Qwen-Image 2.1 Turbo INT8` (pixel-locked edit &amp; native RGBA transparent) |
| **Character Voiceovers** | Third-party TTS APIs | `BreezeTTS2` (CN clone/design) + `Irodori-TTS-v4.1-Anime` (JP seiyuu) |
| **SFX &amp; Instrumental BGM** | Third-party audio APIs | `Stable Audio 3` (SFX) + `YuE2` (original BGM) |
| **Player Export / Replay** | **Zero model calls** &mdash; API keys stay strictly server-side | **0 GB VRAM required** &mdash; runs in any modern browser offline |

---

<a id="catalog"></a>

## &#127918; Playable Showcase Catalog

### Newly Produced CN / JP Dual-Voice Showcases (Included in Repo + Live Online)

Every title below ships in `examples/acg-showcase/` as **both** a standalone offline `.html` and an editable `.galgame` project package, with live **`CN/CN` &middot; `CN/JP` &middot; `JP/JP`** switching and a distinct built-in UI preset:

| # | Title | Genre &amp; Premise | Audio | UI Preset &amp; Plugin | Offline / Package | Play Online |
| :-: | --- | --- | --- | --- | --- | :-: |
| 01 | **Potion Shop After Hours** <br /><sub>《魔药店打烊后：请负责喝下这瓶真话水》</sub> | Fantasy rom-com recorded live from **0 preset characters** (tsundere elf alchemist Freya &times; playful succubus apprentice Lilith, 2 endings) | `zh/ja` <br /><sub>9 CN + 9 JP</sub> | `velvet-gilt` <br /><sub>`/meta` RGBA wet diff</sub> | [HTML (`10.37 MB`)](examples/acg-showcase/potion-after-hours/potion-after-hours.html) <br />[`.galgame` (`30.69 MB`)](examples/acg-showcase/potion-after-hours/potion-after-hours.galgame) | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/1c1abcf41b0683a34776d04e24ad6d60) |
| 02 | **Nine Minutes After Closing** <br /><sub>《打烊后九分钟》</sub> | Rainy-night blackout vinyl bar &middot; gap-moe older-sister manager Shira &amp; dual endings | `zh/ja` <br /><sub>4 CN + 4 JP</sub> | `soft-romance` <br /><sub>`signal-calibration@1.1`</sub> | [HTML (`2.71 MB`)](examples/acg-showcase/nine-minutes/nine-minutes.html) <br />[`.galgame` (`1.90 MB`)](examples/acg-showcase/nine-minutes/nine-minutes.galgame) | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/e9410b9977a290c74c386beb35217c93) |
| 03 | **Crimson Protocol: 23:59** <br /><sub>《绯色禁令：23:59》</sub> | Otome mystery &middot; 60-second penthouse study investigation with stoic executive Lucien | `zh/ja` <br /><sub>3 CN + 3 JP</sub> | `ink-noir` <br /><sub>`investigation-puzzle@1.1`</sub> | [HTML (`2.21 MB`)](examples/acg-showcase/crimson-protocol/crimson-protocol.html) <br />[`.galgame` (`1.57 MB`)](examples/acg-showcase/crimson-protocol/crimson-protocol.galgame) | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/d27907f05c985dfd8c7d5fb297cc434a) |
| 04 | **Neon Night Shift** <br /><sub>《霓虹夜班：心动营业中》</sub> | Narrative RPG &middot; 3-night cyber dessert parlor shift management with bunny-ear mascot Mimi | `zh/ja` <br /><sub>4 CN + 4 JP</sub> | `sugar-ribbon` (Light) <br /><sub>`light-slg@1.1`</sub> | [HTML (`2.75 MB`)](examples/acg-showcase/neon-shift/neon-shift.html) <br />[`.galgame` (`1.98 MB`)](examples/acg-showcase/neon-shift/neon-shift.galgame) | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/40d7cd3153a1bbf7691f0b609c0be718) |
| 05 | **Starrail Holdout: Zero-Hour Oath** <br /><sub>《星轨防线：零点誓约》</sub> | Sci-fi interactive film &middot; 3-turn orbital bridge defense beside Commander Akaya | `zh/ja` <br /><sub>4 CN + 4 JP</sub> | `graphite-slate` <br /><sub>`turn-holdout@1.1`</sub> | [HTML (`2.51 MB`)](examples/acg-showcase/starrail-holdout/starrail-holdout.html) <br />[`.galgame` (`1.86 MB`)](examples/acg-showcase/starrail-holdout/starrail-holdout.galgame) | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/d41070e397b3b695c3f40c517373fc58) |

### Also Live on the Community Plaza (Retained High-Completion Works)

| # | Title | Notes &amp; Attribution | Size | Play Online |
| :-: | --- | --- | :-: | :-: |
| 06 | **Heartbeat Draft Before Enter** <sub>《回车之前的心跳草稿》</sub> | Long-form benchmark: 3 routes, 28 shot slots, 96 JP voice lines. **Unofficial, non-commercial fan work** &mdash; title credits preserve ZipZipPipe, 上善无形, portrait edits &amp; original license links. | `29.14 MB` | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/24679d372810c91fe8da450cb07b79c7) |
| 07 | **Dao in the Gourd** <sub>《壶中问道》</sub> | Character-consistent cinematic short &middot; 6 shots, 12 Mandarin lines, dual endings | `21.74 MB` | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/1a2d76b81103f6d0a67843763d612b04) |
| 08 | **No Need to Watch the Clock Tonight** <sub>《今晚不用看时间》</sub> | Modern adaptation of *The Gift of the Magi* &middot; 6 cinematic shots, 14 Mandarin lines | `23.75 MB` | [**Play &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/b500e91139619ce0341e80d0f8041cb0) |

> **Classic Teaching Sample:** [`examples/fog-radio/`](examples/fog-radio/) (*Fog Radio / 《雾频来信》*) provides a minimal 2-ending Apache-2.0 starter project, JSON script, and fixed ComfyUI workflow (`dawn.api.json`).

---

<a id="quick-start"></a>

## &#128640; Quick Start

### Option A &mdash; Play Offline Immediately (0 Setup)
Clone or download this repository and double-click any `.html` file under `examples/acg-showcase/`. No Node.js, internet connection, or GPU required.

### Option B &mdash; Launch Studio &amp; Local Practice Plaza from Source (`Node.js >= 22`)

```bash
git clone https://github.com/222222222l/GalHub-Community.git
cd GalHub-Community
npm install
npm start          # Launch personal authoring Studio (default http://127.0.0.1:4310)
```

Try the **isolated local Community Practice Plaza** (preloaded with all 5 dual-voice showcases + *Fog Radio*, mock email activation code printed in console, wiped automatically on exit):

```bash
node scripts/community-practice.mjs
```

Run verification suite (requires Python 3 + FFmpeg on `PATH` for media/export tests):

```bash
npm run check      # Offline static & prompt contracts
npm test           # Full native Node test suite (556 tests)
```

For interactive acceptance testing without touching live project data, spin up an isolated preview copy:

```bash
node scripts/preview-copy.mjs 14320 .data-e2e --settings-from .data-e2e
```

> **Windows Portable Bundle:** Extract the Windows x64 archive (see Releases) and double-click `Start.cmd` (or `Community-Practice.cmd`). Use the local admin token file printed in the console; customize port/data dir via an ignored `workspace.local.json`. See [docs/INSTALL-WINDOWS.md](docs/INSTALL-WINDOWS.md).

---

## &#127959;&#65039; Architecture &amp; Engineering Guarantees

```text
  Browser Studio / Immersive Mode / WebGAL / UI & Node-Graph Editors
                                │
                                ▼
  ┌─────────────────────────────────────────────────────────────────┐
  │  server/engine.mjs   ── Event-sourced story log & projections   │
  ├───────────────────────────────┬─────────────────────────────────┤
  │  server/providers.mjs         │  server/comfy.mjs               │
  │  Isolated LLM / pi / API      │  Media queue, receipts, retry,  │
  │  protocols (server-only keys) │  cancellation & deduplication   │
  └───────────────────────────────┴─────────────────────────────────┘
                                │
          ┌─────────────────────┴─────────────────────┐
          ▼                                           ▼
   .galgame Package                       Single-File Offline .html
  (Lossless editable roundtrip)          (Zero model calls, offline play)
```

- **Pure native stack**: Node.js &ge; 22 native ESM/DOM and file storage, no database or bundler required (`ssh2` is used only for optional dev tunnels).
- **Durable events first**: Story mutations persist as append-only events before reporting completion.
- **No silent demo fallback**: External provider or media failures remain explicit with actionable receipts.
- **Strict key isolation**: API keys and admin tokens stay in server-side local config or environment variables &mdash; never exported into `.html`, `.galgame`, browser `localStorage`, tests, or logs.
- **WebGAL &amp; Live2D ready**: Includes WebGAL script import/keyframe timeline/standalone ZIP export (`npm run webgal:install` once) and cover/poster region layout tools ([docs/IMAGE-LAYOUT.md](docs/IMAGE-LAYOUT.md), [docs/WEBGAL-ADAPTATION-STATUS.md](docs/WEBGAL-ADAPTATION-STATUS.md)).

---

## &#9989; Validation Status &amp; Honest Boundaries

> **This is an actively developed community preview**, not a claim of commercial GA readiness. Dated test runs, live integration receipts, and open items are tracked transparently in [docs/STATUS.md](docs/STATUS.md).

- **Automated tests**: `npm run check` passes (`offline contracts: pass`); `npm test` **556 / 556 passing** (`0` failed, `0` skipped, `14.98 s`).
- **UI &amp; accessibility**: `auditGalgameUIDesign` **5 / 5** (`0` issues); gameplay plugin `v1.1.0` worst-case dark/light Chromium contrast audit **70 / 70 WCAG AA passing** (`5.42:1`&ndash;`17.4:1`).
- **Live 12 GB VRAM recording proof** (*Potion Shop After Hours*, `RTX 4070 Ti 12 GB`, `ComfyUI 0.47.0`, `pi / gemini-3.8-flash`): **23 / 23** visual, voice, and SFX jobs completed cleanly. Four default `builtin-minimax-music3` BGM jobs honestly surfaced `HTTP 400` because MiniMax Music 3 weights were not installed locally (zero silent substitution; replaced with original `YuE2` BGM during final packaging).
- **Bugs caught &amp; fixed during live C-end recording**: detached-DOM click bubbling inside language/style popovers (`web/published-game.mjs`), Immersive Mode choice bar overlapping dual-heroine eyes (`web/immersive.css`), and floating `#lang-toggle` support when preset 11-button HUDs replace the default control bar.
- **Known minor note**: Switching to an empty 0-frame project briefly retains the previous project's SVG `#bg` beneath the loading overlay until the first frame commits. Live Cloud Run revision `galhub-catalog-00013-hdk` serves 8 works (8/8 cover endpoints `HTTP 200` valid JPEG); manual author acceptance remains recorded as pending per repository policy.

---

## &#128218; Documentation

- [Community Walkthrough &amp; Publishing Spec (ZH)](docs/COMMUNITY-PREVIEW.md)
- [Windows Installation Guide](docs/INSTALL-WINDOWS.md) &middot; [Beta Test Checklist](docs/BETA-TEST-CHECKLIST.md) &middot; [Release Contract](docs/RELEASE.md)
- [Dated Validation &amp; Status Log](docs/STATUS.md) &middot; [Development Plan](docs/DEVELOPMENT-PLAN.md)
- [Access Control](docs/ACCESS-CONTROL.md) &middot; [Third-Party APIs](docs/THIRD-PARTY-API.md) &middot; [Project Management](docs/PROJECT-MANAGEMENT.md)
- [Studio Assistant &amp; CLI](docs/STUDIO-AGENT.md) &middot; [Repository Agent Guidelines](AGENTS.md) &middot; [Cloud Run Pilot Ops](cloud/gcp/README.md)

---

## &#9878;&#65039; License &amp; Attribution

Original consumer application code, release/practice scripts, and the *Fog Radio* teaching materials are licensed under the **[Apache License 2.0](LICENSE)**. See **[NOTICE](NOTICE)** for exact scope, model-weight exclusions, and third-party notices.

This is an independent original implementation; any commercial software referenced for interaction inspiration is not owned by or affiliated with this project. User-created games retain their own licenses and attributions.

---

<p align="center">
  <strong>Direct your own heartbeat &mdash; locally, openly, and completely offline.</strong><br />
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community">Try the Live Plaza</a> &nbsp;&middot;&nbsp;
  <a href="README.zh-CN.md">阅读中文版</a> &nbsp;&middot;&nbsp;
  <a href="README.ja.md">日本語版を読む</a>
</p>
