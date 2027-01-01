#!/usr/bin/env node
// 目的: 資料の DB の data/links.sql と index.html だけをコミットし、origin の main に反映する。競合したら main を取り込んで追記し直す。
// 引数: "<リポジトリのフォルダ>" "<一時フォルダのパス>"
// 読むもの: <一時フォルダのパス>/added.json、data/links.sql、git の状態
// 書くもの: 競合したときの data/links.sql と index.html、git のコミット、origin のブランチと main、プルリクエスト、<一時フォルダのパス>/published.json
// 終了コード: 0 は反映の結果を書いた(拒否されて未公開のときを含む)。1 は中止。2 は引数の誤り
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { LEDGER, appendAndBuild, fail, readJson } from './ledger.mjs';

const [repo, tmp] = process.argv.slice(2);
if (!repo || !tmp) fail('引数が足りない。', 'publish.mjs "<フォルダ>" "<一時フォルダ>" の形で実行する。', 2);
const run = (command, ...args) => spawnSync(command, args, { cwd: repo, encoding: 'utf8' });
const git = (...args) => run('git', ...args);
const files = [LEDGER, 'index.html'];
const { added } = readJson(path.join(tmp, 'added.json'));
const finish = (result) => {
  fs.writeFileSync(path.join(tmp, 'published.json'), JSON.stringify(result));
  console.log(JSON.stringify(result));
  process.exit(0);
};
// git と gh の失敗の出力は長いので、原因が書かれる末尾の 3 行だけを残す
const rejected = (reason, extra = {}) => finish({ '反映': '未公開', '理由': reason.trim().split('\n').slice(-3).join(' / '), ...extra });

if (added.length === 0) finish({ '反映': '未公開', '理由': '追記する行がない(同じ URL が先に登録された)' });
const title = added[0]['タイトル'].slice(0, 40) + (added.length > 1 ? ` ほか ${added.length - 1} 件` : '');
const message = `【データ追加】${title}を追加`;
const commit = git('commit', '-m', message, '--', ...files);
if (commit.status !== 0) fail(`コミットできない(${(commit.stderr || commit.stdout).trim()})。`, 'git の設定と状態を確かめてから、もう一度実行する。');
const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim();

async function takeMain() {
  if (git('fetch', 'origin', 'main').status !== 0) return false;
  if (git('merge-base', '--is-ancestor', 'origin/main', 'HEAD').status === 0) return false;
  git('merge', '--no-commit', '--no-ff', 'origin/main');
  // 2 つのファイルは、main の版を元にして自分の行を足し直す。index.html は生成物なので中身を手で直さない
  git('checkout', 'origin/main', '--', ...files);
  try { await appendAndBuild(repo, added); } catch (e) { git('merge', '--abort'); rejected(e.message); }
  git('add', '--', ...files);
  const done = git('commit', '--no-edit');
  if (done.status !== 0) { git('merge', '--abort'); rejected(done.stderr || done.stdout); }
  return true;
}

const target = branch === 'main' ? 'HEAD:main' : branch;
let push = git('push', 'origin', target);
for (let i = 0; push.status !== 0 && i < 3 && await takeMain(); i++) push = git('push', 'origin', target);
if (push.status !== 0) rejected(push.stderr);
if (branch === 'main') finish({ '反映': 'main に反映', 'sha': git('rev-parse', 'HEAD').stdout.trim() });

const remote = git('remote', 'get-url', 'origin').stdout.trim();
// クラウドの remote は URL の形が一定でないので、末尾の owner と repo だけを取り出す
const slug = remote.match(/([^/:]+\/[^/]+?)(\.git)?\/?$/)?.[1];
if (!slug) rejected(`origin の URL から owner と repo を読めない(${remote})。`);
// クラウドの gh は GraphQL を使うサブコマンドが拒否されるので、REST の gh api を使う
const create = run('gh', 'api', `repos/${slug}/pulls`, '-f', `head=${branch}`, '-f', 'base=main', '-f', `title=${message}`, '-f', `body=${added.map((a) => a.URL).join('\n')}`);
if (create.status !== 0) rejected(create.stderr || 'gh を実行できない。', { 'ブランチ': branch });
let pull;
try { pull = JSON.parse(create.stdout); } catch { rejected('プルリクエストの作成の返り値を読めない。', { 'ブランチ': branch }); }
const merge = () => run('gh', 'api', `repos/${slug}/pulls/${pull.number}/merge`, '-X', 'PUT', '-f', 'merge_method=merge');
let merged = merge();
for (let i = 0; merged.status !== 0 && i < 3 && await takeMain(); i++) {
  if (git('push', 'origin', branch).status !== 0) break;
  merged = merge();
}
if (merged.status !== 0) rejected(merged.stderr || merged.stdout, { 'プルリクエスト': pull.html_url });
// 完了の確かめが origin/main と比べるので、マージ後の main を取得しておく
git('fetch', 'origin', 'main');
finish({ '反映': 'main に反映', 'sha': git('rev-parse', 'origin/main').stdout.trim(), 'プルリクエスト': pull.html_url });
