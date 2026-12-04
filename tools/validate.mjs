#!/usr/bin/env node
// Validates every data file listed in data/index.json. Exit code 1 on any error.
// Usage: node tools/validate.mjs

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBankPath, isContentDate } from '../js/data.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');

const TYPES = ['kanji', 'context', 'paraphrase', 'usage', 'grammar', 'order', 'textgrammar', 'reading', 'listening'];
const SUBS = {
  reading: ['short', 'mid', 'long', 'integrated', 'opinion', 'info'],
  listening: ['task', 'point', 'summary', 'response', 'integrated'],
};
const PASSAGE_KINDS = ['short', 'mid', 'long', 'integrated', 'opinion', 'info', 'textgrammar'];

const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);
const str = v => typeof v === 'string' && v.trim().length > 0;

function readJSON(path) {
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('expected an object');
    return value;
  } catch (e) {
    err(path.replace(ROOT + '/', ''), `invalid JSON — ${e.message}`);
    return null;
  }
}

const index = readJSON(join(DATA, 'index.json'));
if (!index) {
  console.error(errors.join('\n'));
  process.exit(1);
}
if (!isContentDate(index.exam) || !isContentDate(index.start) || index.exam < index.start)
  err('index.json', 'needs valid start and exam dates in order');
if (index.version !== 1) err('index.json', 'unsupported index version');
if (!Array.isArray(index.bank) || !index.bank.length || !index.bank.every(isBankPath))
  err('index.json', 'bank must list valid bank/*.json paths');
if (!Array.isArray(index.daily) || !index.daily.every(isContentDate))
  err('index.json', 'daily must list valid YYYY-MM-DD dates');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
if (new Set(index.bank).size !== index.bank.length) err('index.json', 'duplicate bank files');

const files = [...index.bank, ...index.daily.map(d => `daily/${d}.json`)];

// Every file on disk must be listed, or the app will never load it.
for (const dir of ['bank', 'daily']) {
  const p = join(DATA, dir);
  if (!existsSync(p)) continue;
  for (const f of readdirSync(p).filter(f => f.endsWith('.json'))) {
    if (!files.includes(`${dir}/${f}`)) err(`data/${dir}/${f}`, 'exists but is not listed in index.json');
  }
}
const dailies = index.daily;
if (new Set(dailies).size !== dailies.length) err('index.json', 'duplicate daily dates');
if ([...dailies].sort().join() !== dailies.join()) warn('index.json', 'daily dates are not in order');

const qIds = new Set();
const pIds = new Set();
const cardIds = new Set();
const passageUse = Object.create(null);
const counts = {};
const allQuestions = [];
const allPassages = Object.create(null);

