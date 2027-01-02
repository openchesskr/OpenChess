/* (v0.9.6, BUG-388) 일반 리뷰 대기 화면의 그래프 펜. 순수 함수라 scripts/check-review-reveal.mjs가 여러 채점 도착 모양으로 검사한다.
   펜이 멈추지 않는 원리: 속도를 "남은 여유분 ÷ REVEAL_SPAN_MS"로 정한다. 채점이 고르게 오면 펜도 같은 속도로 그 뒤를 따르고, 여유분이 절반으로 줄면
   (revealHungry) 분석 쪽에 앞이 막힌 포지션을 먼저 내 달라고 한다(common.jsx control.hurry). 그래서 여유분이 바닥나기 전에 다음 수가 온다.
   · pos: 펜 위치(수 단위 실수), v: 속도(수/ms), target: 채점이 끝난 수, total: 전체 수, rate: 지금까지의 평균 채점 속도(수/ms)
   · 백과 흑의 정확도 선은 두 수에 한 칸씩 자라므로, 두 선도 이어서 그리려면 채점이 늘 REVEAL_AHEAD수 앞서야 한다. */
export const REVEAL_AHEAD = 2, REVEAL_SPAN_MS = 3000, REVEAL_MIN_STEP_MS = 112, REVEAL_BASE_STEP_MS = 275;
const MIN_V = 0.0005, EASE_MS = 400;
const room = (pos, target, total) => (target >= total ? total : target - REVEAL_AHEAD) - pos;
export function revealAdvance({ pos, v, on }, target, total, rate, dt) {
  const end = target >= total, left = room(pos, target, total);
  if (!on) on = end || left >= Math.max(1, Math.min(4, rate * REVEAL_SPAN_MS));   // 처음 한 번만: 3초 치가 쌓이면 출발한다
  if (!on || left <= 0) return { pos, v: on ? v : 0, on };
  const want = end ? Math.max(1 / REVEAL_BASE_STEP_MS, Math.min(1 / REVEAL_MIN_STEP_MS, left / 1500))
    : Math.max(Math.min(MIN_V, rate / 2), Math.min(1 / REVEAL_MIN_STEP_MS, left / REVEAL_SPAN_MS));
  v += (want - v) * (1 - Math.exp(-dt / EASE_MS));
  return { pos: Math.min(pos + left, pos + v * dt), v, on };
}
export const revealHungry = ({ pos, v, on }, target, total) => on && target < total && room(pos, target, total) < Math.max(0.75, v * REVEAL_SPAN_MS / 2);
/* 한 진영의 정확도 선: 다 그린 수의 개수와, 다음 수로 가는 선이 자란 정도(0~1). plies는 그 진영의 채점된 수 번호(0부터). */
export function curveAt(pos, plies) {
  let k = 0;
  while (k < plies.length && plies[k] + 1 <= pos) k++;
  const from = k ? plies[k - 1] + 1 : 0;
  return { shown: k, grow: k < plies.length ? Math.max(0, Math.min(1, (pos - from) / (plies[k] + 1 - from))) : 0 };
}
