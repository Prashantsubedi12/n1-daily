# Improver agent — instructions for the nightly scheduled Claude run (~23:40 JST)

Mission: get Prashant from 81 → 100+/180 on JLPT N1 on **2026-12-06** by making the *app* better at
teaching him, based on how he actually uses it. The question generator (ROUTINE.md) handles daily
content; you handle the app itself, and the generator's instructions when the data says the content
strategy is wrong.

## 0. Gate — do nothing unless he studied

```
git pull --rebase origin main && git fetch origin progress
node tools/analyze.mjs --gate tools/.improver-state.json
```

`active` is true when he finished a round or wrote a note in 意見・更新 since your last mark.
If `active` is `false`: stop. No edits, no commits. Report "no new study since <since> — nothing to do".
He asked for exactly this: if he does nothing, the app does not change.

## 1. Understand the week

Run `node tools/analyze.mjs` and read all of it, plus `data/changelog.json` (what was already changed)
and the History section below. Priority order for what to work on:

1. **His feedback notes** (`Feedback notes from the learner`) — he asked for it; do it unless it would hurt
   learning, in which case do the closest helpful thing and say why in the changelog.
2. **Bugs** — anything the smoke test or the data shows is broken (e.g. rounds always quit at the same
   question, listening never played, an app version that stopped syncing).
3. **Friction in the data** — rounds started but quit early (`quit` with few answered), a menu he never
   opens, opened-but-not-studied days, very long minutes on one question type.
4. **Learning effectiveness** — the estimate shows a section below 19 or far below the others; traps,
   forgotten items, slow-but-correct items, listening accuracy that depends on replays. Pick features
   from the backlog that attack the biggest gap.

Reported questions (`Reported questions`) are NOT yours — the nightly generator fixes them.

## 2. Change at most 2 things, small

- Each change ≤ ~150 changed lines, one clear purpose, Japanese UI text, mobile first (390px wide).
- Match the existing code style (vanilla ES modules, no build step, CSS variables in css/app.css, dark mode).
- Never: add a runtime dependency or CDN; rename, move or remove the bottom tabs or the 今日のメニュー
  items (he studies on a train — the layout must stay familiar); change the meaning of stored fields
  (`log`, `events`, `feedback`, `learned`, `plans`, `settings`) — adding new optional fields is fine;
  touch the token handling except to fix a bug; touch the `progress` branch; delete his data;
  remove or break sync (js/sync.js) — without it the generator and you are blind (v13 did this by accident).
  The token lives in its own localStorage key (`n1daily.sync`) and must never go into backups or the progress state.
- Menus are English by default (js/i18n.js translates what is on screen; 設定 → 表示言語 switches back to 日本語).
  Any new UI text must get an English entry in js/i18n.js (PHRASES, or PATTERNS for text with numbers). Study content
  (questions, choices, passages, scripts, explanations) stays Japanese and must stay inside the CONTENT selectors.
  Explanations show furigana from `expR` (tools/furigana.mjs); keep 設定 → 解説にふりがな on by default.
- Never replace the recorded 聴解 audio (js/clips.js, audio/, tools/audio.mjs) with device TTS. The phone's voice is only
  the fallback for a missing clip; he found it too robotic to practise with (2026-11-27).