for (const f of files) {
  const path = join(DATA, f);
  if (!existsSync(path)) {
    err(`data/${f}`, 'listed in index.json but missing');
    continue;
  }
  const doc = readJSON(path);
  if (!doc) continue;
  const where = `data/${f}`;

  if (f.startsWith('daily/')) {
    const date = f.slice(6, 16);
    if (doc.date !== date) err(where, `date "${doc.date}" does not match file name`);
    if (!str(doc.report)) warn(where, 'no report text');
  }

  if (!Array.isArray(doc.questions) || !doc.questions.length) {
    err(where, 'needs a nonempty questions array');
    continue;
  }
  if (doc.passages !== undefined && !Array.isArray(doc.passages)) {
    err(where, 'passages must be an array');
    continue;
  }
  if (doc.learn !== undefined && (!doc.learn || typeof doc.learn !== 'object' || Array.isArray(doc.learn) ||
      ['grammar', 'vocab'].some(kind => doc.learn[kind] !== undefined && !Array.isArray(doc.learn[kind])))) {
    err(where, 'learn must contain grammar and vocab arrays when present');
    continue;
  }

  for (const p of doc.passages || []) {
    if (!p || typeof p !== 'object') {
      err(where, 'invalid passage entry');
      continue;
    }
    const w = `${where} passage ${p.id}`;
    if (!str(p.id)) err(w, 'missing id');
    else if (pIds.has(p.id)) err(w, 'duplicate passage id');
    pIds.add(p.id);
    allPassages[p.id] = p;
    if (!PASSAGE_KINDS.includes(p.kind)) err(w, `bad kind "${p.kind}"`);
    if (!str(p.text)) err(w, 'empty text');
    if (!Number.isFinite(p.target) || p.target <= 0) err(w, 'target (seconds) must be a positive number');
  }

  for (const q of doc.questions) {
    if (!q || typeof q !== 'object') {
      err(where, 'invalid question entry');
      continue;
    }
    const w = `${where} ${q.id || '(no id)'}`;
    if (!str(q.id)) err(w, 'missing id');
    else if (qIds.has(q.id)) err(w, 'duplicate question id');
    qIds.add(q.id);
    allQuestions.push(q);
    if (!TYPES.includes(q.type)) {
      err(w, `bad type "${q.type}"`);
      continue;
    }
    counts[q.type] = (counts[q.type] || 0) + 1;
    if (SUBS[q.type] && !SUBS[q.type].includes(q.sub)) err(w, `bad sub "${q.sub}" for ${q.type}`);
    if (!['N1', 'N2'].includes(q.level)) err(w, 'level must be N1 or N2');
    if (!Array.isArray(q.tags)) err(w, 'tags must be an array');
    if (!Array.isArray(q.choices)) {
      err(w, 'choices must be an array');
      continue;
    }
    const nChoices = q.type === 'listening' && q.sub === 'response' ? 3 : 4;
    if (q.choices.length !== nChoices) err(w, `needs ${nChoices} choices, has ${q.choices.length}`);
    if (q.choices.some(c => !str(c))) err(w, 'empty choice');
    if (new Set(q.choices).size !== q.choices.length) err(w, 'duplicate choices');
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) err(w, `answer index ${q.answer} out of range`);
    if (!str(q.exp)) err(w, 'missing explanation (exp)');
    if (q.enx !== undefined && !str(q.enx)) err(w, 'enx (English explanation) must be a nonempty string');

    if (q.type === 'listening') {
      if (!Array.isArray(q.script) || !q.script.length) err(w, 'listening needs script');
      else if (q.script.some(l => !l || !['M', 'F', 'N'].includes(l.s) || !str(l.t))) err(w, 'script lines need s (M/F/N) and t');
      if (q.sub !== 'response' && !str(q.ask)) err(w, 'listening needs ask (the spoken question)');
      // v26 本番レベル items must actually be exam-length (data/research/n1-listening-patterns.json).
      if (q.honban && Array.isArray(q.script)) {
        const chars = q.script.reduce((n, l) => n + String(l?.t || '').length, 0);
        const min = { response: 30, task: 380, point: 380, summary: 300, integrated: 450 }[q.sub] || 0;
        if (chars < min) err(w, `honban ${q.sub} script is ${chars} chars, needs ≥ ${min}`);
        if (q.sub === 'summary' && q.printed) err(w, 'honban summary must not be printed (real 概要理解 is audio-only)');
      }
    } else if (!str(q.q)) {
      err(w, 'missing question text (q)');
    }

    if (q.type === 'reading' || q.type === 'textgrammar') {
      if (!str(q.passage)) err(w, `${q.type} needs a passage id`);
      else passageUse[q.passage] = (passageUse[q.passage] || 0) + 1;
    }
    if (q.type === 'order' && str(q.q)) {
      const stars = (q.q.match(/＿★＿/g) || []).length;
      const blanks = (q.q.match(/＿＿/g) || []).length;
      if (stars !== 1 || blanks !== 3) err(w, `order question needs 3 × ＿＿ and 1 × ＿★＿ (found ${blanks} / ${stars})`);
      if (q.order !== undefined) {
        const star = (q.q.match(/＿★＿|＿＿/g) || []).indexOf('＿★＿');
        if (!Array.isArray(q.order) || q.order.length !== q.choices.length ||
            new Set(q.order).size !== q.choices.length ||
            q.order.some(i => !Number.isInteger(i) || i < 0 || i >= q.choices.length)) {
          err(w, 'order must be a permutation of zero-based choice indices');
        } else if (q.order[star] !== q.answer) {
          err(w, 'the choice in the ★ slot must match answer');
        }
      }
    }
    if (q.type === 'kanji' && !/__.+__/.test(q.q)) err(w, 'kanji question must underline the word with __…__');
    if (q.type === 'paraphrase' && !/__.+__/.test(q.q)) err(w, 'paraphrase question must underline the phrase with __…__');
    if (q.type === 'usage' && str(q.q) && !/^\S+$/.test(q.q.trim())) warn(w, 'usage q should be just the target word');
  }

  for (const c of doc.learn?.grammar || []) {
    if (!c || typeof c !== 'object') {
      err(where, 'invalid grammar card entry');
      continue;
    }
    const w = `${where} card ${c.id}`;
    if (!str(c.id) || cardIds.has(c.id)) err(w, 'missing or duplicate card id');
    cardIds.add(c.id);
    if (!str(c.point) || !str(c.ja) || !Array.isArray(c.ex) || !c.ex.length) err(w, 'grammar card needs point, ja, ex[]');
  }
  for (const c of doc.learn?.vocab || []) {
    if (!c || typeof c !== 'object') {
      err(where, 'invalid vocab card entry');
      continue;
    }
    const w = `${where} card ${c.id}`;
    if (!str(c.id) || cardIds.has(c.id)) err(w, 'missing or duplicate card id');
    cardIds.add(c.id);
    if (!str(c.w) || !str(c.r) || !str(c.ja)) err(w, 'vocab card needs w, r, ja');
  }
}

