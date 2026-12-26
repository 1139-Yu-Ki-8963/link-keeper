#!/usr/bin/env node
// 目的: テストと見本が使う、架空の蓄積簿を持つ git リポジトリと bare の remote と gh の代役を作る部品。
// 引数: なし
// 読むもの: なし
// 書くもの: 引数に受けた一時フォルダの下の work、origin.git、bin
// 終了コード: なし(部品)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEDGER = `# 蓄積簿

## 語彙定義

### カテゴリ

| 名前 |
|---|
| 知識 |
| 情報 |

### 種類

| 名前 |
|---|
| 記事 |

### テーマ

| 名前 |
|---|
| テスト |

## リソース一覧

| タイトル | URL | 説明 | メモ | カテゴリ | 種類 | 対象ツール | 仕組み | テーマ | 登録日 | 取り込み状況 | AIコンテキスト |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 既にある記事 | https://example.com/old | 架空の記事 | | 情報 | 記事 | | | | 2026-01-01 | | |
`;
const BUILD = `const fs = require('fs');
const rows = fs.readFileSync('docs/リソース蓄積簿.md', 'utf8').split('## リソース一覧')[1].split('\\n').filter((l) => l.startsWith('|')).slice(2);
fs.writeFileSync('index.html', '<html>' + rows.length + '</html>\\n');
console.log('build 完了: ' + rows.length + ' 件のリソースを埋め込みました');
`;

export function makeRepo(tmp) {
  const work = path.join(tmp, 'work');
  const origin = path.join(tmp, 'origin.git');
  const bin = path.join(tmp, 'bin');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['init', '-q', '-b', 'main', work]);
  const git = (...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8' });
  git('config', 'user.email', ['test', 'example.com'].join('@'));
  git('config', 'user.name', 'test');
  git('config', 'commit.gpgsign', 'false');
  fs.mkdirSync(path.join(work, 'docs'));
  fs.writeFileSync(path.join(work, 'docs', 'リソース蓄積簿.md'), LEDGER);
  fs.writeFileSync(path.join(work, 'build.cjs'), BUILD);
  fs.writeFileSync(path.join(work, 'package.json'), '{"scripts":{"build":"node build.cjs"}}\n');
  fs.writeFileSync(path.join(work, 'index.html'), '<html>1</html>\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  git('remote', 'add', 'origin', origin);
  git('push', '-q', 'origin', 'main');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), '#!/usr/bin/env node\nconsole.log(JSON.stringify({ workflow_runs: [{ name: "pages build and deployment", status: "completed", conclusion: "success" }] }));\n', { mode: 0o755 });
  const tmpDir = path.join(tmp, 'tmp');
  fs.mkdirSync(tmpDir);
  const env = { ...process.env, PATH: bin + path.delimiter + process.env.PATH, PUBLISH_CHECK_TRIES: '1', LEDGER_TODAY: '2026-01-02', npm_config_cache: path.join(tmp, 'npm-cache'), npm_config_update_notifier: 'false' };
  const run = (name, ...args) => spawnSync(process.execPath, [path.join(scripts, name), ...args], { encoding: 'utf8', env });
  return { work, origin, tmpDir, git, run };
}

export const article = (url, extra = {}) => ({ 'タイトル': '架空の新しい記事', 'URL': url, '説明': '架空の説明', 'カテゴリ': '知識', '種類': '記事', 'テーマ': ['テスト'], ...extra });
export const writeRecords = (dir, articles, unreadable = []) => fs.writeFileSync(path.join(dir, '分類の結果.json'), JSON.stringify({ '記事': articles, '読めなかった URL': unreadable }));
