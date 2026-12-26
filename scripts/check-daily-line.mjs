/* (v0.8.5) 일일 퍼즐 = 퍼즐 번호 하나 + 라인 하나 — 회귀 검사.
 *  · lib/dailyLine.js: 라인 하나만 담고(lines·tree 없음), 날짜마다 결정적이며, 합법 수순만, FEN 퍼즐도 받는다. 옛 형식 객체는 거부한다.
 *  · 일일 퍼즐을 puzzles 표에 복사해 올리지 않는다(예전 복사본이 공개 퍼즐 목록에 섞였다), 내 퍼즐 목록에도 넣지 않는다.
 *  · 소셜 탭은 일일 퍼즐을 일반 풀이 화면이 아니라 전용 화면(DailyPuzzleScreen)으로 연다.
 *  · 서버 캐시 RPC는 새 형식(id 'daily:날짜', srcNo)으로 대조한다(BUG-251), 일일 퍼즐 데이터 초기화는 한 번만 실행된다.
 *  실행: node scripts/check-daily-line.mjs (prebuild에 포함) */
import { readFileSync } from "node:fs";
import { buildDailyLine, isDailyLine, dailySolverPuzzle, dailyLineIndex, normalizeDailyStreak, DAILY_LINE_V } from "../src/lib/dailyLine.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

