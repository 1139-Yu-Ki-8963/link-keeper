#!/usr/bin/env node
// 目的: 実行者が書いた分類の結果 分類の結果.json の形、語彙、URL の抜けを確かめる。
// 引数: "<分類の結果.json のパス>"(同じフォルダの urls.json を使う)
// 読むもの: <一時フォルダのパス>/分類の結果.json と urls.json、data/links.sql
// 書くもの: 前の回の added.json と published.json を消す
// 終了コード: 0 は合う。1 は合わない。2 は引数の誤り
import fs from 'node:fs';
import path from 'node:path';
import { TEXTS, fail, normalizeUrl, readJson, readLedger } from './ledger.mjs';

const [file] = process.argv.slice(2);
if (!file) fail('引数が足りない。', 'check-records.mjs "<分類の結果.json のパス>" の形で実行する。', 2);
const tmp = path.dirname(file);
const read = (name) => readJson(path.join(tmp, name));
const records = read('分類の結果.json');
const urls = read('urls.json');
const ledger = await readLedger(urls['リポジトリのフォルダ']);
const columns = [...TEXTS, ...ledger.axes.map((a) => a.name)];
const errors = [];
const articles = records['記事'];
const unreadable = records['読めなかった URL'];
if (!Array.isArray(articles) || !Array.isArray(unreadable)) errors.push('分類の結果.json は、配列の欄「記事」と「読めなかった URL」を持つ。');
else {
  const fresh = urls['新規'].map(normalizeUrl);
  const covered = new Set();
  articles.forEach((a, i) => {
    const at = `記事[${i}]`;
    for (const key of Object.keys(a)) if (!columns.includes(key) && key !== '分類の迷い') errors.push(`${at}.${key} は決まっていない欄。消す。`);
    for (const key of ['タイトル', 'URL', '説明']) if (typeof a[key] !== 'string' || !a[key].trim()) errors.push(`${at}.${key} が空。値を書く。`);
    for (const { name, multiple, required, most } of ledger.axes) {
      const value = a[name];
      if (multiple && value !== undefined && !Array.isArray(value)) { errors.push(`${at}.${name} は配列にする。`); continue; }
      if (!multiple && Array.isArray(value)) { errors.push(`${at}.${name} は 1 つの値の文字列にする。`); continue; }
      const values = [value ?? []].flat().filter((v) => v !== '');
      if (required && values.length === 0) errors.push(`${at}.${name} が空。値を書く。`);
      if (most && values.length > most) errors.push(`${at}.${name} は ${most} つまでにする。`);
      if (new Set(values).size !== values.length) errors.push(`${at}.${name} に同じ値が 2 回ある。`);
      for (const v of values) if (!ledger.vocabulary[name].includes(v)) errors.push(`${at}.${name} の「${v}」は語彙にない。`);
    }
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