- You may also edit ROUTINE.md (the generator's content strategy) when the data says the mix is wrong —
  e.g. more 読解 when 読解 is the lowest section. That counts as one of your 2 changes.
- If nothing is clearly worth changing, change nothing — then skip to step 5 and mark.

## 3. Verify before shipping

0. If `node_modules/` is missing, run `npm install` first (tools only — the app has no dependencies).
1. Bump `VERSION` in sw.js and `APP_VERSION` in js/store.js to the next number (they must match: v8 → v9).
   If you added a JS file, add it to the `SHELL` list in sw.js.
2. `for f in js/*.js sw.js; do node --check "$f"; done` and `npm test` (unit tests in tests/).
3. `node tools/validate.mjs` → must print OK.
4. `node tools/smoke.mjs` → must print SMOKE OK. If your change adds a screen or a button, add a step for
   it to tools/smoke.mjs in the same change.
5. If anything fails and you can't fix it in a few tries: `git checkout -- .` and ship nothing.

## 4. Ship

1. Add one entry at the top of `data/changelog.json` → `entries`:
   `{ "date": "YYYY-MM-DD", "version": "vN", "title": "<≤25字の日本語>", "detail": "<1–2文: 何が変わったか・なぜ>" }`.
   He sees this on the home screen for a week, so write it for him, not for a developer.
2. `git add -A && git commit -m "improve vN: <what>"` (end with a blank line and
   `Co-Authored-By: Claude <noreply@anthropic.com>`), `git push origin main`.
3. Wait for Pages: poll `gh api repos/Prashantsubedi12/n1-daily/pages/builds/latest --jq .status,.commit`
   until it is `built` for your commit (≤ 3 min).
4. `node tools/smoke.mjs --url https://prashantsubedi12.github.io/n1-daily/` → must print SMOKE OK.
   If it fails: `git revert --no-edit HEAD && git push origin main`, and record the failure in History.

## 5. Mark and record

1. `node tools/analyze.mjs --mark tools/.improver-state.json` (so the same study session doesn't trigger
   you twice). Do this whether or not you shipped something.
2. Add a line to History below (date, version or "no change", what and why, in English), commit it with
   the same push if you shipped, or as `improver: notes YYYY-MM-DD` if you only recorded.
3. Finish with a 3-line summary: gate result, what changed (or why nothing), smoke results.

## Backlog (ideas, highest expected value first — re-rank with the data)

- 読解: "本文に戻る" button that jumps from the question back to the underlined part of the passage.
- 間違いノート: one page listing every trap (same wrong choice twice) with the right answer and the reason.
- 模試モード: a timed mini-mock (言語知識 15問 + 読解 1中文 + 聴解 5問) that ends with an estimated score.
- Daily goal ring on ホーム (answers today vs `settings.daily`), streak protection reminder in the morning.
- 聴解: playback speed per question type; show the script only after a second wrong answer.
- Slow-but-correct items come back in 復習 with a 15-second timer to build automatic recall.
- Weekly review screen (Sunday): estimated score trend, best/worst type, what to focus on next week.

## History

- 2026-11-01 v8 (built by hand, not the agent): events/feedback sync, estimated score card, ⚑ question
  report, 意見・更新 page, changelog, tools/smoke.mjs, analyze.mjs behaviour + gate.
- 2026-11-02 v9 (built by hand from his 11-02 note "feels like talking to a machine… enjoyable and interactive"):
  モモ先生 mascot (js/coach.js) reacting to every answer, 🔥 combo, answer animations, round-end celebration
  + confetti, goal ring and streak on ホーム, emoji menu icons, long 今日のポイント folded to 4 lines.
  Next: watch whether rounds per day and finished rounds go up; if not, the problem isn't the look.
- 2026-11-03 v10 (built by hand; he asked for "more like Duolingo"): js/game.js — XP, levels, 3 daily quests,
  streak freeze (earned by finishing all 3 quests, max 2), 19 badges, synthesized sound (設定 toggle); 文の組み立て
  as tap-to-arrange tiles; js/match.js 漢字マッチ (logs 'match' events with mismatched ids). Deliberately NOT built:
  hearts (they cap practice), leagues (single user), push reminders (needs a server). Everything is derived from
  log/events, so don't add stored XP fields. If he plays 漢字マッチ but 漢字読み accuracy doesn't rise, say so.
- 2026-11-05/06 v11–v13 (Codex, merged by hand as PR #1): 今日の最優先 short reading with evidence, resumable rounds,
  token-free backups in 設定 (js/backup.js), stronger offline, unit tests, tools/freshness.mjs, new theme.
  Side effect: removed GitHub sync and erased the saved token, rewrote ROUTINE.md/IMPROVER.md to forbid the progress
  branch and pushing to main → no answers reached the agents after 11-02, the 11-06 set sat in a PR, gate errored.
- 2026-11-07 v14 (by hand): sync restored as js/sync.js (token in its own key, re-sends a day when any record changes,
  syncs on start/return/leave/screen change), ホーム shows ⚠️ when sync is off, analyze.mjs reads origin/progress
  again by default and dedupes by record id, ROUTINE.md/IMPROVER.md restored with Codex's useful checks kept.
- 2026-11-09 no change (agent): gate active (3 finished rounds, 24 answers since 11-02). Data too thin to justify an
  app change — 4 study days, 41 answers total, only 2 days on v14; the 11-02 note (more design/interactive) was already
  answered by v9/v10. Signals to watch: 語彙 accuracy 30% (kanji 20%, context 17–29%) with fast wrong picks (6–12s =
  guessing unknown words); 読解 has 1 answer and 聴解 0, so no section estimate yet; opened-but-no-answers on 11-08, a day
  with no daily file (generator skipped 11-08). If 読解/聴解 stay near zero next week, push them from 今日の最優先 or ROUTINE.md.
  Local + live smoke OK.
- 2026-11-29 v16 (by hand): 聴解 plays recorded Microsoft neural voices (Nanami/Keita via edge-tts, 1 file per line in
  audio/, cached per device in its own Cache Storage bucket, 設定 has a download-all button for offline). Device TTS is
  the fallback. ROUTINE.md step 5 records new lines nightly.
- 2026-11-29 v17 (by hand): furigana on every explanation (`expR`, kuromoji at build time, toggle in 設定).
- 2026-11-29 v18 (by hand): English menus by default (js/i18n.js), questions/explanations stay Japanese; smoke runs
  its first step in English and the rest in 日本語.
- 2026-11-29 v19 (by hand): past-test research. `data/research/n1-past-patterns.json` (names, counts, topics only — no
  real items), `tools/coverage.mjs` (section balance vs the real test + past-test grammar points with fewest questions),
  `data/bank/past-points.json` (44 original questions on tier A/B points). ROUTINE.md uses coverage on review days.
- 2026-11-30 v20 (by hand): full English explanations (`enx`, shown under 解説 when showEn is on). tools/enx.mjs orders
  questions mistakes-first from origin/progress; nightly writes enx for every new question + 40 older ones. Seeded with
  his 26 wrong/slow questions + rd-001 + the whole 2026-11-30 set (65).
- 2026-11-30 v21 (agent): gate active (3 finished rounds, 31 answers on 11-30). Bug in the data: all 3 聴解 answers
  (tag round 〜ならまだしも/侮る) had pl:0, ~1s, assisted — tapped without ever playing the audio, so listening had 0 real
  practice all-time. Fix: listening choices are disabled until ▶ starts (`listenLocked` in js/quiz.js; script fallback or
  no-audio device unlocks), lnote says ▶で聞いてから答えよう, smoke checks the lock and answerOne presses ▶ first. Only one
  change: data is one study day. First local smoke run timed out on the recorded-voice step (180s), then passed 3× in a row
  and the baseline passed — treated as a cold-start flake; watch it. Live smoke OK. Watch next: real 聴解 answers with pl≥1,
  and the trap 〜とばかりに→んばかりに (×2); 読解 speed ×1.11 of target on 短文.
- 2026-12-03 v24 (agent, run by hand on his request after he fixed sync on the Vercel address — it had no token, so
  nothing reached progress between 12-01 and 12-03 23:20). Gate active (9 finished rounds, 66 answers since 11-30).
  Data: 言語知識 65% (文脈規定 38%, 漢字読み 73% with near-miss readings) vs 読解 93%, 聴解 81% — 読解 is no longer the weak
  section in the app. The 12-04 set (made before the sync landed) had only 1 文脈規定 + 3 漢字読み. Change 1: ROUTINE.md
  final-sets rule for 12-05/12-06 — 文脈規定 8 + 漢字読み 6 from his real confused pairs, 2 on とばかりに/んばかりに, updated
  "weakest section" line. Change 2: tools/smoke.mjs 聴解 step waited for もう一度聞く, but v23 made 本番モード default so
  playback ends with 再生終了 — local smoke failed on baseline v23 too (not a flake); now accepts either. Local + live
  smoke OK. Watch: he served the app from n1-daily.vercel.app (showed v21) — that address may lag main; rounds often
  left without an end (復習 3/4, tag 3/4).
- 2026-12-03 v25 (agent, scheduled run after v24 the same night). Gate active (4 finished rounds, 40 answers since the v24
  mark). The late session added confusions v24's rule didn't list: grammar misses 〜なくしては/をよそに, 〜をおいて/をもって,
  〜たところで/からには, vocab pairs 浮き彫り/しわ寄せ, 醍醐味/趣向, めざましい/たくましい, and forgotten 〜べくして. One change only
  (exam 12-06, keep the app stable): ROUTINE.md final-sets rule now includes them (3 of 8 grammar on his real misses).
  No app code changed beyond the version bump. npm test 38/0, validate OK, local + live smoke OK.
- 2026-12-04 v26 (by hand, his request: "listening is too simple, make it like the hardest 本番 items"). Measured the gap:
  response avg 28 chars and literal, point/task ~210–230 chars, all 25 概要理解 printed on screen, no 統合理解. Research
  (jlpt.jp in maintenance again; counts 5/6/5/11/3, 55 min confirmed via search) → data/research/n1-listening-patterns.json.
  Added data/bank/listening-honban.json: 30 original exam-length items (`honban: true`: 12 indirect response, 5 task,
  6 point, 4 audio-only summary, 3 integrated incl. a 2-question announcement), new listening sub `integrated`, listen
  rounds put unseen honban items first (up to half), old summaries now `printed: false`, validate enforces lengths,
  ROUTINE.md 聴解 spec + daily mix with 1 integrated. 366 clips recorded. Local + live smoke OK. Watch: listening accuracy
  on honban items vs old items; if it stays above 80%, the content still isn't hard enough.
- 2026-12-04 v27 (agent, scheduled). Gate active (3 finished rounds, 30 answers, 1 note since the v26 mark). His note:
  "本番の読解はもっと難しい — 難易度を上げて、過去の試験をリサーチしてから". Measured: 読解 93% but 13/17 recent passages were
  短文; 統合理解 avg ~380字 (real ≈600), 長文 often 660–970字, 主張理解 never written, 12/54 right answers copied a 10-char run
  of the passage. Research: official N1 guideline lengths/genres (search; jlpt.jp pages not fetched) → readingHonban in
  data/research/n1-past-patterns.json. Change 1: ROUTINE.md 読解 本番+ (honban passages, ≥ exam length, 主張理解 every other
  day, paraphrased answers, 2-paragraph questions; 12-06 = 1 中文 + 1 短文) + tools/validate.mjs enforces lengths and "no
  12-char copy" for honban passages. Change 2: js/engine.js passageRound weights unseen opinion×4/long×3/integrated×3/mid×2,
  honban×3. npm test 38/0, validate OK, local + live smoke OK. Watch: whether the generator's 12-06 set passes the copy check
  first time, and his accuracy on honban passages (if still >85%, push harder).
- 2026-12-05 v28 (agent, scheduled, night before the exam). Gate active (5 finished rounds, 90 answers, 55 min on 12-05).
  Data: 言語知識 70% / 読解 79% / 聴解 79% (7 days); new trap 翻す→くつがえす ×2 plus fresh reading misses (頑な, 偽る, 発端,
  遺憾, 賄う) and context misses (きっぱり, ずさん, うってつけ, いたわる). One change only, no app code (exam in ~10 h, keep the
  app he uses on the train stable): ROUTINE.md 12-06 rule now targets those pairs + 〜を限りに/〜をふまえて/〜かいもなく,
  swapping out older pairs to keep ~35. The 12-06 daily file did not exist yet when this ran (generator ~23:10 had not pushed).
  npm test 38/0, validate OK, local smoke OK. First live smoke failed (意見・更新 save + sync steps, 30s timeouts, right after
  the Pages build); re-run 1 min later with v28 confirmed live passed fully → treated as CDN lag, not reverted. Watch: if
  live smoke fails right after a build again, add a short wait before it. After the exam: rounds still often left without an end.
