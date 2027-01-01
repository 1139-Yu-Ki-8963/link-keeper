#!/usr/bin/env node
// 目的: ledger.mjs の URL の比較と、ビルドが失敗したときに追記を戻すことを確かめる。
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
  const { appendAndBuild, normalizeUrl } = await import('../ledger.mjs');
  assert.equal(normalizeUrl('https://example.com/a/?utm_source=x#top'), normalizeUrl('https://example.com/a'), '追跡の引数、末尾の /、# は除く');
  assert.notEqual(normalizeUrl('https://example.com/a?id=1'), normalizeUrl('https://example.com/a?id=2'), '意味のある引数は残す');
  assert.equal(normalizeUrl('ftp://example.com/a'), null);
  const before = ledger(r.work);
  fs.writeFileSync(path.join(r.work, 'scripts', 'build-catalog.mjs'), 'process.exit(1);\n');
  process.env.npm_config_cache = path.join(tmp, 'npm-cache');
  await assert.rejects(() => appendAndBuild(r.work, [article(NEW)]));
  assert.equal(ledger(r.work), before, '追記は元に戻る');
  console.log('ledger.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
