<p align="center">
  <img src="docs/social/media/hero-banner.jpg" alt="Agentic-Galhub — オープンソース・ローカル優先 AI ノベルゲーム制作スタジオ＆コミュニティ広場" width="100%" />
</p>

<h1 align="center">Agentic-Galhub</h1>

<p align="center">
  <strong>一度のロールプレイから、ボイス付き・マルチエンディングのオフライン HTML ノベルゲームを即出力。</strong><br />
  オープンソース＆ローカル優先の AI ギャルゲー／ビジュアルノベル制作スタジオ＆デュアルテーマ投稿広場。<br />
  素の Node.js（&ge; 22）ESM &middot; DB 不要 &middot; ビルド不要 &middot; <strong>VRAM 12 GB</strong> 実機動作確認済み &middot; 各種外部 API に柔軟対応。
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp;&middot;&nbsp;
  <a href="README.zh-CN.md">简体中文</a> &nbsp;&middot;&nbsp;
  <strong>日本語</strong>
</p>

<p align="center">
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>&#127760; オンライン作品広場（8 作品を今すぐ試遊）</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>&#127916; 紹介・実録動画</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#catalog"><strong>&#127918; ワンクリック試遊</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>&#128640; クイックスタート</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="docs/COMMUNITY-PREVIEW.md"><strong>&#128214; ガイド（ZH）</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="LICENSE"><strong>&#9878;&#65039; Apache-2.0</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>556 / 556 テスト合格</code> &nbsp;
  <code>RTX 4070 Ti 12 GB 実測</code> &nbsp;
  <code>日中デュアルボイス</code> &nbsp;
  <code>13 種の内蔵 UI プリセット</code> &nbsp;
  <code>4 種のミニゲームプラグイン</code> &nbsp;
  <code>単一 HTML オフライン出力</code>
</p>

---

