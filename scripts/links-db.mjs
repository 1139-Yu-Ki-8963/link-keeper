// 資料と分類の DB を読み書きする部品。元データは data/links.sql(行)と data/schema.sql(表の形)で、DB はメモリの上に作る。
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DATA = "data/links.sql";
const SCHEMA = "data/schema.sql";
const HEADER = "-- 資料と分類の元データ。変えるときは npm run sql を使う。1 行が 1 件なので、git の差分で読める。\n";

// 保存するファイルの行の順。毎回同じ順にして、変えた行だけを git の差分に出す
const TABLES = [
  ["axis", "SELECT * FROM axis ORDER BY seq"],
  ["term", "SELECT term.* FROM term JOIN axis ON axis.id = term.axis ORDER BY axis.seq, term.seq, term.id"],
  ["term_alias", "SELECT * FROM term_alias ORDER BY term, name"],
  ["item", "SELECT * FROM item ORDER BY id"],
  ["item_term", "SELECT item_term.* FROM item_term JOIN axis ON axis.id = item_term.axis ORDER BY item, axis.seq, item_term.seq"],
];

export function openLinks(repo) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(resolve(repo, SCHEMA), "utf8"));
  // 使うのをやめた値も、付けてある資料には残るので、保存した行を読む間だけ、新しく付けるのを止めるトリガーを外す
  const { sql } = db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'item_term_retired'").get();
  db.exec("DROP TRIGGER item_term_retired");
  // 子の値の行が親の値の行より先にあっても読めるように、外部キーは最後に確かめる
  db.exec(`BEGIN; PRAGMA defer_foreign_keys = ON;\n${readFileSync(resolve(repo, DATA), "utf8")}\nCOMMIT;`);
  db.exec(sql);
  return db;
}

/** DB の制約だけでは止められない誤りを集める。1 件でもあれば例外を投げる。 */
export function validate(db) {
  const errors = [
    ...db.prepare("SELECT i.title, a.name FROM missing_required m JOIN item i ON i.id = m.item JOIN axis a ON a.id = m.axis").all()
      .map((r) => `「${r.title}」: ${r.name}が空です`),
    ...db.prepare(`WITH RECURSIVE ok(id) AS (SELECT id FROM term WHERE parent IS NULL UNION SELECT t.id FROM ok JOIN term t ON t.parent = ok.id)
      SELECT name FROM term WHERE id NOT IN (SELECT id FROM ok)`).all().map((r) => `「${r.name}」: 親をたどると自分に戻ります`),
    ...db.prepare("SELECT title FROM item WHERE trim(url) = ''").all().map((r) => `「${r.title}」: URL が空です`),
    ...db.prepare("SELECT i.title, a.name, m.most FROM too_many m JOIN item i ON i.id = m.item JOIN axis a ON a.id = m.axis").all()
      .map((r) => `「${r.title}」: ${r.name}は ${r.most} つまでです`),
  ];
  if (errors.length) throw new Error(`データの検証に失敗しました:\n- ${errors.join("\n- ")}`);
}

const quote = (v) => (v === null ? "NULL" : typeof v === "string" ? `'${v.replaceAll("'", "''")}'` : String(v));

/** data/links.sql の中身の文字列。 */
export function dumpLinks(db) {
  const parts = TABLES.map(([table, sql]) => db.prepare(sql).all()
    .map((r) => `INSERT INTO ${table} VALUES (${Object.values(r).map(quote).join(", ")});\n`).join(""));
  return `${HEADER}\n${parts.filter(Boolean).join("\n")}`;
}

export function saveLinks(repo, db) {
  writeFileSync(resolve(repo, DATA), dumpLinks(db));
}

/** 軸と、その値。値は、親のすぐ下に子が来る順に並べる。 */
export function readAxes(db) {
  const aliases = Map.groupBy(db.prepare("SELECT * FROM term_alias ORDER BY name").all(), (r) => r.term);
  return db.prepare("SELECT * FROM axis ORDER BY seq").all().map((axis) => {
    const terms = db.prepare("SELECT * FROM term WHERE axis = ? ORDER BY seq, id").all(axis.id);
    const names = new Map(terms.map((t) => [t.id, t.name]));
    const under = (parent) => terms.filter((t) => t.parent === parent).flatMap((t) => [t, ...under(t.id)]);
    return {
      ...axis,
      terms: under(null).map((t) => ({
        slug: t.slug, name: t.name, heading: t.heading, parent: names.get(t.parent) ?? null, line: t.line, retired: t.retired === 1,
        aliases: (aliases.get(t.id) ?? []).map((a) => a.name),
      })),
    };
  });
}

/** 資料。terms は、軸の id ごとの値の名前の配列。 */
export function readItems(db) {
  const tags = Map.groupBy(db.prepare("SELECT x.item, x.axis, t.name FROM item_term x JOIN term t ON t.id = x.term ORDER BY x.item, x.seq").all(), (r) => r.item);
  return db.prepare("SELECT * FROM item ORDER BY id").all().map((item) => {
    const terms = {};
    for (const t of tags.get(item.id) ?? []) (terms[t.axis] ??= []).push(t.name);
    return { ...item, terms };
  });
}

/** 資料を 1 件追加する。terms は、軸の id ごとの値の名前の配列。 */
export function addItem(db, { title, url, description = "", memo = "", registered_on, terms = {} }) {
  const id = Number(db.prepare("INSERT INTO item (title, url, description, memo, registered_on) VALUES (?, ?, ?, ?, ?)")
    .run(title, url, description, memo, registered_on).lastInsertRowid);
  let seq = 0;
  for (const [axis, names] of Object.entries(terms)) for (const name of names) {
    const { changes } = db.prepare(`INSERT INTO item_term (item, axis, multiple, term, seq)
      SELECT ?, a.id, a.multiple, t.id, ? FROM axis a JOIN term t ON t.axis = a.id WHERE a.id = ? AND t.name = ?`).run(id, ++seq, axis, name);
    if (changes !== 1) throw new Error(`「${title}」: 「${name}」は ${axis} の値にありません`);
  }
}
