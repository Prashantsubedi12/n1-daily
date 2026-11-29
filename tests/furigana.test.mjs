import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ruby, expHTML } from '../js/util.js';
import { plainOf } from '../tools/furigana.mjs';

test('furigana markup becomes ruby after escaping', () => {
  assert.equal(ruby('{取|と}り{扱|あつか}い'), '<ruby>取<rt>と</rt></ruby>り<ruby>扱<rt>あつか</rt></ruby>い');
  const q = { exp: '当然<b>', expR: '{当然|とうぜん}<b>' };
  assert.equal(expHTML(q), '<ruby>当然<rt>とうぜん</rt></ruby>&lt;b&gt;');
  assert.equal(expHTML(q, false), '当然&lt;b&gt;');
  assert.equal(expHTML({ exp: '漢字' }), '漢字');
});

test('the plain text of an annotation equals the explanation', () => {
  assert.equal(plainOf('{遺憾|いかん}＝いかん。「{遺|い}」'), '遺憾＝いかん。「遺」');
});
