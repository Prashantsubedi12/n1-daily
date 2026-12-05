// English menus and labels (設定 → 表示言語). Study content stays Japanese, like the real test.
//
// Works on what is on screen: every text node and label outside the study content is matched
// against PHRASES (whole text) and then PATTERNS (text with numbers). Anything not listed stays
// Japanese, so a missing entry is harmless. Content is never touched: question text, choices,
// passages, scripts, explanations, cards and anything inside CONTENT below.

import { getState } from './store.js';

const CONTENT = [
  '.qtext', '.choice', '.tile', '.slot', '.passage', '.ptext', '.exp', '.script', '.narr', '.wl-q', '.wl-a',
  '.lc-main', '.lc-read', '.lc-ex', '.lc-mean', '.lc-note', '.lc-sub', '.reading-evidence p', '.reading-distractor',
  '.mgrid', '.order-line', '.en', 'ruby', '.stem', 'textarea', 'input', '[data-jp]', '.feedback-list',
].join(',');

const TYPE = {
  漢字読み: 'Kanji reading', 文脈規定: 'Word in context', 言い換え類義: 'Paraphrase', 用法: 'Usage',
  文法形式の判断: 'Grammar form', 文の組み立て: 'Sentence order', 文章の文法: 'Text grammar',
  言語知識: 'Vocab & grammar', 読解: 'Reading', 聴解: 'Listening', '語彙・文法': 'Vocab & grammar',
  '内容理解（短文）': 'Short passages', '内容理解（中文）': 'Mid-length passages', '内容理解（長文）': 'Long passages',
  統合理解: 'Integrated comprehension', 主張理解: "Writer's opinion", 情報検索: 'Information search',
  課題理解: 'Task-based', ポイント理解: 'Key points', 概要理解: 'Gist', 即時応答: 'Quick response',
};

