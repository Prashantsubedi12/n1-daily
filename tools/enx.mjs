#!/usr/bin/env node
// English explanations (`enx`): a full English version of each question's 解説, shown under the Japanese one
// when 設定 → 解説に英語の補足を表示 is on. Written gradually by the nightly run, his mistakes first.
//
// Usage: node tools/enx.mjs --next 30        JSON of the next 30 questions that need one (mistakes first)
//        node tools/enx.mjs --apply file.json  insert [{ "id": "...", "enx": "..." }] into the data files
//        node tools/enx.mjs --check            counts only
//
// Order of --next: questions he answered wrong (most recent first) → questions he answered right slowly or
// marked まぐれ → newest daily sets → banks. Mistakes come from origin/progress (run `git fetch origin progress`).

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const arg = k => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};

// Valid enx: plain English, a real explanation (not a one-word gloss).
export function checkEnx(s) {
  if (typeof s !== 'string') return 'not a string';
  if (s.length < 40 || s.length > 700) return `length ${s.length} (want 40–700)`;
  if (/[<>{}]/.test(s)) return 'contains markup';
  const ascii = s.replace(/[^\x20-\x7e]/g, '').length / s.length;
  if (ascii < 0.7) return 'mostly not English';
  return null;
}

// Inserts or replaces `"enx": …` after the question's expR (or exp), keeping the file's own spacing.
export function putEnx(raw, q, enx) {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const idAt = raw.search(new RegExp(`"id"\\s*:\\s*${esc(JSON.stringify(q.id))}`));
  const key = q.expR ? 'expR' : 'exp';
  const re = new RegExp(`"${key}"(\\s*):(\\s*)${esc(JSON.stringify(q[key]))}`, 'g');
  const m = [...raw.matchAll(re)].sort((a, b) => Math.abs(a.index - idAt) - Math.abs(b.index - idAt))[0];
  if (idAt < 0 || !m) throw new Error(`can't find the explanation of ${q.id}`);
  const end = m.index + m[0].length;
  const old = raw.slice(end).match(/^,\s*"enx"\s*:\s*"(?:[^"\\]|\\.)*"/);
  const sep = raw.slice(end).match(/^,(\s*)/)?.[1] ?? ' ';
  const value = `,${sep.includes('\n') ? ' ' : sep}"enx"${m[1]}:${m[2]}${JSON.stringify(enx)}`;
  return raw.slice(0, end) + value + raw.slice(end + (old ? old[0].length : 0));
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] || '').href;
if (isMain) await main();

async function main() {
const index = JSON.parse(readFileSync(join(DATA, 'index.json'), 'utf8'));
const rel = [...index.daily.map(d => `daily/${d}.json`).reverse(), ...index.bank]; // newest daily first
const Q = new Map();
const P = {};
for (const f of rel) {
  const path = join(DATA, f);
  if (!existsSync(path)) continue;
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  for (const p of doc.passages || []) P[p.id] = p;
  for (const q of doc.questions || []) Q.set(q.id, { q, file: f });
}

function attempts() {
  try {
    const names = execFileSync('git', ['ls-tree', '-r', '--name-only', 'origin/progress', '--', 'progress/'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(n => n.endsWith('.json'));
    const docs = names.map(n => JSON.parse(execFileSync('git', ['show', `origin/progress:${n}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 })));
    return docs.flatMap(d => d.attempts || []).sort((a, b) => b.t - a.t); // newest first
  } catch {
    console.error('(no origin/progress — ordering without his answers)');
    return [];
  }
}

function priority() {
  const seen = new Set();
  const out = [];
  const add = id => {
    if (!seen.has(id) && Q.has(id) && Q.get(id).q.exp && !Q.get(id).q.enx) out.push(id);
    seen.add(id);
  };
  const log = attempts();
  for (const a of log) if (!a.ok) add(a.id);
  for (const a of log) if (a.ok && (a.lk || a.ms > 60000)) add(a.id);
  for (const id of Q.keys()) add(id);
  return out;
}

// What the writer needs to explain a question well, and nothing else.
function brief(id) {
  const { q, file } = Q.get(id);
  const b = { id, file, type: q.sub ? `${q.type}/${q.sub}` : q.type, tags: q.tags };
  if (q.passage && P[q.passage]) b.passage = P[q.passage].text;
  for (const k of ['intro', 'script', 'ask', 'q']) if (q[k] !== undefined) b[k] = q[k];
  Object.assign(b, { choices: q.choices, answer: q.answer, exp: q.exp, en: q.en });
  if (q.order) b.order = q.order;
  return b;
}

const all = [...Q.values()].filter(x => x.q.exp);
const done = all.filter(x => x.q.enx).length;

if (process.argv.includes('--check')) {
  console.log(`enx: ${done}/${all.length} explanations have English (${priority().length} to go)`);
  for (const x of all) if (x.q.enx && checkEnx(x.q.enx)) console.log(`  bad enx in ${x.q.id}: ${checkEnx(x.q.enx)}`);
  return;
}

const n = Number(arg('--next'));
if (n) {
  console.log(JSON.stringify(priority().slice(0, n).map(brief), null, 1));
  return;
}

const apply = arg('--apply');
if (apply) {
  const items = JSON.parse(readFileSync(apply, 'utf8'));
  const byFile = {};
  const errors = [];
  for (const { id, enx } of items) {
    if (!Q.has(id)) errors.push(`${id}: no such question`);
    else if (checkEnx(enx)) errors.push(`${id}: ${checkEnx(enx)}`);
    else (byFile[Q.get(id).file] ||= []).push({ q: Q.get(id).q, enx: enx.trim() });
  }
  if (errors.length) {
    console.error(`not applied:\n  ${errors.join('\n  ')}`);
    process.exit(1);
  }
  for (const [f, list] of Object.entries(byFile)) {
    const path = join(DATA, f);
    let raw = readFileSync(path, 'utf8');
    for (const { q, enx } of list) raw = putEnx(raw, q, enx);
    const check = JSON.parse(raw);
    for (const { q, enx } of list) if (check.questions.find(x => x.id === q.id)?.enx !== enx) throw new Error(`${f}: ${q.id} not written`);
    writeFileSync(path, raw);
  }
  console.log(`enx: wrote ${items.length} in ${Object.keys(byFile).length} file(s); now ${done + items.length}/${all.length}`);
  return;
}

console.log('Usage: node tools/enx.mjs --next N | --apply file.json | --check');
}
