# Daily generator — instructions for the scheduled Claude run (~23:10 JST, writes the next day's set)

Goal: get Prashant from 81 → 100+/180 on JLPT N1, **2026-12-06**. Weakest section in the app now: 言語知識
(2026-12-03 data: 言語知識 65%, 読解 93%, 聴解 81% over 7 days; 文脈規定 38% is his worst type). 読解 was weakest on past tests,
so keep it daily, but don't add extra 読解 unless the analyze report shows it falling again.
Day 1 = 2026-10-29. Explanations: Japanese `exp` + one short English line (`en`) + a full English explanation (`enx`).

**Final sets (2026-12-05 and 2026-12-06), added by the improver on 2026-12-03:** these override the per-type caps below.
- 文脈規定 **8** and 漢字読み **6**, all targeted. Build them from his actual near-misses in "Recent mistakes": every
  question uses the word he confused as a distractor next to the right one (e.g. 補填/補足, 追及/追求, 足並み/足取り,
  目処/兆し, いっそ/なまじ/ろくに, まばら/おろそか, まちまち/ありきたり, 侮れない/欺けない; readings 甚大 じんだい/じんたい,
  滞る とどこおる/とどまる, 委託 いたく/いだく, 円滑 えんかつ/えんこう, 措置 そち, 抑制 よくせい, 著しい いちじるしい).
  New sentences, never copies. The `enx` must say in one line how to tell the pair apart.
- 2 questions on the trap 〜とばかりに vs 〜んばかりに (his wrong pick twice), 1 each on the slow items (欺く, 促す, 試行錯誤).
- Added 2026-12-03 late (his last session before the sets): also use 浮き彫り/しわ寄せ, 醍醐味/趣向, めざましい/たくましい
  as 文脈規定 pairs, and make 3 of the 8 grammar questions his real grammar misses with his wrong pick as a distractor:
  〜なくしては/をよそに, 〜をおいて/をもって, 〜たところで/からには. 1 文の組み立て on 〜べくして (forgotten item).
