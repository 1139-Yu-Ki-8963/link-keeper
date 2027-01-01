#!/usr/bin/env node
// 目的: check-records.mjs が語彙の外の値と URL の抜けを外れにすることを確かめる。
// 引数: なし
// 読むもの: なし
// 書くもの: 環境変数 TMPDIR の下の一時フォルダ(終わる前に消す)
// 終了コード: 0 はすべて合格。0 でないときは不合格がある
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { article, makeRepo, writeRecords } from './fixture.mjs';

const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'link-keeper-test-'));
const ledger = (work) => fs.readFileSync(path.join(work, 'data', 'links.sql'), 'utf8');
const NEW = 'https://example.com/new';
try {
  const r = makeRepo(tmp);
  r.run('check-urls.mjs', r.work, r.tmpDir, NEW);
  writeRecords(r.tmpDir, [article(NEW)]);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 0);
  writeRecords(r.tmpDir, [], [NEW]);
  assert.equal(JSON.parse(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).stdout)['登録する件数'], 0);
  writeRecords(r.tmpDir, [article(NEW, { '種類': '漫画' })]);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 1);
  // 分類の軸と値は、DB の行を追加するだけで使えるようになる
  fs.appendFileSync(path.join(r.work, 'data', 'links.sql'), "INSERT INTO axis VALUES ('scene', '使う場面', 9, 1, 0, 1, 'tag', NULL, NULL);\nINSERT INTO term VALUES (9, 'scene', NULL, 'search', '調べる', NULL, NULL, 1, 0);\nINSERT INTO term VALUES (10, 'scene', NULL, 'old', '古い値', NULL, NULL, 2, 1);\n");
  writeRecords(r.tmpDir, [article(NEW, { '使う場面': ['調べる'] })]);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 0, '追加した軸と値を使える');
  writeRecords(r.tmpDir, [article(NEW, { '使う場面': ['古い値'] })]);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 1, '使うのをやめた値は外れ');
  writeRecords(r.tmpDir, [article(NEW, { 'カテゴリー': [] })]);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 0, '合うカテゴリーがないときは、空でよい');
  writeRecords(r.tmpDir, [article(NEW, { 'カテゴリー': ['テスト', 'コード', '文書'] })]);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 1, 'カテゴリーは 2 つまで');
  writeRecords(r.tmpDir, []);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 1, 'URL の抜けは外れ');
  console.log('check-records.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