> **インストール不要・GPU 不要で今すぐ体験：** **[オンライン作品広場](https://galhub-catalog-601687902275.us-central1.run.app/community)** を開けば、厳選 **8 作品** を PC／スマホのブラウザでそのまま試遊できます。リポジトリ内 [`examples/acg-showcase/`](examples/acg-showcase/) の `.html` をダブルクリックすれば完全オフラインでも動作します。

---

<a id="videos"></a>

## &#127916; デモ動画・メイキング実録

全 3 本のマスター動画は **PyTorch CUDA `float32` サブピクセル・バイキュービック補間**（`zoompan` 特有の微ブレを解消、`30 fps` `H.264 High` / `BT.709` / `-14 LUFS`）で出力。実際のスタジオ操作画面に加え、**ナレーション被りなしの中国語／日本語アニメ音声（Irodori-TTS）実機比較**を収録しています。サムネイルをクリックして視聴・ダウンロードできます：

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="フル機能紹介デモ（1080p、03:59）" width="100%" />
      </a>
      <br />
      <strong>フル機能ショーケース（16:9）</strong><br />
      <sub><code>03:59</code> &middot; <code>1920&times;1080</code> &middot; <code>39.7 MB</code> &middot; <code>-14.0 LUFS</code></sub><br />
      <sub>没入 RP &amp; <code>/meta</code> 演出、日中ボイス実機切替、世界線ノード図、12 GB VRAM＋外部 API、4 プラグイン＆8 スキン、長編事例、実稼働広場まで網羅。</sub><br />
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">MP4 を開く</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4?raw=true">ダウンロード</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.zh-CN.srt">字幕 SRT (ZH)</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">
        <img src="docs/social/media/video-thumb-makingof.jpg" alt="ゼロからのメイキング実録（1080p、02:11）" width="100%" />
      </a>
      <br />
      <strong>ゼロからの実録ドキュメンタリー</strong><br />
      <sub><code>02:11</code> &middot; <code>1920&times;1080</code> &middot; <code>23.2 MB</code> &middot; <code>-13.6 LUFS</code></sub><br />
      <sub><strong>事前キャラ設定ゼロ</strong>から『ポーション店閉店後』を RTX 4070 Ti 12 GB で全工程録画（23/23 ジョブ成功）。録画中に発見・即修正した実バグも公開。</sub><br />
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">MP4 を開く</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4?raw=true">ダウンロード</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.zh-CN.srt">字幕 SRT (ZH)</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="縦型ショート紹介動画（9:16、01:59）" width="100%" />
      </a>
      <br />
      <strong>縦型ショート PV（9:16）</strong><br />
      <sub><code>01:59</code> &middot; <code>1080&times;1920</code> &middot; <code>23.9 MB</code> &middot; <code>-14.2 LUFS</code></sub><br />
      <sub>YouTube Shorts / TikTok / Reels / X / Bilibili 向け。シラ＆ルシアンの導入、実機日本語ボイス、着せ替えプラグイン、スマホ版広場を紹介。</sub><br />
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">MP4 を開く</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4?raw=true">ダウンロード</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.zh-CN.srt">字幕 SRT (ZH)</a>
    </td>
  </tr>
</table>

> 初期チュートリアル動画：[『霧頻来信 / Fog Radio』操作ガイド](docs/media/fog-radio/GalHub-Fog-Radio-Tutorial.mp4) &middot; [機能別クリップ＆スクリーンショット](docs/media/fog-radio/README.md)

---

## &#10024; 主な特徴

### 1. &#127917; 没入ロールプレイ＆`/meta` 演出ディレクション（事前キャラ設定ゼロ）
最初からスクリプトを書き上げる必要はありません。**没入モード（Immersive Mode）**でキャラクターと自然にやり取りし、表情・衣装・空気感を変えたいときは **`/meta`** の一言指示でその場の演出を差し替えられます。

従来の SDXL 単発生成で起きやすい「キャラ崩れ」を避けるため、一貫性ワークフローを標準採用：
`Krea 2 Turbo`（基準立ち絵・背景）&rarr; `RMBG-2.0`（透過切り抜き）&rarr; **`Qwen-Image 2.1 Turbo INT8`**（ピクセル固定の表情差分、ネイティブ RGBA 全身透過の衣装／濡れ差分、マルチ参照 16:9 二人同時スチル CG）&rarr; `BreezeTTS2`（中国語音声）＋ `Irodori-TTS-v4.1-Anime`（日本語アニメ音声）&rarr; `Stable Audio 3`（効果音）&rarr; `YuE2`（インスト BGM）。

<p align="center">
  <img src="docs/social/media/feat-potion-diff.jpg" alt="事前設定ゼロのキャラ生成 → ピクセル固定照れ顔差分 → /meta 魔法薬濡れ透過差分 → 二人同時 16:9 エンディング CG" width="100%" />
</p>
<p align="center">
  <sub>『ポーション店閉店後』RTX 4070 Ti 12 GB 実機出力：オリジナル基準立ち絵 &rarr; ピクセル固定の照れ顔差分 &rarr; <code>/meta</code> ネイティブ RGBA「魔法薬濡れ」全身透過差分 &rarr; マルチ参照 16:9 エンディング CG 2 枚。</sub>
</p>

---

### 2. &#128483;&#65039; ネイティブ多言語テキスト＆日中デュアルボイス即時切替
書き出した単一オフライン HTML 内で、**字幕言語と音声トラックを自由に組み合わせ可能**。**「中字中配」「中字日配」「日字日配」**のワンクリックプリセットに対応し、オフライン環境でも瞬時に切り替わります。

- プリセット HUD 使用時はキャラクター名プレートと水平に揃ったフローティング **`#lang-toggle`**（または `設定 &rarr; テキスト／音声`）から、セリフ・話者名・タイトル・場所・エンディング・選択肢・11 個の HUD ボタン表記を一括ローカライズし、該当ボイストラックを即再生。
- 単一言語の作品では言語切替ボタンを自動で非表示にし、画面をすっきり保ちます。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="日本語テキスト・日本語ボイス・日本語 HUD に即時切替した画面" width="100%" />
      <sub><strong><code>velvet-gilt</code>＋「日 / 日配」実機切替</strong> &mdash; 言語ポップオーバー展開中。下部 11 個の HUD ボタンも日本語へ連動。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-neon-zh.jpg" alt="ライト調 sugar-ribbon テーマのゲーム内画面" width="100%" />
      <sub><strong><code>sugar-ribbon</code>（ライト調）＋「中 / 中配」</strong> &mdash; 名プレート・メッセージ枠・フローティング切替・下部 HUD をパステルで統一。</sub>
    </td>
  </tr>
</table>

---

### 3. &#127912; 13 種の内蔵ギャルゲー UI プリセット（PC／スマホ対応）
立ち絵の顔に無骨なボタンが被る心配は不要です。**キュート／ラグジュアリー／ニュートラル／アンキャニー（怪談）／クラシック**の 5 系統・**計 13 種**のオリジナル UI プリセット（ダーク／ライト両対応）を内蔵。`auditGalgameUIDesign()` によるレイアウト＆コントラスト検証と、`<= 600px` 縦画面での 3&times;2 ボトムドック自動変換を備えています。

<table>
  <tr>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-potion.jpg" alt="velvet-gilt タイトル画面" width="100%" />
      <sub><code>velvet-gilt</code> &middot; ベルベット＆シャンパンゴールド</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-nine.jpg" alt="soft-romance タイトル画面" width="100%" />
      <sub><code>soft-romance</code> &middot; ローズベルベット花弁角丸</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-crimson.jpg" alt="ink-noir タイトル画面" width="100%" />
      <sub><code>ink-noir</code> &middot; 0 px 鋭角アンティーク装丁</sub>
    </td>
  </tr>
  <tr>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-neon.jpg" alt="sugar-ribbon ライト調タイトル画面" width="100%" />
      <sub><code>sugar-ribbon</code> &middot; ライト調クリームカプセル</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/title-starrail.jpg" alt="graphite-slate タイトル画面" width="100%" />
      <sub><code>graphite-slate</code> &middot; SF 艦橋シアン目盛り</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/social/media/feat-immersive-live.jpg" alt="没入モード実録画面" width="100%" />
      <sub>没入モード実録 &middot; 顔を避ける選択肢配置</sub>
    </td>
  </tr>
</table>

---

### 4. &#127918; ノーコード軽ゲームプラグイン 4 種＆リアルタイム 8 スキン変更
テキスト読み上げだけでなく、捜査パズル・軽 SLG・ターン制防衛・同調ミニゲームを分岐にそのまま接続できます（`v1.0.0` 互換維持、`v1.1.0` 全パネルは **WCAG AA コントラスト監査 70/70 合格**、`5.42:1`&ndash;`17.4:1`）。プレイ中でも右上の **`&#10022; 风格（スタイル）`** から **8 種のダーク／ライトスキン**・**立ち絵回避配置 4 種**（左／中央／右／コンパクト）・**枠装飾 6 種**・透過度を進行度を保ったまま変更可能です。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-puzzle.jpg" alt="investigation-puzzle 捜査パズル" width="100%" />
      <sub><strong><code>investigation-puzzle@1.1.0</code></strong> &mdash; 見取り図ホットスポット調査＆証拠合成（<code>noir-dossier</code>）。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-skins.jpg" alt="8 スキン即時着せ替えポップオーバー" width="100%" />
      <sub><strong><code>&#10022; スタイル</code> 即時変更</strong> &mdash; 8 種のスキン・装飾・配置・不透明度をその場で反映。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-slg.jpg" alt="light-slg シフト経営プラグイン" width="100%" />
      <sub><strong><code>light-slg@1.1.0</code></strong> &mdash; 3 夜のシフト経営＆パラメータ判定（<code>sugar-ribbon</code> ライト調）。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-holdout.jpg" alt="turn-holdout ターン制防衛プラグイン" width="100%" />
      <sub><strong><code>turn-holdout@1.1.0</code></strong> &mdash; AP 配分の 3 ターン防衛バトル（<code>astral-tactical</code>）。</sub>
    </td>
  </tr>
</table>

---

### 5. &#128376;&#65039; 世界線ノードグラフ：手軽な短編 AVG &harr; 本格長編制作
没入モードの履歴リプレイから任意のシーンへ巻き戻して別ルートへ分岐。制作台へ切り替えれば、**ビジュアルノードグラフ**でズーム・ドラッグ結線・範囲選択グループ化・エンディング接続検証が行えます。数分で仕上げる短編から、3 ルート・96 ボイスの長編まで同一のイベントログ形式で管理できます。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-node-graph.jpg" alt="世界線ノードグラフ編集画面" width="100%" />
      <sub><strong>世界線ノードグラフ</strong> &mdash; 『ポーション店閉店後』の実分岐ツリー。ノード選択で右のステージモニターが連動。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-heart-draft.jpg" alt="『Enter を押す前の鼓動ドラフト』非公式同人長編事例" width="100%" />
      <sub><strong>長編制作の実例</strong> &mdash; 『回车之前的心跳草稿』（非公式・非商用ファン作品／3 ルート・28 枠・日本語 96 ボイス）。</sub>
    </td>
  </tr>
</table>

---

### 6. &#127760; デュアルテーマ作品広場＆単一 HTML オフライン配布
完成作は **1 ファイルの自己完結 `.html`**（デュアルボイス短編で `2.2&ndash;10.4 MB`、再生時 API 呼び出しゼロ）として書き出し可能。刷新された投稿広場は **Midnight Anime Theater（ダーク）**／**Pearl Artbook（ライト）** のワンクリック切替、サムネイルドック、カテゴリ絞り込み、アカウント・いいね・お気に入り、**共有 URL を維持したままの新版更新**、取り下げに対応しています。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/plaza-dark.jpg" alt="Cloud Run オンライン広場 ダークテーマ" width="100%" />
      <sub><strong>Midnight Anime Theater</strong> &mdash; 実稼働中の Cloud Run 広場（8 作品公開）。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/plaza-light.jpg" alt="Cloud Run オンライン広場 ライトテーマ" width="100%" />
      <sub><strong>Pearl Artbook</strong> &mdash; 外部 CDN／外部フォント不使用のクリーンなライトモード。</sub>
    </td>
  </tr>
</table>

---

### 7. &#128268; オープン生成エコシステム：外部 API＋ローカル 12 GB VRAM 実測

| 役割 | 外部クラウド API（役割別ルーティング） | ローカル ComfyUI 実測構成（`RTX 4070 Ti 12 GB`） |
| --- | --- | --- |
| **シナリオ／RP LLM** | OpenAI 互換 API、`pi`（`Gemini` / `Claude` / `GPT`）等 | ローカル OpenAI 互換エンドポイント |
| **立ち絵基準・背景** | 外部画像生成 API（GPT-Image / Gemini 等） | `Krea 2 Turbo`＋`RMBG-2.0` 自動透過 |
| **差分・一貫性 CG** | カスタム画像編集ワークフロー対応 | `Qwen-Image 2.1 Turbo INT8`（ピクセル固定編集／透過 RGBA） |
| **キャラクター音声** | 外部 TTS API | `BreezeTTS2`（中国語）＋`Irodori-TTS-v4.1-Anime`（日本語） |
| **効果音・BGM** | 外部オーディオ／音楽 API | `Stable Audio 3`（SFX）＋`YuE2`（オリジナル BGM） |
| **書き出し・試遊** | **モデル呼び出しゼロ**（API キーはサーバー側限定） | **VRAM 0 GB**（一般ブラウザで完全オフライン動作） |

---

<a id="catalog"></a>

## &#127918; 試遊できるショーケース作品

### 新規制作・日中デュアルボイス 5 作品（リポジトリ同梱＋オンライン公開中）

全作品 [`examples/acg-showcase/`](examples/acg-showcase/) に**単一オフライン `.html`** と**再編集可能な `.galgame` パッケージ**を同梱。すべて日中字幕・音声のリアルタイム切替と個別 UI プリセットを備えています：

| # | タイトル | ジャンル・概要 | 音声 | UI プリセット＆プラグイン | オフライン／編集用 | オンライン試遊 |
| :-: | --- | --- | --- | --- | --- | :-: |
| 01 | **ポーション店閉店後：真実の薬、飲んでよね** <br /><sub>《魔药店打烊后：请负责喝下这瓶真话水》</sub> | 異世界ラブコメ &middot; **事前キャラ設定ゼロ**全工程実録（ツンデレエルフ店長フレイヤ &times; 小悪魔サキュバス見習いリリス、2 結末） | `zh/ja` <br /><sub>中 9 + 日 9</sub> | `velvet-gilt` <br /><sub>`/meta` RGBA 濡れ差分</sub> | [HTML (`10.37 MB`)](examples/acg-showcase/potion-after-hours/potion-after-hours.html) <br />[`.galgame` (`30.69 MB`)](examples/acg-showcase/potion-after-hours/potion-after-hours.galgame) | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/1c1abcf41b0683a34776d04e24ad6d60) |
| 02 | **閉店後の九分間** <br /><sub>《打烊后九分钟》</sub> | 豪雨・停電のレコードバー &middot; クールなお姉さん店長シラとのギャップ萌え恋愛（2 結末） | `zh/ja` <br /><sub>中 4 + 日 4</sub> | `soft-romance` <br /><sub>`signal-calibration@1.1`</sub> | [HTML (`2.71 MB`)](examples/acg-showcase/nine-minutes/nine-minutes.html) <br />[`.galgame` (`1.90 MB`)](examples/acg-showcase/nine-minutes/nine-minutes.galgame) | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/e9410b9977a290c74c386beb35217c93) |
| 03 | **緋色の禁令：23:59** <br /><sub>《绯色禁令：23:59》</sub> | 乙女サスペンス &middot; 最上階書斎での 60 秒間捜査と冷徹な上司ルシアンとの共犯結末 | `zh/ja` <br /><sub>中 3 + 日 3</sub> | `ink-noir` <br /><sub>`investigation-puzzle@1.1`</sub> | [HTML (`2.21 MB`)](examples/acg-showcase/crimson-protocol/crimson-protocol.html) <br />[`.galgame` (`1.57 MB`)](examples/acg-showcase/crimson-protocol/crimson-protocol.galgame) | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/d27907f05c985dfd8c7d5fb297cc434a) |
| 04 | **ネオン夜勤：ときめき営業中** <br /><sub>《霓虹夜班：心动营业中》</sub> | ナラティブ RPG &middot; うさ耳看板娘・星野ミミと 3 夜のサイバースイーツ店シフト経営 | `zh/ja` <br /><sub>中 4 + 日 4</sub> | `sugar-ribbon`（明） <br /><sub>`light-slg@1.1`</sub> | [HTML (`2.75 MB`)](examples/acg-showcase/neon-shift/neon-shift.html) <br />[`.galgame` (`1.98 MB`)](examples/acg-showcase/neon-shift/neon-shift.galgame) | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/40d7cd3153a1bbf7691f0b609c0be718) |
| 05 | **星軌防衛線：零時の誓い** <br /><sub>《星轨防线：零点誓约》</sub> | SF インタラクティブ作品 &middot; 司令官アカヤと 3 ターン AP 制の軌道艦橋防衛戦 | `zh/ja` <br /><sub>中 4 + 日 4</sub> | `graphite-slate` <br /><sub>`turn-holdout@1.1`</sub> | [HTML (`2.51 MB`)](examples/acg-showcase/starrail-holdout/starrail-holdout.html) <br />[`.galgame` (`1.86 MB`)](examples/acg-showcase/starrail-holdout/starrail-holdout.galgame) | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/d41070e397b3b695c3f40c517373fc58) |

