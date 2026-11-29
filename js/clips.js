// Recorded 聴解 audio: which spoken parts a listening question has, and the file name of each.
// Shared by the app (js/speech.js) and the generator (tools/audio.mjs), so both always agree.
// Pure functions only — no DOM, no storage.

// 53-bit string hash (cyrb53). Stable across browsers and Node.
function hash(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

// One recorded clip per (speaker, sentence). Same line in two questions = one file.
export function clipId(who, text) {
  return hash(`${who}|${text.trim()}`).toString(36);
}

export const clipPath = id => `audio/${id}.mp3`;

// The spoken sequence for a listening question, in test order.
// Choice numbers are their own parts so a shuffled order reuses the same clips.
export function partsFor(q, order) {
  const parts = [];
  const other = s => (s === 'M' ? 'F' : 'M');
  if (q.sub === 'response') {
    for (const l of q.script) parts.push({ who: l.s, text: l.t });
    const responder = other(q.script[q.script.length - 1].s);
    order.forEach((orig, i) => {
      parts.push({ who: 'N', text: `${i + 1}。` });
      parts.push({ who: responder, text: q.choices[orig] });
    });
    return parts;
  }
  if (q.intro) parts.push({ who: 'N', text: q.intro });
  for (const l of q.script) parts.push({ who: l.s, text: l.t });
  if (q.ask) parts.push({ who: 'N', text: q.ask });
  if (!q.printed) {
    order.forEach((orig, i) => {
      parts.push({ who: 'N', text: `${i + 1}。` });
      parts.push({ who: 'N', text: q.choices[orig] });
    });
  }
  return parts;
}

// Every clip a question can ever need, whatever order its choices are shown in.
export function clipsFor(q) {
  const order = q.choices.map((_, i) => i);
  return partsFor(q, order).map(p => ({ ...p, id: clipId(p.who, p.text) }));
}

// Lines spoken outside the quiz (設定 → 音声テスト) that should also be recorded.
export const EXTRA_PARTS = [
  { who: 'F', text: '来週の会議の資料、もう準備できましたか。' },
  { who: 'M', text: 'ええ、昨日のうちに仕上げておきました。' },
];
