// Sends this device's study record to the repo's `progress` branch (one file per day per device)
// so the nightly question generator and improver can read it.
//
// Normal setup: every device types the same 同期キー (sync key) once, and api/sync.js on Vercel
// writes with the one GitHub token kept in Vercel's environment. No device holds a GitHub token,
// so nothing on a phone can expire or be invalidated by regenerating a token elsewhere.
// Fallback: a device may still hold its own GitHub token (the old way); it is used only when no
// key is set, or when the server isn't set up yet.
//
// The key, token and sync bookkeeping live under their own localStorage key, never inside the
// progress state, so backups stay secret-free and a backup import can't overwrite them.

import { getState, APP_VERSION } from './store.js';

const API = 'https://api.github.com';
const KEY = 'n1daily.sync';
const DEFAULTS = { key: '', token: '', repo: 'Prashantsubedi12/n1-daily', branch: 'progress', hashes: {}, shas: {}, last: 0, error: '' };

// Same-origin on the Vercel address; the github.io copy (and tests) call the Vercel address.
export const RELAY =
  typeof location !== 'undefined' && /\.vercel\.app$/.test(location.hostname) ? '/api/sync' : 'https://n1-daily.vercel.app/api/sync';

let conf = null;

function cfg() {
  if (conf) return conf;
  try {
    conf = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    conf = { ...DEFAULTS };
  }
  return conf;
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg()));
  } catch {
    // Sync still works this session; it just re-sends next time.
  }
}

export function syncInfo() {
  const c = cfg();
  return { configured: !!(c.key || c.token), key: !!c.key, token: !!c.token, last: c.last, error: c.error };
}

// Pasted secrets often carry spaces, line breaks or invisible characters (iOS copy, password apps).
export function clean(v) {
  return String(v || '').replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, '');
}

export function setKey(key) {
  const c = cfg();
  key = String(key || '').trim();
  if (c.key === key) return;
  c.key = key;
  c.error = '';
  persist();
}

export function hasKey() {
  return !!cfg().key;
}

export function setToken(token) {
  const c = cfg();
  token = clean(token);
  if (c.token === token) return;
  c.token = token;
  c.error = '';
  persist();
}

export function hasToken() {
  return !!cfg().token;
}

// True when this device can send at all (key or old-style token).
export function isSetUp() {
  const c = cfg();
  return !!(c.key || c.token);
}

// A link that sets this device's key on another device in one tap. The key rides in the #hash,
// which browsers never send to any server.
export function pairLink(base) {
  const k = cfg().key;
  return k ? `${base}#pair=${encodeURIComponent(k)}` : '';
}

// Called on boot: `…/#pair=KEY` saves the key and returns true so the app can drop the hash.
export function pairFromHash(hash) {
  const m = /^#pair=(.+)$/.exec(hash || '');
  if (!m) return false;
  let key = m[1];
  try {
    key = decodeURIComponent(key);
  } catch {}
  setKey(key);
  return !!cfg().key;
}

