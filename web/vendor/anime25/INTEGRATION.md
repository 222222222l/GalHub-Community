# Vendored Anime2.5DRig

Source: https://github.com/852wa/Anime2.5DRig
Pinned revision: `7ddbd9943ea3152561b3dc8348fd752c850f3e95` (v2.0.0).

`index.html` and `lib/` are from that revision. MIT license retained in LICENSE.
`lib/ag-psd.min.js` uses ag-psd (MIT; AG-PSD-LICENSE.txt).
Bundled MediaPipe Face Mesh version and notices are in
`lib/vendor/face_mesh/NOTICE.md` (Apache-2.0).

Local modifications:

- Trailing whitespace in the bundled ag-psd and Face Mesh asset loader is normalized.
- index loads studio.css and studio-locale.js for the embedded Chinese UI.
- app.js exposes a same-origin Anime25DStudio bridge for source bytes, rig
  snapshots, load/save notifications and active-tab suspension. Studio saves
  go to the engine's project API, not browser localStorage. New-file changes
  are cancellable by the host to protect unsaved edits.
- obs-sync.js disables cross-tab OBS relaying / localhost polling in studio mode.
- `?player=1` uses transparent, non-interactive playback with the same renderer
  and saved settings. The bridge accepts in-memory PSD bytes, suppresses device
  input and gates optional random talking on the speaking character. Diagnostics
  include simulation time for animation continuity checks.
- Playback uses a fixed light color scheme. The host portrait iframe must also
  explicitly use `color-scheme: light` and a transparent background; mismatched
  embedding schemes make browsers paint an opaque canvas in dark editor themes.
- Offline export embeds the document, scripts, styles and MIT notices, with
  `data-player` / `data-offline` flags. Offline parsing uses the existing direct
  parser instead of a worker importing external files. OBS relaying is disabled
  for both hosted and embedded player documents.
- No upstream standalone sample PSD, closed-eye/mouth PSD or OBS server is shipped.
  The MIT-licensed generic fallback artwork embedded in genericparts.js remains.
- Camera/microphone start only on user interaction. Non-SIMD remote fallback is
  blocked by the local CSP; the vendored SIMD path is the supported path.

The main application does not hotlink the author demo. Updating this snapshot
requires checking the bridge, slider ranges in server/live2d-schema.mjs,
localization, license files and PSD/rig restoration tests together.