const PHRASES = {
  ...TYPE,
  // Tab bar and pages
  ホーム: 'Home', 新出: 'New', 練習: 'Practice', 復習: 'Review', 記録: 'Stats', メニュー: 'Menu',
  設定: 'Settings', '設定 ›': 'Settings ›', '意見・更新': 'Feedback & updates', '読み込み中…': 'Loading…',
  // Home
  モモ先生: 'Momo-sensei', モモ先生と今日の進み具合: "Momo-sensei and today's progress", 目標: 'Goal',
  今日の最優先: "Today's priority", '読解・短文': 'Reading · short', 読解の続き: 'Continue reading',
  短文で根拠をつかむ: 'Find the evidence in a short text', '前回の続きから。': 'Pick up where you left off.',
  '今日の読解はクリアしました。': "Today's reading is done.", '短文を読み込めませんでした。': "Couldn't load the short text.",
  読解を始める: 'Start reading', 復習を見る: 'See review', 練習を見る: 'See practice', 続きから: 'Continue',
  途中の練習: 'Unfinished round', 更新を適用: 'Apply update', 今日の練習: "Today's practice", 初回正答率: 'First-try accuracy',
  データ不足: 'Not enough data', 更新: 'New', 再確認: 'Check again', オフライン対応: 'Works offline',
  試験当日: 'Exam day', 試験終了: 'Exam over', 本番まで: 'Exam in ', まだ: 'not yet',
  '一部の教材を読み込めませんでした。': "Some study files couldn't load.",
  '本日分はまだありません。問題集で練習できます。': "Today's set isn't ready yet. You can practise from the question bank.",
  同期エラー: 'Sync error', '同期オフ：設定で同期キーを入力': 'Sync off: add your sync key in Settings',
  未同期: 'never', たった今: 'just now',
  '問題データを読み込めませんでした。接続を確認して、もう一度お試しください。': "Couldn't load the questions. Check your connection and try again.",
  再読み込み: 'Reload', 出題できる問題がありません: 'No questions available', 今日の復習はありません: 'Nothing to review today',
  '途中のラウンドがあります。保存済みの解答は残し、新しいラウンドを始めますか？': 'You have an unfinished round. Keep its saved answers and start a new round?',
  // New cards
  今日の新出: "Today's new items", 新出カード: 'New items', '新出カードはまだありません。': 'No new items yet.',
  文法: 'Grammar', 語彙: 'Vocabulary', 覚えた: 'Got it', 漢字マッチ: 'Kanji match', これまでの新出: 'Earlier new items',
  過去の教材を読み込む: 'Load earlier material', '過去の教材を読み込めませんでした。': "Couldn't load earlier material.",
  '復習期間：試験まで新出カードはありません': 'Review phase: no new cards until the exam',
  '新しいカードは最後の新出日で終わりです。下のカードは復習用です。毎日の新しい問題はホームの「今日の練習」にあります。': "New cards ended on the date shown above. The cards below are for review. Fresh questions arrive every day in Today's practice on Home.",
  今日の練習へ: "Go to today's practice",
  '今日の新出コンプリート🎉': "Today's new items done 🎉", 新出の確認: 'New items check', 読み上げ: 'Read aloud',
  // Practice / review
  分野別練習: 'Practice by section', '解いた数/全問・正答率': 'Answered / total · accuracy', 'N2 復習': 'N2 review',
  'N2 文法・語彙ミックス': 'N2 grammar & vocab mix', '弱点（直近14日）': 'Weak points (last 14 days)', 解く: 'Start',
  '1→2→4→7日後と間隔を空けて出ます。': 'Comes back after 1 → 2 → 4 → 7 days.', 間違いノート: 'Mistake notebook',
  まとめて解く: 'Do them all', '間違えた問題がここに溜まります。': 'Questions you get wrong collect here.',
  まぐれ: 'Lucky guess', 未解答: 'Not answered',
  // Stats
  学習日数: 'Study days', 総解答数: 'Total answers', '分野別 正答率（14日）': 'Accuracy by section (14 days)',
  '縦線は目標70%。合格は総合100/180・各分野19点以上。': 'The line is the 70% target. To pass: 100/180 overall and at least 19 in each section.',
  今日のクエスト: "Today's quests", レベル: 'Level', XPのしくみ: 'How XP works', '毎日の解答数（14日）': 'Answers per day (14 days)',
  問題形式別: 'By question type', 回答: 'Answers', 全期間: 'All time', '14日': '14 days', '読解スピード（14日）': 'Reading speed (14 days)',
  文章: 'Passages', 速さ: 'Speed', 目安比: 'vs target', '100%以下なら本番に間に合うペース。': 'At 100% or below you are fast enough for the exam.',
  // Settings
  表示言語: 'Menu language', 自動: 'Auto', 学習: 'Study', '1日の目標': 'Daily goal', 解説に英語の補足を表示: 'Show English in explanations',
  解説にふりがな: 'Furigana in explanations', '問題文を明朝体に（本番と同じ）': 'Mincho font for questions (like the exam)',
  文字を大きく: 'Larger text', 効果音: 'Sound effects', 聴解の音声: 'Listening audio',
  'このブラウザは音声読み上げに対応していません。': "This browser can't play speech.", '本番モード（音声は1回だけ）': 'Exam mode (audio plays once)',
  '端末の声を選ぶ（予備用）': "Choose the phone's voice (backup)", 女性の声: 'Female voice', 男性の声: 'Male voice', テスト再生: 'Test playback',
  '聴解は録音した音声（自然な声・男女）で流れます。録音がない問題だけ端末の声を使います。': "Listening uses recorded natural voices (a woman and a man). Only questions without a recording use the phone's voice.",
  '録音をすべてダウンロード（電車・オフライン用）': 'Download all recordings (for offline / the train)',
  '録音の一覧を読み込み中…（オフラインでは端末の声を使います）': "Loading the recording list… (offline uses the phone's voice)",
  夜の問題作成と同期: 'Nightly questions & sync', '解答を送ると、夜のAIが間違いから翌日の問題を作ります。': "Send your answers and tonight's AI writes tomorrow's questions from your mistakes.",
  トークン: 'Token', 同期キー: 'Sync key', '合言葉（全端末で同じ）': 'Passphrase (same on every device)',
  '全端末で同じ同期キーを1回入れるだけ。GitHubトークンはサーバーに1つだけ置くので、端末側で作り直す必要はありません。': 'Type the same sync key once on each device. The one GitHub token lives on the server, so devices never need a new token.',
  '他の端末用リンクをコピー': 'Copy link for another device', '旧方式：この端末のGitHubトークン（予備）': 'Old way: this device’s GitHub token (backup)',
  '同期キーがあればここは空でOK。サーバーが未設定のときだけ使います。': 'Leave empty if you have a sync key. Only used when the server isn’t set up.',
  'コピーしました：他の端末でこのリンクを開くと同期キーが入ります': 'Copied: open this link on the other device to set its sync key',
  '未設定：設定で同期キーを入れてください': 'Not set up: add your sync key in Settings',
  '同期キーが違います：Vercel の SYNC_KEY と同じ合言葉を入れてください': 'Wrong sync key: use the same passphrase as SYNC_KEY on Vercel',
  'サーバー未設定：Vercel に GITHUB_TOKEN と SYNC_KEY を入れてください': 'Server not set up: add GITHUB_TOKEN and SYNC_KEY on Vercel', 接続テスト: 'Test connection', 今すぐ同期: 'Sync now', '確認中…': 'Checking…', '同期中…': 'Syncing…',
  学習記録とバックアップ: 'Study record & backup', '記録はこの端末に保存されます。端末を移すときに使います。': 'Your record is saved on this device. Use this to move to another device.',
  バックアップを保存: 'Save backup', 復元方法: 'Restore mode', 現在の記録に追加: 'Add to current record', 記録と設定を置き換え: 'Replace record and settings',
  バックアップを読み込む: 'Load backup', 操作前の記録に戻す: 'Undo last restore/erase', 記録をすべて消す: 'Erase all records',
  'バックアップから復元しました。': 'Restored from backup.', '操作前の記録に戻しました。': 'Undone.', '記録を消去しました。': 'Records erased.',
  'この端末の記録と設定を、選んだバックアップで置き換えますか？': "Replace this device's record and settings with the chosen backup?",
  '最後の復元または消去の前の記録に戻しますか？': 'Go back to the record from before the last restore or erase?',
  'この端末の学習記録をすべて消します。よろしいですか？': "Erase all study records on this device. Are you sure?",
  // Feedback page
  アプリへの意見: 'Feedback on the app', '使いにくい所・欲しい機能を書いてください。': "Write what's hard to use or what you'd like.",
  送る: 'Send', 保存したメモ: 'Saved notes', 最近の更新: 'Recent updates', 'まだありません。': 'Nothing yet.', '送信中…': 'Sending…',
  '端末に保存しました（同期は未設定）。': 'Saved on this device (sync not set up).', '送りました。今夜の改善エージェントが読みます。': "Sent. Tonight's improver agent will read it.",
  // Quiz
  ホームへ: 'Home', 'この問題はまだ読み込めません。接続を確認して再読み込みしてください。': "This question can't load yet. Check your connection and reload.",
  'スクリプト練習。聴解の実力目安には含まれません。': "Script practice. Doesn't count toward your listening estimate.",
  スクリプトで練習する: 'Practise with the script', スクリプト: 'Script', 音声を再生: 'Play audio',
  '本番モード：再生は1回だけ': 'Exam mode: plays once', 何度でも再生できます: 'Play as often as you like', '▶で聞いてから答えよう': 'Press ▶ and listen before you answer', '音声を準備中…': 'Preparing audio…',
  '再生中…': 'Playing…', '再生終了（本番モード）': 'Finished (exam mode)', 'もう一度聞くには ▶': 'Press ▶ to listen again',
  '再生が中断されました。もう一度再生できます。': 'Playback stopped. You can play it again.',
  '日本語の音声を再生できませんでした。再試行するか、スクリプト練習を選べます。': "Couldn't play the audio. Try again, or practise with the script.",
  '○ 正解': '○ Correct', 'この端末に記録しました。': 'Saved on this device.', 'この端末に記録しました': 'Saved on this device',
  問題を報告: 'Report question', まぐれだった: 'Lucky guess', 'まぐれ ✓ 復習に回します': 'Lucky ✓ added to review',
  本文の根拠を見る: 'Show the evidence', 正解が2つある: 'Two correct answers', 正解がおかしい: 'Answer is wrong',
  日本語が不自然: 'Unnatural Japanese', 解説がわかりにくい: 'Explanation unclear', '並べ方も完璧！': 'Order is perfect too!',
  '⬆️ レベルアップ！': '⬆️ Level up!', 今日: 'Today', '🎁 今日のクエスト': "🎁 Today's quests",
  '全問正解。見直しはなし！': 'All correct. Nothing to review!', 解き直し: 'Retry mistakes', 次へ: 'Next', 終了: 'Finish',
  正答率: 'Accuracy', 本文: 'Text', 資料: 'Document',
  やめる: 'Quit', 中断してホームへ: 'Quit to home', 問題の進み具合: 'Question progress', 練習の結果: 'Round results',
  間違えた問題を解き直す: 'Redo the ones you missed', もう一度: 'Again', 結果を見る: 'See results', '達成！': 'Done!',
  'タップで並べる・もう一度タップで戻す。★が答え。': 'Tap to place, tap again to take back. ★ is the answer.', 並べ方を確定: 'Confirm order',
  '短い発話を聞いて、最もよい返事を選んでください': 'Listen to the short remark and choose the best reply', 音声を聞いて答えてください: 'Listen and answer',
  '質問と選択肢は音声だけ（本番と同じ）。最後まで聞いて答えてください': 'Question and choices are audio only, like the real test. Listen to the end, then answer',
  // Quests, levels, badges
  漢字読みで5問正解: '5 correct in kanji reading', 読解を6問解く: 'Answer 6 reading questions', 聴解を5問解く: 'Answer 5 listening questions',
  '5問連続で正解する': 'Get 5 right in a row', 'ラウンドを2回最後まで': 'Finish 2 rounds', 漢字マッチを1回クリア: 'Clear kanji match once',
  '新出カードを5枚「覚えた」': 'Mark 5 new items "Got it"', 見習い: 'Apprentice', 修行中: 'In training', 中級者: 'Intermediate',
  上級者: 'Advanced', N1の挑戦者: 'N1 challenger', N1マスター: 'N1 master', 初めの一歩: 'First step', 'ラウンドを1回最後まで': 'Finish a round',
  '3日連続': '3-day streak', '3日続けて勉強': 'Study 3 days in a row', '1週間連続': '1-week streak', '7日続けて勉強': 'Study 7 days in a row',
  '2週間連続': '2-week streak', '14日続けて勉強': 'Study 14 days in a row', '30日連続': '30-day streak', '30日続けて勉強': 'Study 30 days in a row',
  目標達成: 'Goal reached', '1日の目標を初めて達成': 'Reach your daily goal for the first time', 目標7回: 'Goal ×7',
  '1日の目標を7日達成': 'Reach your daily goal on 7 days', '合計100問': '100 answers in total', '合計500問': '500 answers in total',
  '合計1000問': '1000 answers in total', '10連続': '10 in a row', '10問連続で正解': 'Get 10 right in a row', パーフェクト: 'Perfect',
  '5問以上のラウンドを全問正解': 'All correct in a round of 5+', 漢字ハンター: 'Kanji hunter', 漢字読みで合計50問正解: '50 correct in kanji reading',
  読書家: 'Bookworm', 読解を合計50問: '50 reading questions', 耳がいい: 'Good ears', 聴解を合計50問: '50 listening questions',
  マッチ名人: 'Match master', 漢字マッチを5回クリア: 'Clear kanji match 5 times', クエスト制覇: 'Quest champion',
  '1日のクエストを全部達成': "Complete all of a day's quests", 朝活: 'Early bird', 朝7時前に勉強: 'Study before 7 am',
  'セーフ！': 'Saved!', 'ストリーク・フリーズで連続記録を守った': 'A streak freeze protected your streak',
  // Kanji match
  'マッチに使える単語がまだありません。': 'No words for matching yet.', '漢字と読みをペアにしよう！': 'Pair each kanji with its reading!',
  '❌ ミス': '❌ Misses', 間違えたペア: 'Wrong pairs', もう一回: 'Again',
  // Momo-sensei's lines
  'おつかれさま！ 今日も短い練習から始めよう。': "Good work! Let's start today with a short practice.",
  'いいね！': 'Nice!', 'その調子！': 'Keep it up!', 'ナイス！': 'Nice one!', '正解！よく覚えてるね': 'Correct! You remember it well',
  'バッチリ！': 'Perfect!', 'さすが！': 'Impressive!', '正解！あとは少しスピードを上げよう⏱': 'Correct! Now speed up a little ⏱',
  '正解。本番は時間との勝負、次はもっと速く': 'Correct. The exam is a race against time; faster next time',
  '今度はバッチリ！もう忘れないね': "Got it this time! You won't forget it now", '2回目で取れた。これで覚えたね✨': 'Right on the second try. Now you know it ✨',
  'おしい！ここはよく狙われるところ': 'So close! This point is tested a lot', 'ドンマイ。解説を読めば次は取れる': "Don't worry. Read the explanation and you'll get it next time",
  'ひっかけだったね。理由を見てみよう👇': "That was a trap. Let's see why 👇", '大丈夫、今間違えておけば本番では間違えない': "It's fine. Miss it now, not on exam day",
  '前回も同じ選択肢を選んでたよ⚠️ ここは要注意！': 'You picked the same option last time ⚠️ Watch out here!',
  'ひと息ついて。1問ずつでいいよ': 'Take a breath. One question at a time', '難しいのが続くね。焦らずいこう': 'A run of hard ones. No rush',
  '最後にもう一回出すから、ここで覚えちゃおう': "It comes back at the end, so learn it now",
  'ほぼ完璧！🎉 合格する人の解き方だよ': "Almost perfect! 🎉 That's how people who pass answer", '素晴らしい！このレベルを毎日キープしよう': 'Excellent! Keep this level every day',
  'いい結果！次も答えの根拠を意識しよう': 'Good result! Keep looking for the evidence', 'よくできました！自信持っていいよ': 'Well done! Be confident',
  'あと一歩！間違えた問題を解き直せば伸びるよ': "Nearly there! Redo your mistakes and you'll improve", '悪くない。見直しで点に変えよう': 'Not bad. Turn the review into points',
  '今日は手強かったね。でも解いた分だけ強くなる💪': 'Tough today. Every answer makes you stronger 💪', '大丈夫。間違えた問題こそ伸びしろだよ': 'It\'s okay. Your mistakes are where you grow',
  '前に読んだ文章で、答えの根拠をもう一度確認します。': 'Check the evidence again in a text you read before.',
  'まずは短文1題。答えの根拠を本文から探しましょう。': 'Start with one short text. Find the evidence for the answer in it.',
};

