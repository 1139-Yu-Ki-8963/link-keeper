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
const ledger = (work) => fs.readFileSync(path.join(work, 'docs', 'リソース蓄積簿.md'), 'utf8');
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
  const status = (extra) => { writeRecords(r.tmpDir, [article(NEW, extra)]); return r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status; };
  assert.equal(status({ 'カテゴリー': [] }), 0, '合うカテゴリーがないときは、空でよい');
  assert.equal(status({ 'カテゴリー': ['テスト', 'コード', '文書'] }), 1, 'カテゴリーは 2 つまで');
  assert.equal(status({ '話題': ['ない話題'] }), 1, '語彙にない話題は外れ');
  assert.equal(status({ '話題': ['古い語'] }), 1, '使わなくなった語は外れ');
  assert.equal(status({ 'テーマ': ['テスト'] }), 1, '前の列の名前は外れ');
  writeRecords(r.tmpDir, []);
  assert.equal(r.run('check-records.mjs', path.join(r.tmpDir, '分類の結果.json')).status, 1, 'URL の抜けは外れ');
  console.log('check-records.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
