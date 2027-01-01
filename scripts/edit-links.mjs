// data/links.sql を SQL で読むか変える。使い方: npm run sql -- "<SQL>"
// SELECT は結果を出すだけ。ほかは、検証してから data/links.sql を書き、index.html を作り直す。誤りがあれば、何も書かない。
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { openLinks, saveLinks, validate } from "./links-db.mjs";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sql = process.argv[2];
if (!sql) {
  console.error('使い方: npm run sql -- "<SQL>"');
  process.exit(2);
}
try {
  const db = openLinks(rootDir);
  if (/^\s*(SELECT|WITH)\b/i.test(sql)) {
    for (const row of db.prepare(sql).all()) console.log(JSON.stringify(row));
  } else {
    // 表の形は data/schema.sql が決めるので、行の変更だけを受け付ける
    const shape = () => JSON.stringify(db.prepare("SELECT type, name, sql FROM sqlite_schema ORDER BY name").all());
    const before = shape();
    db.exec(sql);
    if (shape() !== before) throw new Error("表の形は変えられません。分類を増やすときは、axis か term に行を追加してください");
    validate(db);
    saveLinks(rootDir, db);
    process.exit(spawnSync(process.execPath, ["--no-warnings", resolve(rootDir, "scripts/build-catalog.mjs")], { stdio: "inherit" }).status ?? 1);
  }
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