for (const q of allQuestions) {
  if (q.passage && !allPassages[q.passage]) err(q.id, `passage "${q.passage}" not found`);
  if (q.evidence !== undefined) {
    const p = allPassages[q.passage];
    const e = q.evidence;
    if (!e || !str(e.quote) || typeof p?.text !== 'string' || !p.text.includes(e.quote)) {
      err(q.id, 'evidence.quote must be an exact excerpt of the question passage');
      continue;
    }
    if (e.distractors !== undefined &&
        (!e.distractors || typeof e.distractors !== 'object' || Array.isArray(e.distractors) ||
          Object.entries(e.distractors).some(([key, text]) =>
            !/^[0-3]$/.test(key) || !Array.isArray(q.choices) || +key >= q.choices.length ||
            +key === q.answer || !str(text)))) {
      err(q.id, 'evidence.distractors must map incorrect choice indices to explanations');
    }
  }
}
for (const id of Object.keys(allPassages)) {
  if (!passageUse[id]) warn(`passage ${id}`, 'has no questions');
}

// v27 本番+ 読解 (his 12-04 note; data/research/n1-past-patterns.json → readingHonban): exam length or longer,
// and the right answer must be a paraphrase — never a 12-character run copied from the passage.
const READ_MIN = { short: 220, mid: 500, long: 1000, opinion: 1000, integrated: 600, info: 600 };
for (const [id, p] of Object.entries(allPassages)) {
  if (p.honban && typeof p.text === 'string' && p.text.length < (READ_MIN[p.kind] || 0)) {
    err(`passage ${id}`, `honban ${p.kind} passage is ${p.text.length} chars, needs ≥ ${READ_MIN[p.kind]}`);
  }
}
for (const q of allQuestions) {
  const p = allPassages[q.passage];
  if (q.type !== 'reading' || !p?.honban || typeof p.text !== 'string' || !Array.isArray(q.choices)) continue;
  const c = String(q.choices[q.answer] || '').replace(/[。、]/g, '');
  for (let i = 0; i + 12 <= c.length; i++) {
    if (p.text.replace(/[。、]/g, '').includes(c.slice(i, i + 12))) {
      err(q.id, `honban answer copies "${c.slice(i, i + 12)}" from the passage — paraphrase it`);
      break;
    }
  }
}

// Near-duplicate prompts usually mean the generator repeated itself.
const seenQ = new Map();
for (const q of allQuestions) {
  if (!str(q.q) || q.passage) continue;
  const key = q.q.replace(/\s|__|＿|★/g, '');
  if (seenQ.has(key)) warn(q.id, `same question text as ${seenQ.get(key)}`);
  else seenQ.set(key, q.id);
}

console.log(`files: ${files.length}  questions: ${allQuestions.length}  passages: ${Object.keys(allPassages).length}  cards: ${cardIds.size}`);
console.log('by type: ' + Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · '));
if (warnings.length) console.log(`\n${warnings.length} warning(s):\n  ` + warnings.join('\n  '));
if (errors.length) {
  console.error(`\n${errors.length} ERROR(S):\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log('\nOK');
