// DB の読み書き、行の追加だけで分類が増えること、間違いを止めることを、リポジトリの写しで確かめる。
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { openLinks, saveLinks } from "../links-db.mjs";

const root = resolve(import.meta.dirname, "../..");

function copy(t) {
  const dir = mkdtempSync(join(tmpdir(), "links-db-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of ["data", "scripts", "index.html"]) cpSync(join(root, name), join(dir, name), { recursive: true });
  const read = (name) => readFileSync(join(dir, name), "utf8");
  return {
    dir, read,
    sql: (text) => spawnSync(process.execPath, ["--no-warnings", join(dir, "scripts/edit-links.mjs"), text], { encoding: "utf8" }),
    data: () => new Function(`${read("index.html").split("/*CATALOG-DATA-START*/")[1].split("/*CATALOG-DATA-END*/")[0]}; return { AXES, RESOURCES };`)(),
  };
}

test("読んで保存し直しても、ファイルの中身が変わらない", (t) => {
  const r = copy(t);
  const before = r.read("data/links.sql");
  saveLinks(r.dir, openLinks(r.dir));
  assert.equal(r.read("data/links.sql"), before);
});

test("index.html は、元データから作ったものと同じ", (t) => {
  const r = copy(t);
  const before = r.read("index.html");
  assert.equal(spawnSync(process.execPath, ["--no-warnings", join(r.dir, "scripts/build-catalog.mjs")]).status, 0);
  assert.equal(r.read("index.html"), before, "npm run build を実行してからコミットする");
});

test("軸、親子の値、別名、名前の変更を、行だけで行える", (t) => {
  const r = copy(t);
  const ok = r.sql(`
    INSERT INTO axis VALUES ('scene', '使う場面', 99, 1, 0, 1, 'tag', NULL, NULL);
    INSERT INTO term VALUES (9002, 'scene', NULL, 'search', '調べる', NULL, NULL, 2, 0);
    INSERT INTO term VALUES (9001, 'scene', 9002, 'article', '記事を探す', NULL, NULL, 1, 0);
    INSERT INTO term_alias VALUES (9002, '調査');
    INSERT INTO item_term VALUES (1, 'scene', 1, 9001, 99);
    UPDATE term SET name = '調べもの' WHERE id = 9002;
    UPDATE term SET retired = 1 WHERE id = 9001;`);
  assert.equal(ok.status, 0, ok.stderr);
  const { AXES, RESOURCES } = r.data();
  assert.deepEqual(AXES.at(-1), { id: "scene", name: "使う場面", filter: "tag", cardSeq: null, values: [
    { slug: "search", name: "調べもの", heading: null, parent: null, aliases: ["調査"] }, { slug: "article", name: "記事を探す", heading: null, parent: "調べもの", aliases: [] }] });
  assert.deepEqual(RESOURCES[0].terms.scene, ["記事を探す"], "使うのをやめた値も、付けてある資料には残る");
  assert.equal(r.sql("UPDATE item SET memo = memo").status, 0, "使うのをやめた値があっても読み直せる");
});

test("公開しない軸は、画面のデータに出ない", (t) => {
  const { AXES, RESOURCES } = copy(t).data();
  assert.ok(!AXES.some((a) => a.id === "status"));
  assert.ok(!RESOURCES.some((r) => "status" in r.terms));
});

test("間違った変更は止まり、ファイルは変わらない", (t) => {
  const r = copy(t);
  const before = [r.read("data/links.sql"), r.read("index.html")];
  const used = "(SELECT term FROM item_term WHERE item = 1 AND axis = 'type')";
  for (const [label, sql] of Object.entries({
    "1 つだけの軸に 2 つ目": `INSERT INTO item_term SELECT 1, 'type', 0, id, 99 FROM term WHERE axis = 'type' AND id <> ${used}`,
    "同じ名前の値": "INSERT INTO term (axis, slug, name, seq) SELECT axis, 'other', name, 99 FROM term WHERE id = 1",
    "違う軸の親": "UPDATE term SET parent = (SELECT id FROM term WHERE axis = 'topic') WHERE axis = 'type'",
    "自分が親": "UPDATE term SET parent = id WHERE id = 1",
    "付けてある値の削除": `DELETE FROM term WHERE id = ${used}`,
    "同じ URL": "INSERT INTO item (title, url, description, memo, registered_on) SELECT title, url, '', '', registered_on FROM item WHERE id = 1",
    "必須の値がない": "DELETE FROM item_term WHERE item = 1 AND axis = 'type'",
    "3 つ目のカテゴリー": "DELETE FROM item_term WHERE item = 1 AND axis = 'cat'; INSERT INTO item_term SELECT 1, 'cat', 1, id, 90 + id FROM term WHERE axis = 'cat' LIMIT 3",
    "同じ URL の名前の値": "INSERT INTO term (axis, slug, name, seq) SELECT axis, slug, '別の名前', 99 FROM term WHERE id = 1",
    "日付の形": "UPDATE item SET registered_on = '2027/01/01' WHERE id = 1",
    "表の形の変更": "ALTER TABLE item ADD COLUMN extra TEXT",
  })) {
    assert.equal(r.sql(sql).status, 1, label);
    assert.deepEqual([r.read("data/links.sql"), r.read("index.html")], before, label);
  }
});
