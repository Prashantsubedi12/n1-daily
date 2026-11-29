import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../js/store.js';

globalThis.localStorage = { getItem: () => null, setItem() {} };
load();
const { tr, english } = await import('../js/i18n.js');

test('English is the default menu language', () => {
  assert.equal(english(), true);
});

test('menu labels and numbered labels translate', () => {
  assert.equal(tr('ホーム'), 'Home');
  assert.equal(tr(' 15問 '), '15 Qs');
  assert.equal(tr('読解・約3分'), 'Reading · ~3 min');
  assert.equal(tr('問題5 文法形式の判断'), 'Part 5 · Grammar form');
  assert.equal(tr('× 不正解 — 正解は 2'), '× Wrong — the answer is 2');
  assert.equal(tr('おはよう！ あと3問で目標達成！'), 'Good morning! 3 more to reach your goal!');
});

test('anything not in the table stays as it is (study content is never guessed)', () => {
  assert.equal(tr('彼は医者だけあって、患者の気持ちがよくわかる。'), undefined);
  assert.equal(tr('Already English'), undefined);
});
