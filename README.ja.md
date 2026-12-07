<p align="center">
  <img src="docs/social/media/hero-banner.jpg" alt="Agentic-Galhub" width="100%" />
</p>

<h1 align="center">Agentic-Galhub</h1>

<p align="center">
  <strong>ロールプレイするだけで、ボイス付き・マルチエンディングのビジュアルノベルが完成。</strong><br />
  オープンソース・ローカル優先の AI ギャルゲー制作スタジオ＆コミュニティ広場・プラグイン市場。
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp;&middot;&nbsp;
  <a href="README.zh-CN.md">简体中文</a> &nbsp;&middot;&nbsp;
  <strong>日本語</strong>
</p>

<p align="center">
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community"><strong>作品広場</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins"><strong>プラグイン市場</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#videos"><strong>デモ動画</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#features"><strong>主な機能</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#plugins"><strong>プラグイン</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start"><strong>クイックスタート</strong></a>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &nbsp;
  <code>12 GB VRAM ローカル対応</code> &nbsp;
  <code>外部 API 連携</code> &nbsp;
  <code>日 / 中 / 英 3 言語</code> &nbsp;
  <code>単一 HTML 出力</code> &nbsp;
  <code>Apache-2.0</code>
</p>

<p align="center">
  <a href="https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0"><strong>Windows x64 正式版 v0.2.0 をダウンロード</strong></a>
  &nbsp;&middot;&nbsp;
  QQ グループ：<strong>1134051085</strong>
  &nbsp;&middot;&nbsp;
  <a href="https://discord.gg/69X9ZbBt"><strong>Discord に参加</strong></a>
</p>

