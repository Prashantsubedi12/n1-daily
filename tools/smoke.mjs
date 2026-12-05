#!/usr/bin/env node
// Drives the real app in headless Chrome like a learner on a phone, and fails on any JS error.
// The improver agent must pass this before and after every deploy.
//
// Usage:
//   node tools/smoke.mjs                         # serves this folder locally and tests it
//   node tools/smoke.mjs --url https://prashantsubedi12.github.io/n1-daily/   # tests the live site
//
// Uses an isolated browser profile and synthetic study activity.

import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join, dirname, extname, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const args = process.argv.slice(2);
const urlArg = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg' };

function serve() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = join(ROOT, path.endsWith('/') ? path + 'index.html' : path);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const problems = [];
const steps = [];
const step = (name, fn) => async () => {
  try {
    await fn();
    steps.push('✓ ' + name);
  } catch (e) {
    problems.push(`${name}: ${e.message.split('\n')[0]}`);
    steps.push('✗ ' + name);
  }
};

const server = urlArg ? null : await serve();
const base = urlArg || `http://127.0.0.1:${server.address().port}/`;
const profile = await mkdtemp(join(tmpdir(), 'n1smoke-'));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: profile, args: ['--no-first-run'] });
const page = await browser.newPage();
const mobileViewport = width => page.setViewport({
  width, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
});
await mobileViewport(390);

