# link-keeper

記事・書籍・動画・ツールのリンクを種類・タグ・シーンで絞り込んで管理する個人ナレッジ管理サイト。詳細は README.md を参照。

## 技術スタック

| 領域 | 採用 |
|---|---|
| 配信 | GitHub Pages（静的 HTML） |
| データ源 | SQLite の行（data/links.sql。表の形は data/schema.sql） |
| ビルド | Node.js スクリプト（scripts/build-catalog.mjs） |
| フロントエンド | 素の HTML + CSS + JavaScript（フレームワークなし） |
| テーマ | ダーク/ライト両対応（CSS カスタムプロパティ） |

外部サービス・認証・DB なし。公開は、`main` への push で GitHub Pages に反映される。

## コマンド

| 目的 | コマンド |
|---|---|
| ビルド | `npm run build`（data/links.sql → index.html にデータ埋め込み） |
| ローカルプレビュー | `python3 -m http.server 8100` |

## ディレクトリ

- `data/` — 資料と分類の DB（データの正本）。分類の増やし方は README.md にある
- `docs/archive/` — 移行前のリソース蓄積簿（変えない）
- `scripts/` — ビルドスクリプト
- `index.html` — アプリ本体（単一ファイル）

## データ追加方法

ユーザーの発言が記事や資料の URL だけのときと、URL の登録を頼まれたときは、`Skill("registering-link-keeper-articles")` を呼ぶ。URL だけの発言は、登録の依頼として扱う。

スキルは、資料の DB に追記し、`npm run build` でデータを埋め込み、`main` への反映(GitHub Pages の公開)まで進める。記事を読めないときは、登録せずに、タイトルと要点をユーザーに聞く。手元の Mac でも、クラウドのセッションでも使える。
