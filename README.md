# link-keeper

記事・スライド・リポジトリ・書籍・動画・ツール・テンプレートのリンクを集め、絞り込んで探せるようにする個人の資料カタログ。GitHub Pages の静的サイトとして公開している。

公開のページ: https://1139-yu-ki-8963.github.io/link-keeper/

## 仕組み

データの正本は、`docs/リソース蓄積簿.md` の表と、同じファイルの語彙定義である。`npm run build` が、表を検証して `index.html` に埋め込む。`main` の `index.html` が、そのまま公開される。

| 領域 | 採用 |
|---|---|
| 配信 | GitHub Pages(`main` のルート) |
| 画面 | HTML、CSS、JavaScript を持つ `index.html` 1 つ(フレームワークなし) |
| ビルド | `scripts/build-catalog.mjs`(Node.js の標準機能だけで動き、`npm install` は要らない) |

## 資料の登録

Claude Code に、記事の URL を送る。手元の Mac でも、クラウドのセッションでも使える。手順は `.claude/skills/registering-link-keeper-articles/SKILL.md` にある。

手で追加するときは、`docs/リソース蓄積簿.md` の「リソース一覧」の表の末尾に 1 行を追加して、ビルドする。分類の値は、語彙定義にある値だけを使う。

## コマンド

| 目的 | コマンド |
|---|---|
| 検証とビルド | `npm run build` |
| 手元での表示 | `python3 -m http.server 8100`(http://localhost:8100 を開く) |

ビルドは、必須の欄の空、語彙定義にない値、同じ URL の重複、登録日の形式の誤りを見つけると失敗する。

## 画面

- 新しい順の一覧(30 件ずつ表示)
- キーワードの検索
- 種類、テーマ、仕組みでの絞り込み(テーマの選択欄の先頭は「AIコンテキスト」)
- 条件を URL に残す
- 資料ごとの「コピー」(Markdown のリンクの形)
- ダーク/ライトの切り替え