### 広場に継続公開中の高完成度作品

| # | タイトル | 概要・クレジット | サイズ | オンライン試遊 |
| :-: | --- | --- | :-: | :-: |
| 06 | **回车之前的心跳草稿** <sub>（Enter を押す前の鼓動ドラフト）</sub> | 長編ベンチマーク：3 ルート・28 枠・日本語 96 ボイス。**非公式・非商用ファン作品**（タイトル画面に ZipZipPipe、上善无形、立ち絵調整および元ライセンス表記を保持）。 | `29.14 MB` | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/24679d372810c91fe8da450cb07b79c7) |
| 07 | **壶中问道** <sub>（壺中問道）</sub> | キャラ一貫性シネマティック短編 &middot; 6 シーン・中国語 12 ボイス・2 結末 | `21.74 MB` | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/1a2d76b81103f6d0a67843763d612b04) |
| 08 | **今晚不用看时间** <sub>（今夜は時計を見なくていい）</sub> | 『賢者の贈り物』現代翻案 &middot; 6 シーン・中国語 14 ボイス | `23.75 MB` | [**試遊する &nearr;**](https://galhub-player-601687902275.us-central1.run.app/play/b500e91139619ce0341e80d0f8041cb0) |

> **基本チュートリアル教材：** [`examples/fog-radio/`](examples/fog-radio/)（『霧頻来信 / Fog Radio』）に Apache-2.0 の最小 2 結末サンプル・JSON 脚本・固定 ComfyUI ワークフロー（`dawn.api.json`）を収録。

---

<a id="quick-start"></a>

## &#128640; クイックスタート

### 方法 A：セットアップ不要でオフライン試遊
リポジトリを取得し、`examples/acg-showcase/` 配下の `.html` をダブルクリックするだけです（Node.js・ネット接続・GPU 不要）。

### 方法 B：ソースコードからスタジオ＆ローカル練習広場を起動（`Node.js >= 22`）

```bash
git clone https://github.com/222222222l/GalHub-Community.git
cd GalHub-Community
npm install
npm start          # 制作スタジオ起動（既定: http://127.0.0.1:4310）
```

**隔離されたローカル投稿練習広場**を起動（デュアルボイス 5 作品＋『霧頻来信』を事前登録、終了時に一時データを自動消去）：

```bash
node scripts/community-practice.mjs
```

静的契約チェック＆全自動テスト実行（メディア系テストには `PATH` 上の Python 3 と FFmpeg が必要）：

```bash
npm run check      # オフライン契約・プロンプト検証
npm test           # Node 標準テストランナー（556 件）
```

既存プロジェクトを保護した隔離コピーで対話検証する場合：

```bash
node scripts/preview-copy.mjs 14320 .data-e2e --settings-from .data-e2e
```

> **Windows ポータブル版：** Releases の Windows x64 ZIP を展開し、`Start.cmd`（または `Community-Practice.cmd`）を実行してください。詳細は [docs/INSTALL-WINDOWS.md](docs/INSTALL-WINDOWS.md) を参照。

---

## &#127959;&#65039; アーキテクチャと設計原則

- `server/engine.mjs` がイベントソーシングによるストーリー変更を一元管理し、エディタとプレイヤーは投影結果のみを参照。
- `server/providers.mjs` が LLM プロトコルを分離し、`server/comfy.mjs` がメディア生成キュー・レシート・中断・再試行・重複排除を担当。
- **Node.js &ge; 22 ネイティブ ESM / DOM ＋ファイル保存**（DB・フロントエンドビルド不要、`ssh2` は開発トンネル専用）。
- **再生・書き出し時はモデルを一切呼ばず**、外部エラー発生時もダミー出力で黙って代替しません。
- API キーと管理者トークンはローカルサーバー側の認証領域または環境変数のみに保存し、`.html`・`.galgame`・`localStorage`・ログへ出力しません。
- **WebGAL** ソース取込・キーフレーム編集・ZIP 出力（初回のみ `npm run webgal:install`）やカバー領域レイアウト（[docs/IMAGE-LAYOUT.md](docs/IMAGE-LAYOUT.md)）にも対応。

---

## &#9989; 検証状況と既知の制約

> **本リポジトリは継続開発中のコミュニティ・プレビュー版です。** 自動テスト件数をもって商用 GA 品質を保証するものではありません。日付別の詳細な検証ログは [docs/STATUS.md](docs/STATUS.md) に記録しています。

- **自動テスト**：`npm run check` 合格、`npm test` **556 / 556 合格**（失敗 `0`・スキップ `0`、`14.98 秒`）。
- **UI／アクセシビリティ**：`auditGalgameUIDesign` **5 / 5（問題 0 件）**、軽ゲームプラグイン `v1.1.0` コントラスト監査 **70 / 70 WCAG AA 合格**（`5.42:1`&ndash;`17.4:1`）。
- **12 GB VRAM 実録ログ**（『ポーション店閉店後』、`RTX 4070 Ti 12 GB` / `ComfyUI 0.47.0` / `pi / gemini-3.8-flash`）：画像・音声・効果音 **23 / 23 ジョブ成功**。ローカル未導入の `builtin-minimax-music3` 重みに伴う既定 BGM 4 件は `HTTP 400` として正直に記録（黙殺・代替せず、最終パッケージ化時にオリジナル `YuE2` インスト BGM を明示適用）。
- **実録中に修正した実バグ**：言語／スタイルポップオーバー再描画時のクリックバブリング誤進行（`web/published-game.mjs`）、没入モード選択肢の顔被り（`web/immersive.css`）、プリセット 11 ボタン HUD 使用時のフローティング `#lang-toggle` 連動。
- **軽微な既知メモ**：0 フレームの空プロジェクトへ切替直後、初回フレーム確定前のローディング裏に前プロジェクトの SVG `#bg` が一瞬残る現象あり。Cloud Run リビジョン `galhub-catalog-00013-hdk` は 8 作品を配信中（全 8 カバー `HTTP 200` JPEG 確認済み）。作者による手動最終受入はリポジトリ方針に従い保留中（pending）として記録しています。

---

## &#128218; ドキュメント

- [コミュニティ手順書＆公開ガイドライン (ZH)](docs/COMMUNITY-PREVIEW.md)
- [Windows 導入手順](docs/INSTALL-WINDOWS.md) &middot; [ベータ確認リスト](docs/BETA-TEST-CHECKLIST.md) &middot; [リリース規約](docs/RELEASE.md)
- [実装・検証ステータスログ](docs/STATUS.md) &middot; [開発ロードマップ](docs/DEVELOPMENT-PLAN.md)
- [アクセス制御](docs/ACCESS-CONTROL.md) &middot; [サードパーティ API](docs/THIRD-PARTY-API.md) &middot; [プロジェクト管理](docs/PROJECT-MANAGEMENT.md)
- [制作アシスタント＆CLI](docs/STUDIO-AGENT.md) &middot; [開発規約 AGENTS.md](AGENTS.md) &middot; [Cloud Run 運用](cloud/gcp/README.md)

---

## &#9878;&#65039; ライセンスと権利表記

オリジナルの C 端アプリコード、リリース／練習スクリプト、および『霧頻来信（Fog Radio）』教材は **[Apache License 2.0](LICENSE)** の下で公開されています。対象範囲・モデル重み・サードパーティ例外の詳細は **[NOTICE](NOTICE)** をご確認ください。

本プロジェクトは独立したオリジナル実装であり、UI 操作の参考とした既存商用ソフトウェアとは一切関係ありません。ユーザーが制作した作品の権利・ライセンスは各作者に帰属します。

---

<p align="center">
  <strong>あなたの「ときめき」を、ローカルで、オープンに、そのまま作品へ。</strong><br />
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community">オンライン広場へ</a> &nbsp;&middot;&nbsp;
  <a href="README.md">English</a> &nbsp;&middot;&nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>
