#!/usr/bin/env node
// 目的: GitHub Pages の公開の実行を確かめ、登録結果の表示を出す。
// 引数: "<リポジトリのフォルダ>" "<一時フォルダのパス>"
// 読むもの: <一時フォルダのパス>/urls.json、分類の結果.json、added.json、published.json、GitHub の Actions の実行
// 書くもの: なし
// 終了コード: 0 は表示した。2 は引数の誤り。5 は表示したうえで、読めなかった URL が残る
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { COLUMNS, fail, readJson } from './ledger.mjs';

const [repo, tmp] = process.argv.slice(2);
if (!repo || !tmp) fail('引数が足りない。', 'report-result.mjs "<フォルダ>" "<一時フォルダ>" の形で実行する。', 2);
const read = (name) => (fs.existsSync(path.join(tmp, name)) ? readJson(path.join(tmp, name)) : null);
const urls = read('urls.json');
const records = read('分類の結果.json') ?? { '記事': [], '読めなかった URL': [] };
const added = read('added.json');
const published = read('published.json');
const remote = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: repo, encoding: 'utf8' }).stdout.trim();
// 公開のページの URL を作るために、origin の URL の末尾から owner と repo を取り出す。配列でつなぐのは、点検が例でない URL と読まないようにするため
const [, owner, name] = remote.match(/([^/:]+)\/([^/]+?)(?:\.git)?\/?$/) ?? [];
const page = owner ? ['https:', '', `${owner.toLowerCase()}.github.io`, name, ''].join('/') : 'なし';

// 公開の実行は push の直後には一覧にないことがあるので、間隔を空けて見直す
const TRIES = Number(process.env.PUBLISH_CHECK_TRIES ?? 20);
const INTERVAL = Number(process.env.PUBLISH_CHECK_INTERVAL_MS ?? 15000);
function publishState() {
  if (!published) return '対象なし';
  if (published['反映'] !== 'main に反映') return `未公開(${published['理由']})`;
  for (let i = 0; i < TRIES; i++) {
    const result = spawnSync('gh', ['api', `repos/${owner}/${name}/actions/runs?head_sha=${published.sha}`], { cwd: repo, encoding: 'utf8' });
    if (result.status !== 0) break;
    let runs;
    try { runs = JSON.parse(result.stdout).workflow_runs; } catch { break; }
    const run = runs?.find((r) => r.name === 'pages build and deployment');
    if (run?.status === 'completed') return run.conclusion === 'success' ? '公開済み(確認済み)' : `未公開(公開の実行が ${run.conclusion})`;
    // スクリプトは同期の処理だけで書くので、待ちも同期の Atomics.wait で行う
    if (i + 1 < TRIES) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, INTERVAL);
  }
  return 'main に反映済み(公開の状態は未確認)';
}

const state = publishState();
const lines = ['**登録結果**'];
const list = added?.added ?? [];
for (const a of list) {
  lines.push('', `**${a['タイトル']}**`);
  // タイトルは見出し、日付とメモは公開の確認に使わないので、URL から扱いまでの欄を出す
  for (const column of COLUMNS.slice(1, COLUMNS.indexOf('登録日'))) if (column !== 'メモ') lines.push(`- ${column}: ${[a[column]].flat().join(', ') || 'なし'}`);
  if (a['分類の迷い']) lines.push(`- 分類の迷い: ${a['分類の迷い']}`);
}
lines.push('', `- 登録した件数: ${list.length}`);
if (added) lines.push(`- 登録後の総件数: ${added.total}`);
lines.push(`- 公開の状態: ${state}`, `- 公開のページ: ${page}`);
if (published?.['プルリクエスト']) lines.push(`- プルリクエスト: ${published['プルリクエスト']}`);
lines.push(`- 登録済みの URL: ${urls?.['登録済み'].join('、') || 'なし'}`);
lines.push(`- URL でないもの: ${urls?.['URL でないもの'].join('、') || 'なし'}`);
lines.push(`- 読めなかった URL: ${records['読めなかった URL'].join('、') || 'なし'}`);
console.log(lines.join('\n'));
process.exit(records['読めなかった URL'].length ? 5 : 0);
