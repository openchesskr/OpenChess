// (v0.8.4, BUG-241) 분석 탭 포지션 전용 기기 저장.
//  예전엔 분석 포지션(수순·앞으로 갈 수순·FEN 시작점·추가 수·집중 분석)이 앱 상태 전체를 담은 큰 JSON(chess_state_v5:*) 안에만 있었다.
//   ① 큰 JSON이 기기 저장 한도를 넘으면 localStorage.setItem이 조용히 실패해, 새로고침하면 오래전 포지션(또는 빈 보드)이 나왔다.
//   ② 복원은 한 try 안에서 다른 값(퍼즐·칭호·레슨 등)부터 읽어, 그중 하나라도 예외를 내면 분석 포지션 복원까지 건너뛰었다.
//  그래서 분석 포지션만 작은 전용 키에 따로 저장하고, 복원도 따로(다른 값과 무관하게) 한다. 큰 JSON에도 계속 들어 있어 옛 저장값은 그대로 읽힌다.

export const analysisPosKey = (uid) => "oc_analysis_pos_v1:" + (uid || "guest");

const strArr = (a) => Array.isArray(a) && a.every((s) => typeof s === "string" && s.length > 0 && s.length < 24);
const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);

export function serializeAnalysisPos({ sans, future, fenRoot, extra, focus }) {
  return JSON.stringify({ v: 1, sans: sans || [], future: future || [], fenRoot: fenRoot || null, extra: extra || {}, focus: focus || null });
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
  };
}
