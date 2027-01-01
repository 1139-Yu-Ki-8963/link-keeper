#!/usr/bin/env node
// 目的: 実行者が書いた分類の結果 分類の結果.json の形、語彙、URL の抜けを確かめる。
// 引数: "<分類の結果.json のパス>"(同じフォルダの urls.json を使う)
// 読むもの: <一時フォルダのパス>/分類の結果.json と urls.json、docs/リソース蓄積簿.md
// 書くもの: 前の回の added.json と published.json を消す
// 終了コード: 0 は合う。1 は合わない。2 は引数の誤り
import fs from 'node:fs';
import path from 'node:path';
import { COLUMNS, MAX_CATEGORIES, MULTI, fail, normalizeUrl, readJson, readLedger } from './ledger.mjs';

const [file] = process.argv.slice(2);
if (!file) fail('引数が足りない。', 'check-records.mjs "<分類の結果.json のパス>" の形で実行する。', 2);
const tmp = path.dirname(file);
const read = (name) => readJson(path.join(tmp, name));
const records = read('分類の結果.json');
const urls = read('urls.json');
const ledger = readLedger(urls['リポジトリのフォルダ']);
const errors = [];
const articles = records['記事'];
const unreadable = records['読めなかった URL'];
if (!Array.isArray(articles) || !Array.isArray(unreadable)) errors.push('分類の結果.json は、配列の欄「記事」と「読めなかった URL」を持つ。');
else {
  const fresh = urls['新規'].map(normalizeUrl);
  const covered = new Set();
  articles.forEach((a, i) => {
    const at = `記事[${i}]`;
    for (const key of Object.keys(a)) if (!COLUMNS.includes(key) && key !== '分類の迷い') errors.push(`${at}.${key} は決まっていない欄。消す。`);
    for (const key of ['タイトル', 'URL', '説明', '知識区分', '種類']) if (typeof a[key] !== 'string' || !a[key].trim()) errors.push(`${at}.${key} が空。値を書く。`);
    for (const key of ['知識区分', '種類', '取り込み状況']) if (a[key] && !ledger.vocabulary[key]?.includes(a[key])) errors.push(`${at}.${key} の「${a[key]}」は語彙定義にない。`);
    for (const key of MULTI) {
      const values = a[key] ?? [];
      if (!Array.isArray(values)) errors.push(`${at}.${key} は配列にする。`);
      else for (const v of values) if (!ledger.vocabulary[key]?.includes(v)) errors.push(`${at}.${key} の「${v}」は語彙定義にない。`);
    }
    if (a['カテゴリー']?.length > MAX_CATEGORIES) errors.push(`${at}.カテゴリー は ${MAX_CATEGORIES} つまでにする。`);
    const key = normalizeUrl(a.URL);
    if (!fresh.includes(key)) errors.push(`${at}.URL が、新規の URL の一覧にない。`);
    if (covered.has(key)) errors.push(`${at}.URL が 2 回ある。`);
    covered.add(key);
  });
  for (const url of unreadable) {
    const key = normalizeUrl(url);
    if (!fresh.includes(key)) errors.push(`読めなかった URL の「${url}」が、新規の URL の一覧にない。渡された URL を書く。`);
    if (covered.has(key)) errors.push(`${url} が、記事と読めなかった URL の両方にある。`);
    covered.add(key);
  }
  for (const url of urls['新規']) {
    const key = normalizeUrl(url);
    if (!covered.has(key) && !ledger.urls.includes(key)) errors.push(`${url} が、記事にも読めなかった URL にもない。`);
  }
}
if (errors.length) fail(errors.join(' '), '分類の結果.json の指された欄を直す。');
for (const name of ['added.json', 'published.json']) fs.rmSync(path.join(tmp, name), { force: true });
console.log(JSON.stringify({ '登録する件数': articles.length }));
