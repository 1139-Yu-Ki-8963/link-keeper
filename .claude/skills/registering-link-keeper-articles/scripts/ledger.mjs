#!/usr/bin/env node
// 目的: 資料の DB の読み書き、URL の比較、ビルドを行う部品。ほかのスクリプトが import して使う。
// 引数: なし
// 読むもの: <リポジトリのフォルダ>/data/links.sql、data/schema.sql、scripts/links-db.mjs
// 書くもの: appendAndBuild を呼んだときは、data/links.sql と index.html
// 終了コード: なし(部品)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const LEDGER = 'data/links.sql';
// 分類の欄は DB の軸の名前なので、ここに書かずに DB から読む
export const TEXTS = ['タイトル', 'URL', '説明', 'メモ', 'AIコンテキスト'];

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

const linksDb = (repo) => import(pathToFileURL(path.join(repo, 'scripts', 'links-db.mjs')).href);

export async function readLedger(repo) {
  try {
    const { openLinks, readAxes } = await linksDb(repo);
    const db = openLinks(repo);
    const axes = readAxes(db);
    const urls = db.prepare('SELECT url FROM item ORDER BY id').all().map((r) => normalizeUrl(r.url));
    // 使うのをやめた値は、新しく付けられないので語彙に出さない
    const active = (axis) => axis.terms.filter((t) => !t.retired);
    return {
      axes,
      urls,
      vocabulary: Object.fromEntries(axes.map((a) => [a.name, active(a).map((t) => t.name)])),
      rules: Object.fromEntries(axes.map((a) => [a.name, {
        '必須': a.required === 1,
        '複数の値': a.multiple === 1,
        '親の値': Object.fromEntries(active(a).filter((t) => t.parent).map((t) => [t.name, t.parent])),
        '値の意味': Object.fromEntries(active(a).filter((t) => t.line).map((t) => [t.name, t.line])),
      }])),
    };
  } catch (e) { return fail(`${LEDGER} を読めない(${e.message})。`, 'link-keeper のリポジトリで開き直し、Node.js が 22.13 以上かを確かめてから、もう一度実行する。'); }
}

// 1 つの欄を 1 行で表示するので、改行は空白に置き換える
const line = (value) => String(value ?? '').replace(/\s*[\r\n]+\s*/g, ' ').trim();

export function today() {
  // 見本とテストを毎回同じ中身にするため、日付を環境変数で固定できる
  if (process.env.LEDGER_TODAY) return process.env.LEDGER_TODAY;
  // 利用者は日本にいるので、実行する機械の時計の設定によらず日本の日付を使う
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
}

export async function appendAndBuild(repo, articles) {
  const before = await readLedger(repo);
  const shown = before.axes.filter((a) => a.public).map((a) => a.name);
  const added = articles.filter((a) => !before.urls.includes(normalizeUrl(a.URL)));
  // 追記する行がないときは、同じ中身のファイルを書き直さない
  if (added.length === 0) return { added, total: before.urls.length, axes: shown };
  const files = [LEDGER, 'index.html'].map((f) => path.join(repo, f));
  const old = files.map((f) => (fs.existsSync(f) ? fs.readFileSync(f) : null));
  const total = before.urls.length + added.length;
  try {
    const { addItem, openLinks, saveLinks } = await linksDb(repo);
    const db = openLinks(repo);
    for (const a of added) {
      const terms = Object.fromEntries(before.axes.map((axis) => [axis.id, [a[axis.name] ?? []].flat().filter(Boolean)]));
      addItem(db, { title: line(a['タイトル']), url: line(a.URL), description: line(a['説明']), memo: line(a['メモ']), registered_on: today(), ai_context: a['AIコンテキスト'] ? 1 : 0, terms });
    }
    saveLinks(repo, db);
    // ビルドの件数の行から、埋め込まれた数を取り出して行の数と比べる
    const build = spawnSync('npm', ['run', 'build'], { cwd: repo, encoding: 'utf8' });
    const count = build.stdout?.match(/build 完了: (\d+) 件/);
    if (build.status !== 0 || !count || Number(count[1]) !== total) throw new Error((build.stderr || build.stdout || '').trim().split('\n').slice(0, 5).join(' / '));
  } catch (e) {
    // 失敗した追記を残すと、次の実行が未コミットの変更で止まるので、元に戻す
    files.forEach((f, i) => { if (old[i]) fs.writeFileSync(f, old[i]); });
    throw new Error(`追記かビルドが失敗したか、件数が ${total} 件にならない。追記は元に戻した。${e.message}`);
  }
  return { added, total, axes: shown };
}
