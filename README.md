# link-keeper

記事・スライド・リポジトリ・書籍・動画・ツール・テンプレートのリンクを集め、絞り込んで探せるようにする個人の資料カタログ。GitHub Pages の静的サイトとして公開している。

公開のページ: https://1139-yu-ki-8963.github.io/link-keeper/

## 仕組み

元データは、SQLite の DB の行を文字で書いた `data/links.sql` である。表の形は `data/schema.sql` にある。`npm run build` が、メモリの上に DB を作って検証し、公開する資料と分類を `index.html` に埋め込む。`main` の `index.html` が、そのまま公開される。

| 領域 | 採用 |
|---|---|
| 配信 | GitHub Pages(`main` のルート) |
| 画面 | HTML、CSS、JavaScript を持つ `index.html` 1 つ(フレームワークなし) |
| ビルド | `scripts/build-catalog.mjs`(Node.js 22.13 以上の標準機能だけで動き、`npm install` は要らない) |

## 資料の登録

Claude Code に、記事の URL を送る。手元の Mac でも、クラウドのセッションでも使える。手順は `.claude/skills/registering-link-keeper-articles/SKILL.md` にある。

2027-01-01 までの Markdown の蓄積簿は、`docs/archive/リソース蓄積簿.md` に残している。

## 分類

分類は、カテゴリーとタグの 2 つである。タグは、必ずどれか 1 つのグループ(扱い、話題、ツール、種類、仕組み、知識区分)に置く。

- カテゴリーは、1 つの資料に 2 つまで付ける。合うものがないときは空にする。
- 話題は、その資料の主題だけを付ける。
- 扱いの「AIコンテキスト」は、持ち主の指示があるときだけ付ける。

カテゴリーとタグの語は、別の場所にある元データからコマンドで写す。語の追加、名前の変更、廃止は、元データで行ってから写す。ここで直すのは、次の行だけである。

| すること | 変える行 |
|---|---|
| 資料にカテゴリーかタグを付ける、外す | `item_term` |
| タグのグループを画面に出す | `axis` に 1 行を追加してから、語を写す。`filter` は `tag` にする |
| 前の名前でも開けて、検索に当たるようにする | `term_alias` に 1 行 |
| 取り込み状況の値を変える | `term` の、`axis` が `status` の行 |

付いている資料がないカテゴリーとタグは、画面に出ない。

```sh
npm run sql -- "SELECT slug, name FROM term WHERE axis = 'topic'"
npm run sql -- "INSERT INTO item_term SELECT 1, 'topic', 1, id, 9 FROM term WHERE axis = 'topic' AND slug = 'automation'"
```

`npm run sql` は、変えた行を検証し、`data/links.sql` と `index.html` を書き直す。誤りがあれば、何も書かない。

## コマンド

| 目的 | コマンド |
|---|---|
| 検証とビルド | `npm run build` |
| DB を読む、変える | `npm run sql -- "<SQL>"` |
| テスト | `npm test` |
| 手元での表示 | `python3 -m http.server 8100`(http://localhost:8100 を開く) |

ビルドは、必須の分類の空、3 つ以上のカテゴリー、DB にない値、同じ URL の重複、登録日の形式の誤りを見つけると失敗する。

## 画面

- 新しい順の一覧(30 件ずつ表示)
- キーワードの検索
- カテゴリーとタグでの絞り込み。同じグループの中はどれかに当たる資料、グループの間はすべてに当たる資料を出す
- 条件を URL に残す(例: `?cat=テスト&topic=ai-slop`)。前の形の `type`、`theme`、`use` の URL も開ける
- 資料ごとの「コピー」(Markdown のリンクの形)
- ダーク/ライトの切り替え
