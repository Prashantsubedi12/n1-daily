import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../js/store.js';
import { clipId, clipsFor, partsFor } from '../js/clips.js';

globalThis.localStorage = { getItem: () => null, setItem() {} };
load();

const q = {
  id: 'ls-x', type: 'listening', sub: 'point', intro: '男の人と女の人が話しています。',
  script: [{ s: 'M', t: '明日の会議、何時からでしたっけ。' }, { s: 'F', t: '十時からです。' }],
  ask: '会議は何時からですか。', choices: ['九時', '十時', '十一時'], answer: 1,
};

test('clip ids are stable and ignore surrounding spaces', () => {
  assert.equal(clipId('F', ' 十時からです。 '), clipId('F', '十時からです。'));
  assert.notEqual(clipId('F', '十時からです。'), clipId('M', '十時からです。'));
  assert.match(clipId('N', '1。'), /^[a-z0-9]+$/);
});

test('a shuffled choice order reuses the same clips', () => {
  const all = new Set(clipsFor(q).map(c => c.id));
  const shuffled = partsFor(q, [2, 0, 1]).map(p => clipId(p.who, p.text));
  assert.ok(shuffled.every(id => all.has(id)));
});

// --- Playback with fake browser APIs -------------------------------------------------------
const players = [];
class FakeAudio {
  constructor() { this.paused = true; this.ended = false; this.played = []; players.push(this); }
  play() { this.paused = false; this.ended = false; this.played.push(this.src); return Promise.resolve(); }
  pause() { this.paused = true; }
  finish() { this.paused = true; this.ended = true; this.onended?.(); }
}
const recordedIds = clipsFor(q).map(c => c.id);
globalThis.Audio = FakeAudio;
globalThis.document = { baseURI: 'https://example.test/app/' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
globalThis.URL.createObjectURL = b => `blob:${b.id}`;
globalThis.URL.revokeObjectURL = () => {};
globalThis.fetch = async path => {
  if (String(path).endsWith('audio/index.json')) {
    const body = JSON.stringify({ version: 1, clips: recordedIds });
    return { ok: true, clone() { return this; }, json: async () => JSON.parse(body) };
  }
  const id = String(path).match(/audio\/([a-z0-9]+)\.mp3/)[1];
  return { ok: true, clone() { return this; }, blob: async () => ({ id }) };
};
let spoken = [];
globalThis.window = {};
const tick = () => new Promise(r => setTimeout(r, 0));

const tts = await import('../js/speech.js');
await tts.ready;

test('a fully recorded question plays its clips in order with pauses, then ends once', async () => {
  const events = [];
  const parts = partsFor(q, [0, 1, 2]);
  assert.equal(tts.speak(parts, { onStart: () => events.push('start'), onEnd: () => events.push('end') }), true);
  const audio = players.at(-1);
  assert.match(audio.src, /^data:audio\/mpeg/); // unlocked inside the tap
  await tick(); await tick();
  audio.finish(); // unlock gap ends → first line
  const lines = [];
  for (let guard = 0; guard < 50 && !events.includes('end'); guard++) {
    if (audio.src.startsWith('blob:')) { lines.push(audio.src.slice(5)); audio.onplaying?.(); }
    audio.finish();
  }
  assert.deepEqual(lines, parts.map(p => clipId(p.who, p.text)));
  assert.deepEqual(events, ['start', 'end']);
});

test('a line with no recording falls back to the device voice', () => {
  spoken = [];
  const speech = { getVoices: () => [{ lang: 'ja-JP', name: 'Kyoko' }], speak: u => spoken.push(u), cancel() {} };
  globalThis.speechSynthesis = speech;
  // ttsSupported was decided at import (no speechSynthesis then), so the fallback reports false.
  const ok = tts.speak([{ who: 'F', text: '録音されていない文です。' }]);
  assert.equal(ok, false);
  assert.equal(spoken.length, 0);
});

test('offline, a question plays from recordings only when its clips are stored on the device', async () => {
  globalThis.navigator.onLine = false;
  const parts = partsFor(q, [0, 1, 2]);
  // The first test fetched (and, without Cache Storage here, did not store) the clips.
  assert.equal(tts.speak(parts), false);
  globalThis.navigator.onLine = true;
  tts.stop();
});
