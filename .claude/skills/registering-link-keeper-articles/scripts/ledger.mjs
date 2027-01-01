#!/usr/bin/env node
// 目的: リソース蓄積簿の読み書き、URL の比較、ビルドを行う部品。ほかのスクリプトが import して使う。
// 引数: なし
// 読むもの: <リポジトリのフォルダ>/docs/リソース蓄積簿.md と docs/分類の語彙.json
// 書くもの: appendAndBuild を呼んだときは、蓄積簿と index.html
// 終了コード: なし(部品)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const LEDGER = 'docs/リソース蓄積簿.md';
export const VOCAB = 'docs/分類の語彙.json';
export const COLUMNS = ['タイトル', 'URL', '説明', 'メモ', 'カテゴリー', '知識区分', '種類', 'ツール', '仕組み', '話題', '扱い', '登録日', '取り込み状況'];
export const MULTI = ['カテゴリー', 'ツール', '仕組み', '話題', '扱い'];
export const MAX_CATEGORIES = 2;

export function fail(reason, next, code = 1) {
  console.error(`理由: ${reason}`);
  console.error(`ユーザーが次にすること: ${next}`);
  process.exit(code);
}

export function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { fail(`${path.basename(file)} を JSON として読めない(${e.message})。`, 'ファイルを直すか、スキルをもう一度実行する。'); }
}

// 広告や計測が付ける引数は、同じ記事を指すので比較から除く。id のような引数は記事を区別するので残す。
const TRACKING = /^(utm_.*|fbclid|gclid|yclid|mc_cid|mc_eid|igshid)$/i;
export function normalizeUrl(text) {
  let u;
  try { u = new URL(String(text).trim()); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
  u.hash = '';
  const query = u.searchParams.toString();
  // 末尾の / の有無は同じ記事として扱う
  return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}${query ? '?' + query : ''}`;
}

export function readLedger(repo) {
  let text;
  try { text = fs.readFileSync(path.join(repo, LEDGER), 'utf8'); } catch (e) { fail(`${LEDGER} を読めない(${e.message})。`, 'link-keeper のリポジトリで開き直してから、もう一度実行する。'); }
  const lines = text.split('\n');
  const head = lines.findIndex((l) => l.startsWith('| タイトル | URL |'));
  if (head < 0) fail('蓄積簿の表の見出しの行がない。', `${LEDGER} の表を確かめてから、もう一度実行する。`);
  let end = head + 2;
  while (end < lines.length && lines[end].startsWith('|')) end++;
  const rows = lines.slice(head + 2, end).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  const words = readJson(path.join(repo, VOCAB));
  const vocabulary = { 'カテゴリー': words.categories.map((c) => c.name) };
  // 使わなくなった語は、新しい資料に付けない
  for (const g of words.groups) if (COLUMNS.includes(g.name)) vocabulary[g.name] = g.terms.filter((t) => !t.retired).map((t) => t.name);
  let name = null;
  // 取り込み状況の値だけは、蓄積簿の「### 取り込み状況」の見出しの下の、1 列の表にある
  for (const line of lines.slice(0, head)) {
    const h = line.match(/^### (.+)$/);
    if (h) { name = h[1].trim(); vocabulary[name] = []; continue; }
    if (line.startsWith('## ')) { name = null; continue; }
    const v = name && line.match(/^\|\s*([^|]+?)\s*\|$/);
    // 表の見出し「名前」と区切りの行は語彙の値ではない
    if (v && v[1] !== '名前' && !/^-+$/.test(v[1])) vocabulary[name].push(v[1]);
  }
  return { text, lines, end, rows, vocabulary, urls: rows.map((r) => normalizeUrl(r[1])) };
}

// セルの中の縦線と改行は表を壊すので、全角の縦線と空白に置き換える
const cell = (value) => String(Array.isArray(value) ? value.join(', ') : value ?? '').replace(/\|/g, '｜').replace(/\s*[\r\n]+\s*/g, ' ').trim();

export function today() {
  // 見本とテストを毎回同じ中身にするため、日付を環境変数で固定できる
  if (process.env.LEDGER_TODAY) return process.env.LEDGER_TODAY;
  // 利用者は日本にいるので、実行する機械の時計の設定によらず日本の日付を使う
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
}

export function appendAndBuild(repo, articles) {
  const before = readLedger(repo);
  const index = path.join(repo, 'index.html');
  const oldIndex = fs.existsSync(index) ? fs.readFileSync(index) : null;
  const added = articles.filter((a) => !before.urls.includes(normalizeUrl(a.URL)));
  // 追記する行がないときは、同じ中身のファイルを書き直さない
  if (added.length === 0) return { added, total: before.rows.length };
  const lines = [...before.lines];
  lines.splice(before.end, 0, ...added.map((a) => `| ${COLUMNS.map((c) => cell(c === '登録日' ? today() : a[c])).join(' | ')} |`));
  fs.writeFileSync(path.join(repo, LEDGER), lines.join('\n'));
  // ビルドの件数の行から、埋め込まれた数を取り出して行の数と比べる
  const build = spawnSync('npm', ['run', 'build'], { cwd: repo, encoding: 'utf8' });
  const count = build.stdout?.match(/build 完了: (\d+) 件/);
  const total = before.rows.length + added.length;
  if (build.status !== 0 || !count || Number(count[1]) !== total) {
    // 失敗した追記を残すと、次の実行が未コミットの変更で止まるので、元に戻す
    fs.writeFileSync(path.join(repo, LEDGER), before.text);
    if (oldIndex) fs.writeFileSync(index, oldIndex);
    throw new Error(`ビルドが失敗したか、件数が ${total} 件にならない。追記は元に戻した。${(build.stderr || build.stdout || '').trim().split('\n').slice(0, 5).join(' / ')}`);
  }
  return { added, total };
}
