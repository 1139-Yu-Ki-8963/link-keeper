# link-keeper プロジェクトコンテキスト（PROJECT-CONTEXT）

## 概要

残しておきたい記事・書籍・動画・ツールなどのリンクを集約し、種類・タグ・シーンで絞り込んで管理する個人ナレッジ管理サイト。GitHub Pages で公開する静的 HTML 構成。

## 技術スタック

- 配信: GitHub Pages（静的 HTML）
- データ源: SQLite の行（data/links.sql。表の形は data/schema.sql）
- ビルド: Node.js スクリプト（scripts/build-catalog.mjs）
- フロントエンド: 素の HTML + CSS + JavaScript（フレームワークなし）
- テーマ: ダーク/ライト両対応（CSS カスタムプロパティ）

外部サービス・認証・DB サーバーなし。ローカルの `npm run build` でdata/links.sql のデータを index.html に埋め込み、push で GitHub Pages に反映。

## 設定索引

- ルート直下許可リスト: 本ファイル末尾「## ルート直下許可ディレクトリ」節

## ルート直下許可ディレクトリ

| ディレクトリ名 | 用途 |
|---|---|
| data | 資料と分類の DB（データの正本） |
| docs | 移行前の記録（archive/） |
| scripts | ビルドスクリプト |

## サブディレクトリ許可リスト

### .claude

| ディレクトリ名 | 用途 |
|---|---|
| rules | ルール定義（always/ scoped/ の標準体系） |
