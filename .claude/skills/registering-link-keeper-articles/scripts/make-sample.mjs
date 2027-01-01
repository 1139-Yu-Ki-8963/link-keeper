#!/usr/bin/env node
// 目的: 架空の資料の DB でスクリプトを流し、資料の DB、index.html、登録結果の見本を書く。
// 引数: "<見本のフォルダ>"
// 読むもの: なし
// 書くもの: <見本のフォルダ>/links.sql、index.html、登録結果.txt、TMPDIR の下の一時フォルダ(終わる前に消す)
// 終了コード: 0 は書いた。1 は途中のスクリプトが失敗。2 は引数の誤り
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fail } from './ledger.mjs';
import { article, makeRepo, writeRecords } from './tests/fixture.mjs';

const [out] = process.argv.slice(2);
if (!out) fail('引数が足りない。', 'make-sample.mjs "<見本のフォルダ>" の形で実行する。', 2);
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'link-keeper-sample-'));
try {
  const r = makeRepo(tmp);
  const url = 'https://example.com/articles/sample';
  const must = (result) => { if (result.status !== 0) fail(result.stderr, '出力を確かめて直す。'); return result.stdout; };
  must(r.run('check-urls.mjs', r.work, r.tmpDir, url));
  writeRecords(r.tmpDir, [article(url)]);
  must(r.run('add-rows.mjs', r.work, r.tmpDir));
  must(r.run('publish.mjs', r.work, r.tmpDir));
  r.git('remote', 'set-url', 'origin', 'https://github.com/example/link.git');
  const report = must(r.run('report-result.mjs', r.work, r.tmpDir));
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(path.join(r.work, 'data', 'links.sql'), path.join(out, 'links.sql'));
  fs.copyFileSync(path.join(r.work, 'index.html'), path.join(out, 'index.html'));
  fs.writeFileSync(path.join(out, '登録結果.txt'), report);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
