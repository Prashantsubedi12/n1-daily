// 聴解 audio. Recorded neural-voice clips (tools/audio.mjs → audio/) play first; the device's Japanese
// TTS voice (iOS: Kyoko/Otoya, Android: Google 日本語) is the fallback when a clip is missing.

import { getState } from './store.js';
import { clipId, clipPath, clipsFor } from './clips.js';

export { partsFor, clipsFor } from './clips.js';

const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
const audioSupported = typeof Audio !== 'undefined';
export const supported = ttsSupported || audioSupported;

const FEMALE = /kyoko|o-?ren|nanami|haruka|ayumi|mizuki|sayaka|google/i;
const MALE = /otoya|hattori|ichiro|keita|daichi|naoki|male|男/i;
// macOS ships robotic "fun" voices for every language; never pick them automatically.
const NOVELTY = /eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|albert|bahh|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy/i;
const QUALITY = /enhanced|premium|拡張|プレミアム|natural|neural|online/i;
let voices = [];
let playback = null;

function best(list) {
  return list.find(v => QUALITY.test(v.name)) || list[0] || null;
}

function refresh() {
  if (!ttsSupported) return;
  voices = speechSynthesis.getVoices().filter(v => /^ja([-_]|$)/i.test(v.lang));
}
if (ttsSupported) {
  refresh();
  speechSynthesis.addEventListener?.('voiceschanged', refresh);
}

export function japaneseVoices() {
  refresh();
  return [...voices].sort((a, b) => NOVELTY.test(a.name) - NOVELTY.test(b.name));
}

function cast() {
  const { voiceF, voiceM } = getState().settings;
  const byName = n => voices.find(v => v.name === n);
  const usable = voices.filter(v => !NOVELTY.test(v.name));
  const female = byName(voiceF) || best(usable.filter(v => FEMALE.test(v.name))) || best(usable.filter(v => !MALE.test(v.name))) || voices[0] || null;
  const male = byName(voiceM) || best(usable.filter(v => MALE.test(v.name) && v !== female));
  return {
    F: { voice: female, pitch: 1.05 },
    // With only one voice installed, a lower pitch keeps the two speakers distinguishable.
    M: male ? { voice: male, pitch: 1 } : { voice: female, pitch: 0.7 },
    N: { voice: female, pitch: 1 },
  };
}

// Chrome cuts utterances off after ~15s, so speak sentence by sentence.
function chunks(text) {
  return text.split(/(?<=[。！？!?])/).map(s => s.trim()).filter(Boolean);
}

// parts: [{who: 'F'|'M'|'N', text}]
function speakTTS(parts, callbacks = {}) {
  const { onStart, onEnd, onError } = typeof callbacks === 'function' ? { onEnd: callbacks } : callbacks;
  stop();
  if (!ttsSupported) return false;
  refresh();
  if (!voices.length) return false;
  const roles = cast();
  const rate = getState().settings.rate || 1;
  const utts = [];
  for (const p of parts) {
    const role = roles[p.who] || roles.N;
    for (const c of chunks(p.text)) {
      const u = new SpeechSynthesisUtterance(c);
      u.lang = 'ja-JP';
      if (role.voice) u.voice = role.voice;
      u.pitch = role.pitch;
      u.rate = p.who === 'N' ? rate * 0.95 : rate;
      utts.push(u);
    }
  }
  if (!utts.length) return false;
  const current = { timer: null, started: false, utterances: utts };
  playback = current;
  const finish = (error) => {
    if (playback !== current) return;
    clearTimeout(current.timer);
    playback = null;
    if (error) {
      speechSynthesis.cancel();
      onError?.(error);
    } else onEnd?.();
  };
  const watch = (ms, reason) => {
    clearTimeout(current.timer);
    current.timer = setTimeout(() => finish(reason), ms);
  };
  for (const [i, u] of current.utterances.entries()) {
    u.onstart = () => {
      if (playback !== current) return;
      watch(Math.max(8000, Math.ceil(u.text.length / (u.rate * 3) * 1000) + 4000), 'speech-timeout');
      if (current.started) return;
      current.started = true;
      onStart?.();
    };
    u.onend = () => {
      if (playback !== current) return;
      if (i === current.utterances.length - 1) finish();
      else watch(8000, 'speech-queue-timeout');
    };
    u.onerror = event => finish(event?.error || 'speech-error');
  }
  watch(5000, 'speech-start-timeout');
  try {
    current.utterances.forEach(u => speechSynthesis.speak(u));
  } catch {
    finish('speech-error');
  }
  return true;
}

function stopTTS() {
  clearTimeout(playback?.timer);
  playback = null;
  if (ttsSupported) speechSynthesis.cancel();
}

// ---------------------------------------------------------------------------------------------
// Recorded clips
//
// Clips are fetched by the page and kept in their own Cache Storage bucket (not the service
// worker's versioned cache, so app updates don't throw 30 MB of audio away). Playback uses blob
// URLs on one <audio> element: iOS needs the first play() inside the tap, and media served
// through a service worker breaks Safari's range requests, so the service worker never sees them.

const AUDIO_CACHE = 'n1daily-audio';
const MANIFEST = 'audio/index.json';
// 0.6 s of silence: unlocks the element inside the tap, and is the pause between lines.
const GAP = 'data:audio/mpeg;base64,//NExAAAAANIAAAAAExBTUU0LjBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExFMAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKYAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTQu//NExKwAAANIAAAAADBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NExKwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NExKwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';

let recorded = new Set(); // clip ids listed in audio/index.json
const cached = new Set(); // clip ids already in Cache Storage (playable offline)
let player = null;
let clipRun = null;

const hasCaches = () => typeof caches !== 'undefined';
const url = id => new URL(clipPath(id), document.baseURI).href;
const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;