// 1) PGN 퍼즐: Scholar's mate 직전 — 백 차례, 정답 Qxf7#
const startSans = ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6"];
const lines = [{ tag: "L1", sans: ["Qxf7#"] }, { tag: "L2", sans: ["Qxf7#"] }, { tag: "L3", sans: ["Bxf7+", "Ke7", "Qxe5#"] }, { tag: "bad-even", sans: ["Qxf7#", "Kxf7"] }];
const a = buildDailyLine({ dateStr: "2026-12-19", lines, startSans, srcNo: 123456, srcId: "x|y", name: "n", opening: "o", themes: ["checkmate"], setupSans: startSans.slice(0, -1), mistakeSan: "Nf6" });
ok(a, "PGN 퍼즐로 일일 퍼즐을 만들지 못함");
if (a) {
  ok(a.v === DAILY_LINE_V && a.id === "daily:2026-12-19" && a.isDaily, "id·버전 형식이 다름: " + a.id);
  ok(!("lines" in a) && !("tree" in a) && !("solution" in a), "일일 퍼즐 객체에 라인 전체(lines·tree·solution)가 남아 있음");
  ok(Array.isArray(a.line) && a.line.length % 2 === 1, "라인이 풀이자 수로 끝나지 않음");
  ok(a.lineNo >= 1 && a.lineNo <= 3, "짝수 길이(미완성) 라인이 후보에 들어감: lineNo " + a.lineNo);
  ok(a.srcNo === 123456 && a.srcTag && a.srcId === "x|y", "원래 퍼즐 번호·라인 태그가 없음");
  ok(isDailyLine(a), "만든 일일 퍼즐이 isDailyLine을 통과하지 못함");
  const b = buildDailyLine({ dateStr: "2026-12-19", lines, startSans, srcNo: 123456 });
  ok(b && b.lineNo === a.lineNo, "같은 날짜인데 다른 라인을 고름");
}
// 날짜마다 고르는 자리 — 범위 안, 여러 날짜에 걸쳐 한 자리만 나오지 않음
const idxs = new Set();
for (let d = 1; d <= 28; d++) { const i = dailyLineIndex("2026-12-" + String(d).padStart(2, "0"), 3); ok(i >= 0 && i < 3, "dailyLineIndex 범위 밖: " + i); idxs.add(i); }
ok(idxs.size > 1, "28일 동안 늘 같은 라인 자리만 고름");
// 2) 불법 수순 → null
ok(buildDailyLine({ dateStr: "2026-12-19", lines: [{ tag: "x", sans: ["Qxa8"] }], startSans }) === null, "불법 수순 라인으로 일일 퍼즐을 만듦");
ok(buildDailyLine({ dateStr: "bad", lines, startSans }) === null, "날짜 형식 검사가 없음");
// 3) FEN 퍼즐(칸이 모자란 FEN 포함)
const fen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w";
const f = buildDailyLine({ dateStr: "2026-12-20", lines: [{ tag: "L1", sans: ["Ra8#"] }], fen, srcNo: 222222, srcId: "fen:x" });
ok(f && isDailyLine(f) && f.setupSans === null && f.line[0] === "Ra8#", "FEN 퍼즐로 일일 퍼즐을 만들지 못함");
// 4) 옛 형식 거부
ok(!isDailyLine({ id: "123456-2", isDaily: true, date: "2026-12-19", lines: [{ tag: "L1", solution: ["Qxf7#"] }], setupSans: startSans, mistakeSan: "Nf6" }), "옛 형식 일일 퍼즐 객체를 통과시킴");
// (BUG-319) 남이 먼저 올린 캐시: 화면이 그리는 칸에 객체가 섞이면 버리고, 등급·평가치·동등 정답은 정해진 모양만 남긴다
if (a) {
  for (const bad of [{ name: { x: 1 } }, { opening: ["a"] }, { opening: "x".repeat(1000) }, { themes: [{}] }, { themes: "x" }, { srcNo: {} }, { lineNo: {} }, { setupSans: [{}] }, { mistakeSan: {} }, { srcTag: {} }, { line: [["e4"]] }]) ok(!isDailyLine({ ...a, ...bad }), "(BUG-319) 잘못된 형식의 캐시를 통과시킴: " + JSON.stringify(bad).slice(0, 60));
  const first = a.line[0], evil = [null, 1, "x", [], [{ k: { x: 1 }, ev: { cp: "9" }, a: [{}, "zz", "Qh9"] }], [{ k: "constructor", ev: { cp: null }, a: "x" }], [{ k: "__proto__", ev: { mate: {} } }], [{ ev: [] }]];
  for (const meta of evil) { let n = null; try { n = isDailyLine({ ...a, meta }) && dailySolverPuzzle({ ...a, meta }).tree.children[0]; } catch { /* 아래에서 실패 */ } ok(n && n.san && n.kind === undefined && n.ev === undefined && n.accept === undefined, "(BUG-319) 잘못된 meta를 거르지 않음: " + JSON.stringify(meta)); }
  const good = dailySolverPuzzle({ ...a, meta: [{ k: "best", ev: { mate: 2, win: "w", plies: 3, junk: {} }, a: [first, "Zz9"] }] }).tree.children[0];
  ok(good.kind === "best" && JSON.stringify(good.ev) === '{"mate":2,"win":"w","plies":3}' && good.accept.length === 1, "(BUG-319) 올바른 meta까지 버림");
}
if (a) ok(!isDailyLine({ ...a, line: ["Qxa8"] }), "불법 라인을 담은 객체를 통과시킴");
// (BUG-319) 만든 것은 언제나 확인을 통과한다 — 시작 수순이 긴 퍼즐(id가 수백 자)도 열린다
{ const w = ["Nf3", "Nf6", "Ng1", "Ng8"], long = Array.from({ length: 200 }, (_, i) => w[i % 4]), id = long.join(" ") + "|e4";
  const b = buildDailyLine({ dateStr: "2026-12-26", lines: [{ tag: "L1", sans: ["e4", "e5", "d4"] }], startSans: long, setupSans: long.slice(0, -1), mistakeSan: long[199], srcNo: 1, srcId: id, name: "가".repeat(900) });
  ok(b && isDailyLine(b) && b.srcId === id && b.name.length === 200, "(BUG-319) 시작 수순이 긴 퍼즐의 일일 퍼즐을 만들지 못함");
  const two = [{ tag: "L1", sans: ["e4", "e5", "d4"] }, { tag: "L2", sans: ["d4", "d5", "c4"] }];
  for (const [i, l] of two.entries()) { const k = buildDailyLine({ dateStr: "2026-12-26", lines: two, preferLine: l.sans }); ok(k && k.srcTag === l.tag && k.lineNo === i + 1, "캐시의 라인을 이어 쓰지 않음"); }
  const base = buildDailyLine({ dateStr: "2026-12-26", lines: two }), fake = buildDailyLine({ dateStr: "2026-12-26", lines: two, preferLine: ["a3", "a6", "h3"] });
  ok(base && fake && base.srcTag === fake.srcTag, "(BUG-319) 원래 퍼즐에 없는 라인을 캐시에서 받아들임"); }
