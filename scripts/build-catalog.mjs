// data/links.sql を検証し、公開する資料と分類を index.html に埋め込む。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { openLinks, readAxes, readItems, validate } from "./links-db.mjs";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const indexPath = resolve(rootDir, "index.html");

const START_MARKER = "/*CATALOG-DATA-START*/";
const END_MARKER = "/*CATALOG-DATA-END*/";

// 登録日の欄を作った日。この日付の資料は、実際の登録日が分からない既存のデータ
// (一括設定)なので、古さの判定の対象にしない。
const MIGRATION_DATE = "2026-07-17";

function main() {
  const db = openLinks(rootDir);
  validate(db);

  // 公開しない軸(持ち主の記録)は、値も、資料に付けた分も、画面のデータに入れない。
  const axes = readAxes(db).filter((a) => a.public);
  const items = readItems(db);

  const published = axes.map((a) => ({
    id: a.id, name: a.name, filter: a.filter, cardSeq: a.card_seq,
    values: a.terms.map(({ slug, name, heading, parent, aliases }) => ({ slug, name, heading, parent, aliases })),
  }));
  const resources = items.map((r) => ({
    title: r.title, url: r.url, description: r.description, memo: r.memo,
    terms: Object.fromEntries(axes.filter((a) => r.terms[a.id]).map((a) => [a.id, r.terms[a.id]])),
    date: r.registered_on, isMigrated: r.registered_on === MIGRATION_DATE,
  }));

  // 資料の文に </script> があっても、ページが途中で切れないようにする
  const json = (value) => JSON.stringify(value, null, 2).replaceAll("<", "\\u003c");
  const dataBlock = `const AXES = ${json(published)};\n\nconst RESOURCES = ${json(resources)};`;

  const html = readFileSync(indexPath, "utf-8");
  const startIdx = html.indexOf(START_MARKER);
  const endIdx = html.indexOf(END_MARKER);
  if (startIdx === -1 || endIdx === -1) {
    throw new Error(`index.html に ${START_MARKER} / ${END_MARKER} マーカーが見つかりません`);
  }
  writeFileSync(indexPath, `${html.slice(0, startIdx + START_MARKER.length)}\n${dataBlock}\n${html.slice(endIdx)}`, "utf-8");
  console.log(`build 完了: ${resources.length} 件のリソースを埋め込みました`);
}

try {
  main();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
