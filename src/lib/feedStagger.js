// (v0.9.0, 사용자 요청) 데스크톱 소셜 피드의 신문식 엇갈린 2열 — 왼쪽 줄은 위에서 아래로 쌓고, 오른쪽 줄 게시물의 y는 이웃한 왼쪽 게시물 두 개(위·아래) y의 평균.
//  순서는 왼쪽 0·2·4…, 오른쪽 1·3·5…(시간순으로 지그재그). 게시물 높이가 서로 달라 오른쪽끼리 겹칠 자리가 되면 왼쪽 간격을 벌려 평균 규칙을 그대로 지킨다.
//  heights: 게시물 높이(px, 피드 순서), 돌려주는 값: { tops: 각 게시물의 y, height: 전체 높이 }.
export function staggerTops(heights, gap) {
  const H = heights || [], L = [], R = [], tops = new Array(H.length);
  const pairs = Math.ceil(H.length / 2);
  for (let i = 0; i <= pairs; i++) {
    // 왼쪽 i번째의 y. 마지막 바로 다음(없는 게시물)의 y까지 구해야 마지막 오른쪽 게시물도 같은 규칙으로 놓인다.
    let y = i === 0 ? 0 : L[i - 1] + H[2 * (i - 1)] + gap;
    if (i >= 2) y = Math.max(y, 2 * (R[i - 2] + H[2 * (i - 2) + 1] + gap) - L[i - 1]);   // 오른쪽 (i-1)번째가 바로 위 오른쪽 게시물과 겹치지 않게
    L.push(y);
    if (i >= 1 && 2 * (i - 1) + 1 < H.length) R.push((L[i - 1] + L[i]) / 2);
  }
  let height = 0;
  H.forEach((h, k) => { tops[k] = k % 2 ? R[(k - 1) / 2] : L[k / 2]; height = Math.max(height, tops[k] + h); });
  return { tops, height };
}
