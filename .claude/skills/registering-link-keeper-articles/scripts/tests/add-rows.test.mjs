#!/usr/bin/env node
// 目的: add-rows.mjs が行を追記し、記号を含む題をそのまま残すことを確かめる。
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
  writeRecords(r.tmpDir, [article(NEW, { 'タイトル': "題 | 'サイト'" })]);
  const out = r.run('add-rows.mjs', r.work, r.tmpDir);
  assert.equal(out.status, 0, out.stderr);
  assert.equal(JSON.parse(out.stdout)['総件数'], 2);
  assert.match(ledger(r.work), /'題 \| ''サイト''', 'https:\/\/example\.com\/new', .*'2026-01-02'/, '記号はそのまま残り、日付が入る');
  assert.equal(r.run('add-rows.mjs').status, 2);
  console.log('add-rows.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
