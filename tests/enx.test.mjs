import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEnx, putEnx } from '../tools/enx.mjs';

test('checkEnx accepts a real English explanation and rejects glosses, markup and Japanese', () => {
  assert.equal(checkEnx('〜まみれ means covered all over in something dirty, like 泥まみれ (covered in mud).'), null);
  assert.match(checkEnx('covered in'), /length/);
  assert.match(checkEnx('This is <b>bold</b> and long enough to pass the length check.'), /markup/);
  assert.match(checkEnx('これは日本語だけで書かれた説明なので英語の説明としては使えません。ちゃんと英語で書いてください。'), /English/);
});

test('putEnx inserts after expR in both file spacings and replaces an old value', () => {
  const q = { id: 'x-1', exp: '説明', expR: '{説明|せつめい}' };
  const compact = '{"questions":[{"id":"x-1","exp":"説明","expR":"{説明|せつめい}","en":"e"}]}';
  const once = putEnx(compact, q, 'An English explanation that is long enough.');
  assert.equal(JSON.parse(once).questions[0].enx, 'An English explanation that is long enough.');
  const twice = putEnx(once, q, 'A second English explanation, also long enough.');
  assert.equal(JSON.parse(twice).questions[0].enx, 'A second English explanation, also long enough.');
  assert.equal((twice.match(/"enx"/g) || []).length, 1);
  const spaced = '{ "questions": [ { "id": "x-1", "exp": "説明", "expR": "{説明|せつめい}", "en": "e" } ] }';
  assert.match(putEnx(spaced, q, 'An English explanation that is long enough.'), /"expR": "\{説明\|せつめい\}", "enx": "An English/);
});

test('every question in the bank has a short English line and a valid English explanation', async () => {
  const { readFileSync } = await import('node:fs');
  const data = new URL('../data/', import.meta.url);
  const index = JSON.parse(readFileSync(new URL('index.json', data), 'utf8'));
  const files = [...index.bank, ...index.daily.map(d => `daily/${d}.json`)];
  const problems = [];
  let n = 0;
  for (const f of files) {
    for (const q of JSON.parse(readFileSync(new URL(f, data), 'utf8')).questions) {
      n++;
      if (typeof q.en !== 'string' || !q.en.trim()) problems.push(`${f} ${q.id}: no en`);
      if (q.enx === undefined) problems.push(`${f} ${q.id}: no enx`);
      else if (checkEnx(q.enx)) problems.push(`${f} ${q.id}: ${checkEnx(q.enx)}`);
    }
  }
  assert.ok(n > 0, 'no questions found');
  assert.deepEqual(problems, [], `${problems.length} question(s) without valid English:\n${problems.slice(0, 20).join('\n')}`);
});
