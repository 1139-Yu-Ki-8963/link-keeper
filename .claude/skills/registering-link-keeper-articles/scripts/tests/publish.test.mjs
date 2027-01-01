#!/usr/bin/env node
// 目的: publish.mjs が main に反映することと、競合のとき両方の行を残すことと、拒否を未公開にすることを確かめる。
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
  const { execFileSync } = await import('node:child_process');
  const other = path.join(tmp, 'other');
  execFileSync('git', ['clone', '-q', r.origin, other]);
  writeRecords(r.tmpDir, [article(NEW)]);
  r.run('add-rows.mjs', r.work, r.tmpDir);
  fs.appendFileSync(path.join(other, 'data', 'links.sql'), "INSERT INTO item VALUES (2, '別の記事', 'https://example.com/other', '架空', '', '2026-01-01', 0);\nINSERT INTO item_term VALUES (2, 'category', 0, 2, 1);\nINSERT INTO item_term VALUES (2, 'type', 0, 3, 2);\n");
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=' + ['t', 'example.com'].join('@'), '-c', 'commit.gpgsign=false', 'commit', '-qam', 'other'], { cwd: other });
  execFileSync('git', ['push', '-q', 'origin', 'main'], { cwd: other });
  const out = r.run('publish.mjs', r.work, r.tmpDir);
  assert.equal(JSON.parse(out.stdout)['反映'], 'main に反映', out.stdout + out.stderr);
  const main = execFileSync('git', ['show', 'main:data/links.sql'], { cwd: r.origin, encoding: 'utf8' });
  assert.ok(main.includes('example.com/other') && main.includes('example.com/new'), '両方の行が残る');
  writeRecords(r.tmpDir, [article('https://example.com/third')]);
  r.run('add-rows.mjs', r.work, r.tmpDir);
  r.git('remote', 'set-url', 'origin', path.join(tmp, 'ない.git'));
  assert.equal(JSON.parse(r.run('publish.mjs', r.work, r.tmpDir).stdout)['反映'], '未公開');
  console.log('publish.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