const HI = { 'まだ起きてる？': 'Still up?', 'おはよう！': 'Good morning!', 'ナマステ🙏': 'Namaste 🙏', 'こんにちは！': 'Hello!', 'おつかれさま！': 'Good work!' };
const hi = h => HI[h] ?? h;
const typeName = t => TYPE[t] ?? t;

const PATTERNS = [
  [/^(\S+) 今日の目標クリア！$/, m => `${hi(m[1])} Today's goal is done!`],
  [/^(\S+) あと(\d+)問で目標達成！$/, m => `${hi(m[1])} ${m[2]} more to reach your goal!`],
  [/^(\S+) 復習が(\d+)問待ってるよ。$/, m => `${hi(m[1])} ${m[2]} questions are waiting for review.`],
  [/^(\S+) 今日も短い練習から始めよう。$/, m => `${hi(m[1])} Let's start today with a short practice.`],
  [/^Day (\d+) · 本番まで$/, 'Day $1 · Exam in '],
  [/^問題(\d) (\S+?)(・(.+))?$/, m => `Part ${m[1]} · ${typeName(m[2])}${m[4] ? ' · ' + m[4] : ''}`],
  [/^未設定・アプリ (v\d+)$/, 'Not set up · app $1'],
  [/^アプリ (v\d+)・最終同期：([^・]+)・この端末の解答 (\d+)問(・.*)?$/, m => `App ${m[1]} · last sync: ${agoEn(m[2])} · ${m[3]} answers on this device${m[4] || ''}`],
  [/^(\d+)\/(\d+)・全部で🧊$/, '$1/$2 · finish all for 🧊'],
  [/^(\d+)\/(\d+)・🧊ゲット$/, '$1/$2 · 🧊 earned'],
  [/^今日(\d+)問解く$/, 'Answer $1 today'],
  [/^正解 \+(\d+)・5連続 \+(\d+)・完走 \+(\d+)・全問正解 \+(\d+)・クエスト \+(\d+)・マッチ \+(\d+)$/, 'Correct +$1 · 5 in a row +$2 · finish +$3 · all correct +$4 · quest +$5 · match +$6'],
  [/^バッジ (\d+)\/(\d+)$/, 'Badges $1/$2'],
  [/^(\d{4}-\d\d-\d\d) (\d+)問 (\d+)%$/, '$1 · $2 Qs · $3%'],
  [/^なし$/, 'none'],
  [/^(読解|聴解|言語知識|語彙・文法)・(?!約|短文$)(.+)$/, m => `${typeName(m[1])} · ${typeName(m[2])}`],
  [/^(\S+)　正答率 (\d+)%$/, m => `${typeName(m[1])} · ${m[2]}% correct`],
  [/^⏱ (\d+)分$/, '⏱ $1 min'],
  [/^今日 (\d+)\/(\d+)問$/, 'Today $1/$2'],
  [/^(🏅 )?新しいバッジ：(.+)$/, m => `${m[1] || ''}New badge: ${m[2].split('・').map(p => PHRASES[p.replace(/^\p{Extended_Pictographic}+/u, '')] ? p.replace(/^(\p{Extended_Pictographic}*)(.*)$/u, (_, e, n) => e + PHRASES[n]) : p).join(' · ')}`],
  [/^(\d+)問$/, '$1 Qs'],
  [/^約(\d+)問$/, '~$1 Qs'],
  [/^(\d+) \/ (\d+)問$/, '$1 / $2'],
  [/^✓ 完了$/, '✓ Done'],
  [/^✓ 完了 ×(\d+)$/, '✓ Done ×$1'],
  [/^(\d+)日連続$/, '$1-day streak'],
  [/^(\d+)日$/, '$1 days'],
  [/^Day (\d+) · $/, 'Day $1 · '],
  [/^試験日 (.+)$/, 'Exam $1'],
  [/^(\d+)問・(\d+)形式$/, '$1 Qs · $2 types'],
  [/^(\d+)問・(\d+)形式・(\d+)文章$/, '$1 Qs · $2 types · $3 passages'],
  [/^(\d+)問 · 正答 (\d+)%$/, '$1 Qs · $2% correct'],
  [/^14日・データ不足$/, '14 days · not enough data'],
  [/^各(\d+)問・(\d+)形式以上で表示（読解は(\d+)文章）$/, 'Shown after $1 Qs and $2 types per section ($3 passages for reading)'],
  [/^今日の目標 (\d+)問中(\d+)問$/, "Today's goal: $2 of $1"],
  [/^読解・約(\d+)分$/, 'Reading · ~$1 min'],
  [/^途中・(\d+)問$/, 'In progress · $1 Qs'],
  [/^同期：(.+)$/, m => `Sync: ${agoEn(m[1])}`],
  [/^本日分はまだありません（最新 (.+)）。$/, "Today's set isn't ready yet (latest $1)."],
  [/^(\d+)問（約(\d+)分）$/, '$1 Qs (~$2 min)'],
  [/^解答 (\d+)回・正解 (\d+)回$/, 'Answered $1× · correct $2×'],
  [/^(\d+)字\/分$/, '$1 chars/min'],
  [/^(\d+) XP・最長 (\d+)日(.*)$/, '$1 XP · best $2 days$3'],
  [/^問が復習待ち$/, 'questions to review'],
  [/^確認問題（(\d+)問）$/, 'Check questions ($1)'],
  [/^(.+) の新出$/, 'New items $1'],
  [/^× 不正解 — 正解は (\d+)$/, '× Wrong — the answer is $1'],
  [/^× 不正解 — ★は「(.+)」$/, '× Wrong — ★ is 「$1」'],
  [/^今日の目標(\d+)問を達成🎉 (.*)$/, m => `Daily goal of ${m[1]} reached 🎉 ${tr(m[2]) ?? m[2]}`],
  [/^🔥 最大(\d+)連続$/, '🔥 Best streak $1'],
  [/^見直し（(\d+)）$/, 'Review ($1)'],
  [/^正解：(.*)$/, 'Answer: $1'],
  [/^あなた：(.*)$/, 'You: $1'],
  [/^正しい順：(.*)$/, 'Correct order: $1'],
  [/^最近迷った「(.+)」を練習します。$/, 'Practise 「$1」, which tripped you up recently.'],
  [/^問題(\d)$/, 'Part $1'],
  [/^(\d+)番目(、星)?$/, (m) => `Blank ${m[1]}${m[2] ? ', star' : ''}`],
  [/^(\d+)問解く$/, 'Answer $1 questions'],
  [/^録音 (\d+)本：すべてオフラインで再生できます$/, '$1 recordings: all play offline'],
  [/^録音 (\d+)本・この端末に保存済み (\d+)本$/, '$1 recordings · $2 saved on this device'],
  [/^ダウンロード中… (\d+)\/(\d+)$/, 'Downloading… $1/$2'],
  [/^端末の声（予備）：(\d+)種類$/, "Phone voices (backup): $1"],
  [/^端末の声（予備）：なし$/, 'Phone voices (backup): none'],
  [/^アプリ (v\d+)・問題数：(\d+)・試験日：(.+)$/, 'App $1 · questions: $2 · exam: $3'],
  [/^(\d+)日分を送信しました（この端末の解答 (\d+)問）$/, 'Sent $1 day(s) ($2 answers on this device)'],
  [/^最新です（この端末の解答 (\d+)問）$/, 'Up to date ($1 answers on this device)'],
  [/^OK：書き込みできます$/, 'OK: can write'],
  [/^サーバーのGitHubトークンが無効です（(\d+)）：.*$/, 'The server’s GitHub token is invalid ($1): renew GITHUB_TOKEN on Vercel (nothing to do on this device)'],
];