- To keep the set ~35: grammar 8, 文の組み立て 2, 用法 2, no 文章の文法; reading 1 中文 + 1 短文; listening 6 (mix as in 本番レベル 聴解 below).
- `report` names the 3 pairs he most needs to separate, nothing else new.
- Added 2026-12-05 late (his 90-answer session the night before): for **12-06** the 漢字読み 6 must include his newest
  look-alike readings with his wrong pick as a distractor: 翻す ひるがえす/くつがえす (×2 trap), 頑な かたくな/がんこ, 偽る いつわる/あざむく,
  発端 ほったん/はったん, 遺憾 いかん/ゆいかん, 賄う まかなう/やしなう. 文脈規定 also covers きっぱり/めっきり, ずさん/ささやか,
  うってつけ/うわのそら, いたわる/ためらう. Grammar misses to reuse: 〜を限りに/を皮切りに, 〜をふまえて/にひきかえ (forgotten),
  〜かいもなく/うえに. Keep the set ~35 — replace older pairs he has since answered right, don't add questions.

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
   - **本番レベル (from 2026-12-03, his request: "too easy, make it like the real test").** Every question must be at
     real N1 difficulty or slightly above. Check each one against this before saving:
     - 読解: the answer is never a sentence copied from the passage. Ask for 筆者の主張, the reason behind an
       underlined part, or what これ/そのような points to — things that need the whole paragraph. Every distractor
       reuses the passage's own words but twists them (half true, overgeneralised, cause/effect reversed, the opinion
       the author argues against). Passages are abstract 評論/エッセイ (society, language, science, art, work), with
       a turn (しかし/とはいえ) and the author's real point in the last paragraph. Length: 短文 220–250字, 中文 550–600字,
       長文 1000–1200字. 統合理解: two texts that partly agree and partly disagree.
     - **読解 本番+ (v27, his 12-04 note "本番の読解はもっと難しい、難易度を上げて、過去の試験を調べてから").** Measured gap
       (12-04): his 読解 is 93% but 13 of 17 recent passages were 短文; 統合理解 averaged 380字 (real ≈ 600), 長文 often
       660–970字, 主張理解 (問題12, 4 questions on the real test) was never written, and 12 of 54 right answers copied a
       10-char run of the passage. Official format (jlpt.jp N1 guideline): 中文 ≈500字 評論/解説/エッセイ asking
       因果関係・理由; 長文 ≈1000字 解説/エッセイ/小説 asking 概要・筆者の考え; 主張理解 ≈1000字 社説/評論, abstract and
       logical, asking the overall claim; since 2022-12 中文 is 4 passages × 2 questions. Rules for every new passage:
       - Mark it `"honban": true`. tools/validate.mjs then enforces: 短文 ≥220, 中文 ≥500, 長文/主張理解 ≥1000,
         統合理解 ≥600 (A+B together, each ≥280), 情報検索 ≥600 chars, and **the right answer may not share any
         12-character run with the passage** — paraphrase it with different words (原因→背景, 減る→歯止めがかからない).
       - Write it the way real 評論 is hard: abstract nouns (〜性, 〜化, 〜観), 筆者 first states the common view at
         length, concedes (確かに〜。だが), and the claim is stated indirectly (〜のではないだろうか / 〜にほかならない)
         or only implied in the last paragraph. One sentence of ≥80 chars with nested modifiers per paragraph.
       - Questions: at least one per passage needs two separated paragraphs to answer (e.g. why the author
         rejects the view in ¶1, answered in ¶3). Distractors: the common view the author argues against; a true
         detail that is not the main point; a claim one step too strong (必ず/すべて/〜べきだ); cause and effect swapped.
       - Mix: rotate 主張理解 (`kind: "opinion"`, 1000–1200字, 3 questions incl. 「筆者の主張に最も近いもの」) into the
         長文 slot at least every other day; 中文 as post-2022 (2 questions each).
       - 12-06 (exam morning): reading = 1 中文 + 1 短文, both `honban`, no long passage (he has no time on exam day).
     - 聴解 (v26, from data/research/n1-listening-patterns.json, his 12-04 request "listening is too easy"). Mark every
       new listening question `"honban": true`; tools/validate.mjs enforces the lengths below (chars of script text).
       - response (即時応答): 30–55 chars, and the meaning must be **indirect**: irony, a polite refusal that trails off,
         a double negative (わからなくはない/ないはずがない), keigo bans, or N1 grammar (〜っこない, 〜ときたら, よりによって,
         〜までもなく, 〜かねる, 〜ものを). The right reply shares few words with the remark; the two wrong replies reuse its
         words or answer the literal meaning. Never a reply that is wrong only because it contradicts a stated fact.
       - task / point: ≥ 380 chars, 9–13 turns, fillers, printed choices. task: 3–4 tasks are mentioned (done, not
         needed, later, first) and the order changes mid-talk. point: the other speaker guesses 2–3 reasons, each is
         denied, a result (結果的に) is mixed in, and the real reason comes after 実は/ただ.
       - summary (概要理解): ≥ 300 chars, monologue, `"printed": false`, intro gives only the situation (never the
         question), the `ask` is heard after the talk, and every choice is something the speaker said (a concession with
         もちろん, a view they argue against, a detail).
       - integrated (統合理解, sub `integrated`): ≥ 450 chars, at least 1 per daily set. Either an announcement of 4 options
         with times and conditions (N voice) followed by 2 people with different constraints (printed option names, two
         questions as two items on the same script), or a 3-speaker discussion (F, M, N) with `"printed": false`. The
         first suggestion is dropped, and the decision comes with a condition.
       - Daily listening mix: 2 response, 1 task, 1 point, 1 summary, 1 integrated.
     - 言語知識: N1-only vocabulary and grammar (no N2 points), distractors that are all grammatical-looking N1 forms
       with close meanings, so the learner must know the nuance (e.g. とばかりに vs んばかりに, にかこつけて vs をいいことに).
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