function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function gh(path, opts = {}) {
  return fetch(API + path, {
    ...opts,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg().token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

const NOT_SET = '未設定：設定で同期キーを入れてください';

// Turns a failed GitHub response into a Japanese hint about which token setting is wrong.
async function explain(res) {
  let detail = '';
  try {
    detail = (await res.json()).message || '';
  } catch {}
  if (res.status === 401) return '認証エラー：トークンが無効か期限切れです。作り直してください';
  // GitHub answers 403 or 404 both when the repo isn't selected and when Contents is read-only.
  if (res.status === 403 || res.status === 404)
    return `書き込み不可（${res.status}）：トークンの Repository access で n1-daily を選び、Contents を「Read and write」にしてください`;
  return `エラー ${res.status} ${detail}`;
}

async function currentSha(path) {
  const { repo, branch } = cfg();
  const r = await gh(`/repos/${repo}/contents/${path}?ref=${branch}`);
  return r.ok ? (await r.json()).sha : undefined;
}

function put(path, message, text, sha) {
  const { repo, branch } = cfg();
  return gh(`/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: b64encode(text), branch, ...(sha ? { sha } : {}) }),
  });
}

// Asks api/sync.js to write the file with the server's token.
async function relayPut(path, message, text, sha) {
  const r = await fetch(RELAY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sync-Key': cfg().key },
    body: JSON.stringify({ path, message, text, ...(sha ? { sha } : {}) }),
  });
  let data = {};
  try {
    data = await r.json();
  } catch {}
  return { status: r.status, data };
}

function relayError({ status, data }) {
  if (data.code === 'key') return '同期キーが違います：Vercel の SYNC_KEY と同じ合言葉を入れてください';
  if (data.code === 'server-token')
    return `サーバーのGitHubトークンが無効です（${data.status}）：Vercel の GITHUB_TOKEN を作り直してください（端末側は何もしなくてOK）`;
  if (data.code === 'unconfigured') return 'サーバー未設定：Vercel に GITHUB_TOKEN と SYNC_KEY を入れてください';
  return `エラー ${status} ${data.message || ''}`.trim();
}

// Writes one file under progress/ and returns its new sha, or throws with a Japanese hint.
// With a key, the server writes; with only a token (or a server that isn't set up yet), the device does.
async function write(path, message, text, sha) {
  const c = cfg();
  if (c.key) {
    let r;
    try {
      r = await relayPut(path, message, text, sha);
    } catch (e) {
      if (!c.token) throw e;
      r = null; // relay unreachable: fall back to this device's own token below
    }
    if (r && r.status === 200 && r.data.sha) return r.data.sha;
    const serverMissing = !r || r.status === 404 || r.data.code === 'unconfigured';
    if (!(serverMissing && c.token)) throw new Error(relayError(r));
  }
  if (!c.token) throw new Error(NOT_SET);
  let res = await put(path, message, text, sha);
  if (res.status === 409 || res.status === 422) {
    // Our stored sha is stale or missing (e.g. after v13 cleared it) — fetch the current one and retry once.
    res = await put(path, message, text, await currentSha(path));
  }
  if (!res.ok) throw new Error(await explain(res));
  return (await res.json()).content.sha;
}

// The repo is public, so reading proves nothing — only a real write shows sync works.
export async function testConnection() {
  if (!isSetUp()) return NOT_SET;
  const path = `progress/.ping-${getState().deviceId}`;
  try {
    // The relay finds the current sha itself; the token path needs it up front.
    await write(path, 'sync test', new Date().toISOString(), hasKey() ? undefined : await currentSha(path));
  } catch (e) {
    return e instanceof TypeError ? `通信エラー：${e.message}` : e.message;
  }
  return 'OK：書き込みできます';
}

// Everything recorded on one day on this device: answers, app events, notes and 覚えた cards.
function dayRecord(date) {
  const st = getState();
  return {
    attempts: st.log.filter(e => e.d === date),
    events: st.events.filter(e => e.d === date),
    feedback: st.feedback.filter(f => f.d === date),
    learned: Object.keys(st.learned).filter(id => st.learned[id] === date),
  };
}

// Cheap fingerprint so edits (⚑ notes, lucky marks, unchecking a card) re-send the day, not just new rows.
function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return `${str.length}:${h >>> 0}`;
}

function days() {
  const st = getState();
  const dates = new Set([...st.log, ...st.events, ...st.feedback].map(e => e.d));
  for (const d of Object.values(st.learned)) dates.add(d);
  for (const d of Object.keys(cfg().hashes)) dates.add(d); // a day whose cards were all unchecked
  return [...dates].sort();
}

function pending() {
  const { hashes } = cfg();
  return days()
    .map(d => [d, JSON.stringify(dayRecord(d))])
    .filter(([d, json]) => hashes[d] !== hash(json));
}

export function hasPending() {
  return isSetUp() && pending().length > 0;
}

async function putDay(date, json) {
  const c = cfg();
  const st = getState();
  const path = `progress/${date}_${st.deviceId}.json`;
  const rec = JSON.parse(json);
  const body = JSON.stringify({ device: st.deviceId, date, app: APP_VERSION, ...rec });
  const message = `progress ${date} (${rec.attempts.length})`;
  c.shas[date] = await write(path, message, body, c.shas[date]);
  c.hashes[date] = hash(json);
  persist();
}

let running = null;

export function syncNow() {
  if (!isSetUp()) return Promise.resolve({ ok: false, msg: NOT_SET });
  if (running) return running;
  if (!navigator.onLine) return Promise.resolve({ ok: false, msg: 'オフライン：つながったら自動で送ります' });
  running = (async () => {
    const c = cfg();
    try {
      const todo = pending();
      for (const [d, json] of todo) await putDay(d, json);
      c.last = Date.now();
      c.error = '';
      persist();
      const n = getState().log.length;
      return { ok: true, msg: todo.length ? `${todo.length}日分を送信しました（この端末の解答 ${n}問）` : `最新です（この端末の解答 ${n}問）` };
    } catch (e) {
      // fetch itself throws (iOS: "Load failed") when the request never reached the server.
      c.error = e instanceof TypeError ? `通信エラー：${e.message}` : e.message;
      persist();
      return { ok: false, msg: c.error };
    }
  })();
  // Cleared after assignment: with nothing to send the body finishes synchronously, and a
  // `finally` inside it would run before `running` is set and leave it stuck forever.
  running.finally(() => {
    running = null;
  });
  return running;
}

let timer = 0;

// Called after anything that records study; batches bursts of answers into one send.
export function syncSoon(delay = 1500) {
  if (!isSetUp()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (hasPending()) syncNow();
  }, delay);
}
