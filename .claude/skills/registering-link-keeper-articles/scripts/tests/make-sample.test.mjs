#!/usr/bin/env node
// 目的: make-sample.mjs が同じ中身の見本を書くことを確かめる。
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
  void r; void article; void writeRecords; void ledger; void NEW;
  const { spawnSync } = await import('node:child_process');
  const script = new URL('../make-sample.mjs', import.meta.url).pathname;
  const sample = (name) => { const dir = path.join(tmp, name); const run = spawnSync(process.execPath, [decodeURIComponent(script), dir], { encoding: 'utf8' }); assert.equal(run.status, 0, run.stderr); return ['リソース蓄積簿.md', 'index.html', '登録結果.txt'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join(''); };
  assert.equal(sample('a'), sample('b'));
  console.log('make-sample.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
