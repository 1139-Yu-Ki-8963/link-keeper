-- カテゴリーとタグを、行の追加だけで増やせる形。表と列は、タグのグループや値を増やしても変わらない。
PRAGMA foreign_keys = ON;

CREATE TABLE axis (             -- 分類の軸。カテゴリーと、タグのグループ(話題、種類など)。1 行が 1 つの軸
  id TEXT PRIMARY KEY CHECK (id <> 'q' AND id GLOB '[a-z]*' AND id NOT GLOB '*[^a-z0-9_]*'), -- 変えない英語の名前。画面の URL の絞り込みの名前にも使う(q は検索の言葉が使う)
  name TEXT NOT NULL UNIQUE,    -- 画面に出す名前
  seq INTEGER NOT NULL UNIQUE,  -- 画面の並びの順
  multiple INTEGER NOT NULL CHECK (multiple IN (0, 1)), -- 1 つの物に値を 2 つ以上付けられるか
  required INTEGER NOT NULL CHECK (required IN (0, 1)), -- すべての物が値を持つか
  public INTEGER NOT NULL CHECK (public IN (0, 1)),     -- 公開の画面のデータに入れるか
  filter TEXT CHECK (filter IN ('list', 'tag')),        -- 絞り込みの形。list は左の列(カテゴリー)、tag は「タグ」の欄のグループ。NULL は絞り込みに出さない
  card_seq INTEGER UNIQUE,      -- カードに並べる言葉の順。NULL は並べない
  most INTEGER CHECK (most > 1),                        -- 1 つの物に付けられる値の数の上限。NULL は上限なし
  CHECK (most IS NULL OR multiple = 1),
  CHECK (public = 1 OR (filter IS NULL AND card_seq IS NULL)),
  UNIQUE (id, multiple)
) STRICT;

CREATE TABLE term (             -- 軸の値。1 行が 1 つのタグかカテゴリー
  id INTEGER PRIMARY KEY,
  axis TEXT NOT NULL REFERENCES axis(id),
  parent INTEGER,               -- 親の値。最上位の値は NULL。段の数に上限はない
  slug TEXT NOT NULL CHECK (length(trim(slug)) > 0), -- 画面の URL に使う、変えない名前
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  heading TEXT,                 -- 左の列で、値をまとめる見出し
  line TEXT,                    -- 値の意味の 1 文
  seq INTEGER NOT NULL,
  retired INTEGER NOT NULL DEFAULT 0 CHECK (retired IN (0, 1)), -- 1 の値は、新しく付けられない
  UNIQUE (axis, name),
  UNIQUE (axis, slug),
  UNIQUE (axis, id),
  FOREIGN KEY (axis, parent) REFERENCES term(axis, id) -- 親は、同じ軸の値だけ
) STRICT;
CREATE INDEX term_parent ON term(axis, parent);

CREATE TABLE term_alias (       -- 検索で同じ値に当てる別名と、変える前の名前
  term INTEGER NOT NULL REFERENCES term(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  PRIMARY KEY (term, name)
) STRICT;

CREATE TABLE item (             -- 分類を付ける資料。1 行が 1 件のリンク
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  url TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  memo TEXT NOT NULL,
  registered_on TEXT NOT NULL CHECK (registered_on IS date(registered_on))
) STRICT;

CREATE TABLE item_term (        -- どの物に、どの値を付けたか
  item INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
  axis TEXT NOT NULL,
  multiple INTEGER NOT NULL,
  term INTEGER NOT NULL,
  seq INTEGER NOT NULL,         -- 物の中の並びの順
  PRIMARY KEY (item, term),
  FOREIGN KEY (axis, multiple) REFERENCES axis(id, multiple) ON UPDATE CASCADE,
  FOREIGN KEY (axis, term) REFERENCES term(axis, id)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_term_term ON item_term(term, item);
CREATE UNIQUE INDEX item_term_single ON item_term(item, axis) WHERE multiple = 0;

CREATE TRIGGER item_term_retired BEFORE INSERT ON item_term
WHEN (SELECT retired FROM term WHERE id = NEW.term) = 1
BEGIN SELECT RAISE(ABORT, '使うのをやめた値は、新しく付けられません'); END;

CREATE TRIGGER term_cycle BEFORE UPDATE OF parent ON term
WHEN NEW.parent IS NOT NULL AND EXISTS (
  WITH RECURSIVE up(id) AS (
    SELECT NEW.parent UNION SELECT t.parent FROM term t JOIN up ON t.id = up.id WHERE t.parent IS NOT NULL)
  SELECT 1 FROM up WHERE id = NEW.id)
BEGIN SELECT RAISE(ABORT, '親をたどると自分に戻ります'); END;

CREATE VIEW term_under AS       -- 値と、その下のすべての値(自分を含む)。親で絞ると、子の値を持つ物も出せる
WITH RECURSIVE down(top, id) AS (
  SELECT id, id FROM term UNION SELECT down.top, t.id FROM down JOIN term t ON t.parent = down.id)
SELECT top, id FROM down;

CREATE VIEW missing_required AS -- 必須の軸の値を持たない物。0 行のときだけ公開する
SELECT i.id AS item, a.id AS axis FROM item i CROSS JOIN axis a
WHERE a.required = 1 AND NOT EXISTS (SELECT 1 FROM item_term x WHERE x.item = i.id AND x.axis = a.id);

CREATE VIEW too_many AS         -- 上限より多く値を付けた物。0 行のときだけ公開する
SELECT x.item, x.axis, a.most FROM item_term x JOIN axis a ON a.id = x.axis
WHERE a.most IS NOT NULL GROUP BY x.item, x.axis HAVING count(*) > a.most;
