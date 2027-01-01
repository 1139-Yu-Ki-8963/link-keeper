// 蓄積簿を index.html に埋め込むビルドのテスト。実行: node --test scripts/tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../build-catalog.mjs", import.meta.url));
const VOCAB = {
  note: "外に出さないメモ",
  categories: [{ name: "テスト", group: "開発" }, { name: "コード", group: "開発" }, { name: "文書", group: "開発の外" }],
  groups: [
    { key: "knowledge", param: "knowledge", name: "知識区分", terms: [{ id: "lasting", name: "知識" }] },
    { key: "resourceTypes", param: "type", name: "種類", terms: [{ id: "article", name: "記事" }] },
    { key: "topics", param: "topic", name: "話題", terms: [{ id: "ai-slop", name: "AI slop(AI臭さ)" }, { id: "old", name: "古い語", retired: true, movedTo: "ai-slop" }] },
  ],
};
const ROW = { タイトル: "見本", URL: "https://example.com/a", 説明: "説明", メモ: "", カテゴリー: "テスト, コード", 知識区分: "知識", 種類: "記事", 話題: "AI slop(AI臭さ)", 登録日: "2026-01-01", 取り込み状況: "未検証" };

function build(...rows) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "build-"));
  const head = Object.keys(rows[0]), line = (cells) => `| ${cells.join(" | ")} |`;
  fs.mkdirSync(path.join(root, "docs"));
  fs.writeFileSync(path.join(root, "docs/分類の語彙.json"), JSON.stringify(VOCAB));
  fs.writeFileSync(path.join(root, "docs/リソース蓄積簿.md"), ["### 取り込み状況", "", "| 名前 |", "|---|", "| 未検証 |", "", "## リソース一覧", "", line(head), line(head.map(() => "---")), ...rows.map((r) => line(Object.values(r))), ""].join("\n"));
  const page = path.join(root, "index.html"), before = "<script>/*CATALOG-DATA-START*//*CATALOG-DATA-END*/</script>";
  fs.writeFileSync(page, before);
  const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: "utf8" }), html = fs.readFileSync(page, "utf8");
  fs.rmSync(root, { recursive: true });
  return { ...run, html, unchanged: html === before };
}

test("カテゴリーとタグの id を埋め込み、取り込み状況とメモ書きは埋め込まない", () => {
  const r = build(ROW);
  assert.equal(r.status, 0, r.stderr);
  const [data] = JSON.parse(r.html.match(/const RESOURCES = (\[.*?\n\]);/s)[1]);
  assert.deepEqual(data.cats, ["テスト", "コード"]);
  assert.deepEqual(data.tags, { knowledge: ["lasting"], resourceTypes: ["article"], topics: ["ai-slop"] });
  assert.ok(!/未検証|外に出さない/.test(r.html));
});

test("カテゴリーは空でもよい", () => assert.equal(build({ ...ROW, カテゴリー: "" }).status, 0));

for (const [name, rows, message] of [
  ["語彙にないカテゴリー", [{ ...ROW, カテゴリー: "デザイン" }], /カテゴリー「デザイン」は、.*にありません/],
  ["3 つのカテゴリー", [{ ...ROW, カテゴリー: "テスト, コード, 文書" }], /2 つまで/],
  ["語彙にない話題", [{ ...ROW, 話題: "ない話題" }], /話題「ない話題」は、.*にありません/],
  ["使わなくなった語", [{ ...ROW, 話題: "古い語" }], /使わなくなった語です。「AI slop\(AI臭さ\)」にしてください/],
  ["グループにない列", [{ ...ROW, テーマ: "" }], /列「テーマ」/],
  ["同じ URL", [ROW, ROW], /重複/],
  ["空の種類", [{ ...ROW, 種類: "" }], /種類が空/],
]) {
  test(`${name}を止め、index.html を変えない`, () => {
    const r = build(...rows);
    assert.equal(r.status, 1);
    assert.match(r.stderr, message);
    assert.ok(r.unchanged);
  });
}
