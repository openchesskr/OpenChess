/**
 * (v0.8.4) 연속 출석·최근 대국 알림 검사 — npm run build 전에 prebuild로 실행. 실행: node scripts/check-attendance.mjs
 *  ① lib/attendance.js: 하루 1회 집계(같은 날 다시 와도 그대로), 어제에 이어 +1, 하루 이상 건너뛰면 1, 일일 퍼즐 연속 이어받기, 7일 출석 계단(기물)
 *  ② App.jsx: 헤더 숫자가 출석 기록(attendShown)이고, 로그아웃 때 연속 기록을 비우며(BUG-239), 출석 기록이 진행 저장(로컬·서버) 양쪽에 들어감
 *  ②-1 (v0.8.5) 헤더 연속 출석을 누르면 퍼즐 탭이 아니라 출석 애니메이션, 애니메이션에 "기록이 끊겨" 문구 없음, 휴대폰 배경음악은 화면이 숨겨지면 멈춤
 *  ③ 최근 대국 알림(v0.8.8): × 버튼(onCloseAll)은 대기열 전체를 비움, 쓸어 넘기기·자동 닫힘(onClose)은 한 장만
 */
import { readFileSync } from "node:fs";
import { attendTick, attendShown, attendLadder, normalizeAttend, prevDay, ATTEND_WEEK_COINS } from "../src/lib/attendance.js";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fails = [];
const eq = (name, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(name + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); };

// ① 순수 로직
eq("prevDay 월말", prevDay("2026-03-01"), "2026-02-28");
eq("prevDay 연말", prevDay("2027-01-01"), "2026-12-31");
const empty = normalizeAttend(null);
let r = attendTick(empty, "2026-12-13");
eq("첫 출석", [r.next.count, r.ticked, r.from, r.broken], [1, true, 0, false]);
eq("같은 날 다시", attendTick(r.next, "2026-12-13").ticked, false);
eq("같은 날 다시 값", attendTick(r.next, "2026-12-13").next.count, 1);
r = attendTick({ count: 4, best: 6, lastDate: "2026-12-12" }, "2026-12-13");
eq("이어서 +1", [r.next.count, r.next.best, r.from, r.broken], [5, 6, 4, false]);
r = attendTick({ count: 9, best: 9, lastDate: "2026-12-10" }, "2026-12-13");
eq("건너뛰면 1", [r.next.count, r.next.best, r.from, r.broken], [1, 9, 0, true]);
r = attendTick(empty, "2026-12-13", { count: 7, best: 7, lastDate: "2026-12-12" });
eq("일일 퍼즐 연속 이어받기", r.next.count, 8);
r = attendTick({ count: 2, best: 2, lastDate: "2026-12-12" }, "2026-12-13", { count: 30, best: 30, lastDate: "2026-12-12" });
eq("출석 기록이 있으면 이어받지 않음", r.next.count, 3);
eq("이상한 저장값", normalizeAttend({ count: "x", lastDate: "어제" }), { count: 0, best: 0, lastDate: null });
eq("끊긴 기록 표시 0", attendShown({ count: 5, best: 5, lastDate: "2026-12-10" }, "2026-12-13"), 0);
eq("어제 기록 표시", attendShown({ count: 5, best: 5, lastDate: "2026-12-12" }, "2026-12-13"), 5);
// 출석 계단: 7일 한 주기(폰·나이트·비숍·룩·퀸·킹·OC 나이트 코인)
const l5 = attendLadder(5);
eq("계단 5일", [l5.start, l5.steps.map((w) => w.lit), l5.steps.findIndex((w) => w.today)], [1, [true, true, true, true, true, false, false], 4]);
eq("계단 종류", l5.steps.map((w) => w.type), ["P", "N", "B", "R", "Q", "K", "COIN"]);
const l7 = attendLadder(7), l8 = attendLadder(8);
eq("7일째는 코인", [l7.steps[6].today, l7.steps[6].lit], [true, true]);
eq("8일째 새 주기 폰부터", [l8.start, l8.steps[0].today, l8.steps[1].lit], [8, true, false]);
const cel = read("src/components/attendCelebration.jsx");
if (!/step\.type === "COIN"/.test(cel) || !/oc-coin\.png/.test(cel)) fails.push("attendCelebration.jsx: 7의 배수 날 칸에 OC 나이트 코인 아이콘이 없음");
if (/FacetCrown/.test(cel)) fails.push("attendCelebration.jsx: 7일째 칸은 왕관이 아니라 OC 나이트 코인(사용자 요청)");
if (/FacetDiamond/.test(cel)) fails.push("attendCelebration.jsx: 마름모(FacetDiamond) 대신 출석 계단 기물을 쓸 것(사용자 요청)");

