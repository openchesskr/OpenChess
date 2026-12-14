// (v0.8.4, BUG-241) 기기 저장 공간(localStorage) 관리.
//  게임 리뷰 결과 캐시(oc-review-result:*, 한 판 15~25KB)는 리뷰할 때마다, 그리고 성장 분석 자동 리뷰가 새 대국마다 쌓기만 하고 지우지 않았다.
//  저장 한도(휴대폰 브라우저 약 5MB)에 닿으면 앱 상태 저장(chess_state_v5:*)이 조용히 실패해, 새로고침하면 분석 탭 포지션·게스트 진행 상황이 예전 값으로 돌아갔다.
//  ① 리뷰 결과는 최근 REVIEW_CACHE_MAX판만 남기고(저장 시각 t 기준), ② 어떤 저장이든 공간이 모자라면 오래된 리뷰 결과부터 비우고 한 번 더 시도한다.
//  지워진 리뷰는 다시 열 때 서버 공유 캐시나 엔진으로 다시 채워진다(정확도 요약 oc-review-sum은 따로 남아 최근 대국 박스는 그대로).

export const REVIEW_RESULT_PREFIX = "oc-review-result:";
export const REVIEW_CACHE_MAX = 60;

// 저장 시각 — 값 맨 앞 {"t":123,...} 에서 읽는다(전체 JSON을 풀지 않음). 시각이 없는 예전 값은 0(가장 오래됨).
const stampOf = (raw) => { const m = typeof raw === "string" ? /^\{"t":(\d+)/.exec(raw) : null; return m ? +m[1] : 0; };

function reviewEntries(ls, skip) {
  const out = [];
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (!k || !k.startsWith(REVIEW_RESULT_PREFIX) || k === skip) continue;
    let raw = null; try { raw = ls.getItem(k); } catch { raw = null; }
    out.push({ k, t: stampOf(raw) });
  }
  return out.sort((a, b) => a.t - b.t);   // 오래된 것부터
}

// 리뷰 결과를 최근 keep판만 남긴다. 지운 개수를 돌려준다.
export function pruneReviewCache(ls, keep = REVIEW_CACHE_MAX, skip = null) {
  try {
    const es = reviewEntries(ls, skip);
    const drop = es.slice(0, Math.max(0, es.length - keep));
    for (const e of drop) { try { ls.removeItem(e.k); } catch { /* ignore */ } }
    return drop.length;
  } catch { return 0; }
}

// setItem이 공간 부족으로 실패하면 오래된 리뷰 결과를 4분의 1씩 비우며 다시 시도한다. 성공 여부를 돌려준다(실패해도 throw하지 않음).
export function setItemRoomy(ls, key, value) {
  try { ls.setItem(key, value); return true; } catch { /* 공간 부족일 수 있음 */ }
  for (let round = 0; round < 6; round++) {
    let es;
    try { es = reviewEntries(ls, key); } catch { return false; }
    if (!es.length) break;
    for (const e of es.slice(0, Math.max(1, Math.ceil(es.length / 4)))) { try { ls.removeItem(e.k); } catch { /* ignore */ } }
    try { ls.setItem(key, value); return true; } catch { /* 아직 부족 */ }
  }
  return false;
}
