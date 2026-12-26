#!/usr/bin/env node
// 目的: report-result.mjs の公開の状態の表示と、読めなかった URL が残るときの終了コードを確かめる。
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
  r.git('remote', 'set-url', 'origin', 'https://github.com/example/link.git');
  r.run('check-urls.mjs', r.work, r.tmpDir, NEW);
  fs.writeFileSync(path.join(r.tmpDir, 'published.json'), JSON.stringify({ '反映': 'main に反映', 'sha': 'abc' }));
  const ok = r.run('report-result.mjs', r.work, r.tmpDir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /公開の状態: 公開済み\(確認済み\)/, '公開の実行の成功を確認済みと出す');
  assert.match(ok.stdout, /https:\/\/example\.github\.io\/link\//, 'origin から公開のページを作る');
  writeRecords(r.tmpDir, [], [NEW]);
  fs.writeFileSync(path.join(r.tmpDir, 'published.json'), JSON.stringify({ '反映': '未公開', '理由': '拒否' }));
  const rest = r.run('report-result.mjs', r.work, r.tmpDir);
  assert.equal(rest.status, 5);
  assert.match(rest.stdout, /未公開\(拒否\)/, '拒否の理由を出す');
  console.log('report-result.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
