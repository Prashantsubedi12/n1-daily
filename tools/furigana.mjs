#!/usr/bin/env node
// Adds furigana to every explanation: writes `expR`, a copy of `exp` with readings as {漢字|かんじ}.
// The app turns that into <ruby> when 設定 → 解説にふりがな is on (default).
//
// Readings come from kuromoji (a Japanese morphological analyzer, offline, no account). It is right
// for ordinary words; rare names and some grammar notation can get a wrong reading, so a question
// can carry a hand-fixed `expR` — the tool never overwrites an `expR` whose plain text still matches
// `exp`. Re-run after editing explanations; it only touches questions whose `expR` is missing or stale.
//
// Usage: node tools/furigana.mjs           annotate data/bank/*.json and data/daily/*.json
//        node tools/furigana.mjs --check   exit 1 if any explanation lacks current furigana

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const CHECK = process.argv.includes('--check');
const require = createRequire(import.meta.url);
const kuromoji = require('kuromoji');

const KANJI = /[㐀-鿿豈-﫿々〆ヶ]/;
const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

// The plain text of an annotated string — used to tell whether expR still matches exp.
export const plainOf = r => r.replace(/\{([^|{}]+)\|[^{}]*\}/g, '$1');

// Splits a word into kanji runs and kana, and gives each kanji run its part of the reading.
// 取り扱い/とりあつかい → {取|と}り{扱|あつか}い. Falls back to the whole word if it can't align.
function rubyWord(surface, reading) {
  const parts = surface.match(/[㐀-鿿豈-﫿々〆ヶ]+|[^㐀-鿿豈-﫿々〆ヶ]+/g);
  const re = new RegExp('^' + parts.map(p => (KANJI.test(p) ? '(.+?)' : toHira(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$');
  const m = reading.match(re);
  if (!m) return `{${surface}|${reading}}`;
  let i = 1;
  return parts.map(p => (KANJI.test(p) ? `{${p}|${m[i++]}}` : p)).join('');
}

export function annotate(tokenizer, text) {
  let out = '';
  for (const t of tokenizer.tokenize(text)) {
    const s = t.surface_form;
    if (!KANJI.test(s) || !t.reading || t.reading === '*') {
      out += s;
      continue;
    }
    const reading = toHira(t.reading);
    out += reading === s ? s : rubyWord(s, reading);
  }
  return out;
}

// Inserts or replaces `"expR": …` right after this question's `"exp": …`,
// in the file's own spacing (bank files use `"k": v`, daily files `"k":v`).
function putExpR(raw, q, expR, path) {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const idAt = raw.search(new RegExp(`"id"\\s*:\\s*${esc(JSON.stringify(q.id))}`));
  const expRe = new RegExp(`"exp"(\\s*):(\\s*)${esc(JSON.stringify(q.exp))}`, 'g');
  // Key order differs between files (id first or last), so take the match nearest the id.
  const m = [...raw.matchAll(expRe)].sort((a, b) => Math.abs(a.index - idAt) - Math.abs(b.index - idAt))[0];
  if (idAt < 0 || !m) throw new Error(`${path}: can't find the explanation of ${q.id}`);
  const end = m.index + m[0].length;
  const old = raw.slice(end).match(/^,\s*"expR"\s*:\s*"(?:[^"\\]|\\.)*"/);
  const sep = raw.slice(end).match(/^,(\s*)/)?.[1] ?? ' ';
  const value = `,${sep.includes('\n') ? ' ' : sep}"expR"${m[1]}:${m[2]}${JSON.stringify(expR)}`;
  return raw.slice(0, end) + value + raw.slice(end + (old ? old[0].length : 0));
}

function build() {
  return new Promise((resolve, reject) =>
    kuromoji.builder({ dicPath: join(ROOT, 'node_modules/kuromoji/dict') }).build((err, tk) => (err ? reject(err) : resolve(tk))),
  );
}

function files() {
  const index = JSON.parse(readFileSync(join(DATA, 'index.json'), 'utf8'));
  return [...index.bank, ...index.daily.map(d => `daily/${d}.json`)].map(f => join(DATA, f)).filter(existsSync);
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] || '').href;
if (isMain) {
  const tokenizer = CHECK ? null : await build();
  let stale = 0;
  let written = 0;
  for (const path of files()) {
    let raw = readFileSync(path, 'utf8');
    const data = JSON.parse(raw);
    let changed = false;
    for (const q of data.questions || []) {
      if (!q.exp) continue;
      if (q.expR && plainOf(q.expR) === q.exp) continue;
      stale++;
      if (CHECK) continue;
      raw = putExpR(raw, q, annotate(tokenizer, q.exp), path);
      changed = true;
    }
    if (changed) {
      // The files are hand-formatted (one line per object); edit the text so the layout stays.
      const check = JSON.parse(raw);
      if (check.questions.length !== data.questions.length) throw new Error(`${path}: question count changed`);
      writeFileSync(path, raw);
      written++;
    }
  }
  console.log(CHECK ? `furigana: ${stale} explanation(s) missing or stale` : `furigana: annotated ${stale} explanation(s) in ${written} file(s)`);
  if (CHECK && stale) process.exit(1);
}
