import assert from 'node:assert/strict';
import { test } from 'node:test';

// Sync with a 同期キー: the device talks only to api/sync.js, never to GitHub with its own token.
const files = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: k => files.get(k) ?? null, setItem: (k, v) => files.set(k, v), removeItem: k => files.delete(k) },
});
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });

const relay = [];
const github = [];
let relayReply = null; // { status, body } to force once
let relayDown = false;
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.startsWith('https://api.github.com/')) {
    github.push({ url, method: opts.method || 'GET', auth: opts.headers.Authorization });
    if (opts.method !== 'PUT') return new Response('{}', { status: 404 });
    return Response.json({ content: { sha: `gh${github.length}` } }, { status: 201 });
  }
  assert.equal(url, 'https://n1-daily.vercel.app/api/sync');
  if (relayDown) throw new TypeError('Load failed');
  if (relayReply) {
    const r = relayReply;
    relayReply = null;
    return Response.json(r.body, { status: r.status });
  }
  relay.push({ key: opts.headers['X-Sync-Key'], body: JSON.parse(opts.body) });
  return Response.json({ ok: true, sha: `r${relay.length}` });
};

const store = await import('../js/store.js');
const sync = await import('../js/sync.js');
store.load();

test('a key alone sets sync up, and neither key nor token enters the backup', () => {
  assert.equal(sync.isSetUp(), false);
  sync.setKey('  my passphrase ');
  assert.equal(sync.isSetUp(), true);
  assert.equal(sync.syncInfo().key, true);
  assert.ok(!store.backupJSON().includes('my passphrase'));
});

test('sends the day file to the server with the key, not to GitHub', async () => {
  store.recordAttempt({ id: 'bank-1', ok: false, ch: 1, ms: 900 });
  const r = await sync.syncNow();
  assert.equal(r.ok, true, r.msg);
  assert.equal(github.length, 0);
  assert.equal(relay.length, 1);
  assert.equal(relay[0].key, 'my passphrase');
  assert.equal(relay[0].body.path, `progress/${store.todayStr()}_${store.getState().deviceId}.json`);
  assert.equal(JSON.parse(relay[0].body.text).attempts.length, 1);
  // The returned sha is kept and sent with the next edit of that day.
  store.recordAttempt({ id: 'bank-2', ok: true, ch: 0, ms: 700 });
  await sync.syncNow();
  assert.equal(relay[1].body.sha, 'r1');
});

test('a wrong key is reported and the day stays pending', async () => {
  store.recordAttempt({ id: 'bank-3', ok: true, ch: 0, ms: 700 });
  relayReply = { status: 401, body: { code: 'key' } };
  const r = await sync.syncNow();
  assert.equal(r.ok, false);
  assert.match(r.msg, /同期キーが違います/);
  assert.equal(sync.hasPending(), true);
  assert.equal((await sync.syncNow()).ok, true);
  assert.equal(sync.hasPending(), false);
});

test('a dead server token says to fix Vercel, not the device', async () => {
  store.recordAttempt({ id: 'bank-4', ok: true, ch: 0, ms: 700 });
  relayReply = { status: 502, body: { code: 'server-token', status: 401 } };
  const r = await sync.syncNow();
  assert.match(r.msg, /GITHUB_TOKEN/);
  assert.equal(sync.hasPending(), true);
  await sync.syncNow();
});

test('before the server is set up, a device that still has its own token keeps syncing', async () => {
  sync.setToken(' github_pat_old\n');
  store.recordAttempt({ id: 'bank-5', ok: true, ch: 0, ms: 700 });
  relayReply = { status: 503, body: { code: 'unconfigured' } };
  const r = await sync.syncNow();
  assert.equal(r.ok, true, r.msg);
  const put = github.find(g => g.method === 'PUT');
  assert.equal(put.auth, 'Bearer github_pat_old'); // whitespace from the paste is stripped
  // Unreachable server: same fallback.
  store.recordAttempt({ id: 'bank-6', ok: true, ch: 0, ms: 700 });
  relayDown = true;
  assert.equal((await sync.syncNow()).ok, true);
  relayDown = false;
});

test('the connection test writes a ping through the server', async () => {
  const before = relay.length;
  assert.equal(await sync.testConnection(), 'OK：書き込みできます');
  assert.match(relay[before].body.path, /^progress\/\.ping-/);
});

test('a pairing link carries the key in the hash and sets it on another device', () => {
  const link = sync.pairLink('https://n1-daily.vercel.app/');
  assert.equal(link, 'https://n1-daily.vercel.app/#pair=my%20passphrase');
  sync.setKey('');
  assert.equal(sync.hasKey(), false);
  assert.equal(sync.pairFromHash(new URL(link).hash), true);
  assert.equal(sync.hasKey(), true);
  assert.equal(sync.pairFromHash('#/settings'), false);
});
