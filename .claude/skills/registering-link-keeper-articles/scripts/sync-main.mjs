#!/usr/bin/env node
// 目的: 追跡しているファイルに未コミットの変更がないことを確かめ、origin/main を早送りで取り込む。
// 引数: "<リポジトリの中のフォルダ>"
// 読むもの: git の状態、docs/リソース蓄積簿.md
// 書くもの: 作業のブランチ(origin/main の早送り)
// 終了コード: 0 は取り込み済み。1 は中止。2 は引数の誤り
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { LEDGER, fail } from './ledger.mjs';

const [folder] = process.argv.slice(2);
if (!folder) fail('引数が足りない。', 'sync-main.mjs "<フォルダ>" の形で実行する。', 2);
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
const top = git(folder, 'rev-parse', '--show-toplevel');
const repo = top.status === 0 ? top.stdout.trim() : '';
if (!repo || !fs.existsSync(path.join(repo, LEDGER))) fail(`${LEDGER} がない。`, 'link-keeper のリポジトリで開き直してから、もう一度実行する。');
// 未追跡のファイルはコミットの対象に入らないので、追跡しているファイルだけを確かめる
const status = git(repo, 'status', '--porcelain', '--untracked-files=no');
if (status.status !== 0 || status.stdout.trim()) fail(`未コミットの変更がある(${status.stdout.trim().split('\n').join('、')})。`, '変更をコミットするか戻してから、もう一度実行する。');
if (git(repo, 'fetch', 'origin', 'main').status !== 0) fail('origin/main を取得できない。', 'ネットワークと GitHub の権限を確かめてから、もう一度実行する。');
if (git(repo, 'merge', '--ff-only', 'origin/main').status !== 0) fail('origin/main を早送りで取り込めない。', '作業のブランチと origin/main の違いを確かめてから、もう一度実行する。');
// ブランチに別の作業のコミットがあると、登録と一緒に確認なしで main に入るので止める。拒否された登録のコミットは 2 つのファイルだけを持つので通す
const ahead = git(repo, '-c', 'core.quotepath=false', 'diff', '--name-only', 'origin/main...HEAD');
const others = ahead.stdout.split('\n').filter((f) => f && f !== LEDGER && f !== 'index.html');
if (ahead.status !== 0 || others.length) fail(`作業のブランチに、登録と関係のない変更のコミットがある(${others.join('、')})。`, 'main から作ったブランチで開き直してから、もう一度実行する。');
console.log(JSON.stringify({ 'リポジトリのフォルダ': repo }));
