#!/usr/bin/env node
// 目的: テストと見本が使う、架空の資料の DB を持つ git リポジトリと bare の remote と gh の代役を作る部品。
// 引数: なし
// 読むもの: リポジトリの data/schema.sql、scripts/links-db.mjs、scripts/build-catalog.mjs、package.json
// 書くもの: 引数に受けた一時フォルダの下の work、origin.git、bin
// 終了コード: なし(部品)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// DB を読み書きする部品、表の形、ビルドは、リポジトリにある本物を使い、行だけを架空にする
const root = path.join(scripts, '..', '..', '..', '..');
const REAL = ['data/schema.sql', 'scripts/links-db.mjs', 'scripts/build-catalog.mjs', 'package.json'];
export const DATA = `INSERT INTO axis VALUES ('cat', 'カテゴリー', 1, 1, 0, 1, 'list', 1, 2);
INSERT INTO axis VALUES ('topic', '話題', 2, 1, 0, 1, 'tag', 2, NULL);
INSERT INTO axis VALUES ('type', '種類', 3, 0, 1, 1, 'tag', NULL, NULL);
INSERT INTO axis VALUES ('knowledge', '知識区分', 4, 0, 1, 1, 'tag', NULL, NULL);
INSERT INTO term VALUES (1, 'cat', NULL, 'テスト', 'テスト', '開発', NULL, 1, 0);
INSERT INTO term VALUES (2, 'cat', NULL, 'コード', 'コード', '開発', NULL, 2, 0);
INSERT INTO term VALUES (3, 'cat', NULL, '文書', '文書', '開発の外', NULL, 3, 0);
INSERT INTO term VALUES (4, 'topic', NULL, 'automation', '自動化', NULL, NULL, 1, 0);
INSERT INTO term VALUES (5, 'type', NULL, 'article', '記事', NULL, NULL, 1, 0);
INSERT INTO term VALUES (6, 'knowledge', NULL, 'lasting', '知識', NULL, NULL, 1, 0);
INSERT INTO term VALUES (7, 'knowledge', NULL, 'current', '情報', NULL, NULL, 2, 0);
INSERT INTO item VALUES (1, '既にある記事', 'https://example.com/old', '架空の記事', '', '2026-01-01');
INSERT INTO item_term VALUES (1, 'type', 0, 5, 1);
INSERT INTO item_term VALUES (1, 'knowledge', 0, 7, 2);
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
  for (const dir of ['data', 'scripts']) fs.mkdirSync(path.join(work, dir));
  for (const file of REAL) fs.copyFileSync(path.join(root, file), path.join(work, file));
  fs.writeFileSync(path.join(work, 'data', 'links.sql'), DATA);
  fs.writeFileSync(path.join(work, 'index.html'), '<html><script>\n/*CATALOG-DATA-START*/\n/*CATALOG-DATA-END*/\n</script></html>\n');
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

export const article = (url, extra = {}) => ({ 'タイトル': '架空の新しい記事', 'URL': url, '説明': '架空の説明', 'カテゴリー': ['テスト'], '知識区分': '知識', '種類': '記事', '話題': ['自動化'], ...extra });
export const writeRecords = (dir, articles, unreadable = []) => fs.writeFileSync(path.join(dir, '分類の結果.json'), JSON.stringify({ '記事': articles, '読めなかった URL': unreadable }));