const origin = new URL(base).origin;
let testingOffline = false;
const optionalContent = url => /\/data\/(?:daily\/|changelog\.json$)/.test(url || '');
page.on('pageerror', e => problems.push(`page error: ${e.message}`));
page.on('dialog', async dialog => {
  if (dialog.type() === 'confirm' && dialog.message().startsWith('途中のラウンドがあります。')) return dialog.accept();
  problems.push(`unexpected dialog: ${dialog.message()}`);
  await dialog.dismiss();
});
page.on('console', m => {
  if (testingOffline && m.text().includes('503') && optionalContent(m.location().url)) return;
  if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
});
page.on('response', r => {
  if (testingOffline && r.status() === 503 && optionalContent(new URL(r.url()).pathname)) return;
  if (r.url().startsWith(origin) && r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url().replace(origin, '')}`);
});

// Scroll to the middle first like a person would — elements near the bottom sit under the fixed tab bar.
async function tap(sel) {
  const el = await page.waitForSelector(sel);
  await el.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await el.click();
}

const go = async hash => {
  await page.evaluate(h => (location.hash = h), hash);
  await page.waitForFunction(() => document.querySelector('#view')?.children.length > 0);
};
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('n1daily.v1') || '{}'));

// English explanations (enx) by question id, to check they show under 解説 whenever a question has one.
const ENX = {};
{
  const index = JSON.parse(await readFile(join(ROOT, 'data', 'index.json'), 'utf8'));
  for (const f of [...index.bank, ...index.daily.map(d => `daily/${d}.json`)]) {
    const doc = JSON.parse(await readFile(join(ROOT, 'data', f), 'utf8').catch(() => '{}'));
    for (const q of doc.questions || []) if (q.enx) ENX[q.id] = q.enx;
  }
}
let enxSeen = 0;
async function checkEnx() {
  const id = (await state()).log?.at(-1)?.id;
  if (!ENX[id]) return;
  const shown = await page.$eval('.fb', el => el.querySelector('.enx')?.textContent || '');
  if (shown !== ENX[id]) throw new Error(`English explanation missing or wrong for ${id}`);
  enxSeen++;
}

async function checkPalette(scheme, expected) {
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  const palette = await page.evaluate(keys => {
    const css = getComputedStyle(document.documentElement);
    return Object.fromEntries(keys.map(key => [key, css.getPropertyValue(key).trim().toLowerCase()]));
  }, Object.keys(expected));
  assert.deepEqual(palette, expected, `${scheme} theme tokens`);
}

async function checkRouteLayout(width, tab, { home = false, study = false } = {}) {
  const layout = await page.evaluate(({ home }) => {
    const root = document.documentElement;
    const body = getComputedStyle(document.body);
    const heading = document.querySelector(home ? 'main h1' : 'main .page-title');
    const primary = document.querySelector('#priorityStart');
    const nav = document.querySelector('#tabbar');
    const primaryBox = primary?.getBoundingClientRect();
    return {
      width: Math.max(root.scrollWidth, document.body.scrollWidth),
      font: body.fontFamily,
      fontSize: Number.parseFloat(body.fontSize),
      leading: Number.parseFloat(body.lineHeight),
      title: heading ? Number.parseFloat(getComputedStyle(heading).fontSize) : 0,
      active: [...nav.querySelectorAll('[aria-current="page"]')].map(el => el.dataset.tab),
      navHidden: getComputedStyle(nav).display === 'none',
      visibleAction: primaryBox && primaryBox.height >= 44 && primaryBox.bottom <= nav.getBoundingClientRect().top,
    };
  }, { home });
  // Compare to the configured width because mobile Chrome may expand innerWidth on overflow.
  assert.ok(layout.width <= width + 1, `content is ${layout.width}px wide at ${width}px`);
  assert.match(layout.font, /Hiragino|Noto Sans JP|Yu Gothic|Meiryo/i, 'Japanese font stack');
  assert.ok(layout.fontSize >= 16 && layout.leading >= layout.fontSize * 1.5, 'mobile body typography');
  if (!study) assert.ok(layout.title >= 20, 'page title is visually distinct');
  assert.equal(layout.navHidden, study, 'bottom navigation visibility');
  assert.deepEqual(layout.active, tab ? [tab] : [], 'current tab');
  if (home) assert.ok(layout.visibleAction, '44px priority action above the bottom navigation');
}

async function checkNarrowStudyLayout() {
  try {
    await mobileViewport(320);
    await checkRouteLayout(320, null, { study: true });
  } finally {
    await mobileViewport(390);
  }
}

// Picks an answer: first choice, or for 文の組み立て taps every piece into the blanks.
async function pickAnswer() {
  if (await page.$('.choice:not([disabled])')) return tap('.choice:not([disabled])');
  while (await page.$('.tile:not([disabled])')) await tap('.tile:not([disabled])');
  await tap('[data-act="submit-order"]:not([disabled])');
}

// Answers the current question, opens the explanation, moves on. Returns false when the round is over.
async function answerOne() {
  // 聴解 choices stay locked until ▶ was pressed (or the audio failed).
  if (await page.$('.choices.locked')) {
    await tap('[data-act="play"]');
    await page.waitForSelector('.choice:not([disabled])', { timeout: 20000 });
  }
  const has = await page.$('.choice:not([disabled]), .tile:not([disabled])');
  if (!has) return false;
  await pickAnswer();
  await page.waitForSelector('.fb');
  await checkEnx();
  await tap('[data-act="next"]');
  await page.waitForFunction(() => document.querySelector('.choice:not([disabled]), .tile:not([disabled]), .choices.locked') || document.querySelector('.summary'));
  return true;
}

async function startMenu(key) {
  await go('#/');
  await page.waitForSelector(`[data-menu="${key}"]`);
  await tap(`[data-menu="${key}"]`);
  await page.waitForSelector('.choice, .tile', { timeout: 5000 });
}

async function exitRound() {
  await tap('[data-act="exit"]');
  await page.waitForSelector('.menu');
}

const flow = [
  step('English menus by default; questions and explanations stay Japanese', async () => {
    await page.goto(base + '#/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.menu-item');
    await page.waitForFunction(() => document.querySelector('#tabbar a')?.textContent.trim() === 'Home');
    assert.deepEqual(await page.$$eval('#tabbar a', links => links.map(a => a.textContent.trim())),
      ['Home', 'New', 'Practice', 'Review', 'Stats']);
    assert.match(await page.$eval('.sync-line', el => el.textContent), /Sync off/);
    await tap('[data-menu="lang"]');
    await page.waitForSelector('.choice:not([disabled])');
    const q = await page.$eval('.qtext', el => el.textContent);
    if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(q)) throw new Error('question text was translated');
    await pickAnswer();
    await page.waitForSelector('.fb .exp');
    const fb = await page.$eval('.fb', el => ({ head: el.querySelector('.fb-say b')?.textContent || '', exp: el.querySelector('.exp').textContent }));
    if (!/Correct|Wrong/.test(fb.head)) throw new Error(`feedback head not in English: ${fb.head}`);
    if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(fb.exp)) throw new Error('explanation lost its Japanese');
    await tap('[data-act="exit"]');
    await page.waitForSelector('.menu');
    // The rest of the flow checks Japanese labels: switch the menus to 日本語 (the page reloads).
    await go('#/settings');
    await page.waitForSelector('#uiLang');
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.select('#uiLang', 'ja')]);
    await page.waitForFunction(() => document.querySelector('#tabbar a')?.textContent.trim() === 'ホーム');
  }),
  step('home shows the coach, reading mission and all study shortcuts on mobile', async () => {
    await page.goto(base + '#/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.menu-item');
    await page.waitForSelector('.coach');
    await page.waitForSelector('.buddy .momo');
    await page.waitForSelector('.buddy .ring');
    await page.waitForSelector('.buddy .lvl');
    // A fresh profile has no token, so ホーム must warn that tonight's AI can't see the answers.
    assert.match(await page.$eval('.sync-line', el => el.textContent), /同期オフ/);
    assert.deepEqual(await page.$$eval('#tabbar a', links => links.map(a => a.textContent.trim())),
      ['ホーム', '新出', '練習', '復習', '記録']);
    assert.deepEqual(await page.$$eval('.menu [data-menu]', buttons => buttons.map(button => button.dataset.menu)),
      ['review', 'lang', 'read', 'listen']);
    await checkPalette('light', { '--bg': '#faf6ed', '--card': '#fffdf8', '--pri': '#244ca6' });
    try {
      for (const width of [320, 390, 430]) {
        await mobileViewport(width);
        await checkRouteLayout(width, 'home', { home: true });
      }
      await mobileViewport(390);
      await checkPalette('dark', { '--bg': '#191714' });
      await checkRouteLayout(390, 'home', { home: true });
    } finally {
      await mobileViewport(390);
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
    }
  }),
  step('priority drill: reveal evidence, reload feedback, then complete once', async () => {
    await tap('#priorityStart');
    await page.waitForSelector('.passage');
    await checkNarrowStudyLayout();
    const order = await page.$$eval('.choice', buttons => buttons.map(b => b.dataset.i));
    await pickAnswer();
    await tap('.reading-evidence summary');
    await page.waitForSelector('.reading-evidence[open] blockquote');
    await page.waitForSelector('.reading-distractor');
    const answered = await state();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.fb');
    const restoredOrder = await page.$$eval('.choice', buttons => buttons.map(b => b.dataset.i));
    if (restoredOrder.join() !== order.join() || (await state()).log.length !== answered.log.length) throw new Error('reload lost quiz state');
    await tap('[data-act="next"]');
    await page.waitForSelector('.summary');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.summary');
    if ((await state()).events.filter(e => e.k === 'end' && e.m === 'priority').length !== 1) throw new Error('priority completion was not recorded exactly once');
    await tap('[data-act="home"]');
    await page.waitForFunction(() => document.querySelector('.priority')?.textContent.includes('クリアしました'));
  }),
  step('語彙・文法: answer, report a question, leave mid-round', async () => {
    await startMenu('lang');
    await pickAnswer();
    await page.waitForSelector('.fb .momo');
    // Explanations carry furigana over their kanji (設定 → 解説にふりがな, on by default).
    const exp = await page.$eval('.fb .exp', el => ({ ruby: el.querySelectorAll('ruby rt').length, kanji: /[一-龯]/.test(el.textContent) }));
    if (exp.kanji && !exp.ruby) throw new Error('explanation shows kanji without furigana');
    await page.waitForSelector('[data-act="report"]');
    await tap('[data-act="report"]');
    await page.waitForSelector('[data-reason]');
    await tap('[data-reason]');
    await tap('[data-act="next"]');
    await page.waitForSelector('.choice:not([disabled]), .tile:not([disabled])');
    await answerOne();
    await exitRound();
    const st = await state();
    if (st.feedback?.length !== 1 || !st.feedback[0].id) throw new Error('question report was not saved');
    if (!st.activeQuiz || st.events.some(e => e.k === 'end' && e.m === 'lang')) throw new Error('suspended round was not retained');
  }),
  step('語彙・文法: resume and finish to the result screen', async () => {
    await startMenu('lang');
    for (let i = 0; i < 80 && (await answerOne()); i++);
    await page.waitForSelector('.summary');
    await page.waitForSelector('.sum-hero .momo');
    await page.waitForSelector('.summary .quest-list');
    await page.waitForFunction(() => Number(document.querySelector('#xpCount')?.textContent.replace('+', '')) > 0);
    await tap('[data-act="home"]');
    await page.waitForSelector('.menu');
    const st = await state();
    if (!st.events?.some(e => e.k === 'end' && e.fin === 1 && e.m === 'lang')) throw new Error('finished round not logged');
  }),
  step('読解: passage round renders and answers', async () => {
    await startMenu('read');
    await page.waitForSelector('.passage');
    await answerOne();
    await exitRound();
  }),
  step('聴解: recorded voices play instead of the device voice', async () => {
    await startMenu('listen');
    await page.evaluate(() => { speechSynthesis.speak = () => { window.__ttsUsed = true; }; });
    await tap('[data-act="play"]');
    await page.waitForFunction(() => document.querySelector('#lnote')?.textContent.includes('再生中'), { timeout: 20000 });
    const r = await page.evaluate(() => ({
      tts: !!window.__ttsUsed,
      mp3: performance.getEntriesByType('resource').filter(e => /\/audio\/[a-z0-9]+\.mp3$/.test(e.name)).length,
    }));
    if (r.tts) throw new Error('device TTS was used although recordings exist');
    if (!r.mp3) throw new Error('no recorded clip was fetched');
    // Every line, pause and choice plays through to the end.
    // 本番モード (on by default since v23) ends with 再生終了; normal mode ends with もう一度聞く.
    // v26 puts exam-length (本番レベル) items first, which can run ~2.5 minutes with the choices.
    await page.waitForFunction(() => /もう一度聞く|再生終了/.test(document.querySelector('#lnote')?.textContent || ''), { timeout: 300000 });
    await answerOne();
    await exitRound();
  }),
  step('聴解: listening round renders and answers', async () => {
    await startMenu('listen');
    // Before ▶ is pressed the choices are locked, so a listening question can't be answered unheard.
    await page.waitForSelector('.choices.locked .choice[disabled]');
    if (await page.$('.choice:not([disabled])')) throw new Error('listening choices were answerable before the audio played');
    // Neither recordings nor a device voice can play: the transcript fallback must appear.
    await page.evaluate(() => {
      speechSynthesis.getVoices = () => [];
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    });
    await tap('[data-act="play"]');
    await tap('[data-act="transcript"]');
    await page.waitForSelector('.listen .script[open]');
    await answerOne();
    if (!(await state()).log.at(-1)?.assisted) throw new Error('transcript answer was not marked as assisted');
    await exitRound();
  }),
  step('聴解: rounds start with unseen 本番レベル items', async () => {
    const r = await page.evaluate(async () => {
      const { buildRound } = await import('./js/engine.js');
      const { DB } = await import('./js/data.js');
      const ids = buildRound('listen');
      const hard = DB.list.filter(q => q.honban);
      return { n: ids.length, hard: ids.filter(id => hard.some(q => q.id === id)).length, total: hard.length };
    });
    if (!r.total) throw new Error('no honban listening items in the bank');
    if (!r.hard) throw new Error(`listen round of ${r.n} had no honban item`);
  }),
  step('文の組み立て: pieces fill the blanks and ★ is graded', async () => {
    await page.evaluate(() => (location.hash = '#/practice'));
    await tap('[data-type="order"]');
    await page.waitForSelector('.tile');
    while (await page.$('.tile:not([disabled])')) await tap('.tile:not([disabled])');
    const submit = '[data-act="submit-order"]:not([disabled])';
    await page.waitForSelector(submit);
    if (await page.$('.fb')) throw new Error('order was graded before confirmation');
    await tap('.slot[data-s="0"]');
    if (await page.$(submit)) throw new Error('undo did not empty the slot');
    await tap('.tile:not([disabled])');
    await tap(submit);
    await page.waitForSelector('.slot.star.correct, .slot.star.wrong');
    await page.waitForSelector('.fb');
    await exitRound();
  }),
  step('漢字マッチ: clear both boards', async () => {
    await go('#/match');
    await page.waitForSelector('.match-head');
    await checkNarrowStudyLayout();
    for (let i = 0; i < 20 && !(await page.$('.match-done')); i++) {
      const k = await page.$eval('.mtile.w:not([disabled])', b => b.dataset.k).catch(() => null);
      if (!k) {
        await new Promise(r => setTimeout(r, 300));
        continue;
      }
      await tap(`.mtile.w[data-k="${k}"]`);
      await tap(`.mtile.r[data-k="${k}"]`);
    }
    await page.waitForSelector('.match-done', { timeout: 5000 });
    const st = await state();
    if (!st.events?.some(e => e.k === 'match' && e.fin === 1)) throw new Error('match not logged');
  }),
  step('今日の新出: cards render, 覚えた saves', async () => {
    await go('#/learn');
    const box = await page.$('[data-learn]');
    if (box) {
      await page.evaluate(el => el.closest('details').setAttribute('open', ''), box);
      await tap('[data-learn]');
      const st = await state();
      if (!Object.keys(st.learned || {}).length) throw new Error('覚えた not saved');
    }
  }),
  step('記録: quests, level and badges render', async () => {
    await go('#/stats');
    await page.waitForSelector('.quests .quest-list li');
    await page.waitForSelector('.lvl-card .lvl');
    await page.waitForSelector('.badges .badge.got');
  }),
  ...[
    ['learn', /新出/, true],
    ['practice', /^分野別練習$/, true],
    ['review', /^復習$/, true],
    ['stats', /^記録$/, true],
    ['settings', /^設定$/, false],
    ['feedback', /^意見・更新$/, false],
  ].map(([route, title, isTab]) =>
    step(`#/${route} uses the shared mobile theme and tab state`, async () => {
      try {
        await go('#/' + route);
        await page.waitForFunction((pattern, tab) =>
          new RegExp(pattern).test(document.querySelector('.page-title')?.textContent.trim() || '') &&
          (document.querySelector('[aria-current="page"]')?.dataset.tab || '') === tab,
        {}, title.source, isTab ? route : '');
        for (const width of [320, 390, 430]) {
          await mobileViewport(width);
          await checkRouteLayout(width, isTab ? route : null);
        }
        await checkPalette('dark', { '--bg': '#191714' });
        await checkRouteLayout(430, isTab ? route : null);
      } finally {
        await mobileViewport(390);
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
      }
    }),
  ),
  step('意見・更新: save feedback on this device', async () => {
    await go('#/feedback');
    await page.type('#fbText', 'smoke test');
    await tap('#fbSend');
    await page.waitForFunction(() => document.querySelector('#fbStatus').textContent.includes('保存しました'));
  }),
  step('設定: the sync key sends today’s file through the server, never a GitHub token', async () => {
    await go('#/settings');
    // Stand in for api/sync.js and the GitHub API so the smoke test never writes to the real repo.
    await page.evaluate(() => {
      window.__relay = [];
      window.__github = [];
      const real = window.fetch;
      window.fetch = async (url, opts = {}) => {
        const u = String(url);
        if (u.startsWith('https://api.github.com/')) {
          window.__github.push(u);
          return new Response('{}', { status: 500 });
        }
        if (!u.endsWith('/api/sync')) return real(url, opts);
        window.__relay.push({ key: opts.headers['X-Sync-Key'], body: JSON.parse(opts.body) });
        return new Response(JSON.stringify({ ok: true, sha: 'x' }), { status: 200 });
      };
    });
    await page.type('#syncKey', '  smoke-key ');
    await tap('#ghSync');
    await page.waitForFunction(() => /送信しました|最新です/.test(document.querySelector('#ghStatus').textContent));
    const { relay, github } = await page.evaluate(() => ({ relay: window.__relay, github: window.__github }));
    if (github.length) throw new Error(`device called GitHub directly: ${github}`);
    if (!relay.some(r => r.key === 'smoke-key' && /^progress\/\d{4}-\d{2}-\d{2}_[^/]+\.json$/.test(r.body.path))) throw new Error(`no day file sent: ${JSON.stringify(relay.map(r => r.body.path))}`);
    const backup = await page.evaluate(() => localStorage.getItem('n1daily.v1'));
    if (backup.includes('smoke-key')) throw new Error('sync key leaked into the progress state');
    // The saved key shows as dots; focusing clears them so a paste replaces the key, and blurring restores them.
    await go('#/');
    await go('#/settings');
    assert.equal(await page.$eval('#syncKey', el => el.value), '••••••••');
    await page.focus('#syncKey');
    assert.equal(await page.$eval('#syncKey', el => el.value), '');
    await page.focus('#ghTest');
    assert.equal(await page.$eval('#syncKey', el => el.value), '••••••••');
    if (await page.$eval('#pairCopy', el => el.hidden)) throw new Error('pairing link button hidden with a key set');
    await go('#/');
    assert.match(await page.$eval('.sync-line', el => el.textContent), /同期：たった今/);
    await page.evaluate(() => localStorage.removeItem('n1daily.sync'));
  }),
  step('home shows today’s answers after studying', async () => {
    await go('#/');
    await page.waitForSelector('.coach');
    const st = await state();
    if (!(st.log?.length >= 3)) throw new Error(`only ${st.log?.length || 0} answers recorded`);
    if (!st.events?.some(e => e.k === 'open')) throw new Error('app open not logged');
  }),
  ...(!urlArg ? [step('offline: reload an installed shell with playable bank content', async () => {
    await page.waitForFunction(() => document.querySelector('#offlineReady')?.textContent.includes('オフライン'), { timeout: 20000 });
    // 設定 → download every recording, as he would before the train.
    await go('#/settings');
    await tap('#audioDl');
    await page.waitForFunction(() => document.querySelector('#audioStatus')?.textContent.includes('すべてオフライン'), { timeout: 180000 });
    await go('#/');
    await page.waitForSelector('.menu');
    testingOffline = true;
    // Stop the origin itself so navigation, modules and worker fetches all lose the network.
    await new Promise((resolve, reject) => {
      server.close(err => err ? reject(err) : resolve());
      server.closeAllConnections();
    });
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.menu');
      await startMenu('read');
      await page.waitForSelector('.passage');
      await exitRound();
      // Offline 聴解 still uses the recordings, not the device voice.
      await startMenu('listen');
      await page.evaluate(() => { speechSynthesis.speak = () => { window.__ttsUsed = true; }; });
      await tap('[data-act="play"]');
      await page.waitForFunction(() => document.querySelector('#lnote')?.textContent.includes('再生中'), { timeout: 20000 });
      if (await page.evaluate(() => !!window.__ttsUsed)) throw new Error('offline listening fell back to device TTS');
      await exitRound();
    } catch (err) {
      const visible = await page.evaluate(() => document.querySelector('main')?.innerText || document.body?.innerText).catch(() => '');
      throw new Error(`${err.message.split('\n')[0]} at ${page.url()} (${visible?.trim().slice(0, 160) || 'empty page'})`);
    } finally {
      testingOffline = false;
    }
  })] : []),
];

for (const s of flow) await s();

await browser.close();
await rm(profile, { recursive: true, force: true });
server?.close();

console.log(steps.join('\n'));
if (problems.length) {
  console.log(`\nSMOKE FAILED (${base})\n- ` + [...new Set(problems)].join('\n- '));
  process.exit(1);
}
console.log(`\nEnglish explanations checked on ${enxSeen} question(s)`);
console.log(`\nSMOKE OK (${base})`);
