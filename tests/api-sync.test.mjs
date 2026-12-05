import assert from 'node:assert/strict';
import { test } from 'node:test';

// The Vercel function: checks the key, limits paths, and writes with the server's token.
process.env.GITHUB_TOKEN = 'github_pat_server';
process.env.SYNC_KEY = 'secret words';

const calls = [];
const remote = new Map();
let githubStatus = 0;
globalThis.fetch = async (url, opts = {}) => {
  const path = new URL(url).pathname.replace('/repos/Prashantsubedi12/n1-daily/contents/', '');
  calls.push({ path, method: opts.method || 'GET', auth: opts.headers.Authorization });
  if (githubStatus) return Response.json({ message: 'Bad credentials' }, { status: githubStatus });
  if (opts.method !== 'PUT') return remote.has(path) ? Response.json({ sha: remote.get(path) }) : new Response('{}', { status: 404 });
  const body = JSON.parse(opts.body);
  assert.equal(body.branch, 'progress');
  if (remote.has(path) && body.sha !== remote.get(path)) return new Response('{}', { status: 422 });
  const sha = `s${calls.length}`;
  remote.set(path, sha);
  return Response.json({ content: { sha } }, { status: 201 });
};

const api = await import('../api/sync.js');
const req = (body, key = 'secret words') =>
  new Request('https://n1-daily.vercel.app/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Sync-Key': key } : {}) },
    body: JSON.stringify(body),
  });
const day = { path: 'progress/2026-12-05_ge0xrk.json', text: '{"attempts":[]}', message: 'progress 2026-12-05 (0)' };

test('GET says whether the server is set up, without secrets', async () => {
  const r = await api.GET();
  const j = await r.json();
  assert.deepEqual(j, { ok: true, token: true, key: true });
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
});

test('refuses a missing or wrong key without touching GitHub', async () => {
  for (const key of [null, 'wrong', 'secret word']) {
    const r = await api.POST(req(day, key));
    assert.equal(r.status, 401);
    assert.equal((await r.json()).code, 'key');
  }
  assert.equal(calls.length, 0);
});

test('only progress day files and pings can be written', async () => {
  for (const path of ['js/app.js', 'progress/../js/app.js', 'progress/x/y.json', 'data/2026-12-05.json', '/progress/a.json']) {
    const r = await api.POST(req({ ...day, path }));
    assert.equal(r.status, 400, path);
  }
  assert.equal(calls.length, 0);
});

test('writes with the server token and retries once with the current sha', async () => {
  const r = await api.POST(req(day));
  assert.equal(r.status, 200);
  const { sha } = await r.json();
  assert.ok(sha);
  assert.equal(calls[0].auth, 'Bearer github_pat_server');
  // A stale sha from the device: the server looks up the current one and still succeeds.
  const r2 = await api.POST(req({ ...day, sha: 'stale' }));
  assert.equal(r2.status, 200);
  assert.deepEqual(calls.slice(1).map(c => c.method), ['PUT', 'GET', 'PUT']);
  const ping = await api.POST(req({ path: 'progress/.ping-ge0xrk', text: 'now' }, ' secret words '));
  assert.equal(ping.status, 200);
});

test('a broken server token is reported as the server’s problem', async () => {
  githubStatus = 401;
  const r = await api.POST(req(day));
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'server-token');
  githubStatus = 0;
});

test('says so when the env vars are missing', async () => {
  delete process.env.SYNC_KEY;
  const r = await api.POST(req(day));
  assert.equal(r.status, 503);
  assert.equal((await r.json()).code, 'unconfigured');
  process.env.SYNC_KEY = 'secret words';
});
