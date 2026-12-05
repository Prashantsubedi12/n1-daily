// Vercel serverless function: writes a device's progress file to the `progress` branch with the
// one GitHub token kept in Vercel's environment, so no phone or PC ever holds a GitHub token.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   GITHUB_TOKEN  fine-grained token, Repository access: n1-daily only, Contents: Read and write
//   SYNC_KEY      the passphrase every device types once (設定 → 同期キー)
//
// Devices send  POST /api/sync  with header `X-Sync-Key` and JSON { path, text, message }.
// GET /api/sync answers whether the env vars are set (no secrets), so setup can be checked in a browser.

import { createHash, timingSafeEqual } from 'node:crypto';

const REPO = process.env.SYNC_REPO || 'Prashantsubedi12/n1-daily';
const BRANCH = 'progress';
const API = 'https://api.github.com';
// Only the files sync.js writes: one per day per device, plus the connection-test ping.
const PATH_RE = /^progress\/(\d{4}-\d{2}-\d{2}_[\w-]{1,64}\.json|\.ping-[\w-]{1,64})$/;
const MAX_TEXT = 2_000_000;

// The key, not the origin, is what protects writes, and no cookies are involved, so any origin
// (github.io copy, vercel.app, previews) may call it.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Sync-Key',
  'Access-Control-Max-Age': '86400',
};

const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const digest = s => createHash('sha256').update(String(s)).digest();

export function keyMatches(given, expected) {
  if (!given || !expected) return false;
  return timingSafeEqual(digest(String(given).trim()), digest(String(expected).trim()));
}

function gh(path, opts = {}) {
  return fetch(API + path, {
    ...opts,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'n1-daily-sync',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

async function currentSha(path) {
  const r = await gh(`/repos/${REPO}/contents/${path}?ref=${BRANCH}`);
  return r.ok ? (await r.json()).sha : undefined;
}

function put(path, message, text, sha) {
  return gh(`/repos/${REPO}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: Buffer.from(text, 'utf8').toString('base64'), branch: BRANCH, ...(sha ? { sha } : {}) }),
  });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export function GET() {
  return reply(200, { ok: true, token: !!process.env.GITHUB_TOKEN, key: !!process.env.SYNC_KEY });
}

export async function POST(request) {
  const { GITHUB_TOKEN, SYNC_KEY } = process.env;
  if (!GITHUB_TOKEN || !SYNC_KEY) return reply(503, { code: 'unconfigured', message: 'GITHUB_TOKEN / SYNC_KEY not set on the server' });
  if (!keyMatches(request.headers.get('x-sync-key'), SYNC_KEY)) return reply(401, { code: 'key', message: 'wrong sync key' });

  let body;
  try {
    body = await request.json();
  } catch {
    return reply(400, { code: 'body', message: 'expected JSON' });
  }
  const { path, text, message, sha } = body || {};
  if (typeof path !== 'string' || !PATH_RE.test(path)) return reply(400, { code: 'path', message: 'path not allowed' });
  if (typeof text !== 'string' || text.length > MAX_TEXT) return reply(400, { code: 'text', message: 'missing or too large' });
  const msg = typeof message === 'string' && message ? message.slice(0, 200) : `progress ${path}`;

  let res = await put(path, msg, text, typeof sha === 'string' ? sha : undefined);
  if (res.status === 409 || res.status === 422) {
    // The device's sha is stale or missing — use the current one and retry once.
    res = await put(path, msg, text, await currentSha(path));
  }
  if (res.ok) return reply(200, { ok: true, sha: (await res.json()).content.sha });

  let detail = '';
  try {
    detail = (await res.json()).message || '';
  } catch {}
  // 401/403/404 from GitHub all mean the server's token is wrong, expired or lacks access.
  if ([401, 403, 404].includes(res.status)) return reply(502, { code: 'server-token', status: res.status, message: detail });
  return reply(502, { code: 'github', status: res.status, message: detail });
}
