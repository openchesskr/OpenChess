// (v0.8.4, 사용자 요청) 연속 출석: 하루(KST) 처음 접속할 때 1회 집계한다(예전 헤더 숫자는 일일 퍼즐 연속 해결이었다).
//  App.jsx가 진행 저장(로컬·서버 progress.attendStreak)을 다 불러온 뒤(loaded) attendTick으로 오늘 몫을 더하고,
//  이 기기에서 오늘 처음이면 전체 화면 출석 애니메이션(components/attendCelebration.jsx)을 띄운다.
//  날짜 문자열은 todayStr(KST, "YYYY-MM-DD")과 같은 형식. 순수 함수라 scripts/check-attendance.mjs가 그대로 검사한다.

export const ATTEND_EMPTY = { count: 0, best: 0, lastDate: null };
/** 오늘 애니메이션을 이 기기에서 이미 봤는지(날짜) 기억하는 localStorage 키. */
export const ATTEND_CELEBRATE_KEY = "oc_attend_celebrate_date";

const DAY = 86400e3;
const dayNum = (d) => Math.round(Date.parse(d + "T00:00:00Z") / DAY);
const numDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
/** "YYYY-MM-DD" 하루 전. */
export const prevDay = (d) => numDay(dayNum(d) - 1);

export function normalizeAttend(s) {
  if (!s || typeof s !== "object") return { ...ATTEND_EMPTY };
  const lastDate = typeof s.lastDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.lastDate) ? s.lastDate : null;
  const count = lastDate ? Math.max(0, Math.min(100000, s.count | 0)) : 0;
  return { count, best: Math.max(count, Math.max(0, s.best | 0)), lastDate };
}

/**
 * 오늘(today) 출석을 반영한다.
 *  attend: 저장된 출석 기록. legacy: 출석 기록이 아직 없을 때 이어받을 일일 퍼즐 연속 기록(예전 헤더 숫자, 이미 쌓은 일수가 1로 떨어지지 않게).
 *  반환: { next, ticked(오늘 새로 더했는지), from(애니메이션 시작 숫자), broken(끊겨서 1로 다시 시작했는지) }
 */
export function attendTick(attend, today, legacy = null) {
  let base = normalizeAttend(attend);
  if (!base.lastDate && legacy) base = normalizeAttend(legacy);
  if (base.lastDate === today) return { next: base, ticked: false, from: Math.max(0, base.count - 1), broken: false };
  const cont = base.lastDate === prevDay(today) && base.count > 0;
  const count = cont ? base.count + 1 : 1;
  return { next: { count, best: Math.max(base.best, count), lastDate: today }, ticked: true, from: cont ? base.count : 0, broken: !cont && base.count > 0 };
}

/** (v0.9.8, BUG-392) 태어나서 첫 출석인지. 처음 온 사람이 사이트보다 "연속 출석 1"을 먼저 보지 않게, 이날은 헤더 숫자만 켜고 전체 화면 연출은 다음 날부터 띄운다. */
export const attendFirstEver = (prev, next) => !normalizeAttend(prev).lastDate && normalizeAttend(next).best <= 1;

/** 지금 보여 줄 연속 일수: 마지막 출석이 오늘·어제면 그대로, 그 전이면 끊긴 것(0). */
export function attendShown(attend, today) {
  const s = normalizeAttend(attend);
  return s.lastDate === today || s.lastDate === prevDay(today) ? s.count : 0;
}

/** 7일째(연속 일수가 7의 배수인 날) OC 나이트 코인 보상. 서버 economy_params().attendWeekCoins와 같아야 한다(check-attendance). */
export const ATTEND_WEEK_COINS = 100;
/** (v0.8.4) 출석 계단 7칸: 7일을 한 주기로 폰 → 나이트 → 비숍 → 룩 → 퀸 → 킹 → OC 나이트 코인(7일째 보상)을 차례로 쌓는다.
 *  count: 오늘까지 연속 일수(1 이상). 반환 { start(이번 주기 첫날 번호), steps: [{ n(일수), type, lit(쌓은 칸), today }] } */
export const LADDER_TYPES = ["P", "N", "B", "R", "Q", "K", "COIN"];
export function attendLadder(count) {
  const c = Math.max(1, count | 0);
  const start = Math.floor((c - 1) / 7) * 7 + 1;
  return { start, steps: LADDER_TYPES.map((type, i) => ({ n: start + i, type, lit: start + i <= c, today: start + i === c })) };
}
