/**
 * (v0.8.4) 연속 출석·최근 대국 알림 검사 — npm run build 전에 prebuild로 실행. 실행: node scripts/check-attendance.mjs
 *  ① lib/attendance.js: 하루 1회 집계(같은 날 다시 와도 그대로), 어제에 이어 +1, 하루 이상 건너뛰면 1, 일일 퍼즐 연속 이어받기, 월요일 시작 주간 칸
 *  ② App.jsx: 헤더 숫자가 출석 기록(attendShown)이고, 로그아웃 때 연속 기록을 비우며(BUG-239), 출석 기록이 진행 저장(로컬·서버) 양쪽에 들어감
 *  ③ 최근 대국 알림: 쓸어 넘기면(onSwipeAway) 대기열 전체를 비움, ×·자동 닫힘은 한 장만
 */
import { readFileSync } from "node:fs";
import { attendTick, attendShown, attendWeek, normalizeAttend, prevDay } from "../src/lib/attendance.js";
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
// 2026-12-13은 일요일 → 그 주 월요일 12-07부터
const wk = attendWeek({ count: 3, best: 3, lastDate: "2026-12-13" }, "2026-12-13");
eq("주간 시작 월요일", wk[0].d, "2026-12-07");
eq("주간 불 붙은 칸", wk.map((w) => w.lit), [false, false, false, false, true, true, true]);
eq("주간 오늘 칸", wk.findIndex((w) => w.today), 6);
const wk2 = attendWeek({ count: 1, best: 1, lastDate: "2026-12-14" }, "2026-12-14");
eq("월요일이면 첫 칸이 오늘", [wk2[0].today, wk2[0].lit, wk2[1].future], [true, true, true]);

// ② App 연결
const app = read("src/App.jsx");
if (!/<StreakCount count=\{attendShown\(attendStreak, attendDay\)\}/.test(app)) fails.push("App.jsx: 헤더 StreakCount가 연속 출석(attendShown)을 보여 주지 않음");
if ((app.match(/dailyPuzzleStreak, attendStreak, lineClearOn/g) || []).length < 4) fails.push("App.jsx: attendStreak이 로컬·서버 진행 저장(값·의존성)에 모두 들어 있지 않음");
const lo = app.slice(app.indexOf("const logout = useCallback("), app.indexOf("}, []);", app.indexOf("const logout = useCallback(")));
if (!/setAttendStreak\(ATTEND_EMPTY\)/.test(lo) || !/setDailyPuzzleStreak\(\{ count: 0/.test(lo)) fails.push("App.jsx logout: 연속 기록을 비우지 않음(BUG-239)");
if (!/ATTEND_CELEBRATE_KEY/.test(app) || !/<AttendCelebration /.test(app)) fails.push("App.jsx: 하루 첫 접속 출석 애니메이션 연결이 없음");
if (/import \{[^}]*AttendCelebration[^}]*\} from "\.\/components\/attendCelebration/.test(app)) fails.push("App.jsx: 출석 애니메이션을 정적으로 import함(lazyScreens로)");
const sc = read("src/components/streakCount.jsx");
if (!/oc-flame-live/.test(sc) || !/oc-flame-ignite/.test(sc)) fails.push("streakCount.jsx: 헤더 불꽃 애니메이션 클래스가 없음");
const css = read("src/index.css");
if (!/@keyframes ocFlameLive/.test(css) || !/@keyframes ocFlameIgnite/.test(css)) fails.push("index.css: 불꽃 keyframes가 없음");

// ③ 최근 대국 알림
const shell = read("src/app/shell.jsx");
const toast = shell.slice(shell.indexOf("export function ChesscomGameToast("));
if (!/onDragEnd[\s\S]{0,400}swipeRef\.current\(\)/.test(toast)) fails.push("ChesscomGameToast: 쓸어 넘겨 닫을 때 onSwipeAway를 부르지 않음");
if (!/onSwipeAway=\{stopCcToasts\}/.test(app) || !/setCcQueue\(\[\]\)/.test(app.slice(app.indexOf("const stopCcToasts")))) fails.push("App.jsx: 쓸어 넘기면 대기열 전체를 비우지 않음");

if (fails.length) { console.error("✘ check-attendance:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-attendance: 출석 집계·주간 칸·헤더 연결·로그아웃 초기화·알림 쓸어 넘기기 통과");