> **インストール不要で体験：** **[オンライン作品広場＆プラグイン市場](https://galhub-catalog-601687902275.us-central1.run.app/community)** でそのまま試遊・拡張入手が可能。[`examples/acg-showcase/`](examples/acg-showcase/) 内の `.html` を開けばオフラインでも遊べます（入門教材：[`examples/fog-radio/`](examples/fog-radio/)）。

---

<a id="videos"></a>

## 🎬 デモ動画

<table>
  <tr>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">
        <img src="docs/social/media/video-thumb-landscape.jpg" alt="フル機能紹介" width="100%" />
      </a><br />
      <strong>機能ショーケース（16:9 · 04:08）</strong><br />
      <sub>没入モード、<code>/meta</code> 演出、3 言語 UI＆音声切替、ノード図、ミニゲーム＆市場を紹介。</sub><br />
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4">視聴</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.mp4?raw=true">保存</a> &middot;
      <a href="docs/social/GalHub-ACG-Showcase-Landscape.zh-CN.srt">字幕</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">
        <img src="docs/social/media/video-thumb-makingof.jpg" alt="ゼロからのメイキング" width="100%" />
      </a><br />
      <strong>メイキング実録（16:9 · 02:11）</strong><br />
      <sub>事前キャラ設定ゼロから 12 GB GPU でボイス付き 2 エンド作品を仕上げる全工程。</sub><br />
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4">視聴</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.mp4?raw=true">保存</a> &middot;
      <a href="docs/social/GalHub-Potion-Immersive-MakingOf.zh-CN.srt">字幕</a>
    </td>
    <td align="center" width="33.3%">
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">
        <img src="docs/social/media/video-thumb-vertical.jpg" alt="ショート PV" width="100%" />
      </a><br />
      <strong>ショート PV（9:16 · 02:14）</strong><br />
      <sub>日英ボイス比較、8 スキン着せ替え、スマホ版コミュニティをまとめた短尺版。</sub><br />
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4">視聴</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.mp4?raw=true">保存</a> &middot;
      <a href="docs/social/GalHub-ACG-Promo-Vertical.zh-CN.srt">字幕</a>
    </td>
  </tr>
</table>

---

<a id="features"></a>

## ✨ 主な機能

### 1. 没入ロールプレイ＆ `/meta` 演出ディレクション
最初に台本や立ち絵を用意する必要はありません。チャット感覚で物語と分岐を進めつつ、`/meta` の一言で表情・衣装・空気感をその場で差し替えられます。キャラクターの顔立ちや服装の一貫性も保たれます。

<p align="center">
  <img src="docs/social/media/feat-potion-diff.jpg" alt="一貫性のある立ち絵・差分・エンディング CG" width="100%" />
</p>

### 2. フル 3 言語 UI ＆ボイス自由組み合わせ
スタジオ・コミュニティ・出力ゲームが **日本語 / 英語 / 中国語** に対応（スタジオには追加言語パックも導入可能）。タイトル画面やメッセージ枠右上のボタンから、UI・ボタン・設定・字幕と音声トラックをオフラインのまま自由に切り替えられます。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-ja.jpg" alt="日本語 UI・音声切替" width="100%" />
      <sub>日本語 UI・HUD ボタン・日本語ボイスへ即時切替</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-lang-potion-en.jpg" alt="英語 UI・音声切替" width="100%" />
      <sub>同じオフライン HTML で英語表示へ切替</sub>
    </td>
  </tr>
</table>

### 3. 13 種のギャルゲー UI プリセット（PC・スマホ対応）
ダーク／ライト両対応の 13 プリセットを内蔵。カバーイラストの顔を避けて配置でき、縦画面スマホでは自動でボトムドック表示になります。

<table>
  <tr>
    <td width="33.3%"><img src="docs/social/media/title-potion.jpg" alt="velvet-gilt" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-nine.jpg" alt="soft-romance" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-crimson.jpg" alt="ink-noir" width="100%" /></td>
  </tr>
  <tr>
    <td width="33.3%"><img src="docs/social/media/title-neon.jpg" alt="sugar-ribbon" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/title-starrail.jpg" alt="graphite-slate" width="100%" /></td>
    <td width="33.3%"><img src="docs/social/media/feat-immersive-live.jpg" alt="没入モード選択肢" width="100%" /></td>
  </tr>
</table>

### 4. ノーコード軽ゲームプラグイン＆ 8 スキン着せ替え
任意の分岐にミニゲームを差し込み可能。プレイ中でも右上の **✦ スタイル** から 8 種の明暗スキン、4 種の配置（立ち絵回避）、枠装飾、透明度を変更できます。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-puzzle.jpg" alt="捜査パズル" width="100%" />
      <sub>見取り図ホットスポット捜査＆証拠合成</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-skins.jpg" alt="8 スキン切替" width="100%" />
      <sub>プレイ中に切り替えられる 8 スキン</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-slg.jpg" alt="経営 SLG" width="100%" />
      <sub>シフト・資源管理の軽 SLG</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-holdout.jpg" alt="ターン制防衛" width="100%" />
      <sub>AP 配分のターン制防衛バトル</sub>
    </td>
  </tr>
</table>

### 5. 世界線ノード図・自由なモデル連携・単一ファイル出力
- **視覚的な分岐管理**：没入モードで任意のターンへ巻き戻して分岐できるほか、ノード図でドラッグ接続・グループ整理しながら短編から長編まで仕上げられます。
- **完全オフライン出力**：単一の `.html`（再生時 API 不要）または再編集用 `.galgame` として書き出し可能。
- **ローカル／クラウド両対応**：用途別に OpenAI 互換・Gemini などの外部 API を選べるほか、ローカル ComfyUI（12 GB GPU で動作確認済み）にも対応。API キーはローカルサーバー内のみに保持されます。
- **WebGAL・Live2D・素材履歴**：WebGAL スクリプトの入出力、Live2D 立ち絵、素材編集履歴の分岐・ロールバック（ワークフロー JSON 添付出力）、外部 CLI 向けの [プロジェクト MCP 接続](https://github.com/222222222l/GalHub-Community/blob/main/docs/PROJECT-MCP.md) に対応。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-node-graph.jpg" alt="世界線ノード図" width="100%" />
      <sub>ストーリー＆世界線ノード図</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-heart-draft.jpg" alt="長編マルチルート事例" width="100%" />
      <sub>長編マルチルート例（非公式ファン作品・クレジット：ZipZipPipe / 上善无形）</sub>
    </td>
  </tr>
</table>

---

<a id="plugins"></a>

## 🧩 コミュニティ広場＆プラグイン市場

作品広場（ダーク／ライト切替、いいね・お気に入り、URL 維持での版更新）と **プラグイン市場** を 1 ページに統合。公式 `.galhub-plugin` の入手、自作パッケージの投稿、GitHub リポジトリ共有が行えます。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-plugin-market.jpg" alt="統合プラグイン市場" width="100%" />
      <sub>作品広場＆プラグイン市場（3 言語対応）</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/social/media/feat-studio-plugins.jpg" alt="スタジオのプラグイン管理" width="100%" />
      <sub>スタジオ管理画面と明示的な導入確認</sub>
    </td>
  </tr>
</table>

### 公式プラグイン（全 22 種）

| カテゴリ | プラグイン |
| --- | --- |
| **ミニゲーム（4・同梱）** | `signal-calibration`（調律）、`investigation-puzzle`（捜査）、`light-slg`（経営）、`turn-holdout`（ターン制防衛） |
| **素材処理（3・同梱）** | `image-refinery`（PNG 補正）、`media-trim`（音声・動画トリミング）、`native-portrait-crop`（立ち絵切り出し） |
| **制作支援（4）** | `studio-assistant`、`prompt-enhancer`、`live2d-studio`、`project-mcp` |
| **UI 言語パック（3）** | `locale-ja`（日本語）、`locale-zh-tw`（繁體中文）、`locale-ko`（한국어） |
| **外部メディア API（8）** | `openai-media`、`gemini-media`、`novelai`、`elevenlabs`、`fal`、`replicate`、`runway`、`custom-media` |

### カスタムプラグインの作成・公開
- **形式**：単一の UTF-8 JSON（`.galhub-plugin`、標準 JS 拡張または `gameplay/v1` ミニゲーム）。ローカルフォルダは `node scripts/package-plugins.mjs ./dist/plugins` で梱包できます。
- **公開**：**[プラグイン市場 → プラグイン投稿](https://galhub-catalog-601687902275.us-central1.run.app/community?tab=plugins)** から `.galhub-plugin` のアップロード、または公開 GitHub リンクを登録。
- **安全性**：サードパーティ製プラグインのスタジオ導入は管理者限定・明示的な確認必須（自動インストールなし）。詳細は **[`docs/PLUGIN-AUTHORING.md`](docs/PLUGIN-AUTHORING.md)** を参照してください。

---

<a id="quick-start"></a>

## 🚀 クイックスタート

必要環境： **Node.js ≥ 22** （DB・フロントエンドビルド不要）：

```bash
git clone https://github.com/222222222l/GalHub-Community.git
cd GalHub-Community
npm install
npm start          # http://127.0.0.1:4310 で起動
```

- **Windows ポータブル版**：**[v0.2.0 正式版](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)** を展開し `Start.cmd` を実行（[手順](docs/INSTALL-WINDOWS.md)）。
- **ローカル練習広場**：`node scripts/community-practice.mjs`（終了時に一時データを自動削除）。
- **テスト実行**：`npm run check && npm test`（メディア系は `PATH` 上に Python 3 と FFmpeg が必要）。

---

## 📚 ドキュメント＆ライセンス

- [プラグイン開発仕様](docs/PLUGIN-AUTHORING.md) &middot; [コミュニティガイド (ZH)](docs/COMMUNITY-PREVIEW.md) &middot; [外部 API 設定](docs/THIRD-PARTY-API.md)
- [Windows 導入手順](docs/INSTALL-WINDOWS.md) &middot; [実装・検証ログ](docs/STATUS.md) &middot; [開発計画](docs/DEVELOPMENT-PLAN.md)

- **コミュニティ＆配布**：QQ グループ **1134051085** &middot; [Discord](https://discord.gg/69X9ZbBt) &middot; [Windows v0.2.0 リリース](https://github.com/222222222l/GalHub-Community/releases/tag/v0.2.0)

**[Apache-2.0](LICENSE)** で公開されています（例外は [NOTICE](NOTICE) 参照）。独立したオリジナル実装であり、ユーザー作品の権利は各作者に帰属します。
