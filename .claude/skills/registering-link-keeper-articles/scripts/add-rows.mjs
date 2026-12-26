#!/usr/bin/env node
// 目的: 分類の結果.json の記事をリソース蓄積簿の表の末尾に追記し、ビルドして件数を確かめる。
// 引数: "<リポジトリのフォルダ>" "<一時フォルダのパス>"
// 読むもの: <一時フォルダのパス>/分類の結果.json、docs/リソース蓄積簿.md
// 書くもの: docs/リソース蓄積簿.md、index.html、<一時フォルダのパス>/added.json
// 終了コード: 0 は追記した。1 は中止(追記は元に戻す)。2 は引数の誤り
import fs from 'node:fs';
import path from 'node:path';
import { LEDGER, appendAndBuild, fail, readJson } from './ledger.mjs';

const [repo, tmp] = process.argv.slice(2);
if (!repo || !tmp) fail('引数が足りない。', 'add-rows.mjs "<フォルダ>" "<一時フォルダ>" の形で実行する。', 2);
const records = readJson(path.join(tmp, '分類の結果.json'));
try {
  const result = appendAndBuild(repo, records['記事']);
  fs.writeFileSync(path.join(tmp, 'added.json'), JSON.stringify(result));
  console.log(JSON.stringify({ '追記した件数': result.added.length, '総件数': result.total, '書いたパス': result.added.length ? [LEDGER, 'index.html'] : [] }));
} catch (e) {
  fail(e.message, '指された原因を直してから、もう一度実行する。');
}
