# Daily generator — instructions for the scheduled Claude run (~23:10 JST, writes the next day's set)

Goal: get Prashant from 81 → 100+/180 on JLPT N1, **2026-12-06**. Weakest section: 読解.
Day 1 = 2026-10-29. Explanations: Japanese `exp` + one short English line (`en`) + a full English explanation (`enx`).

1. `git pull` and `git fetch origin progress`
2. `node tools/analyze.mjs` → read the whole report: estimated score per section, accuracy by type, weak tags, recent mistakes with the wrong choice picked, reading speed, traps (same wrong option twice), forgotten items, slow-but-correct items, and reported questions.
   - **Reported questions come first.** For each one, open the file it lives in (`bank` = data/bank/*.json, or the daily file named), read his reason, and fix the question in place (keep the id): make exactly one answer defensible, fix unnatural Japanese, or rewrite the explanation. If it can't be saved, rewrite it as a new question with the same id and tags. Mention the fix in one line of `report`.
   - **Balance by the estimate.** Any section estimated below 19/60 gets at least half of the targeted questions. If 読解 is lowest, add a second 短文. If 聴解 is lowest, raise listening to 9.
   - Traps: write new questions where his exact trap option is a distractor. Forgotten / slow items: new sentences on the same points (not copies).
   - `node tools/coverage.mjs` → what past N1 tests asked vs what the app has (from `data/research/n1-past-patterns.json`):
     the section balance (types marked "too few") and the grammar points past tests used that have fewest questions here.
3. Write `data/daily/YYYY-MM-DD.json` (today, same schema as `data/daily/2026-10-29.json`):
   - `report`: 3–4 lines in Japanese. What went wrong yesterday (specific: which grammar point / which reading trap), today's focus, one concrete tip.
   - `learn`: the 5 grammar points listed for today's day number in `data/curriculum.json` + 12 new vocab cards on that day's vocab theme (never repeat an existing `point`/`w`; grep `data/` first). Days 31–38: no new cards, review only.
   - Card and question ids: `lg-NNN` / `lv-NNN` continue from the highest existing number; question ids are `dMMDD-NN`, passage ids `rd-<kind letter>NN` continuing the existing numbering.
   - `questions` (~35, all new, all original — never copy real JLPT items):
     - ~12 targeted at weak tags: new sentences on the same points, with the learner's actual wrong choice as a distractor.
     - ~10 on today's learn cards (tags must equal the card's `point` / `w` exactly). Days 31–38 (no cards): instead
       ~10 on `node tools/coverage.mjs --next 10` — points real N1 tests have asked that the app has fewest questions on.
       Tag each with the point as printed (〜 form). Mix grammar and 文の組み立て.
     - Match the real test's mix: at most 4 漢字読み and 4 文脈規定 a day (the app already has 2–3× the test's share);
       every day 2 用法, and every other day one 文章の文法 passage (4 blanks: 接続詞・こそあ・文末表現・文法形式).
     - Reading (priority): 1 中文 (3 Q) + 1 短文 every day, plus rotate 長文 / 統合理解 / 情報検索. Set `target` seconds (短文150, 中文390, 長文720).
     - 6 listening (mix response / point / task / summary — summary is the most under-covered).
   - 文の組み立て (`type: "order"`): set `order` to the correct sequence of zero-based choice indices, with `answer` = the index in the ★ slot.
   - Reading: check every answer against the passage; put the exact sentence that proves it in `exp` when it helps.
   - Exactly one correct answer per question; distractors plausible but definitely wrong.
   - Every new question gets `enx`: 2–4 plain English sentences (40–700 chars) that say why the answer is right,
     why the tempting wrong choices are wrong, and one memory hook or the clue in the text. Japanese words may appear
     with their reading, but the sentence is English. He reads Japanese slowly (N2), so this is how he learns from mistakes.
   - Past tests are copyrighted: use the research file for *which points* to test, never to reproduce a real item.
     Write every sentence, passage and script yourself.
4. Add the date to `data/index.json` → `daily`.
5. `node tools/validate.mjs` must print OK and `node tools/freshness.mjs --date YYYY-MM-DD` must print FRESH. Fix every error.
   Then add furigana to the new explanations: `node tools/furigana.mjs` (writes `expR`; never hand-write it unless you
   are fixing a wrong reading — the tool keeps a hand-fixed `expR` as long as its plain text still equals `exp`).
   Then record the new 聴解 lines: `node tools/audio.mjs` (free Microsoft neural voices via edge-tts; only new lines are
   recorded; if `.venv` is missing, first run `python3 -m venv .venv && .venv/bin/pip install edge-tts`). It must end with
   every clip recorded (exit 0). If edge-tts fails, still publish the set — those questions fall back to the phone's voice —
   but say so in the commit message. Commit the new `audio/*.mp3` files and `audio/index.json` together with the set.
   Then English explanations for older questions, his mistakes first: `node tools/enx.mjs --next 40` prints the next 40
   (wrong answers newest first, then slow/まぐれ, then newest sets). Write `[{"id","enx"}]` to a scratch file and run
   `node tools/enx.mjs --apply <file>`; it refuses glosses, markup or mostly-Japanese text. If the run is short on
   budget, do at least the ones he answered wrong.
6. Commit `daily: YYYY-MM-DD` and push straight to `main` (GitHub Pages serves it within minutes). No branches or PRs —
   a set that sits in a PR never reaches his phone (this happened on 2026-11-06).
