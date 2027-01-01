# link-keeper

記事・スライド・リポジトリ・書籍・動画・ツール・テンプレートのリンクを集め、絞り込んで探せるようにする個人の資料カタログ。GitHub Pages の静的サイトとして公開している。

公開のページ: https://1139-yu-ki-8963.github.io/link-keeper/

## 仕組み

データの正本は、SQLite の DB の行を文字で書いた `data/links.sql` である。表の形は `data/schema.sql` にある。`npm run build` が、メモリの上に DB を作って検証し、公開する資料と分類を `index.html` に埋め込む。`main` の `index.html` が、そのまま公開される。

| 領域 | 採用 |
|---|---|
| 配信 | GitHub Pages(`main` のルート) |
| 画面 | HTML、CSS、JavaScript を持つ `index.html` 1 つ(フレームワークなし) |
| ビルド | `scripts/build-catalog.mjs`(Node.js 22.13 以上の標準機能だけで動き、`npm install` は要らない) |

## 資料の登録

Claude Code に、記事の URL を送る。手元の Mac でも、クラウドのセッションでも使える。手順は `.claude/skills/registering-link-keeper-articles/SKILL.md` にある。

2027-01-01 までの Markdown の蓄積簿は、`docs/archive/リソース蓄積簿.md` に残している。

## 分類の増やし方

分類の軸(種類、テーマなど)も、その値も、DB の行である。行を足すだけで、画面の絞り込み、検索、記事の登録に出る。表の形、画面、スクリプトは直さない。

| すること | 変える行 |
|---|---|
| タグかカテゴリーの値を増やす | `term` に 1 行 |
| 分類の軸を増やす | `axis` に 1 行 |
| 値の下に子の値を作る | 子の `term` の `parent` に親の `id`。親で絞ると、子の値を持つ資料も出る |
| 名前を変える | `term` の `name`。付けてある資料は、そのまま新しい名前になる |
| 別の言葉でも検索に当てる | `term_alias` に 1 行 |
| 使うのをやめる | `term` の `retired` を 1 にする。付けてある資料には残り、新しくは付けられない |

資料が 1 件も付いていない値は、絞り込みに出ない。

```sh
npm run sql -- "SELECT id, name FROM term WHERE axis = 'theme'"
npm run sql -- "INSERT INTO term (axis, name, seq) VALUES ('theme', 'セキュリティ', 16)"
npm run sql -- "INSERT INTO axis VALUES ('scene', '使う場面', 7, 1, 0, 1, 'select', NULL)"
```

`npm run sql` は、変えた行を検証し、`data/links.sql` と `index.html` を書き直す。誤りがあれば、何も書かない。

## コマンド

| 目的 | コマンド |
|---|---|
| 検証とビルド | `npm run build` |
| DB を読む、変える | `npm run sql -- "<SQL>"` |
| テスト | `npm test` |
| 手元での表示 | `python3 -m http.server 8100`(http://localhost:8100 を開く) |

ビルドは、必須の分類の空、DB にない値、同じ URL の重複、登録日の形式の誤りを見つけると失敗する。

## 画面

- 新しい順の一覧(30 件ずつ表示)
- キーワードの検索
- 種類、テーマ、仕組みでの絞り込み。出す軸は `axis` の `filter` で決まる(テーマの選択欄の先頭は「AIコンテキスト」)
- 条件を URL に残す
- 資料ごとの「コピー」(Markdown のリンクの形)
- ダーク/ライトの切り替え
