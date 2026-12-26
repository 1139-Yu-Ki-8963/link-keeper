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
import { spawnSync } from 'node:child_process';
import { makeRepo } from './fixture.mjs';

const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'link-keeper-test-'));
try {
  const r = makeRepo(tmp);
  fs.writeFileSync(path.join(r.work, '未追跡.md'), 'x\n');
  assert.equal(r.run('sync-main.mjs', r.work).status, 0, '未追跡のファイルは許す');
  fs.appendFileSync(path.join(r.work, 'index.html'), 'x\n');
  assert.equal(r.run('sync-main.mjs', r.work).status, 1, '追跡のファイルの変更は中止');
  assert.equal(r.run('sync-main.mjs').status, 2);
  const git = (...args) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args], { cwd: r.work }).status, 0, args.join(' '));
  git('checkout', '--', 'index.html');
  git('checkout', '-q', '-b', 'topic');
  fs.writeFileSync(path.join(r.work, '別の作業.md'), 'x\n');
  git('add', '別の作業.md');
  git('commit', '-q', '-m', '別の作業');
  assert.equal(r.run('sync-main.mjs', r.work).status, 1, '関係のないコミットが先にあると中止');
  console.log('sync-main.test.mjs: すべて合格');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
