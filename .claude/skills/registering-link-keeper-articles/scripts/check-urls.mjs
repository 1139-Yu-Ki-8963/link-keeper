#!/usr/bin/env node
// 目的: 渡された URL を整えて資料の DB と比べ、新規、登録済み、URL でないものに分け、分類の語彙を出す。
// 引数: "<リポジトリのフォルダ>" "<一時フォルダのパス>" "<URL>"...
// 読むもの: data/links.sql
// 書くもの: <一時フォルダのパス>/urls.json
// 終了コード: 0 は分けた。1 は資料の DB を読めず中止。2 は引数の誤り
import fs from 'node:fs';
import path from 'node:path';
import { fail, normalizeUrl, readLedger } from './ledger.mjs';

const [repo, tmp, ...urls] = process.argv.slice(2);
if (!repo || !tmp || urls.length === 0) fail('引数が足りない。', 'check-urls.mjs "<フォルダ>" "<一時フォルダ>" "<URL>"... の形で実行する。', 2);
const ledger = await readLedger(repo);
const fresh = [];
const registered = [];
const invalid = [];
const seen = new Set();
for (const url of urls) {
  const key = normalizeUrl(url);
  if (!key) invalid.push(url);
  else if (seen.has(key)) continue;
  else if (ledger.urls.includes(key)) registered.push(url);
  else fresh.push(url);
  if (key) seen.add(key);
}
const result = { 'リポジトリのフォルダ': repo, '新規': fresh, '登録済み': registered, 'URL でないもの': invalid, '新規の件数': fresh.length, '語彙': ledger.vocabulary, '軸の決まり': ledger.rules };
fs.writeFileSync(path.join(tmp, 'urls.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
