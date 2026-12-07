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
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>&#127760; オンライン広場＆プラグイン市場</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>&#127916; 紹介・実録動画</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#plugins"><strong>&#129513; プラグイン＆開発仕様</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>&#128640; クイックスタート</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="docs/COMMUNITY-PREVIEW.md"><strong>&#128214; ガイド（ZH）</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="LICENSE"><strong>&#9878;&#65039; Apache-2.0</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>578 / 578 テスト合格</code> &nbsp;
  <code>RTX 4070 Ti 12 GB 実測</code> &nbsp;
  <code>日中英 3 言語 UI・音声</code> &nbsp;
  <code>13 種の内蔵 UI プリセット</code> &nbsp;
  <code>22 種の公式プラグイン</code> &nbsp;
  <code>単一 HTML オフライン出力</code>
</p>

**[Windows x64 正式版 v0.2.0 をダウンロード](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)** · QQ グループ **1134051085** · [Discord に参加](https://discord.gg/69X9ZbBt)

素材を編集して保存すると履歴に新しい状態が加わります。過去の状態から分岐でき、完成した素材にはワークフロー JSON を添えて書き出せます。[プロジェクト MCP 接続](docs/PROJECT-MCP.md)では、外部 CLI エージェントにプロジェクト単位で取り消し可能なアクセス権を付与できます。

---

> **インストール不要・GPU 不要で今すぐ体験：** 統合された **[オンライン作品広場＆プラグイン市場](https://galhub-catalog-601687902275.us-central1.run.app/community)**（[プラグイン市場へ &nearr;](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)）で作品のブラウザ試遊や拡張パッケージの入手が可能。リポジトリ内 [`examples/acg-showcase/`](examples/acg-showcase/) の `.html` を開けば完全オフラインでも試遊できます（基本教材: [`examples/fog-radio/`](examples/fog-radio/)）。

---

<a id="videos"></a>

## &#127916; デモ動画・メイキング実録

全 3 本のマスター動画は **PyTorch CUDA `float32` サブピクセル・バイキュービック補間**（`zoompan` 特有の微ブレを解消、`30 fps` `H.264 High` / `BT.709` / `-14 LUFS`）で出力。実際のスタジオ操作画面に加え、**中国語／英語／日本語の実機ボイス比較**、3 言語 UI 連動切替、**統合プラグイン市場（21 種）**を収録しています。サムネイルをクリックして視聴・ダウンロードできます：

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="フル機能紹介デモ（1080p、04:08）" width="100%" />
      </a>
      <br />
      <strong>フル機能ショーケース（16:9）</strong><br />
      <sub><code>04:08</code> &middot; <code>1920&times;1080</code> &middot; <code>40.3 MB</code> &middot; <code>-14.1 LUFS</code></sub><br />
      <sub>没入 RP &amp; <code>/meta</code>、日中英 3 言語 UI＆音声実機比較、世界線ノード図、12 GB VRAM＋API、4 プラグイン＆8 スキン、長編事例、3 言語広場＆21 種プラグイン市場。</sub><br />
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
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="縦型ショート紹介動画（9:16、02:14）" width="100%" />
      </a>
      <br />
      <strong>縦型ショート PV（9:16）</strong><br />
      <sub><code>02:14</code> &middot; <code>1080&times;1920</code> &middot; <code>26.7 MB</code> &middot; <code>-14.3 LUFS</code></sub><br />
      <sub>YouTube Shorts / TikTok / Reels / X / Bilibili 向け。シラ＆ルシアンの導入、3 言語 UI＋日英実機ボイス、着せ替えプラグイン、スマホ版広場＆プラグイン市場。</sub><br />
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

### 2. &#128483;&#65039; 日・中・英 3 言語フル UI ＆ボイス即時切替
スタジオ、コミュニティ広場＆プラグイン市場（`ZH / EN / JA`＋追加言語パック）、そして**主要 5 ショーケース作品**のオフライン HTML は、**UI・ボタン・字幕・音声トラックのフル 3 言語切替＆自由な組み合わせ**（6 プリセット：**`中字中配` / `中字日配` / `中字英配` / `日字日配` / `EN / EN` / `EN / JP`**）に完全オフラインで対応します。

- **タイトル画面右上**または**メッセージ枠右上**のフローティング **`#lang-toggle`**（あるいは `設定 &rarr; テキスト／サウンド`）から、タイトル・サブタイトル（`titleVariants` / `subtitleVariants`）、6 つのタイトルボタン、セリフ、話者名、場所、エンディング、選択肢、11 個の HUD ボタン、`✦ スタイル` 着せ替え枠、セーブ／ロード、履歴、ギャラリー、クレジット（`creditsVariants`）、設定画面（即時再描画）を一括ローカライズし、対応音声（`BreezeTTS2` 中／英＋`Irodori-TTS-v4.1-Anime` 日、英語翻訳 `pi / openai/gpt-6.2-sol`）を再生します。
- 単一言語の作品では言語切替ボタンを自動で非表示にし、画面をすっきり保ちます。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="日本語テキスト・日本語ボイス・日本語 HUD に即時切替した画面" width="100%" />
      <sub><strong><code>velvet-gilt</code>＋「日 / 日配」実機切替</strong> &mdash; 言語ポップオーバー展開中。下部 11 個の HUD ボタンも日本語へ連動。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-en.jpg" alt="英語 UI・11 ボタン HUD・6 種プリセット・英語ボイスへ即時切替した画面" width="100%" />
      <sub><strong><code>velvet-gilt</code>＋「EN / EN」実機切替</strong> &mdash; 同一オフライン HTML で 6 種プリセット・英語 11 ボタン HUD（<code>Q.Save</code> &hellip; <code>Config</code>）・英語ボイスへ切替。</sub>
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
      <sub><strong>長編制作の実例</strong> &mdash; 『回车之前的心跳草稿』（非公式・非商用ファン作品／3 ルート・28 枠・日本語 96 ボイス。タイトル画面に ZipZipPipe、上善无形、立ち絵調整および元ライセンス表記を保持）。</sub>
    </td>
  </tr>
</table>

---

### 6. &#127760; 統合コミュニティ広場・プラグイン市場＆単一 HTML 配布
完成作は **1 ファイルの自己完結 `.html`**（3 言語ボイス短編で `2.58&ndash;11.7 MB`、再生時 API 呼び出しゼロ）として書き出し可能。デュアルテーマのコミュニティページ（**Midnight Anime Theater**／**Pearl Artbook**）で **作品広場** と **プラグイン市場**（`?tab=plugins`）を 1 ページに統合し、サムネイルドック、カテゴリ絞り込み、アカウント・いいね・お気に入り、**共有 URL を維持した新版更新**、作品／プラグイン一括投稿管理、取り下げに対応しています。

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

<a id="plugins"></a>

## &#129513; 内蔵・公式プラグイン＆カスタムプラグイン開発仕様

> 公開中の全ショーケース作品は **[オンライン作品広場](https://galhub-catalog-601687902275.us-central1.run.app/community)** からそのまま試遊できます（オフライン `.html` と再編集用 `.galgame` は [`examples/acg-showcase/`](examples/acg-showcase/) および [`examples/fog-radio/`](examples/fog-radio/) に収録）。同じページ上部の **[プラグイン市場](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)** タブへ切り替えると、公式 `.galhub-plugin` の入手、カスタムプラグインのアップロード、GitHub リポジトリの投稿が行えます。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-market.jpg" alt="統合コミュニティ・プラグイン市場（公式パッケージ・内蔵モジュール・コミュニティ投稿・GitHub リンク対応）" width="100%" />
      <sub><strong>統合プラグイン市場</strong> &mdash; 公式 SHA-256 パッケージ、内蔵バッジ、コミュニティ投稿 <code>.galhub-plugin</code>、GitHub 公開リポジトリを一覧表示。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-studio-plugins.jpg" alt="刷新されたスタジオのプラグイン管理画面（2 カラム表示・カテゴリ絞り込み・市場連携）" width="100%" />
      <sub><strong>スタジオ・プラグイン管理</strong> &mdash; スキン連動の 2 カラム表示、カテゴリ／導入状態フィルタ、<code>/studio?tab=plugins</code> 連携、管理者による明示的な確認インポート。</sub>
    </td>
  </tr>
</table>

### 公式プラグイン一覧（全 `22` 種 &middot; `Engine API v1`）

#### 同梱オプションプラグイン（`resources/plugins/`、`7` 種 &mdash; デスクトップ版内蔵・ワンクリック有効化）

| プラグイン ID | 版 | カテゴリ | Capability | 概要 |
| --- | :-: | --- | --- | --- |
| `signal-calibration` | `1.1.0` | ミニゲーム | `gameplay.calibration` | 進行・アクション調律（`gameplay/v1`＋8 スキン） |
| `investigation-puzzle` | `1.1.0` | ミニゲーム | `gameplay.investigation` | 見取り図ホットスポット調査＆証拠合成（`gameplay/v1`＋8 スキン） |
| `light-slg` | `1.1.0` | ミニゲーム | `gameplay.light-slg` | 複数ターンの資源／シフト経営（`gameplay/v1`＋8 スキン） |
| `turn-holdout` | `1.1.0` | ミニゲーム | `gameplay.holdout` | AP 配分のターン制防衛バトル（`gameplay/v1`＋8 スキン） |
| `image-refinery` | `1.0.1` | 素材処理 | `asset.image-edit` | 切り抜き／自動選択／投げ縄 PNG 補正（*公式ビルド限定*） |
| `media-trim` | `1.0.0` | 素材処理 | `asset.media-trim` | 音声・動画の試聴トリミング（WAV / MP4 出力、*公式ビルド限定*） |
| `native-portrait-crop` | `1.0.0` | 素材処理 | `portrait.crop` | キャラ制作画面での立ち絵・アイコン切り出し |

#### 同梱の拡張パッケージ (`extensions/`, 15)

| カテゴリ | プラグイン（`id@version` &rarr; 機能） |
| --- | --- |
| **制作支援（`4`）** | `studio-assistant@1.0.2`（`studio.assistant`）、`prompt-enhancer@1.0.0`（`prompt.enhance`）、`live2d-studio@1.0.1`（`live2d.author`、`face_mesh/` 同梱） · `project-mcp@1.1.0` (`project.mcp`) |
| **UI 言語パック（`3`）** | `locale-ja@1.0.2`（`studio.locale.ja` &middot; 日本語）、`locale-zh-tw@1.0.2`（`studio.locale.zh-tw` &middot; 繁體中文）、`locale-ko@1.0.2`（`studio.locale.ko` &middot; 한국어） |
| **外部メディア API（`8`）** | `openai-media@1.0.0`（画像／音声）、`gemini-media@1.0.0`（画像）、`novelai@1.0.0`（画像／残高）、`elevenlabs@1.0.0`（音声／SFX／BGM）、`fal@1.0.0`（キュー）、`replicate@1.0.0`（キュー）、`runway@1.0.0`（動画）、`custom-media@1.0.0`（カスタム HTTP） |

### カスタムプラグイン制作・公開仕様

詳細仕様は **[`docs/PLUGIN-AUTHORING.md`](docs/PLUGIN-AUTHORING.md)**（EN / ZH）を参照してください。`.galhub-plugin` は **UTF-8 JSON**（最大 `32 MiB`、ファイル名 `<id>-<version>.galhub-plugin`）です：

```json
{
  "manifest": {
    "id": "my-custom-plugin",
    "name": "My Custom Plugin",
    "version": "1.0.0",
    "engineApiVersion": 1,
    "description": "プラグインの機能概要。",
    "platforms": ["*"],
    "capabilities": [{ "id": "authoring.my-custom", "name": "カスタム機能" }]
  },
  "source": "export function activate(host) {\n  return {};\n}\n",
  "assets": {}
}
```

- **2 種類の形式**：標準 ES モジュール拡張（`export function activate(host)` をエクスポート、オフライン構文検証）**または**宣言型ミニゲーム（`format: "gameplay/v1"`、`<= 256 KiB`・`export default function <識別子>(` 開始・`</script` 禁止の `playerSource` / `assets["player.mjs"]`）。`node scripts/package-plugins.mjs ./dist/plugins` でローカル梱包可能。
- **2 通りの公開ルート**（`?tab=plugins` &rarr; **发布插件**）：① **`.galhub-plugin` の直接アップロード**（マニフェスト自動解析、サーバー側で SHA-256 と構文を再検証し `registry/plugins.json` へ独立保存）、② 公開 **`https://github.com/<owner>/<repo>`** リンクの登録（任意のリリースタグ／ライセンス、サーバー側 SSRF 取得なし）。同一 ID での新版更新・取り下げに対応。
- **セキュリティ境界**：サードパーティ製プラグインは公式 22 ID、`asset-processor/v1`、予約 Capability（`studio.assistant` / `prompt.enhance` / `live2d.author` / `project.mcp` / `portrait.crop` / `asset.*`）を使用できません。スタジオへの導入（`POST /api/plugins/import`）は**管理者専用**かつ明示的な信頼チェックが必須で、`/studio?tab=plugins` からの送信時に**自動実行されることはありません**。公式パッケージは SHA-256 検証付きの `PUT /api/plugins/:id` を経由します。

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

**隔離されたローカル投稿練習広場＆プラグイン市場**を起動（ショーケース作品と全 22 種の公式プラグインを事前登録、終了時に一時データを自動消去）：

```bash
node scripts/community-practice.mjs
```

静的契約チェック＆全自動テスト実行（メディア系テストには `PATH` 上の Python 3 と FFmpeg が必要）：

```bash
npm run check      # オフライン契約・プロンプト検証
npm test           # Node 標準テストランナー（578 件）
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

> GalHub Community v0.2.0 は Windows 向けの正式版です。 [GitHub Release](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)

- **自動テスト**：`npm run check` 合格、`npm test` **578 / 578 合格**（失敗 `0`・スキップ `0`）。
- **UI／アクセシビリティ**：`auditGalgameUIDesign` **5 / 5（問題 0 件）**、軽ゲームプラグイン `v1.1.0` コントラスト監査 **70 / 70 WCAG AA 合格**（`5.42:1`&ndash;`17.4:1`）。
- **12 GB VRAM 実録ログ**（『ポーション店閉店後』、`RTX 4070 Ti 12 GB` / `ComfyUI 0.47.0` / `pi / gemini-3.8-flash`）：画像・音声・効果音 **23 / 23 ジョブ成功**。ローカル未導入の `builtin-minimax-music3` 重みに伴う既定 BGM 4 件は `HTTP 400` として正直に記録（黙殺・代替せず、最終パッケージ化時にオリジナル `YuE2` インスト BGM を明示適用）。
- **実録中に修正した実バグ**：言語／スタイルポップオーバー再描画時のクリックバブリング誤進行（`web/published-game.mjs`）、没入モード選択肢の顔被り（`web/immersive.css`）、プリセット 11 ボタン HUD 使用時のフローティング `#lang-toggle` 連動。
- フレームのないプロジェクトに切り替えると、読み込み中に直前の背景が一瞬表示される場合があります。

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