// 5) 연속 기록 초기화
ok(normalizeDailyStreak({ count: 9, best: 20, lastDate: "2026-12-18" }).count === 0, "버전 표시 없는 옛 연속 기록이 그대로 남음");
ok(normalizeDailyStreak({ count: 3, best: 5, lastDate: "2026-12-18", v: DAILY_LINE_V }).count === 3, "새 연속 기록을 지움");

// 6) 연결 지점(소스) 검사
const common = read("src/app/common.jsx");
const cachedFn = common.slice(common.indexOf("export function resolveDailyPuzzleCached("), common.indexOf("export function openingNameOf("));
ok(cachedFn.length > 0 && !/puzzleShare\(/.test(cachedFn), "resolveDailyPuzzleCached가 일일 퍼즐을 puzzles 표에 다시 올림(puzzleShare)");
ok(/dailyFromSource\(dateStr, cached\.srcNo, cached\.line\)/.test(cachedFn) && /srcId: null, srcTag: null, name: "", opening: "", themes: \[\], meta: \[\]/.test(cachedFn), "(BUG-319) 캐시 내용을 원래 퍼즐에서 다시 만들지 않고 그대로 씀");
ok(/isDailyLine\(d\)/.test(common), "서버 캐시에서 옛 형식 일일 퍼즐을 거르지 않음");
const resolveFn = common.slice(common.indexOf("async function resolveDailyPuzzle("), common.indexOf("async function fetchDailyPuzzleCache("));
ok(/buildDailyLine\(/.test(resolveFn) && !/lines:\s*p\.lines|tree:\s*p\.tree/.test(resolveFn), "resolveDailyPuzzle가 라인 하나가 아니라 퍼즐 전체를 돌려줌");
const puzzleTab = read("src/app/puzzle.jsx");
ok(/if \(active && active\.isDaily\) return isDailyLine\(active\)\s*\?\s*<DailyPuzzleScreen/.test(puzzleTab), "소셜 탭이 일일 퍼즐을 전용 화면(DailyPuzzleScreen)으로 열지 않음");
const app = read("src/App.jsx");
ok(/supportedPuzzleList = \(arr\) => \(Array\.isArray\(arr\) \? arr\.filter\(\(p\) => isSupportedPuzzle\(p\) && !p\.isDaily\)/.test(app), "내 퍼즐 목록에서 일일 퍼즐을 거르지 않음");
ok(/if \(!puzzleActive \|\| puzzleActive\.isDaily\) return; setPuzzles\(/.test(app), "연 일일 퍼즐이 내 퍼즐 목록에 쌓임");
ok(/<PuzzleTab onDailySolved=\{onSolved\}/.test(app), "일일 퍼즐 완료가 App onSolved로 이어지지 않음(오늘의 퍼즐 퀘스트·연속 기록)");
ok(!/setDailyPuzzleStreak\((d|pr)\.dailyPuzzleStreak/.test(app), "불러온 연속 기록을 normalizeDailyStreak 없이 그대로 씀");
const sql = read("supabase-setup.sql");
ok(/'v0\.8\.5_daily_puzzle_reset'[\s\S]*delete from public\.daily_puzzle_picks where true;[\s\S]*insert into public\.oc_once\(key\) values \('v0\.8\.5_daily_puzzle_reset'\)/.test(sql), "일일 퍼즐 초기화 블록(한 번만 실행)이 없음");
ok(/\(p_data ->> 'srcNo'\) is distinct from v_pick::text/.test(sql), "daily_puzzle_cache_put이 원래 퍼즐 번호(srcNo)로 대조하지 않음(BUG-251)");

if (fails.length) { console.error("✗ daily line check 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✓ daily line check: 일일 퍼즐 라인 하나·결정적 선택·합법 수순·FEN 퍼즐·옛 형식 거부·전용 화면·초기화 블록");