async function loadManifest() {
  if (!audioSupported || typeof fetch === 'undefined' || typeof document === 'undefined') return;
  const store = hasCaches() ? await caches.open(AUDIO_CACHE).catch(() => null) : null;
  let data = null;
  try {
    const res = await fetch(MANIFEST, { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    data = await res.clone().json();
    await store?.put(new URL(MANIFEST, document.baseURI).href, res);
  } catch {
    const saved = await store?.match(new URL(MANIFEST, document.baseURI).href);
    data = saved ? await saved.json().catch(() => null) : null;
  }
  if (data?.version === 1 && Array.isArray(data.clips)) recorded = new Set(data.clips);
  if (store) {
    for (const req of await store.keys()) {
      const m = req.url.match(/audio\/([a-z0-9]+)\.mp3$/);
      if (m) cached.add(m[1]);
    }
  }
}
export const ready = loadManifest().catch(() => {});

export function audioInfo() {
  return { recorded: recorded.size, cached: [...recorded].filter(id => cached.has(id)).length };
}

async function clipBlob(id) {
  const store = hasCaches() ? await caches.open(AUDIO_CACHE).catch(() => null) : null;
  const hit = await store?.match(url(id));
  if (hit) return hit.blob();
  const res = await fetch(clipPath(id));
  if (!res.ok) throw new Error('clip ' + res.status);
  if (store) {
    await store.put(url(id), res.clone()).catch(() => {});
    cached.add(id);
  }
  return res.blob();
}

// Downloads clips ahead of time so 聴解 works offline (on the train). Returns how many are stored.
// With no ids, downloads every recording in audio/index.json.
export async function prefetch(ids, onProgress) {
  await ready;
  const todo = [...new Set(ids || recorded)].filter(id => recorded.has(id) && !cached.has(id));
  let done = 0;
  const queue = [...todo];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      await clipBlob(id).catch(() => {});
      onProgress?.(++done, todo.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return audioInfo().cached;
}

export function prefetchQuestions(questions) {
  const ids = questions.filter(q => q?.type === 'listening').flatMap(q => clipsFor(q).map(c => c.id));
  if (ids.length) prefetch(ids).catch(() => {});
}

// Plays parts from recordings. Decided synchronously (inside the tap) so the TTS fallback can
// still start in the same gesture when a clip is missing or we're offline without it.
function canPlayClips(ids) {
  if (!audioSupported || !ids.length || !ids.every(id => recorded.has(id))) return false;
  return online() || ids.every(id => cached.has(id));
}

function speakClips(parts, ids, callbacks) {
  const { onStart, onEnd, onError } = callbacks;
  stop();
  player ||= new Audio();
  const audio = player;
  const rate = getState().settings.rate || 1;
  const run = { timer: null, started: false, urls: [], cancelled: false };
  clipRun = run;
  const alive = () => clipRun === run && !run.cancelled;
  const finish = error => {
    if (!alive()) return;
    clearTimeout(run.timer);
    clipRun = null;
    audio.onended = audio.onerror = audio.onplaying = null;
    run.urls.forEach(u => URL.revokeObjectURL(u));
    if (error) {
      // Nothing heard yet: the recordings can't play here, so hand over to the device voice.
      if (!run.started && speakTTS(parts, callbacks)) return;
      onError?.(error);
    } else onEnd?.();
  };
  const watch = (ms, reason) => {
    clearTimeout(run.timer);
    run.timer = setTimeout(() => finish(reason), ms);
  };
  const playSrc = src => {
    audio.src = src;
    audio.defaultPlaybackRate = audio.playbackRate = src === GAP ? 1 : rate;
    const p = audio.play();
    p?.catch?.(err => finish(err?.name || 'audio-play-error'));
  };

  // Unlock the element inside the tap; real clips follow once loaded.
  audio.onended = audio.onerror = audio.onplaying = null;
  playSrc(GAP);
  watch(15000, 'audio-load-timeout');

  Promise.all(ids.map(clipBlob)).then(blobs => {
    if (!alive()) return;
    run.urls = blobs.map(b => URL.createObjectURL(b));
    // Line, pause, line, pause … the gap also gives time to read the choices.
    const queue = [];
    run.urls.forEach((u, i) => {
      queue.push(u);
      if (i < run.urls.length - 1) queue.push(GAP);
    });
    let pos = -1;
    const next = () => {
      if (!alive()) return;
      pos++;
      if (pos >= queue.length) return finish();
      watch(30000, 'audio-stall');
      playSrc(queue[pos]);
    };
    audio.onplaying = () => {
      if (!alive() || run.started || queue[pos] === GAP || pos < 0) return;
      run.started = true;
      onStart?.();
    };
    audio.onended = next;
    audio.onerror = () => finish('audio-error');
    // The unlock gap may still be playing; start the first line when it ends (or now if done).
    if (audio.ended || audio.paused) next();
  }, () => finish('audio-load-error'));
  return true;
}

// parts: [{who: 'F'|'M'|'N', text}] — recordings when every clip exists, device TTS otherwise.
export function speak(parts, callbacks = {}) {
  const cbs = typeof callbacks === 'function' ? { onEnd: callbacks } : callbacks;
  const ids = parts.map(p => clipId(p.who, p.text));
  if (canPlayClips(ids)) return speakClips(parts, ids, cbs);
  return speakTTS(parts, cbs);
}

export function stop() {
  if (clipRun) {
    clipRun.cancelled = true;
    clearTimeout(clipRun.timer);
    clipRun.urls.forEach(u => URL.revokeObjectURL(u));
    clipRun = null;
  }
  if (player) {
    player.onended = player.onerror = player.onplaying = null;
    player.pause();
  }
  stopTTS();
}
