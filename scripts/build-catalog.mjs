// 目的: リソース蓄積簿の資料と、分類の語彙を、index.html に埋め込む。語彙にない値などの誤りがあれば、何も書かずに止まる。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// テストでは、別のフォルダを引数で渡す
const rootDir = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = "docs/リソース蓄積簿.md";
const VOCAB = "docs/分類の語彙.json";

const START_MARKER = "/*CATALOG-DATA-START*/";
const END_MARKER = "/*CATALOG-DATA-END*/";

// 登録日の欄を作った日。この日付の資料は、実際の登録日が分からないので、古さを判定しない。
const MIGRATION_DATE = "2026-07-17";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const REQUIRED = ["タイトル", "URL", "知識区分", "種類", "登録日"];
const FIXED = ["タイトル", "URL", "説明", "メモ", "カテゴリー", "登録日", "取り込み状況"];
const MAX_CATEGORIES = 2;

const cellsOf = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const listOf = (cell) => (cell ?? "").split(",").map((s) => s.trim()).filter(Boolean);

// 見出し heading の下の、最初の表を、見出しの行と中身の行に分けて返す
function tableUnder(lines, heading) {
  const at = lines.findIndex((l) => l.trim() === heading);
  const body = at < 0 ? [] : lines.slice(at + 1);
  const start = body.findIndex((l) => l.startsWith("|") || l.startsWith("#"));
  if (start < 0 || !body[start].startsWith("|")) throw new Error(`蓄積簿の「${heading}」の下に表がありません`);
  const rest = body.slice(start);
  const end = rest.findIndex((l) => !l.startsWith("|"));
  const rows = (end < 0 ? rest : rest.slice(0, end)).map(cellsOf);
  return { head: rows[0], rows: rows.slice(2) };
}

// 名前の並びを語の id に直す。使わなくなった語は、移す先を知らせて止める
function termIds(group, names, at, errors) {
  return names.flatMap((name) => {
    const term = group.terms.find((t) => t.name === name);
    if (!term) { errors.push(`${at}: ${group.name}「${name}」は、${VOCAB} にありません`); return []; }
    if (term.retired) {
      const to = group.terms.find((t) => t.id === term.movedTo);
      errors.push(`${at}: ${group.name}「${name}」は、使わなくなった語です${to ? `。「${to.name}」にしてください` : ""}`);
      return [];
    }
    return [term.id];
  });
}

function readResources(markdown, vocab) {
  const lines = markdown.split(/\r?\n/);
  const { head, rows } = tableUnder(lines, "## リソース一覧");
  const statuses = tableUnder(lines, "### 取り込み状況").rows.map(([name]) => name);
  const categories = new Set(vocab.categories.map((c) => c.name));
  const groupOf = new Map(vocab.groups.map((g) => [g.name, g]));
  const errors = [];

  FIXED.filter((name) => !head.includes(name)).forEach((name) => errors.push(`表に「${name}」の列がありません`));
  head.filter((name) => !FIXED.includes(name) && !groupOf.has(name)).forEach((name) => errors.push(`表の列「${name}」は、${VOCAB} のグループにありません`));

  const seen = new Map();
  const resources = rows.map((cells, i) => {
    const r = Object.fromEntries(head.map((name, n) => [name, cells[n] ?? ""]));
    const at = `${i + 1}行目「${r["タイトル"] || "(タイトル空)"}」`;
    if (cells.length !== head.length) errors.push(`${at}: 列の数が ${cells.length} で、見出しの ${head.length} と違います`);
    REQUIRED.filter((name) => !r[name]).forEach((name) => errors.push(`${at}: ${name}が空です`));
    if (r.URL && seen.has(r.URL)) errors.push(`${at}: URL が ${seen.get(r.URL)}行目と重複しています（${r.URL}）`);
    else seen.set(r.URL, i + 1);
    if (r["登録日"] && !DATE_PATTERN.test(r["登録日"])) errors.push(`${at}: 登録日「${r["登録日"]}」が YYYY-MM-DD 形式ではありません`);
    if (r["取り込み状況"] && !statuses.includes(r["取り込み状況"])) errors.push(`${at}: 取り込み状況「${r["取り込み状況"]}」は、蓄積簿の語彙定義にありません`);

    const cats = listOf(r["カテゴリー"]);
    cats.filter((c) => !categories.has(c)).forEach((c) => errors.push(`${at}: カテゴリー「${c}」は、${VOCAB} にありません`));
    if (cats.length > MAX_CATEGORIES) errors.push(`${at}: カテゴリーは ${MAX_CATEGORIES} つまでです`);

    const tags = {};
    head.filter((name) => groupOf.has(name)).forEach((name) => {
      const ids = termIds(groupOf.get(name), listOf(r[name]), at, errors);
      if (ids.length) tags[groupOf.get(name).key] = ids;
    });
    // 取り込み状況は持ち主の記録なので、公開の画面のデータには埋め込まない
    return {
      title: r["タイトル"], url: r.URL, description: r["説明"], memo: r["メモ"], cats, tags,
      date: r["登録日"], isMigrated: r["登録日"] === MIGRATION_DATE,
    };
  });
  if (errors.length) throw new Error(`蓄積簿データの検証に失敗しました:\n- ${errors.join("\n- ")}`);
  return resources;
}

function main() {
  const vocab = JSON.parse(readFileSync(resolve(rootDir, VOCAB), "utf-8"));
  const resources = readResources(readFileSync(resolve(rootDir, LEDGER), "utf-8"), vocab);

  const indexPath = resolve(rootDir, "index.html");
  const html = readFileSync(indexPath, "utf-8");
  const start = html.indexOf(START_MARKER);
  const end = html.indexOf(END_MARKER);
  if (start === -1 || end === -1) throw new Error(`index.html に ${START_MARKER} / ${END_MARKER} マーカーが見つかりません`);

  const { note, ...words } = vocab;
  const data = `const VOCAB = ${JSON.stringify(words, null, 2)};\n\nconst RESOURCES = ${JSON.stringify(resources, null, 2)};`;
  writeFileSync(indexPath, `${html.slice(0, start + START_MARKER.length)}\n${data}\n${html.slice(end)}`, "utf-8");
  console.log(`build 完了: ${resources.length} 件のリソースを埋め込みました`);
}

try {
  main();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
