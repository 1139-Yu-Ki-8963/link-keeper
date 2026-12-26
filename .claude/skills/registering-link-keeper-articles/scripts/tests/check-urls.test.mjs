#!/usr/bin/env node
// 目的: check-urls.mjs が URL を新規、登録済み、URL でないものに分けることを確かめる。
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
  const out = r.run('check-urls.mjs', r.work, r.tmpDir, 'https://example.com/old/?utm_medium=a', NEW, NEW + '#x', 'abc');
  assert.equal(out.status, 0);
  const result = JSON.parse(out.stdout);
  assert.deepEqual(result['新規'], [NEW]);
  assert.equal(result['登録済み'].length, 1);
  assert.deepEqual(result['URL でないもの'], ['abc']);
  assert.deepEqual(result['語彙']['種類'], ['記事']);
  assert.equal(r.run('check-urls.mjs', r.work).status, 2);
  console.log('check-urls.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
