#!/usr/bin/env node
// 目的: sync-main.mjs の終了コードを確かめる。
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
  fs.writeFileSync(path.join(r.work, '未追跡.md'), 'x\n');
  assert.equal(r.run('sync-main.mjs', r.work).status, 0, '未追跡のファイルは許す');
  fs.appendFileSync(path.join(r.work, 'index.html'), 'x\n');
  assert.equal(r.run('sync-main.mjs', r.work).status, 1, '追跡のファイルの変更は中止');
  assert.equal(r.run('sync-main.mjs').status, 2);
  console.log('sync-main.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
