/* (v0.9.6, BUG-388) 일반 리뷰 대기 화면의 그래프 펜 속도. 순수 함수라 scripts/check-review-reveal.mjs가 여러 채점 도착 모양으로 검사한다.
   · pos: 펜의 위치(수 단위 실수), target: 채점이 끝난 수, total: 전체 수.
   · 밀린 수가 많으면 빠르게(한 수 REVEAL_MIN_STEP_MS), 적으면 느긋하게(REVEAL_BASE_STEP_MS) 간다. 밀린 수가 바닥나기 전에 미리 느려져 급정거하지 않는다.
   · 채점된 수를 다 그리면 계산 중인 다음 칸 안으로 천천히 들어간다(REVEAL_LEAD까지). 그 칸은 화면에서 흐리게 그리고, 높이는 엔진이 지금 내놓는 평가를 따라간다. */
export const REVEAL_BASE_STEP_MS = 275, REVEAL_MIN_STEP_MS = 112, REVEAL_BACKLOG_FULL_SPEED = 9, REVEAL_LEAD = 0.88;
const SLOW_WITHIN = 2, SLOW_MIN = 0.35, CREEP_MS = 1500;
export function revealAdvance(pos, target, total, dt) {
  const end = target >= total, cap = end ? total : target + REVEAL_LEAD, left = cap - pos;
  if (left <= 0 || dt <= 0) return pos;
  const behind = Math.max(0, target - pos);
  let v = 1 / (REVEAL_BASE_STEP_MS - (REVEAL_BASE_STEP_MS - REVEAL_MIN_STEP_MS) * Math.min(1, behind / REVEAL_BACKLOG_FULL_SPEED));
  if (!end) {
    v *= Math.max(SLOW_MIN, Math.min(1, behind / SLOW_WITHIN));
    if (!behind) v = Math.min(v, left / CREEP_MS);
  }
  return Math.min(cap, pos + v * dt);
}
/* 펜 끝의 높이(백 승률). 다음 칸이 채점됐으면 그 값으로, 계산 중이면 엔진의 지금 평가로 잇는다. 둘 다 없으면 마지막 값 그대로. */
export function revealTipWin(pos, target, evalWin, live) {
  const at = (i) => (evalWin[i] != null ? evalWin[i] : 50), f = Math.floor(pos), v0 = at(f);
  const v1 = f + 1 <= target ? at(f + 1) : (live && live[f + 1] != null ? live[f + 1] : v0);
  return v0 + (v1 - v0) * (pos - f);
}
