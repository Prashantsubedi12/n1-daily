#!/usr/bin/env node
// Records every 聴解 line as a natural-sounding MP3 so the app doesn't depend on the phone's TTS voice.
//
// Voices: Microsoft neural voices through the free `edge-tts` tool (no account, no key):
//   F = ja-JP-NanamiNeural, M = ja-JP-KeitaNeural, N (narrator) = Nanami, a little slower and lower.
// One file per (speaker, sentence) in audio/, named by js/clips.js. Existing files are kept, so a
// nightly run only records the new lines. audio/index.json lists what exists; the app plays a
// question from recordings only when all its clips are listed, and falls back to device TTS otherwise.
//
// Setup once:  python3 -m venv .venv && .venv/bin/pip install edge-tts
// Usage:       node tools/audio.mjs            record missing clips, rewrite audio/index.json
//              node tools/audio.mjs --check    exit 1 if any clip is missing (records nothing)

import { readFileSync, readdirSync, existsSync, mkdirSync, statSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { clipsFor, clipId, EXTRA_PARTS } from '../js/clips.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const OUT = join(ROOT, 'audio');
const BIN = join(ROOT, '.venv', 'bin', 'edge-tts');
const CHECK = process.argv.includes('--check');
const PARALLEL = 3;
const MIN_BYTES = 1500;

const VOICES = {
  F: ['--voice', 'ja-JP-NanamiNeural'],
  M: ['--voice', 'ja-JP-KeitaNeural'],
  N: ['--voice', 'ja-JP-NanamiNeural', '--rate=-5%', '--pitch=-6Hz'],
};

function listeningQuestions() {
  const index = JSON.parse(readFileSync(join(DATA, 'index.json'), 'utf8'));
  const files = [...index.bank, ...index.daily.map(d => `daily/${d}.json`)];
  const out = [];
  for (const f of files) {
    const path = join(DATA, f);
    if (!existsSync(path)) continue;
    for (const q of JSON.parse(readFileSync(path, 'utf8')).questions || []) {
      if (q.type === 'listening') out.push(q);
    }
  }
  return out;
}

function wanted() {
  const clips = new Map();
  for (const q of listeningQuestions()) for (const c of clipsFor(q)) clips.set(c.id, c);
  for (const p of EXTRA_PARTS) clips.set(clipId(p.who, p.text), { ...p, id: clipId(p.who, p.text) });
  return clips;
}

const fileOf = id => join(OUT, `${id}.mp3`);
const have = id => existsSync(fileOf(id)) && statSync(fileOf(id)).size >= MIN_BYTES;

function record(clip) {
  return new Promise((resolve, reject) => {
    const tmp = fileOf(clip.id) + '.part';
    const proc = spawn(BIN, [...VOICES[clip.who], '--text', clip.text.trim(), '--write-media', tmp], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', d => (stderr += d));
    proc.on('error', reject);
    proc.on('close', code => {
      if (code === 0 && existsSync(tmp) && statSync(tmp).size >= MIN_BYTES) {
        renameSync(tmp, fileOf(clip.id));
        resolve();
      } else {
        rmSync(tmp, { force: true });
        reject(new Error(`edge-tts exit ${code}: ${stderr.trim().split('\n').pop() || 'empty audio'}`));
      }
    });
  });
}

async function recordAll(todo) {
  let done = 0;
  const failed = [];
  const queue = [...todo];
  async function worker() {
    for (let clip = queue.shift(); clip; clip = queue.shift()) {
      try {
        await record(clip).catch(() => record(clip)); // one retry for a dropped connection
      } catch (e) {
        failed.push(`${clip.id} (${clip.who}) ${clip.text.slice(0, 30)} — ${e.message}`);
      }
      if (++done % 50 === 0 || done === todo.length) console.log(`  ${done}/${todo.length}`);
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return failed;
}

const clips = wanted();
const missing = [...clips.values()].filter(c => !have(c.id));
console.log(`聴解 clips: ${clips.size} needed, ${clips.size - missing.length} recorded, ${missing.length} missing`);

if (CHECK) process.exit(missing.length ? 1 : 0);

if (missing.length) {
  if (!existsSync(BIN)) {
    console.error('edge-tts is not installed. Run: python3 -m venv .venv && .venv/bin/pip install edge-tts');
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  const failed = await recordAll(missing);
  if (failed.length) {
    console.error(`FAILED ${failed.length} clip(s) — those questions keep using device TTS:\n  ${failed.slice(0, 10).join('\n  ')}`);
  }
}

// The manifest lists only clips that exist, so the app never waits on a file that isn't there.
const ids = [...clips.keys()].filter(have).sort();
const unused = existsSync(OUT) ? readdirSync(OUT).filter(f => f.endsWith('.mp3') && !clips.has(f.slice(0, -4))) : [];
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ version: 1, clips: ids }) + '\n');
console.log(`audio/index.json: ${ids.length} clips${unused.length ? ` (${unused.length} unused files left in audio/)` : ''}`);
process.exit(ids.length === clips.size ? 0 : 2);