function agoEn(s) {
  return s.replace(/^(\d+)分前$/, '$1 min ago').replace(/^(\d+)時間前$/, '$1 h ago').replace(/^(\d+)日前$/, '$1 days ago')
    .replace(/^たった今$/, 'just now').replace(/^未同期$/, 'never').replace(/^まだ$/, 'not yet');
}

const JP = /[぀-ヿ㐀-鿿]/;

// English for one piece of UI text, or undefined when there is none.
export function tr(text) {
  const t = text.trim();
  if (!t || !JP.test(t)) return undefined;
  if (Object.hasOwn(PHRASES, t)) return PHRASES[t];
  for (const [re, out] of PATTERNS) {
    const m = t.match(re);
    if (m) return typeof out === 'function' ? out(m) : t.replace(re, out);
  }
  return undefined;
}

export const english = () => (getState()?.settings?.ui || 'en') === 'en';

function translateText(node) {
  const en = tr(node.nodeValue);
  if (en === undefined) return;
  const lead = node.nodeValue.match(/^\s*/)[0];
  const trail = node.nodeValue.match(/\s*$/)[0];
  node.nodeValue = lead + en + trail;
}

const ATTRS = ['aria-label', 'title', 'placeholder'];

function translateTree(root) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!root.parentElement?.closest(CONTENT)) translateText(root);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE || root.closest(CONTENT)) return;
  for (const a of ATTRS) {
    const v = root.getAttribute(a);
    const en = v && tr(v);
    if (en !== undefined && en) root.setAttribute(a, en);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: n => (n.nodeType === Node.ELEMENT_NODE && n.matches(CONTENT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n);
    else for (const a of ATTRS) {
      const v = n.getAttribute(a);
      const en = v && tr(v);
      if (en) n.setAttribute(a, en);
    }
  }
}

let observer = null;

// Starts translating the page (and everything rendered later) when English is chosen.
export function startI18n() {
  if (!english() || observer || typeof MutationObserver === 'undefined') return;
  translateTree(document.body);
  observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'characterData') translateTree(r.target);
      else if (r.type === 'attributes') translateTree(r.target);
      else r.addedNodes.forEach(translateTree);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const confirm = window.confirm.bind(window);
  window.confirm = msg => confirm(tr(String(msg)) ?? msg);
}