// ①-2 7일째 코인 보상: 서버가 지급(attend_check_in), 금액은 서버 상수와 화면 상수가 같음
const sql = read("supabase-setup.sql");
const params = /create or replace function public\.economy_params\(\)[\s\S]*?select '(\{[\s\S]*?\})'::jsonb/.exec(sql);
if (!params || JSON.parse(params[1]).attendWeekCoins !== ATTEND_WEEK_COINS) fails.push("출석 7일 보상: 서버 economy_params().attendWeekCoins ≠ ATTEND_WEEK_COINS(" + ATTEND_WEEK_COINS + ")");
const fn = (sql.match(/create or replace function public\.attend_check_in\(\)[\s\S]*?end; \$\$;/) || [""])[0];
if (!fn) fails.push("supabase-setup.sql: attend_check_in 함수가 없음");
else {
  if (!/auth\.uid\(\)/.test(fn) || !/_kst_today\(\)/.test(fn)) fails.push("attend_check_in: 사용자·날짜를 서버가 정하지 않음");
  if (/\(p_/.test(fn.split("\n")[0])) fails.push("attend_check_in: 인자를 받지 않아야 함(날짜·일수를 클라이언트가 정하면 안 됨)");
  if (!/% 7 = 0/.test(fn) || !/kind, ref\) values \(v_uid, 'attend'/.test(fn) || !/_economy_apply\(/.test(fn)) fails.push("attend_check_in: 7의 배수 날 1회 코인 지급(economy_claims attend + _economy_apply)이 없음");
}
if (!/'attend_check_in'/.test(sql.slice(sql.indexOf("v_auth text[] := array[")))) fails.push("supabase-setup.sql: attend_check_in이 로그인 사용자 실행 권한 목록(v_auth)에 없음");
if (!/revoke all on public\.attendance_days from public, anon, authenticated/.test(sql)) fails.push("supabase-setup.sql: attendance_days를 브라우저가 직접 쓸 수 있음");

// ② App 연결
const app = read("src/App.jsx");
if (!/<StreakCount count=\{attendShown\(attendStreak, attendDay\)\}/.test(app)) fails.push("App.jsx: 헤더 StreakCount가 연속 출석(attendShown)을 보여 주지 않음");
if ((app.match(/dailyPuzzleStreak, attendStreak, lineClearOn/g) || []).length < 4) fails.push("App.jsx: attendStreak이 로컬·서버 진행 저장(값·의존성)에 모두 들어 있지 않음");
const lo = app.slice(app.indexOf("const resetAccountState = useCallback("), app.indexOf("}, []);", app.indexOf("const resetAccountState = useCallback(")));   // (v0.8.8) logout과 다른 탭 로그아웃이 함께 쓴다
if (!/const logout = useCallback\(\(\) => \{ authLogout\(\); resetAccountState\(\); \}/.test(app)) fails.push("App.jsx logout: resetAccountState를 부르지 않음");
if (!/setAttendStreak\(ATTEND_EMPTY\)/.test(lo) || !/setDailyPuzzleStreak\(\{ (count: 0|\.\.\.DAILY_STREAK_EMPTY)/.test(lo)) fails.push("App.jsx logout: 연속 기록을 비우지 않음(BUG-239)");
if (!/attendCheckIn\(\)\.then/.test(app) || !/applyEconomyRef\.current\(e\)/.test(app.slice(app.indexOf("attendCheckIn().then")))) fails.push("App.jsx: 로그인 사용자 출석을 서버(attend_check_in)로 하지 않거나 코인 결과를 반영하지 않음");
if (!/ATTEND_CELEBRATE_KEY/.test(app) || !/<AttendCelebration /.test(app)) fails.push("App.jsx: 하루 첫 접속 출석 애니메이션 연결이 없음");
if (/import \{[^}]*AttendCelebration[^}]*\} from "\.\/components\/attendCelebration/.test(app)) fails.push("App.jsx: 출석 애니메이션을 정적으로 import함(lazyScreens로)");
const sc = read("src/components/streakCount.jsx");
if (!/oc-flame-live/.test(sc) || !/oc-flame-ignite/.test(sc)) fails.push("streakCount.jsx: 헤더 불꽃 애니메이션 클래스가 없음");
const css = read("src/index.css");
if (!/@keyframes ocFlameLive/.test(css) || !/@keyframes ocFlameIgnite/.test(css)) fails.push("index.css: 불꽃 keyframes가 없음");
const hdr = (app.match(/<StreakCount [^>]*\/>/) || [""])[0];
if (!/onClick=\{openAttendCelebrate\}/.test(hdr) || /switchTab\(/.test(hdr)) fails.push("App.jsx: 헤더 연속 출석을 누르면 출석 애니메이션(openAttendCelebrate)을 띄워야 함(v0.8.5, 퍼즐 탭 이동 금지)");
if (/일 더 출석 시|로그인 시 7일째마다/.test(cel.replace(/\/\/.*$/gm, ""))) fails.push("attendCelebration.jsx: \"n일 더 출석 시\", \"로그인 시 7일째마다\" 코인 안내 문구를 띄우지 않아야 함(v0.8.5)");
if (/기록이 끊겨/.test(cel.replace(/\/\/.*$/gm, "")) || /\bbroken\b/.test(cel)) fails.push("attendCelebration.jsx: \"기록이 끊겨 오늘부터 다시 시작\" 문구를 띄우지 않아야 함(v0.8.5)");
const bgm = app.slice(app.indexOf("const bgmRef = useRef(null);"), app.indexOf("const toggleBgm"));
if (!/visibilitychange/.test(bgm) || /isTouchOnly/.test(bgm) || !/pagehide/.test(bgm) || !/el\.pause\(\)/.test(bgm)) fails.push("App.jsx: 화면이 숨겨지거나(휴대폰 백그라운드, PC 다른 탭) 페이지를 떠날 때 배경음악을 멈추지 않음(v0.8.5)");

// ③ 최근 대국 알림
const shell = read("src/app/shell.jsx");
const toast = shell.slice(shell.indexOf("export function ChesscomGameToast("));
if (!/onDragEnd[\s\S]{0,400}closeRef\.current\(\)/.test(toast) || /swipeRef|onSwipeAway/.test(toast)) fails.push("ChesscomGameToast: 쓸어 넘기면 한 장만(onClose) 닫아야 함");
if (!/\(onCloseAll \|\| onClose\)\(\)/.test(toast)) fails.push("ChesscomGameToast: × 버튼이 onCloseAll을 부르지 않음");
if (!/onClose=\{dismissCcToast\} onCloseAll=\{stopCcToasts\}/.test(app) || !/setCcQueue\(\[\]\)/.test(app.slice(app.indexOf("const stopCcToasts")))) fails.push("App.jsx: × 버튼이 대기열 전체를 비우지 않음");

if (fails.length) { console.error("✘ check-attendance:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-attendance: 출석 집계·출석 계단·7일 코인 보상(서버)·헤더 연결(누르면 출석 애니메이션)·배경음악 백그라운드 정지·로그아웃 초기화·알림 쓸어 넘기기 통과");
