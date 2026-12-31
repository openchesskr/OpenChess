// (v0.9.5, 사용자 요청 "빠른 리뷰 속도 개선") 빠른 리뷰에서 답이 이미 굳은 포지션은 정해진 깊이까지 다 보지 않고 넘어간다.
//  엔진이 한 깊이를 끝낼 때마다 { depth, best, cp, second }를 쌓고, 아래 조건을 모두 채우면 멈춘다.
//   ① 최선수가 최근 span 깊이 동안 같다  ② 그동안 평가의 승률 폭이 swing 이하  ③ 1·2순위의 승률 차이가 뚜렷하거나(gap 이상) 최소 깊이보다 더 봤다(calmDepth)
//  평가를 센티폰이 아니라 승률로 비교한다 — 수 등급과 정확도가 승률 손실로 정해지므로, 이미 크게 기운 포지션은 더 일찍 멈춰도 결과가 같다.
//  값은 실제 대국으로 재서 정했다(scripts/bench-quick-review.mjs).
export const EARLY_STOP = { minDepth: 10, calmDepth: 12, span: 3, swing: 2, gap: 12 };
const win = (cp) => 100 / (1 + Math.exp(-0.00368208 * Math.max(-3000, Math.min(3000, cp))));
export const lineCp = (l) => (l == null ? null : l.mate != null ? (l.mate > 0 ? 3000 : -3000) : l.cp);
export function shouldStopEarly(hist, p = EARLY_STOP) {
  const n = hist.length, last = hist[n - 1];
  if (n < p.span || last.depth < p.minDepth || last.cp == null) return false;
  let lo = 101, hi = -1;
  for (let i = n - p.span; i < n; i++) {
    const h = hist[i];
    if (h.best !== last.best || h.cp == null) return false;
    const w = win(h.cp); lo = Math.min(lo, w); hi = Math.max(hi, w);
  }
  if (hi - lo > p.swing) return false;
  return last.depth >= p.calmDepth || (last.second != null && win(last.cp) - win(last.second) >= p.gap);
}
