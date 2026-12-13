// (v0.8.4) 포지션 구간(오프닝·미들게임·엔드게임) 판정 — 퍼즐 구간 배지(common.jsx puzzlePhase)와
//  수 키워드(lib/moveKeywords.js TEMPO LOSS·RELOCATE)가 함께 쓴다. board: 8x8, [0]이 8랭크, 칸은 { t: "P"|"N"|…, c: "w"|"b" } 또는 null.
// 기물 점수(폰1·나이트3·비숍3·룩5·퀸9) + 남은 기물 수 + 폰들이 시작 랭크에서 얼마나 전진했는지를
// 각각 0~1로 정규화해 평균 낸다 — 셋 다 높으면(기물 그대로, 폰도 안 움직임) 오프닝, 셋 다 낮으면
// (기물 많이 빠지고 폰도 많이 전진) 엔드게임, 그 사이는 미들게임.
const PUZZLE_PHASE_PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
export function gamePhaseOf(board, ply) {
  let material = 0, count = 0, pawnAdvance = 0, pawnCount = 0, nonPawnMaterial = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p) continue;
    count++; material += PUZZLE_PHASE_PIECE_VALUE[p.t] || 0;
    if (p.t === "P") { pawnCount++; pawnAdvance += Math.abs((p.c === "w" ? 6 : 1) - r); }
    else if (p.t !== "K") nonPawnMaterial += PUZZLE_PHASE_PIECE_VALUE[p.t];
  }
  const materialFrac = Math.min(1, material / 78); // 78 = 시작 위치 총 기물 점수(폰 제외 각 진영 39점씩)
  const countFrac = Math.min(1, count / 32);
  // (버그 수정, 사용자 제보 #350094) 폰이 하나도 없거나 얼마 안 남으면 avgPawnAdvance가 0에 가까워져
  // advanceFrac이 억지로 1(=오프닝처럼 폰이 안 움직임)에 붙는다 — 마이너·메이저 기물이 대부분 빠진
  // 국면(비숍·나이트·룩·퀸 합산 점수가 시작의 1/4 이하)은 폰 전진 정도와 무관하게 항상 엔드게임으로
  // 본다. nonPawnMaterial 62 = 양쪽 합산 시작값(나이트+비숍+룩+퀸, 각 진영 31점씩).
  if (nonPawnMaterial / 62 <= 0.25 || count <= 10) return "endgame";
  const avgPawnAdvance = pawnCount ? pawnAdvance / pawnCount : 0;
  const advanceFrac = 1 - Math.min(1, avgPawnAdvance / 4);
  let score = (materialFrac + countFrac + advanceFrac) / 3;
  // (버그 수정, 사용자 제보 #378316) 실전 대국에서 온 퍼즐은 이미 몇 수째인지도 알 수 있다 — 반수가
  // 깊을수록(대략 20수째부터 조금씩, 40수째면 최대치) 기물 배치만으로는 미들게임처럼 보여도 점수를
  // 끌어내려 엔드게임 쪽으로 기울인다.
  if (ply != null) score -= Math.max(0, Math.min(0.35, (ply - 40) / 200));
  // (사용자 요청) 미들게임으로 봐야 할 퍼즐이 오프닝으로 표시되는 문제 — 오프닝 기준(상단 경계)을
  // 0.72→0.82로 높여 더 초반 국면만 오프닝으로 남기고, 미들게임 기준(하단 경계)을 0.4→0.28로 낮춰
  // 그만큼 넓어진 구간을 전부 미들게임이 흡수하게 한다(엔드게임 경계는 그대로 유지).
  if (score >= 0.82) return "opening";
  if (score >= 0.28) return "middlegame";
  return "endgame";
}
