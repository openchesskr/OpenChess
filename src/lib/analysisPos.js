// (v0.8.4, BUG-241) 분석 탭 포지션 전용 기기 저장.
//  예전엔 분석 포지션(수순·앞으로 갈 수순·FEN 시작점·추가 수·집중 분석)이 앱 상태 전체를 담은 큰 JSON(chess_state_v5:*) 안에만 있었다.
//   ① 큰 JSON이 기기 저장 한도를 넘으면 localStorage.setItem이 조용히 실패해, 새로고침하면 오래전 포지션(또는 빈 보드)이 나왔다.
//   ② 복원은 한 try 안에서 다른 값(퍼즐·칭호·레슨 등)부터 읽어, 그중 하나라도 예외를 내면 분석 포지션 복원까지 건너뛰었다.
//  그래서 분석 포지션만 작은 전용 키에 따로 저장하고, 복원도 따로(다른 값과 무관하게) 한다. 큰 JSON에도 계속 들어 있어 옛 저장값은 그대로 읽힌다.

export const analysisPosKey = (uid) => "oc_analysis_pos_v1:" + (uid || "guest");

const strArr = (a) => Array.isArray(a) && a.every((s) => typeof s === "string" && s.length > 0 && s.length < 24);
const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);

// t: 분석 포지션(수순·앞으로 갈 수순·FEN 시작점)이 마지막으로 바뀐 시각(ms). (v0.8.5) 새로 접속했을 때 불러오기 제안 기한(RESTORE_WINDOW_MS)을 재는 데 쓴다.
export function serializeAnalysisPos({ sans, future, fenRoot, extra, focus, t }) {
  return JSON.stringify({ v: 1, sans: sans || [], future: future || [], fenRoot: fenRoot || null, extra: extra || {}, focus: focus || null, t: Number.isFinite(t) && t > 0 ? t : 0 });
}

// 저장된 문자열 → 검증된 포지션(잘못되면 null). 값 하나가 이상하면 그 값만 버리고 나머지는 살린다.
export function parseAnalysisPos(raw) {
  if (typeof raw !== "string" || !raw) return null;
  let d;
  try { d = JSON.parse(raw); } catch { return null; }
  if (!isObj(d) || d.v !== 1 || !strArr(d.sans)) return null;
  return {
    sans: d.sans,
    future: strArr(d.future) ? d.future : [],
    fenRoot: isObj(d.fenRoot) ? d.fenRoot : null,
    extra: isObj(d.extra) ? d.extra : {},
    focus: isObj(d.focus) ? d.focus : null,
    t: Number.isFinite(d.t) && d.t > 0 ? d.t : 0,
  };
}

/* ── (v0.8.5, 사용자 요청) 새로 접속하면 분석 포지션을 비우고, 6시간 안에 바뀐 포지션이었다면 보드 아래에서 불러오게 한다 ──
   "새로 접속"과 "새로고침"은 sessionStorage(탭이 살아 있는 동안만 남음)로 가른다 — 새로고침은 그대로 이어 보고, 새 탭·브라우저를 다시 연 접속은 빈 보드에서 시작한다.
   제안(offer)도 sessionStorage에 두어 새로고침해도 남고, 불러오거나 닫으면 지운다. */
export const RESTORE_WINDOW_MS = 6 * 60 * 60 * 1000;
const SESSION_KEY = "oc_session_v1", OFFER_KEY = "oc_analysis_offer_v1";
/** 이 탭에서 처음 앱을 띄웠으면 true(그리고 표시를 남긴다). sessionStorage를 못 쓰면 false(예전처럼 이어 보기). */
export function consumeFreshVisit(ss = (typeof window !== "undefined" ? window.sessionStorage : null)) {
  try { if (!ss) return false; if (ss.getItem(SESSION_KEY)) return false; ss.setItem(SESSION_KEY, "1"); return true; } catch { return false; }
}
export const posHasMoves = (pos) => !!pos && ((pos.sans && pos.sans.length > 0) || (pos.future && pos.future.length > 0) || !!pos.fenRoot);
/** 새로 접속했을 때 보여 줄 불러오기 제안 — 둔 수가 있고 마지막 변경이 RESTORE_WINDOW_MS 안이면 { sans, future, fenRoot, extra, t }, 아니면 null.
    t가 없는 옛 저장값(v0.8.4 이전)은 바뀐 시각을 모르므로 지금 시각으로 보고 한 번 제안한다. */
export function restoreOfferOf(pos, now = Date.now()) {
  if (!posHasMoves(pos)) return null;
  const t = pos.t > 0 ? pos.t : now;
  if (now - t > RESTORE_WINDOW_MS || t > now + 60000) return null;
  return { sans: pos.sans, future: pos.future || [], fenRoot: pos.fenRoot || null, extra: pos.extra || {}, t };
}
export function saveRestoreOffer(offer, ss = (typeof window !== "undefined" ? window.sessionStorage : null)) {
  try { if (!ss) return; if (offer) ss.setItem(OFFER_KEY, JSON.stringify(offer)); else ss.removeItem(OFFER_KEY); } catch { /* 저장 불가 */ }
}
export function loadRestoreOffer(now = Date.now(), ss = (typeof window !== "undefined" ? window.sessionStorage : null)) {
  try {
    if (!ss) return null;
    const pos = parseAnalysisPos(JSON.stringify({ v: 1, focus: null, ...JSON.parse(ss.getItem(OFFER_KEY) || "null") }));
    const o = pos && pos.t > 0 ? restoreOfferOf(pos, now) : null;
    if (!o) ss.removeItem(OFFER_KEY);
    return o;
  } catch { return null; }
}
