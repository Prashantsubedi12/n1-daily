#!/usr/bin/env node
// Compares the app's questions with what past N1 tests asked (data/research/n1-past-patterns.json).
//
// 1. Section balance: share of each question type in the app vs on a real test.
// 2. Grammar coverage: for every grammar point seen on a past test, how many grammar / 組み立て /
//    文章の文法 questions and learn cards the app has. Points are matched by reading (kuromoji), so
//    〜を踏まえて and 〜をふまえて count as the same point.
//
// The nightly generator reads the "write next" list and writes new, original questions on those points.
// Usage: node tools/coverage.mjs            report
//        node tools/coverage.mjs --next 10  print only the next 10 points to write (one per line)

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const require = createRequire(import.meta.url);
const kuromoji = require('kuromoji');
const nextArg = process.argv.indexOf('--next');
const NEXT = nextArg > 0 ? Number(process.argv[nextArg + 1] || 10) : 0;

const research = JSON.parse(readFileSync(join(DATA, 'research', 'n1-past-patterns.json'), 'utf8'));
const index = JSON.parse(readFileSync(join(DATA, 'index.json'), 'utf8'));
const files = [...index.bank, ...index.daily.map(d => `daily/${d}.json`)].map(f => join(DATA, f)).filter(existsSync);

const tokenizer = await new Promise((res, rej) =>
  kuromoji.builder({ dicPath: join(ROOT, 'node_modules/kuromoji/dict') }).build((e, t) => (e ? rej(e) : res(t))),
);
const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const read = s => toHira(tokenizer.tokenize(s).map(t => (t.reading && t.reading !== '*' ? t.reading : t.surface_form)).join(''));

// A point's searchable pieces: split alternatives on ・, drop V/N/A slot letters, split on 〜.
// Parentheses give two variants: with their content and without it.
function keysOf(point) {
  const out = [];
  for (const alt of point.split(/[・／]/)) {
    const base = alt.replace(/[VNA]/g, '').replace(/[、]/g, '');
    for (const v of [base.replace(/[（）()]/g, ''), base.replace(/[（(][^）)]*[）)]/g, '')]) {
      const pieces = v.split(/[〜～]/).map(p => read(p.trim())).filter(Boolean);
      if (pieces.length) out.push(pieces);
    }
  }
  return out;
}

// Tag → one string of its reading, with the 〜 slots removed.
const tagKey = t => read(t.replace(/[〜～]/g, ''));

function matches(pointKeys, tag) {
  const k = tagKey(tag);
  return pointKeys.some(pieces => {
    const joined = pieces.join('');
    if (joined.length <= 2) return k === joined; // こと, や, すら … must match exactly
    return pieces.every(p => k.includes(p)) || (k.length > 2 && joined.includes(k));
  });
}

// ---- collect the app's questions and cards
const typeCount = {};
const grammarTags = {};
const cardPoints = [];
let total = 0;
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  for (const q of d.questions || []) {
    total++;
    const t = q.type === 'reading' || q.type === 'listening' ? `${q.type}/${q.sub}` : q.type;
    typeCount[t] = (typeCount[t] || 0) + 1;
    if (['grammar', 'order', 'textgrammar'].includes(q.type)) for (const tag of q.tags || []) grammarTags[tag] = (grammarTags[tag] || 0) + 1;
  }
  for (const c of d.learn?.grammar || []) cardPoints.push(c.point);
}

// ---- 1. section balance
const sections = research.format.sections;
const testTotal = sections.reduce((s, x) => s + x.after, 0);
const testByType = {};
for (const s of sections) testByType[s.type] = (testByType[s.type] || 0) + s.after;
const balance = Object.keys({ ...testByType, ...typeCount }).map(type => {
  const app = (typeCount[type] || 0) / total;
  const test = (testByType[type] || 0) / testTotal;
  return { type, app: typeCount[type] || 0, appPct: app * 100, testPct: test * 100, gap: (app - test) * 100 };
});

// ---- 2. grammar coverage
const confirmed = new Map(); // point → sessions it is documented in
for (const [session, s] of Object.entries(research.sessions)) for (const g of s.grammar || []) {
  if (!confirmed.has(g)) confirmed.set(g, []);
  confirmed.get(g).push(session);
}
for (const r of research.recurring) for (const p of r.point.split('／')) {
  if (!confirmed.has(p)) confirmed.set(p, []);
  for (const s of r.seen) if (!confirmed.get(p).includes(s)) confirmed.get(p).push(s);
}
const SKIP = /文章の文法|^何も|^無理に/; // labels, not grammar points
const points = [];
for (const [p, seen] of confirmed) if (!SKIP.test(p)) points.push({ point: p, seen, tier: seen.length > 1 ? 'A' : 'B' });
const already = points.map(p => keysOf(p.point));
for (const p of research.grammarOnPastTests) {
  const keys = keysOf(p);
  // skip if a session-confirmed point already covers it
  if (already.some(k => k.some(a => keys.some(b => a.join('') === b.join(''))))) continue;
  points.push({ point: p, seen: [], tier: 'C' });
}
for (const p of points) {
  const keys = keysOf(p.point);
  p.questions = Object.entries(grammarTags).filter(([t]) => matches(keys, t)).reduce((s, [, n]) => s + n, 0);
  p.cards = cardPoints.filter(c => matches(keys, c)).length;
}
const tierRank = { A: 0, B: 1, C: 2 };
const next = points
  .filter(p => p.questions < 3)
  .sort((a, b) => a.questions - b.questions || tierRank[a.tier] - tierRank[b.tier]);

if (NEXT) {
  for (const p of next.slice(0, NEXT)) console.log(p.point);
  process.exit(0);
}

const pct = n => `${n.toFixed(1)}%`.padStart(6);
console.log(`N1 past-test coverage — ${total} questions, ${points.length} past-test grammar points\n`);
console.log('1. Section balance (app share vs share on a real test since 2022-12)');
for (const b of balance.sort((a, b) => a.gap - b.gap)) {
  const flag = b.gap < -2 ? '  ← too few' : b.gap > 4 ? '  (more than the test)' : '';
  console.log(`   ${b.type.padEnd(22)} app ${String(b.app).padStart(4)} ${pct(b.appPct)}   test ${pct(b.testPct)}${flag}`);
}
const covered = points.filter(p => p.questions >= 3).length;
const none = points.filter(p => p.questions === 0).length;
console.log(`\n2. Grammar: ${covered}/${points.length} past-test points have 3+ questions; ${none} have none.`);
console.log('   Tier A = seen on 2+ documented sessions, B = one documented session, C = on the past-test list (session unknown)');
console.log(`\n   Write next (fewest questions first, then tier): ${next.length} points`);
for (const p of next.slice(0, 40)) {
  console.log(`   [${p.tier}] ${p.point.padEnd(28)} ${p.questions} Q, ${p.cards} card${p.seen.length ? `   seen ${p.seen.join(', ')}` : ''}`);
}
if (next.length > 40) console.log(`   … and ${next.length - 40} more`);
