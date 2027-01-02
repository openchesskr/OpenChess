import {
  canMove, exposesKing, pinResolvedPly, sanSrc, applySan, kingPos, isAttacked, plyIsWhite, boardOfRoot, legalDests, buildSan,
  startBoard, epTargetFromMoveInfo, countLegalMoves, fenOfRoot, stripSuffix,
} from "./chessRules.js";

export const PIECE_VAL_MAT = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
export function materialDiff(board, color) {
  let d = 0;
  for (const row of board) for (const p of row) if (p) d += (p.c === color ? 1 : -1) * PIECE_VAL_MAT[p.t];
  return d;
}
// (15차 추가) 마이너 기물이 시작 칸에서 잡지도/체크도 아니게 그냥 나오는 수(전개하는 수) 또는 캐슬링 —
// 잡거나 외통을 부르는 게 아니라면 전술적으로 배울 게 없는 수이므로, 이런 수 앞에서 퍼즐 라인을 끊는다.
export const MINOR_HOME_SQUARES = new Set(["b1", "g1", "c1", "f1", "b8", "g8", "c8", "f8"]);
export function isDevelopingMove(uci, san) {
  if (san === "O-O" || san === "O-O-O") return true;
  if (san.includes("x") || san.includes("+") || san.includes("#")) return false;
  // (버그 수정, 코드 리뷰 지적) MINOR_HOME_SQUARES는 나이트·비숍의 홈 칸인데, 이 함수는 출발 칸만
  // 보고 판정해 캐슬링 이후 그 칸에 있게 된 룩(f1/f8/d1/d8 대신 O-O면 f1/f8, O-O-O면 d1/d8이지만
  // 예전 판정은 b/c/f/g 전부를 봤다)이나 킹(g1/g8/c1/c8)이 나중에 다시 움직이는 실전 수까지 "마이너
  // 기물 전개"로 잘못 분류했다 — 예를 들어 백이 O-O 이후 룩을 f1에서 e1로 옮기는 수(Rf1-e1, 흔한
  // 중앙 룩 배치)가 puzzleCandidatesAt 필터(genPuzzleTree)에서 통째로 걸러져, 실제로 가장 배울 게
  // 많은 수가 퍼즐 라인 후보에서 사라질 수 있었다. SAN 첫 글자로 실제 기물이 나이트(N)·비숍(B)인지
  // 먼저 확인한다.
  const piece = "KQRBN".includes(san[0]) ? san[0] : "P";
  if (piece !== "N" && piece !== "B") return false;
  return MINOR_HOME_SQUARES.has((uci || "").slice(0, 2));
}

/* ============================================================ 기물 가치 · 희생 · 합법수 · SAN 생성 ============================================================ */
export const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };
export function enemyMinAttacker(board, r, c, byColor) {
  let min = null;
  for (let pr = 0; pr < 8; pr++) for (let pc = 0; pc < 8; pc++) {
    const p = board[pr][pc];
    if (!p || p.c !== byColor) continue;
    if (canMove(board, p.t, byColor, pr, pc, r, c, true)) { const v = VAL[p.t]; if (min == null || v < min) min = v; }
  }
  return min;
}
export function ownDefenders(board, r, c, color) {
  let n = 0;
  for (let pr = 0; pr < 8; pr++) for (let pc = 0; pc < 8; pc++) {
    const p = board[pr][pc];
    if (!p || p.c !== color || (pr === r && pc === c)) continue;
    if (canMove(board, p.t, color, pr, pc, r, c, true)) n++;
  }
  return n;
}
/* ── 정적 교환 평가(SEE, Static Exchange Evaluation) ──
   한 칸에서 일어나는 연속 교환을 '최소 가치 공격자' 규칙으로 끝까지 풀어
   side(둘 차례)가 그 칸을 공격해서 얻는 순이득(≥0)을 반환한다.
   보드를 실제로 복제·이동하며 풀기 때문에 슬라이딩 기물의 x-ray(가려졌다 열리는 공격)가 자연히 반영된다. */
// (20차) 기하학적으로는 그 칸을 공격하는 것처럼 보여도, 그 기물이 핀에 걸려 있어(자신의 킹이
// 체크에 노출되어) 실제로는 그 수를 둘 수 없다면 진짜 공격자가 아니다 — exposesKing으로 걸러낸다.
// (예: ...Bb4+에 Nc3로 막은 뒤 상대가 e4를 잡아도, 핀에 걸린 Nc3는 되잡을 수 없다.)
export function lva(board, tr, tc, side) {
  let best = null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== side) continue;
    let can;
    if (p.t === "P") { const dir = side === "w" ? -1 : 1; can = (tr - r === dir && Math.abs(tc - c) === 1); }
    else if (p.t === "K") can = Math.abs(tr - r) <= 1 && Math.abs(tc - c) <= 1;
    else can = canMove(board, p.t, side, r, c, tr, tc, true);
    if (can && exposesKing(board, r, c, tr, tc, side, null)) can = false;
    if (can && (best == null || VAL[p.t] < best.val)) best = { r, c, t: p.t, val: VAL[p.t] };
  }
  return best;
}
export function seeSquare(board, tr, tc, side) {
  const occ = board[tr][tc]; if (!occ) return 0;        // 잡을 대상이 없으면 0
  const att = lva(board, tr, tc, side); if (!att) return 0;
  const b = board.map((row) => row.slice());
  b[tr][tc] = { c: side, t: att.t }; b[att.r][att.c] = null;   // 최소 가치 공격자로 잡음
  const gain = VAL[occ.t] - seeSquare(b, tr, tc, side === "w" ? "b" : "w");
  return Math.max(0, gain);                              // 손해면 잡지 않음(=0)
}
// (기능) 도착 칸을 아군 폰이 지키고 있는지 — seeSquare의 되잡기 순서상 폰은 항상 가장 싼(=최우선)
// 방어자라, 이 칸에 폰의 보호가 있다면 그 되잡기는 이미 seeSquare 계산에 실제로 반영돼 있다. 이
// 함수는 그 보호 여부 자체를 따로 확인해, "동가 이상 상대에게 잡혀도 결국 폰으로 되잡는" 자리인지
// isSacrifice가 판단하는 데 쓴다(핀에 걸려 실제로는 되잡을 수 없는 폰은 제외).
export function pawnDefendsSquare(board, r, c, color) {
  const dir = color === "w" ? -1 : 1;
  for (let cc = c - 1; cc <= c + 1; cc += 2) {
    if (cc < 0 || cc > 7) continue;
    const rr = r - dir; if (rr < 0 || rr > 7) continue;
    const p = board[rr][cc];
    if (p && p.c === color && p.t === "P" && !exposesKing(board, rr, cc, r, c, color, null)) return true;
  }
  return false;
}
/* 진짜 '희생'인가: 폰 제외, 이 수로 인해 정적 교환상 실질 손실(≥1점)이 발생하는 경우만.
   (예: ...Bb4+ 차단용 Nbd2/Nc3/Bd2 는 동가치 교환이라 SEE 손실 0 → 희생 아님)
   (기능4) 임계값을 -2에서 -1로 완화: 예를 들어 "비숍을 폰 두 개와 교환"하는 유명한
   교환 희생 패턴(예: Sicilian ...Nbd7 이후 Bxe6)은 SEE상 순손실이 정확히 -1로 계산되는데
   (3 - 2 = -1, 비숍 값 3을 내주고 폰 두 개(1+1)를 되찾는 구조), 기존 <= -2 기준으로는
   이런 흔하고 중요한 교환 희생이 전부 걸러지지 않고 탁월한 수 판정에서 빠졌었다. */
// (16차) SEE(seeSquare)는 순수 기하학적 공격 가능 여부만 보고 "체크로 인해 그 수를 둘 수 없는" 상황(더블체크 등)은
// 반영하지 못한다. 그 칸을 실제로 둘 차례가 된 쪽이 "합법적으로" 잡을 수 있는지(exposesKing으로 체크 해소 여부까지) 확인한다.
// (v0.8.4) 방금 (tr, tc)로 온 내 기물(나이트·비숍·룩·퀸)이 새로 공격하는 상대 기물(킹 제외) 목록 — 코치 MEC "잠재 위협"(common.jsx latentThreatFact)과
//  수 키워드 RELOCATE(lib/moveKeywords.js)가 같은 판정을 쓴다. 미는 기물은 각 방향 첫 기물만(가려진 뒤 기물은 실제로 공격받지 않음).
//  real: SEE상 지금 바로 이득 있게 잡을 수 있음(진짜 위협), 아니면 잠재 위협.
const ATK_KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const ATK_SLIDE = { B: [[1, 1], [1, -1], [-1, 1], [-1, -1]], R: [[1, 0], [-1, 0], [0, 1], [0, -1]], Q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] };
export function moverAttackTargets(after, tr, tc, color) {
  const mover = after && after[tr] && after[tr][tc];
  if (!mover || mover.c !== color) return [];
  const enemy = color === "w" ? "b" : "w";
  const out = [];
  const hit = (r, c) => { const q = after[r][c]; if (q && q.c === enemy && q.t !== "K") out.push({ sq: [r, c], piece: q.t, real: seeSquare(after, r, c, color) > 0 }); };
  if (mover.t === "N") {
    for (const [dr, dc] of ATK_KNIGHT) { const r = tr + dr, c = tc + dc; if (r >= 0 && r < 8 && c >= 0 && c < 8) hit(r, c); }
  } else if (ATK_SLIDE[mover.t]) {
    for (const [dr, dc] of ATK_SLIDE[mover.t]) {
      let r = tr + dr, c = tc + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8) { if (after[r][c]) { hit(r, c); break; } r += dr; c += dc; }
    }
  }
  return out;
}
export function canCaptureSquareLegally(board, tr, tc, side) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== side) continue;
    let can;
    if (p.t === "P") { const dir = side === "w" ? -1 : 1; can = (tr - r === dir && Math.abs(tc - c) === 1); }
    else if (p.t === "K") can = Math.abs(tr - r) <= 1 && Math.abs(tc - c) <= 1;
    else can = canMove(board, p.t, side, r, c, tr, tc, true);
    if (can && !exposesKing(board, r, c, tr, tc, side, null)) return true;
  }
  return false;
}
// (기능) canCaptureSquareLegally와 같은 조건이되, 있는지 없는지가 아니라 합법적으로 이 칸을 잡을 수
// 있는 내 기물이 몇 개인지 센다 — 되잡기(recaptureFact)가 "대안이 없어 직관적으로 명백한 수"인지
// (후보가 정확히 1개) 판정하는 데 쓴다.
export function countLegalCapturesOnSquare(board, tr, tc, side) {
  let n = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== side) continue;
    let can;
    if (p.t === "P") { const dir = side === "w" ? -1 : 1; can = (tr - r === dir && Math.abs(tc - c) === 1); }
    else if (p.t === "K") can = Math.abs(tr - r) <= 1 && Math.abs(tc - c) <= 1;
    else can = canMove(board, p.t, side, r, c, tr, tc, true);
    if (can && !exposesKing(board, r, c, tr, tc, side, null)) n++;
  }
  return n;
}
// (16차→18차) color 진영 기물 중, 상대가 다음 수에 잡아 실질 손실(≥1)을 낼 수 있는 기물이 있는지 — 있다면 그 최대 손실값과 그 칸(sq).
// (18차) SEE 기하학 계산만으론 "체크 중이라 위협을 실행할 수 없는" 경우(예: Bxf7+ 이후 Qxg5는 체크 방치라 불법)를
// 걸러내지 못해 탁월 오탐의 원인이 됐다 — 실제로 그 칸을 합법적으로 잡을 수 있을 때만 위협으로 인정한다.
// (20차) skip: 집계에서 제외할 칸 — 방금 이동한 기물의 도착 칸을 빼기 위해 사용(그 칸의 손익은 net에서 별도 계산).
// (v0.2.3) 칸 좌표(sq)까지 돌려주도록 확장 — attacksPricierIndependent가 "그 방치된 칸을 상대의
// 반격 기물이 한 수로 같이 잡을 수 있는지"를 판정하려면 손실값뿐 아니라 정확한 칸 좌표가 필요하다.
export function hangingLossSq(board, color, skip) {
  const enemy = color === "w" ? "b" : "w";
  let maxLoss = 0, sq = null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (skip && skip[0] === r && skip[1] === c) continue;
    const p = board[r][c]; if (!p || p.c !== color || p.t === "K") continue;
    const gain = seeSquare(board, r, c, enemy);
    if (gain > maxLoss && canCaptureSquareLegally(board, r, c, enemy)) { maxLoss = gain; sq = [r, c]; }
  }
  return { loss: maxLoss, sq };
}
// (21차) 내 기물이 걸려 있는 걸 방치한 수라도, 그 대신 그보다 더 비싼 상대 기물을 진짜로(=이 교환이
// 나에게 순이득인) 위협했다면 — 도망 대신 반격을 택한 찾기 어려운 수이므로 탁월로 인정하기 위한 판정.
// 단순히 기하학적으로 노리는 것만으론 부족하고(예: 똑같이 되잡혀 동가교환이면 진짜 위협이 아님),
// SEE상 순이득(> 0)이 나야 "진짜 위협"으로 센다.
export function attacksPricier(board, color, minVal) {
  const enemy = color === "w" ? "b" : "w";
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== enemy || p.t === "K") continue;
    if (VAL[p.t] > minVal && seeSquare(board, r, c, color) > 0) return true;
  }
  return false;
}
// (v0.2.3 버그 수정) 방치된 내 기물(hangSquare)과 가치가 같거나 더 높은 상대 기물을 안전하게
// (다음 수에 잡히지 않게) 반격 위협하더라도, 그 상대 기물이 "도망가면서 동시에" 방치된 내 기물을
// 잡을 수 있다면(예: 9.d5로 나이트 e5의 보호가 풀리는 동시에 그 나이트 바로 옆 퀸도 위협받는 경우,
// 퀸은 도망감과 동시에 Qxe5로 나이트를 그대로 챙길 수 있어 진짜 반격이 아니다) 상대 입장에서 아무
// 대가 없이 두 문제를 한 수로 해결하는 것이므로 진짜 맞대응이 아니다 — 이런 경우는 반격으로 치지
// 않고(true를 돌려줘) 희생 판정이 그대로 유지되게 한다. 반대로 반격 기물이 방치된 칸에 닿지 못해
// 상대가 정말로 "방치된 기물을 포기하고 반격에 응할지, 반격을 무시하고 방치된 기물을 챙길지" 양자
//택일해야 한다면(예: 36...Rfb8 — 방치된 나이트 d5와 반격당하는 비숍 b3가 서로 다른 칸이라 백이
// 한 수로 둘 다 해결할 수 없고, 결국 동가 맞교환으로 귀결) 이는 자연스러운 맞교환 제안일 뿐 찾기
// 어려운 진짜 희생이 아니므로 false를 돌려준다.
export function attacksPricierIndependent(board, color, minVal, hangSquare) {
  const enemy = color === "w" ? "b" : "w";
  const [hr, hc] = hangSquare;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== enemy || p.t === "K") continue;
    if (VAL[p.t] < minVal || seeSquare(board, r, c, color) <= 0) continue;
    let canReachHang;
    if (p.t === "P") { const dir = enemy === "w" ? -1 : 1; canReachHang = (hr - r === dir && Math.abs(hc - c) === 1); }
    else canReachHang = canMove(board, p.t, enemy, r, c, hr, hc, true);
    if (!canReachHang) return true;
  }
  return false;
}
// (v0.2.6 기능) 어떤 기물이 위협받는 상태에서 다른 칸으로 옮겨서도 여전히 위협받는 것처럼 보일 때,
// 그 기물이 이동 가능한 다른 칸들 중 전혀 위협받지 않는 완전히 안전한 칸이 하나라도 있었는지 확인한다.
// 그런 칸이 있었는데도 굳이 위협받는 칸을 골랐다면 "몰려서 어쩔 수 없이" 둔 게 아니다(isSacrifice 참고).
export function hasSaferSquare(board, fr, fc, piece, color) {
  const enemy = color === "w" ? "b" : "w";
  for (let tr = 0; tr < 8; tr++) for (let tc = 0; tc < 8; tc++) {
    if (tr === fr && tc === fc) continue;
    const occ = board[tr][tc];
    if (occ && occ.c === color) continue;
    if (!canMove(board, piece, color, fr, fc, tr, tc, !!occ)) continue;
    if (exposesKing(board, fr, fc, tr, tc, color, null)) continue;
    const b2 = board.map((row) => row.slice());
    b2[tr][tc] = b2[fr][fc]; b2[fr][fc] = null;
    let oppGain = seeSquare(b2, tr, tc, enemy);
    const ekp = kingPos(b2, enemy);
    if (oppGain > 0 && ekp && isAttacked(b2, ekp[0], ekp[1], color) && !canCaptureSquareLegally(b2, tr, tc, enemy)) oppGain = 0;
    if (oppGain === 0) return true;
  }
  return false;
}
// (v0.7.5, 사용자 제보 — 33.Rb2) 이 포지션에서 color가 "아무것도 내주지 않는" 수를 둘 수 있었는지 — 움직인 기물이 잡혀 손해 보지 않고(net ≥ 0),
//  다른 내 기물도 2점 이상 방치되지 않는 합법 수가 하나라도 있으면 true. 포크·위협을 받은 기물을 옮기며 다른 기물을 내준 수라도, 모두 지키는 수가
//  따로 있었다면 "어쩔 수 없이 내준 것"이 아니라 스스로 고른 희생이다(예: 32...Bh4로 Rf2가 위협받을 때 33.Re2는 룩과 e3 비숍을 다 지키는데 33.Rb2로 비숍을 내줌).
export function couldKeepEverything(board, color) {
  const enemy = color === "w" ? "b" : "w";
  for (let fr = 0; fr < 8; fr++) for (let fc = 0; fc < 8; fc++) {
    const pc = board[fr][fc]; if (!pc || pc.c !== color) continue;
    for (const d of legalDests(board, fr, fc, color, null)) {
      const promo = pc.t === "P" && (d[0] === 0 || d[0] === 7) ? "Q" : undefined;
      const san = buildSan(board, fr, fc, d[0], d[1], color, null, promo);
      if (!san) continue;
      const info = sanSrc(board, san, color); if (!info) continue;
      const after = applySan(board, san, color);
      const [tr, tc] = info.to;
      const capturedVal = info.isCap ? (board[tr][tc] ? VAL[board[tr][tc].t] : 1) : 0;
      let oppGain = info.castle ? 0 : seeSquare(after, tr, tc, enemy);
      const ekp = kingPos(after, enemy);
      if (oppGain > 0 && ekp && isAttacked(after, ekp[0], ekp[1], color) && !canCaptureSquareLegally(after, tr, tc, enemy)) oppGain = 0;
      if (capturedVal - oppGain < 0) continue;
      if (hangingLossSq(after, color, info.castle ? null : [tr, tc]).loss >= 2) continue;
      return true;
    }
  }
  return false;
}
// (v0.4.0 기능) side 진영 기물 p(er,ec에 위치)가 (tr,tc)를 공격하는지 — 기하학적 공격 패턴만 보고
// (체크 노출 등 합법성은 따지지 않는다) 포크 판정에 쓴다.
export function attacksSquare(board, p, side, er, ec, tr, tc) {
  if (p.t === "P") { const dir = side === "w" ? -1 : 1; return tr - er === dir && Math.abs(tc - ec) === 1; }
  if (p.t === "K") return Math.abs(tr - er) <= 1 && Math.abs(tc - ec) <= 1;
  return canMove(board, p.t, side, er, ec, tr, tc, true);
}
// (v0.4.0 기능, 사용자 요청) 포크(상대 기물 하나가 아군 기물 두 개를 동시에 공격하는 것 — 그중
// 한쪽이 킹이어서 체크와 동시에 다른 기물도 위협받는 경우까지 포함)에서, 방치되어 실제로 잡히는
// 기물((hr,hc), 즉 afterHang 자리)과 함께 공격받던 "다른 쪽" 기물을 이 수가 이동·보호·차단으로
// 실제로 구해냈다면 — 애초에 포크로 둘 다 구할 방법이 없었으니 더 비싼 쪽을 살리는 당연한 선택(또는
// 체크에 대한 강제 응수)일 뿐, 스스로 찾아낸 희생이 아니므로 탁월한 수로 치지 않는다.
export function forkForcedTheOtherSide(board, after, color, fr, fc, tr, tc, hr, hc) {
  const enemy = color === "w" ? "b" : "w";
  for (let er = 0; er < 8; er++) for (let ec = 0; ec < 8; ec++) {
    const p = board[er][ec]; if (!p || p.c !== enemy) continue;
    if (!attacksSquare(board, p, enemy, er, ec, hr, hc)) continue;
    for (let r2 = 0; r2 < 8; r2++) for (let c2 = 0; c2 < 8; c2++) {
      if (r2 === hr && c2 === hc) continue;
      const q = board[r2][c2]; if (!q || q.c !== color) continue;
      if (!attacksSquare(board, p, enemy, er, ec, r2, c2)) continue;
      // (v0.5.9 BUG-036) "다른 쪽"이 두기 전에 실제로 위험했어야 포크다 — 킹은 체크, 그 외는 이 공격자가 SEE상 이득을 보는 경우.
      // 예전엔 기하학적으로 겨누기만 하면(되잡기로 충분히 지켜지는 기물이라도) 포크로 보고 "이 수가 구해냈다"며 탁월을 막았다
      // (예: 11...Bxc6 — Qd4가 Ra7과 함께 f6 나이트·d6 폰도 겨누지만 둘 다 SEE 0이라 원래 안전했다).
      if (q.t === "K" ? !isAttacked(board, r2, c2, enemy) : seeSquare(board, r2, c2, enemy) <= 0) continue;
      // (er,ec)가 (hr,hc)와 (r2,c2) 둘을 동시에 공격하는 포크 — (r2,c2)가 바로 이번 수로 이동한
      // 기물 자신(fr,fc)이라면 그 새 도착 칸(tr,tc)에서 안전해졌는지 확인한다.
      const nr = (r2 === fr && c2 === fc) ? tr : r2;
      const nc = (r2 === fr && c2 === fc) ? tc : c2;
      if (q.t === "K") { if (!isAttacked(after, nr, nc, enemy)) return true; }
      else if (seeSquare(after, nr, nc, enemy) === 0) return true;
    }
  }
  return false;
}
export function isSacrifice(board, sanRaw, color) {
  const info = sanSrc(board, sanRaw, color);
  if (!info) return false;
  const [fr, fc] = info.from;
  const [tr, tc] = info.to;
  const capturedVal = info.isCap ? (board[tr][tc] ? VAL[board[tr][tc].t] : 1) : 0;
  const after = applySan(board, sanRaw, color);
  const enemy = color === "w" ? "b" : "w";
  let oppGain = seeSquare(after, tr, tc, enemy);       // 상대가 이 칸에서 얻는 순이득(기하학적 계산)
  // (16차) 상대가 체크 상태라 체크를 해소하며 이 칸을 잡는 수가 하나도 legal하지 않다면(더블체크로 반드시
  // 킹을 움직여야 하는 경우 등), 실제로는 되잡을 수 없으므로 순이득을 0으로 취급한다.
  const ekp = kingPos(after, enemy);
  if (oppGain > 0 && ekp && isAttacked(after, ekp[0], ekp[1], color) && !canCaptureSquareLegally(after, tr, tc, enemy)) oppGain = 0;
  const net = capturedVal - oppGain;                     // 내 관점 순손익
  // (18차) 움직인 기물이 두기 전부터 이미 잡힐 위협(SEE 손실)에 놓여 있었다면 — 포크에 걸려 어쩔 수 없이
  // 기물을 내주는 수(예: 6.Bd3)나, 상대의 탁월한 수로 이미 예정된 손실을 되돌려주는 수(예: 6.Bxd5)일 뿐이므로
  // "찾아내기 어려운 비직관적 희생"이 아니다.
  const movedThreatLoss = seeSquare(board, fr, fc, enemy);
  // (v0.2.3 버그 수정) 이동한 기물이 두기 전부터 이미 잡힐 위협에 놓여 있었더라도(movedThreatLoss>=1),
  // 그 손실을 그대로 실현하는 수가 "체크"까지 동반한다면(예: 36.Nh6+ — 이미 Rf8에 공격받던 나이트를
  // 그냥 내주는 수지만 체크로 상대 응수를 강제해 뒤이은 콤비네이션의 발판이 됨) 이는 그냥 예정된
  // 손실을 수동적으로 받아들이는 것이 아니라 능동적으로 그 손실을 이용하는 수이므로 예외로 둔다.
  const givesCheck = /[+#]/.test(sanRaw);
  let _keepAll; const keepAll = () => (_keepAll === undefined ? (_keepAll = couldKeepEverything(board, color)) : _keepAll);   // (v0.7.5) 필요할 때만 계산
  // (버그 수정) 예전엔 캐슬링·폰 이동이면 이 함수 맨 위에서 곧장 false를 반환해, 아래 "방치 희생"
  // (이동한 기물과는 무관하게, 상대가 이미 공격 중인 다른 내 기물을 그대로 두고 다른 수를 두는 것)
  // 판정까지 통째로 막고 있었다. 예: "1.e4 e5 2.Nf3 Nc6 3.Bc4 h6 4.d4 d6 5.dxe5 dxe5 6.Qxd8+ Nxd8
  // 7.Nxe5 Be6 8.Bb5+ c6 9.Be2 f6 10.Ng6 Rh7 11.Nxf8 Kxf8 12.b3 Nf7 13.Bb2 f5 14.Nd2 fxe4 15.Nxe4
  // Bf5"에서 흑 비숍이 백 나이트 e4를 공짜로 위협하는데도 16.O-O-O(캐슬링)로 그 나이트를 그대로
  // 방치하는 수, 그리고 "1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6 5.O-O Bg4 6.h3"에서 비숍 g4가
  // 걸렸는데도(대신 잡아주는 나이트가 없는 라인) 6...h5(폰 이동, h파일을 여는 것이 목적)로 응수하는
  // 수는 둘 다 전형적인 방치 희생인데, 이동한 기물이 각각 킹(캐슬링)·폰이라는 이유만으로 판정이
  // 시작도 못 하고 있었다. "직접 희생"(이동한 기물 자신이 잡히는 교환)만 캐슬링·폰 이동을
  // 제외하고(캐슬링은 그 자체로 기물이 잡히는 자리로 옮기는 수가 아니고, 폰을 흔히 내주는 수는
  // 탁월로 치지 않는다는 기존 취지는 그대로 유지), 아래 "방치 희생" 판정은 이동한 기물 종류와
  // 무관하게 항상 수행한다.
  // (버그 수정) 18차에서 "폰 희생 제외 원칙"에 맞춘다며 임계값을 -1에서 -2로 되돌렸는데, 폰 희생
  // 제외는 이미 위(info.piece === "P")에서 움직인 기물 자체로 걸러지고 있어 이 강화는 불필요했다.
  // 오히려 net===-1로 정확히 떨어지는 "비숍/나이트를 폰 두 개와 맞바꾸는" 대표적 교환 희생 패턴
  // (예: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Bc4 e6 7.O-O Nbd7 8.Bxe6 — 비숍(3)을
  // 내주고 폰 두 개(1+1)를 되찾아 net=1-2=-1)가 다시 걸러지지 않게 되는 회귀를 만들었다. 바로 위
  // 블록(기능4) 주석이 설명하는 원래 의도대로 -1로 되돌린다.
  if (!info.castle && info.piece !== "P" && net <= -1) {
    // (v0.2.6 버그 수정) 예전엔 이 기물이 이동 전부터 이미 위협받고 있었고(movedThreatLoss>=1) 새로
    // 옮긴 칸의 손실도 그보다 크지 않으면(net>=-movedThreatLoss) 무조건 "예정된 손실을 그대로
    // 실현할 뿐"으로 보고 희생 판정에서 제외했다. 하지만 이 기물이 갈 수 있었던 다른 칸 중 전혀
    // 위협받지 않는 완전히 안전한 칸이 있었는데도 굳이 위협받는 것처럼 보이는 이 칸을 골랐다면
    // (예: 24.Re1 — 퀸에게 물리던 룩이 Rd1·Rf1 같은 완전 안전지대 대신 상대 룩과 마주보는 e1로
    // 피신. 겉보기엔 또 잡히는 자리 같지만 실제로 Rxe1을 받아주면 백랭크 메이트 함정이라 안전함)
    // 이는 몰려서 어쩔 수 없이 둔 게 아니라 스스로 위험해 보이는 자리로 걸어 들어간 것이므로, 정말
    // 안전한 대안이 하나도 없었을 때만(포크 등으로 진짜 궁지에 몰린 경우) 희생 판정에서 제외한다.
    // (v0.7.5) 다만 모두 지키는 다른 수가 있었다면 몰린 게 아니다(couldKeepEverything)
    if (movedThreatLoss >= 1 && net >= -movedThreatLoss && !givesCheck && !hasSaferSquare(board, fr, fc, info.piece, color) && !keepAll()) return false;
    // (신규) 도착 칸이 아군 폰에게 보호받고 있어 net이 정확히 -1로만 떨어지는 경우 — 이는 seeSquare가
    // 이미 그 폰의 되잡기까지 반영해 계산한 결과이므로, 실제로 벌어지는 일은 "동가 이상 상대 기물과
    // 맞바꾼 뒤(순손익 0), 그 되잡은 폰마저 결국 내주는" 흐름뿐이다. 최종적으로 잡히는 내 기물이
    // 폰 하나뿐이라 기존 탁월한 수 규칙이 요구하는 실질적인 기물 손해(net<=-2)에 못 미치므로,
    // 탁월한 수로 치지 않는다. (net<=-2로 더 크게 손해라면 폰 이상의 진짜 희생이므로 그대로 인정.)
    if (net === -1 && pawnDefendsSquare(board, tr, tc, color)) return false;
    return true;
  }
  // (16차) 이 수 자체가 기물을 잡히는 칸으로 옮기지 않아도, 상대가 이미 걸고 있던 기물 잡는 위협을
  // (더 급한 수를 두느라) 그대로 무시했다면 — 그 역시 탁월한 수로 본다. (18차) 임계값도 2점 이상으로 강화.
  // (20차) afterHang은 방금 이동한 기물의 도착 칸을 제외하고 집계한다 — 그 칸의 손익은 위의 net(capturedVal-oppGain)이
  // 이미 정확히 계산했으므로, 동가 교환(net=0)인 잡는 수가 "기물을 방치했다"로 이중 집계돼 탁월 오탐을 내는 것을 막는다
  // (예: 이탈리안에서 ...Nxf3+ — 나이트 교환+체크일 뿐인데 b4에 잡히는 Bc5와 f3 나이트가 함께 집계돼 희생으로 오판).
  // (v0.2.3 버그 수정) 예전엔 beforeHang>=2까지 함께 요구해, 이 수를 두기 전에는 전혀 위험하지
  // 않았다가 "이 수 자체가 자신의 보호자를 옮겨서" 처음으로 다른 내 기물이 방치되는 패턴(예: 9.d5 —
  // d4 폰이 지키던 나이트 e5가 폰이 전진하며 보호를 잃고 새로 걸림, beforeHang=0)을 전혀 잡아내지
  // 못했다. beforeHang 조건을 없애고 afterHang>=2만으로 판정한다 — beforeHang은 더 이상 필요 없다.
  const { loss: afterHang, sq: afterHangSq } = hangingLossSq(after, color, [tr, tc]);
  if (afterHang >= 2) {
    // (v0.4.0 기능, 사용자 요청) 방치되는 기물(afterHangSq)이 애초에 다른 아군 기물(킹 포함, 즉
    // 체크당하며 함께 위협받던 경우도 포함)과 함께 포크당한 것이었고, 이 수가 그 "다른 쪽" 기물을
    // 구해낸 것뿐이라면 — 둘 다 지킬 수 없던 포크의 당연한 귀결이지 스스로 찾아낸 희생이 아니므로
    // 탁월한 수로 치지 않는다.
    // (v0.7.5) 포크에 걸렸어도 둘 다 지키는 수가 따로 있었다면(couldKeepEverything) 한쪽을 내준 것은 스스로 고른 희생이다.
    if (forkForcedTheOtherSide(board, after, color, fr, fc, tr, tc, afterHangSq[0], afterHangSq[1]) && !keepAll()) return false;
    // (22차, 사용자 요청) 사잇수(zwischenzug) 예외 — 이 수 자체가 방치된 기물(afterHang)과 같거나
    // 더 비싼 상대 기물을 잡는 수라면, 방금 움직인 내 기물이 곧바로 되잡혀 net이 깎이더라도 희생이
    // 아니다: 상대가 그 되잡기에 응수를 쓰면 그 사이 나는 다음 수에 원래 걸려 있던 기물을 그대로
    // 피하면 되고, 상대가 되잡는 대신 방치된 기물을 곧장 챙기더라도 나는 이미 그 이상의 가치를
    // 상대에게서 받아낸 뒤이므로, 어느 쪽이든 결국 기물 점수 손해를 보지 않는다. 그래서 net(되잡힘
    // 손실까지 뺀 값)이 아니라 이 수가 실제로 잡은 원값(capturedVal)만 afterHang과 비교한다.
    if (info.isCap && capturedVal >= afterHang) return false;
    // (20차) 희생의 기본 정의는 "실질 손실"이다. 이 수 자체가 잡은 순이득(net)이 방치한 기물 손실(afterHang)을
    // 상쇄하고 남는다면(예: 1.e4 e5 2.d4 exd4 3.Qxd4 Nc6 4.Qd5 Nf6 5.Qf5 d5 6.exd5 Bxf5 — 퀸(9점)을 잡으며
    // Nc6(≈2점 손실)를 방치) 총합이 이득이므로 희생이 아니다. 총손익이 -2점 이하일 때만 희생으로 본다.
    if (net - afterHang > -2) return false;
    // (18차) 두 기물이 동시에 공격받는(포크) 상황에서 위협받던 기물 자신을 움직여 다른 기물을 내주는 것은,
    // 살린 기물이 내준 기물보다 가치가 "낮을" 때만 비직관적 선택으로 보고 탁월로 인정한다(동가·상위 구출은 당연한 수).
    // (21차) 살린 기물 쪽이 더 비싸더라도, 그 대신 상대의 더 비싼 기물을 반격으로 위협했다면 역시 탁월.
    // (v0.7.5, 사용자 제보 33.Rb2) 위협받던 기물을 옮겨 다른 기물을 내준 수라도 모두 지키는 수가 따로 있었다면 이 "몰린 선택" 규칙을 쓰지 않고 일반 희생 판정으로 간다.
    if (movedThreatLoss >= 1 && !keepAll()) {
      // (v0.2.3 버그 수정) 포크에 걸린 기물을 옮겨 위험을 "줄이기만" 했을 뿐(방치된 기물의 손실이 원래
      // 포크 손실보다 작음, 예: 22.Qe3 — 나이트 포크(6점 위험)를 피해 물러났더니 우연히 무관한 비숍(2점)이
      // 방치돼 있었을 뿐)이라면 진짜 궁지에 몰린 트레이드오프가 아니라 그냥 좋은 수이므로 탁월이 아니다.
      if (afterHang < movedThreatLoss) return false;
      return VAL[info.piece] < afterHang || attacksPricier(after, color, afterHang);
    }
    // (v0.2.3 버그 수정) 방치한 기물과 가치가 같거나 더 높은 상대 기물을 안전하게 반격 위협하더라도,
    // 그 반격 기물이 도망가는 동시에 방치된 내 기물을 잡을 수 있는 게 아니라면(=서로 다른 칸이라
    // 상대가 한 수로 둘 다 해결할 수 없다면) 이는 자연스러운 맞교환 제안일 뿐이다(예: 36...Rfb8 —
    // 방치된 나이트 d5를 무시하고 무관한 비숍 b3를 반격하지만, 결국 나이트 대 비숍의 동가 교환으로
    // 귀결되는 뻔한 수). attacksPricierIndependent가 false를 돌려주면(=진짜 반격이 아니면) 탁월이 아니다.
    if (attacksPricierIndependent(after, color, afterHang, afterHangSq)) return false;
    // (v0.2.6 버그 수정) 지금 당장(상대가 아직 잡기 전) 반격 위협이 안 보여도, 상대가 실제로 이
    // 방치된 기물을 잡는 수 자체가 다른 아군 기물(주로 룩)의 시야를 가로막던 상대 기물을 치워 그
    // 즉시 훨씬 더 비싼 기물이 뚫리는 경우가 있다(예: 13...Qxc3 이후 비숍 f5가 나이트에게 걸려
    // 있지만, 그 나이트가 f5를 잡으러 움직이는 순간 d파일이 열려 룩이 곧장 퀸을 잡는다 — 상대가
    // 방치된 기물을 잡으면 오히려 9>5+3으로 더 손해라 진짜 위험이 아니다). attacksPricierIndependent는
    // 잡히기 '전' 보드만 보므로 이런 지연 발동 위협을 못 본다 — 상대의 최소가치 공격자로 실제 그
    // 칸을 잡아본 뒤, 그 결과 포지션에서 다시 pricier 위협을 검사해 "상대가 잡으면 다음 수에 바로
    // 그 이상을 회수당하는" 경우를 희생 판정에서 제외한다.
    const hangAtt = lva(after, afterHangSq[0], afterHangSq[1], enemy);
    if (hangAtt) {
      const afterCap = after.map((row) => row.slice());
      afterCap[afterHangSq[0]][afterHangSq[1]] = { c: enemy, t: hangAtt.t };
      afterCap[hangAtt.r][hangAtt.c] = null;
      if (attacksPricier(afterCap, color, afterHang)) return false;
    }
    return true;
  }
  return false;
}
/* ── (v0.5.9 BUG-038) 희생의 엔진 확인 ──
   isSacrifice는 한 칸의 정적 교환(SEE)만 봐서, 다른 칸의 교환·중간 수로 되찾는 방어(예: 14.Kf1 — e5 나이트가 공짜처럼 보여도
   …Bxe5 Qxd5 Nxd5 Rxe5로 되찾음)를 희생으로 오판한다. 탁월 후보일 때만 엔진으로 두 가지를 확인한다(App.jsx confirmSacrifice):
   ① 둔 뒤 엔진 수순(PV)을 따라가 "내 수를 둔 직후" 지점의 기물 점수가 두기 전보다 1점 이상 줄어드는 순간이 있는가(실제로 내준다),
   ② 수순에선 상대가 받지 않아도, 상대가 그 기물을 가장 싼 기물로 따 간 포지션을 평가하면 둔 쪽이 SAC_POISON_MIN_GAIN_CP 이상
      좋아지고, 그 뒤 엔진 수순으로 기물을 그대로 되찾지 못하는가(pvRegainsMaterial — 되찾으면 희생이 아니라 지켜진 기물. 단
      SAC_POISON_BIG_GAIN_CP 이상·메이트면 받는 순간 무너지는 함정이라 희생으로 인정). 둘 다 아니면 가짜 희생이라 탁월이 아니다.
   마스터 대국 1,500판 실측(수정 전 규칙): 탁월 후보 866개 중 ①이 374개, 나머지 중 약 절반이 ②의 독이 든 희생. */
export const SAC_POISON_MIN_GAIN_CP = 100;   // (v0.7.5부터 판정에는 쓰지 않음 — 아래 규칙 참고. 호환용으로 남김)
// (v0.7.5, 사용자 제보·BUG-160) 따 간 뒤 기물을 되찾는 "전술로 지켜진" 기물이라도, 따 가면 이만큼 이상 손해면(2점) 희생으로 인정한다(예전 3점).
export const SAC_POISON_BIG_GAIN_CP = 200;
// (v0.7.5, BUG-160) 되찾는 첫 수가 체크(포크·연속 체크 같은 강제 전술)이면 이만큼(0.5점)만 손해여도 희생으로 인정한다.
//  평범한 교환으로 되찾는 기물(예: 14.Kf1 …Bxe5 Qxd5 Nxd5 Rxe5)은 눈에 보이게 지켜진 기물이라 여기에 해당하지 않는다.
export const SAC_TACTIC_MIN_GAIN_CP = 50;
// 엔진 평가({cp|mate})를 평가한 쪽(둘 차례) 관점의 cp로 — 메이트는 ±1e5로 뭉갠다(수 순서 정보는 사라진다).
export const sacEvalCp = (x) => (x.mate != null ? (x.mate > 0 ? 1e5 : -1e5) : (x.cp || 0));
/* ②의 판정(순수 함수) — a: 희생 수를 둔 직후 평가(상대 차례 관점), c: 상대가 그 기물을 가장 싼 기물로 따 간 포지션 평가(다시 둔 쪽 차례 관점),
   pvRegains: c의 엔진 수순으로 따 간 기물을 되찾는가(pvRegainsMaterial), firstIsCheck: 그 수순의 첫 수(둔 쪽)가 체크인가. true면 진짜 희생.
   (v0.6.3 BUG-060) 따 간 포지션에서 둔 쪽이 메이트면 이득 크기와 무관하게 희생.
   (v0.7.5 BUG-160, 사용자 제보 "32.a5·33.Rb2가 몇 버전째 탁월로 안 뜸") 예전엔 "따 가면 1점 이상 손해(gain ≥ 1.0)"를 먼저 요구했다. 그래서
     ㉠ 따 가도 평가가 비슷하고 기물을 되찾지 못하는 "보상이 있는 진짜 희생"(예: 21...Bxf2+ — 비숍을 폰과 바꾸고 공격)이 오히려 빠졌고,
     ㉡ 체크 전술로만 지켜지는 기물(예: 32.a5 — e3 비숍을 …Rxe3로 따 가면 Qb8+ Kf7 Qa7+로 되찾음)은 엔진·깊이에 따라 이득이 0.65~1.21점으로 흔들려
        1점 문턱을 넘나들며 탁월이 됐다 안 됐다 했다(Stockfish 18 Lite depth 20: 0.70점 → 탁월 아님, Stockfish 19 Lite: 1.21점 → 탁월).
   새 규칙(실측: chess.com 대국 200판, 탁월 SF18 37→47·SF19 29→36):
     · 따 간 뒤 기물을 되찾지 못하면 — 실제로 기물을 내준 희생이다(이득 ≥ 0, 즉 둔 쪽이 따 간 뒤에도 둔 직후보다 나빠지지 않음).
     · 되찾으면 — 따 가는 순간 2점 이상 손해이거나, 되찾는 첫 수가 체크(강제 전술)이고 0.5점 이상 손해일 때만 희생. */
export function sacPoisonVerdict(a, c, pvRegains, firstIsCheck) {
  if (c.mate != null && c.mate > 0) return true;                       // 따 가면 곧장 메이트 — 이미 메이트 중이어도 같다
  const gain = sacEvalCp(c) - (-sacEvalCp(a));
  const regains = !!(pvRegains && pvRegains());
  if (!regains) return gain >= 0;                                       // 기물을 실제로 내준 채 보상으로 버팀 — 진짜 희생
  if (gain >= SAC_POISON_BIG_GAIN_CP) return true;                      // 받으면 크게 무너지는 함정
  return gain >= SAC_TACTIC_MIN_GAIN_CP && !!(firstIsCheck && firstIsCheck());   // 체크 전술로만 지켜지는 기물
}
// UCI 한 수를 보드에 그대로 적용한다(합법성 검사 없음 — 엔진 수순 재생용). 캐슬링 룩 이동·앙파상·승진을 반영한다.
export function applyUciRaw(board, uci) {
  const F = "abcdefgh";
  if (!uci || uci.length < 4) return null;
  const fc = F.indexOf(uci[0]), fr = 8 - parseInt(uci[1], 10), tc = F.indexOf(uci[2]), tr = 8 - parseInt(uci[3], 10);
  if (fc < 0 || tc < 0 || !board[fr] || !board[fr][fc]) return null;
  const b = board.map((row) => row.slice());
  const p = b[fr][fc];
  if (p.t === "K" && Math.abs(tc - fc) === 2) { const rf = tc > fc ? 7 : 0, rt = tc > fc ? 5 : 3; b[fr][rt] = b[fr][rf]; b[fr][rf] = null; }
  if (p.t === "P" && fc !== tc && !b[tr][tc]) b[fr][tc] = null; // 앙파상
  b[tr][tc] = uci.length > 4 ? { c: p.c, t: uci[4].toUpperCase() } : p;
  b[fr][fc] = null;
  return b;
}
// ① — boardBefore: 두기 전, boardAfter: 둔 직후(상대 차례), pv: boardAfter에서 시작하는 엔진 수순(UCI).
export function pvLosesMaterial(boardBefore, boardAfter, pv, color, plies = 8) {
  const base = materialDiff(boardBefore, color);
  let b = boardAfter, min = materialDiff(boardAfter, color);
  const n = Math.min(plies, (pv || []).length);
  for (let k = 0; k < n; k++) {
    b = applyUciRaw(b, pv[k]);
    if (!b) break;
    // 내 수를 둔 직후(상대 차례)만 잰다 — 상대가 먼저 잡고 내가 곧바로 되잡는 평범한 교환의 순간적인 차이는 손해가 아니다.
    // 수순이 상대 수로 끝났으면(메이트 등으로 더 이어지지 않음) 그 마지막 지점도 잰다.
    if (k % 2 === 1 || (k === n - 1 && n === pv.length)) min = Math.min(min, materialDiff(b, color));
  }
  return base - min >= 1;
}
// ② — 상대가 희생된 기물을 따 간 뒤(boardAfterCapture, 둔 쪽 차례) 엔진 수순(pv, 둔 쪽 수부터)을 따라가 수순 끝에서 기물 점수가 두기 전
// 수준까지 돌아오는지. 끝 지점은 "마지막 내 수 직후"와 "그 다음 상대 수 직후" 중 낮은 쪽으로 잰다(막 잡고 곧 되잡히는 순간을 빼려고).
export function pvRegainsMaterial(boardBefore, boardAfterCapture, pv, color, plies = 8) {
  const base = materialDiff(boardBefore, color);
  const m = [materialDiff(boardAfterCapture, color)];
  let b = boardAfterCapture;
  const n = Math.min(plies, (pv || []).length);
  for (let k = 0; k < n; k++) { b = applyUciRaw(b, pv[k]); if (!b) break; m.push(materialDiff(b, color)); }
  // m[j]는 j수 둔 뒤 — j가 홀수면 내 수 직후
  let j = m.length - 1;
  if (j % 2 === 0) j -= 1;
  if (j < 1) return m[0] >= base;
  const settled = j + 1 < m.length ? Math.min(m[j], m[j + 1]) : m[j];
  return settled >= base;
}
// ② 준비 — 희생된 기물(이동한 기물이 잡히는 칸, 아니면 방치된 기물)을 상대가 가장 싼 기물로 합법적으로 잡는 수(UCI). 없으면 null.
export function sacrificeCaptureUci(board, sanRaw, color) {
  const info = sanSrc(board, sanRaw, color);
  if (!info) return null;
  const after = applySan(board, sanRaw, color);
  const enemy = color === "w" ? "b" : "w";
  const [tr, tc] = info.to;
  let sq = null;
  if (!info.castle && seeSquare(after, tr, tc, enemy) > 0) sq = [tr, tc];
  else sq = hangingLossSq(after, color, info.castle ? null : [tr, tc]).sq;
  if (!sq) return null;
  const att = lva(after, sq[0], sq[1], enemy);
  if (!att || !canCaptureSquareLegally(after, sq[0], sq[1], enemy)) return null;
  const F = "abcdefgh";
  const promo = att.t === "P" && (sq[0] === 0 || sq[0] === 7) ? "q" : "";
  return F[att.c] + (8 - att.r) + F[sq[1]] + (8 - sq[0]) + promo;
}

// (v0.2.6 버그 수정) 직전 자신의 수(2수 전 — 상대 응수 하나를 사이에 둔 같은 진영의 수)가 이미
// 희생이었다면, 지금 이 수는 그 희생을 잇는 콤보의 연결 수(디플렉션·체크로 기물을 회수하는 수 등)일
// 뿐 새로 찾아낸 탁월한 수가 아니므로 다시 브릴리언트로 태그하지 않는다. 예: 15...Qxd2(퀸 희생)
// 다음의 16...Nf3+는 그 자체로도 SEE상 희생처럼 보이지만(나이트가 gxf3에 잡힘), 직전 수가 이미
// 희생이었던 연장선이므로 중복으로 탁월 태그를 붙이지 않는다.
export function ownPriorMoveWasSacrifice(prevSans, color, fenRoot) {
  if (!prevSans || prevSans.length < 2) return false;
  try { return isSacrifice(boardOfRoot(fenRoot, prevSans.slice(0, -2)), prevSans[prevSans.length - 2], color); } catch { return false; }
}

/* ============================================================ 수 등급 판정(단일 규칙) ============================================================ */
// (v0.5.9 BUG-037) 수 등급 판정 규칙을 한 곳으로 모은다. 예전엔 같은 규칙이 App.jsx 9곳(게임 리뷰·리뷰 자유 탐색·분석 탭 후보 블록·
// 분석 탭 FEN 모드·분석 탭에서 직접 둔 수·퍼즐 풀이·퍼즐 후보·미니게임·가벼운 집계)에 복사돼 있었고, "유일한 수"는 그중 일부에만
// 들어가 있었다 — 분석 탭에서 직접 둔 수·FEN 모드·퍼즐 풀이에는 규칙 자체가 없어 절대 뜨지 않았고, 분석 탭 후보 블록은 "나머지 형제
// 수가 전부 부정확 이하"라는 다른 정의를 썼는데 그 형제 수가 승부가 기운 위치 완화(부정확→좋음)를 먼저 거쳐 유일한 수가 사라졌다.
// scripts/check-move-grading.mjs가 App.jsx에 이 규칙이 다시 복사되면(isSacrifice·tierOf를 직접 조합하면) 빌드를 막는다.
//   loss      최선 대비 손실(cp, ≥0) · matched  엔진 1순위 수를 그대로 뒀는지
//   bestCp    두기 전 최선 평가(둔 쪽 관점, 메이트는 ±1e5) · playedCp  둔 뒤 평가(둔 쪽 관점)
//   secondCp  2순위 수 평가(둔 쪽 관점). undefined = 모름(유일한 수 판정 안 함), null = 2순위 수가 없음 = 강제 수(유일한 수 아님)
//   isSac()   isSacrifice 결과(필요할 때만 계산) · priorSac  직전 자신의 수가 이미 희생(콤보 연결 수)
//   singleRecapture()  대안 없는 단순 되잡기 · oppJustErred  상대 직전 수가 실수·블런더(놓친 수 판정) · san  언더프로모션 판정용
// (v0.6.2 BUG-055) 이 포지션에서 color가 둘 수 있는 합법 수 중 isSacrifice(정적 판정)가 참인 수의 SAN 목록. 엔진 MultiPV 상위권에 안 잡히는 희생
// (최선수보다 조금 못하지만 탁월한 수인 1.Rc7 같은 수)을 퍼즐 생성이 놓치지 않도록 후보를 직접 열거한다. 승진은 퀸 승진만 만든다.
export function staticSacrificeSans(board, color, ep) {
  const out = [];
  for (let fr = 0; fr < 8; fr++) for (let fc = 0; fc < 8; fc++) {
    const pc = board[fr][fc]; if (!pc || pc.c !== color) continue;
    for (const d of legalDests(board, fr, fc, color, ep)) {
      const promo = pc.t === "P" && (d[0] === 0 || d[0] === 7) ? "Q" : undefined;
      const san = buildSan(board, fr, fc, d[0], d[1], color, ep, promo);
      if (san && isSacrifice(board, san, color)) out.push(san);
    }
  }
  return out;
}
// (v0.5.9 BUG-036) 탁월로 인정하는 "둔 뒤 평가"(둔 쪽 관점) 하한. 예전엔 -40(-0.4)이라, 11...Bxc6처럼 엔진이 흑을 -0.66 정도로 보는
// 평범한 오픈 시실리안 포지션의 교환 희생까지 막았다(리뷰 depth에서 흑 포지션은 -0.3~-0.7이 흔하다). chess.com 기준("둔 뒤 나쁜
// 포지션이 아닐 것")에 맞춰 폰 하나(-1.0)까지 허용한다 — 그보다 나쁘면 희생이 아니라 그냥 불리해지는 수로 본다.
export const BRILLIANT_MIN_PLAYED_CP = -150;   // (v0.7.3) -100 → -150. 실측(마스터·chess.com 4,400수)에서 엔진 확인까지 통과한 희생 중 -1.1~-1.3으로 막히는 수가 있었다.
// (v0.7.3, 사용자 요청) "이미 승부가 난" 평가치 — 이 이상에서는 유일한 수·블런더·실수류를 매기지 않는다.
//   +400(승률 약 81%) 이상을 둔 뒤에도 유지하면 "여전히 크게 이기는 중"이고, 두기 전부터 -400 이하면 "이미 크게 진 상태"다. 실측에서 "실수"로 매겨진 수의 상당수가
//   +6.0 → +6.0 같은 이긴 포지션 안의 이동이었고, "유일한 수"의 10%가 +4~+6에서 나왔다(예전 상한 6점은 너무 높았다).
//   메이트 점수(±1e5)도 이 기준에 자연히 걸린다. 값을 바꾸려면 여기 한 곳만 고친다(check-move-grading이 경계 사례를 검사한다).
export const DECIDED_CP = 400;
export const ONLY_MAX_BEST_CP = DECIDED_CP;    // 유일한 수는 두기 전 평가가 +4.0 미만일 때만(이미 이긴 포지션의 수는 유일해도 의미가 작다)
// (v0.8.1, 사용자 요청) 유리한 쪽이 스스로 3회 동형 반복으로 비기는 마지막 수 — 엔진은 지나온 수순을 모르고 FEN만 평가해 그 수를 여전히 이기는 수(우수한 수 등)로
//  봤다. 이길 게임을 비기는 수이므로, 두기 전 평가(둔 쪽 관점)가 +1.0 이상 +1.5 미만이면 부정확한 수, +1.5 이상(메이트 포함)이면 실수. 블런더 조건(승부 뒤집힘)엔
//  해당하지 않는다. 다른 수를 고를 수 없었던 강제 수(secondCp === null)는 매기지 않는다. 경계값은 여기 한 곳(check-move-grading이 검사).
export const REP_DRAW_INACCURACY_CP = 100;
export const REP_DRAW_MISTAKE_CP = 150;
const KIND_RANK = { blunder: 0, mistake: 1, miss: 2, inaccuracy: 3 };
export function repDrawKind(kind, bestCp, secondCp) {
  if (secondCp === null || !Number.isFinite(bestCp)) return kind;
  const target = bestCp >= REP_DRAW_MISTAKE_CP ? "mistake" : bestCp >= REP_DRAW_INACCURACY_CP ? "inaccuracy" : null;
  if (!target) return kind;
  const cur = KIND_RANK[kind];
  return cur !== undefined && cur <= KIND_RANK[target] ? kind : target;   // 이미 더 나쁜 등급이면 그대로
}
// (v0.9.5, 사용자 요청) 까다로운 수(!?) — 좋은 수·부정확한 수이면서 TRICKY 키워드 조건을 만족하는 수. 키워드(lib/moveKeywords.js)와 등급이 같은 조건을
//  쓴다: 희생·전술·함정 중 하나가 있고(lib/trickyMove.js trickyReason) 손실이 1.0 이하(사용자 결정 — 처음엔 희생이면서 0.5 이하뿐이라 거의 나오지 않았다).
//  isTricky(trickyReason이 있는지 답하는 함수)를 넘긴 곳에서만 매긴다.
export const TRICKY_MAX_LOSS_CP = 100;
export const TRICKY_FROM = new Set(["good", "inaccuracy"]);
export const trickyFits = (reason, lossCp) => !!reason && lossCp != null && lossCp <= TRICKY_MAX_LOSS_CP;
export const trickyKind = (kind, hasKeyword) => (hasKeyword && TRICKY_FROM.has(kind) ? "tricky" : kind);
export function gradeMoveKind({ loss, matched, bestCp, playedCp, secondCp, isSac, priorSac = false, singleRecapture, oppJustErred = false, san = "", repDraw = false, isTricky }) {
  let kind = gradeMoveKindBase({ loss, matched, bestCp, playedCp, secondCp, isSac, priorSac, singleRecapture, oppJustErred, san });
  if (isTricky && TRICKY_FROM.has(kind) && loss <= TRICKY_MAX_LOSS_CP) { try { kind = trickyKind(kind, trickyFits(isTricky(), Math.max(0, loss))); } catch { /* 판정 실패는 까다로운 수 아님 */ } }
  return repDraw ? repDrawKind(kind, bestCp, secondCp) : kind;
}
/* (v0.9.6 BUG-389, 사용자 결정) 2점 넘게 이기던 쪽이 둔 뒤 승률이 60%(약 +1.1) 밑으로 떨어졌는가. 예전 완화 규칙은 두기 전 평가만 봐서, 승률 93%에서 33%로 뒤집는 수도
   실수에 그쳤고 블런더가 아예 나올 수 없었다. 지고 있던 쪽은 예전처럼 완화한다. */
export const LEAD_KEPT_WIN_PCT = 60;
export const leadLost = (bestCp, playedCp) => bestCp > 200 && winPctFromCp(playedCp) < LEAD_KEPT_WIN_PCT;
function gradeMoveKindBase({ loss, matched, bestCp, playedCp, secondCp, isSac, priorSac = false, singleRecapture, oppJustErred = false, san = "" }) {
  let kind = tierOf(Math.max(0, loss));
  if (kind === "best" && !matched) kind = "excellent";
  // 탁월 — 희생이면서 둔 뒤 포지션이 나쁘지 않고(BRILLIANT_MIN_PLAYED_CP), 두기 전 이미 2점 이상 지고 있지 않을 때.
  // (v0.7.3, 사용자 요청) 직전 자기 희생을 잇는 수(priorSac)도 희생이면 탁월로 인정한다 — 예전엔 연속 희생의 두 번째 수부터 탁월에서 빠졌다. priorSac 인자는 호출부 호환용으로 남겨 두되 판정에는 쓰지 않는다.
  const badlyLosing = bestCp <= -200;
  // (v0.7.8 BUG-177) 엔진 1순위를 그대로 둔 희생이면 "둔 뒤 평가" 하한을 보지 않는다 — 1순위 수의 둔 뒤 평가는 두기 전 최선 평가와 같아서,
  //   이 하한(-1.5)은 "희생 때문에 나빠졌는가"가 아니라 "원래 포지션이 얼마나 나빴는가"를 재게 된다. 두기 전 포지션 기준은 badlyLosing(-2.0) 하나로 충분하다.
  //   예전엔 두 기준(-1.5·-2.0)이 겹쳐, 9...Bxh2+(Riga 변화)처럼 -0.9~-1.6을 오가는 포지션의 1순위 희생이 depth마다 탁월 ↔ 유일한 수·최선으로 바뀌었다.
  const playedOk = playedCp >= BRILLIANT_MIN_PLAYED_CP || (matched && loss <= 0);
  if (["best", "excellent", "good"].includes(kind) && playedOk && !badlyLosing) {
    try { if (isSac && isSac()) kind = "brilliant"; } catch { /* 판정 실패는 희생 아님 */ }
  }
  // 승부가 난 포지션 — 둔 뒤에도 크게 이기고 있거나(playedCp ≥ +4) 두기 전부터 크게 지고 있었으면(bestCp ≤ -4) 손실이 아무리 커도(예: +9 → +6) 그 수로 승부가 바뀌지 않는다.
  // 부정확·실수·블런더·놓친 수는 매기지 않고 "좋은 수"로 둔다(탁월·최선·우수는 그대로).
  const stillWon = playedCp >= DECIDED_CP, alreadyLost = bestCp <= -DECIDED_CP;
  const decided = stillWon || alreadyLost;
  if (decided && ["inaccuracy", "mistake", "blunder"].includes(kind)) kind = "good";
  // 이미 기운 포지션(2점 넘게)의 나쁜 수는 한 단계 완화. 단 이기던 쪽이 우세를 잃었으면 완화하지 않는다(BUG-389, leadLost)
  else if (Math.abs(bestCp) > 200 && !leadLost(bestCp, playedCp)) { if (kind === "blunder") kind = "mistake"; else if (kind === "mistake") kind = "inaccuracy"; else if (kind === "inaccuracy") kind = "good"; }
  // 유일한 수 — 1순위를 뒀고 2순위가 1.2점 이상 나쁘다(단순 되잡기·승부가 난 위치·2순위도 크게 이기는 위치 제외)
  // (v0.7.5, 사용자 요청) 강제 수(둘 수 있는 합법 수가 하나뿐 — 2순위 수가 없음, secondCp === null)는 유일한 수가 아니다. 고를 것이 없었으니 "찾아낸 수"가 아니다.
  //   예전엔 2순위가 없으면 차이를 무한대로 보아 강제 수가 오히려 항상 유일한 수가 됐다. 강제 수는 1순위 그대로 "최선의 수"로 남는다.
  if (kind === "best" && matched && secondCp !== undefined && secondCp !== null) {
    const gap = bestCp - secondCp;
    const secondStillWinningBig = secondCp >= 200;
    if (gap >= 120 && bestCp < ONLY_MAX_BEST_CP && !badlyLosing && !secondStillWinningBig) {
      let rc = false; try { rc = !!(singleRecapture && singleRecapture()); } catch { rc = false; }
      if (!rc) kind = "only";
    }
  }
  // 놓친 수 — 상대 실수·블런더의 이점을 응징하지 못해 1점 이상 잃었지만 뒤집히진 않음(승부가 난 포지션에서는 매기지 않는다)
  //  크게 이기던 쪽의 블런더도 포함한다. 뒤집히지 않고 우세만 놓쳤으면 예전처럼 놓친 수다(BUG-389).
  if (oppJustErred && !decided && (["inaccuracy", "mistake", "good"].includes(kind) || (kind === "blunder" && bestCp > 200)) && bestCp >= 120 && loss >= 100 && playedCp >= -30) kind = "miss";
  // 언더프로모션은 탁월
  if (/=/.test(san) && !/=Q/.test(san) && !["inaccuracy", "mistake", "blunder"].includes(kind)) kind = "brilliant";
  return kind;
}

// (v0.7.8 BUG-177) 탁월 고정(래치) — 라이브 분석은 depth가 깊어질 때마다 같은 수를 다시 매겨, 기준선(둔 뒤 하한·유일한 수 1.2점 차이)
//   근처를 오가는 수는 탁월 ↔ 유일한 수·최선이 번갈아 보였다. 엔진 확인을 통과해 한 번 탁월로 매겨진 "포지션|수"는, 그 뒤 depth에서
//   좋은 수 이상(최선·우수·좋은·유일)으로 남는 한 계속 탁월로 둔다. 부정확 이하로 떨어지면(엔진이 수 자체를 다시 본 것) 고정을 풀지 않고 그 등급을 따른다.
//   키는 표준 시작이면 수순, FEN 시작이면 FEN — 분석 탭 다음 수 블록·현재 수 블록·집중 분석이 같은 값을 공유한다.
const brilliantLatch = new Map();
const BRILLIANT_LATCH_MAX = 4000;
const latchKey = (fenRoot, prevSans, san) => (fenRoot ? fenOfRoot(fenRoot, prevSans) : (prevSans || []).join(" ")) + "|" + stripSuffix(san);
export function stickyBrilliant(fenRoot, prevSans, san, kind) {
  if (!san || !kind) return kind;
  const k = latchKey(fenRoot, prevSans, san);
  if (kind === "brilliant") {
    if (!brilliantLatch.has(k)) { if (brilliantLatch.size >= BRILLIANT_LATCH_MAX) brilliantLatch.delete(brilliantLatch.keys().next().value); brilliantLatch.set(k, true); }
    return kind;
  }
  return brilliantLatch.has(k) && STICKY_BRILLIANT_FROM.includes(kind) ? "brilliant" : kind;
}
export const STICKY_BRILLIANT_FROM = ["best", "excellent", "good", "only", "tricky"];
/* (v0.7.5, 사용자 요청) 저장된 리뷰 결과 바로잡기 — 강제 수(합법 수 하나뿐)를 "유일한 수"로 매긴 예전 결과.
   gradeMoveKind가 바뀌기 전에 분석돼 이 기기 캐시·서버 공유 캐시에 남은 결과는 다시 분석하지 않고(캐시 버전을 올리면 프로필 퍼포먼스 레이팅 등
   모든 저장 분석이 한꺼번에 무효가 된다), 읽을 때 기보를 다시 두어 보며 그 수 직전의 합법 수가 하나뿐이었던 "only"만 "best"로 고친다.
   표준 시작 포지션에서 둔 대국만 대상이다(첫 수가 시작 포지션에서 성립하지 않으면 손대지 않는다). 같은 결과 객체는 한 번만 검사한다. */
const forcedChecked = new WeakSet();
export function fixForcedOnlyMoves(result) {
  if (!result || typeof result !== "object" || !Array.isArray(result.moves) || forcedChecked.has(result)) return result;
  forcedChecked.add(result);
  const moves = result.moves;
  if (!moves.some((m) => m && m.kind === "only")) return result;
  try {
    let board = startBoard(), ep = null;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i]; if (!m || typeof m.san !== "string") return result;
      const color = i % 2 === 0 ? "w" : "b";
      const info = sanSrc(board, m.san, color);
      if (!info) return result;                                   // 시작 포지션 대국이 아니거나 기보가 어긋남 — 그대로 둔다
      if (m.kind === "only" && !/=/.test(m.san) && countLegalMoves(board, color, ep) <= 1) m.kind = "best";
      ep = epTargetFromMoveInfo(info);
      board = applySan(board, m.san, color);
    }
  } catch { /* 재생 실패 — 그대로 둔다 */ }
  return result;
}
/* (v0.9.6 BUG-389) 옛 기준으로 저장된 등급 바로잡기: 완화되면 안 됐던 수(leadLost)를 저장된 두기 전후 평가로 한 단계 되돌린다. 다시 분석하지 않으며, 여러 번 거쳐도 결과가 같다. */
export function fixSoftenedMoves(result) {
  if (!result || !Array.isArray(result.moves) || !Array.isArray(result.evalCp)) return result;
  result.moves.forEach((m, i) => {
    const after = result.evalCp[i + 1];
    if (!m || m.lossWinPct == null || !Number.isFinite(m.beforeCp) || !Number.isFinite(after) || typeof m.white !== "boolean") return;
    const played = m.white ? after : -after, loss = m.beforeCp - played;
    if (!leadLost(m.beforeCp, played)) return;
    if (m.kind === "mistake" && loss > 200) m.kind = "blunder";
    else if (m.kind === "inaccuracy" && loss > 100 && loss <= 200) m.kind = "mistake";
    else if (m.kind === "good" && loss > 70 && loss <= 100) m.kind = "inaccuracy";
  });
  return result;
}
// (v0.8.9 BUG-303) 저장된 리뷰 결과를 쓰기 전에 거치는 관문. 핀 때문에 표기만으로는 기물이 둘 이상인 수가 있는 대국은 예전 분석이 틀린 보드로 계산됐으므로 버린다(null → 다시 분석).
//  sr(기보 해석 버전)이 붙은 결과는 고친 뒤에 분석한 것이라 그대로 쓴다. 나머지 대국의 저장된 결과는 영향이 없다.
export function usableReviewResult(result) {
  if (!result || !Array.isArray(result.moves)) return null;
  if (!result.sr) { try { if (pinResolvedPly(result.moves.map((m) => m.san)) >= 0) return null; } catch { /* 해석할 수 없는 기보는 예전처럼 둔다 */ } }
  return fixSoftenedMoves(fixForcedOnlyMoves(result));
}

/* ============================================================ 품질·키워드 ============================================================ */
// (20차) 엔진 mate 값(둘 차례 관점)을 "메이트까지 남은 반수(ply)"로 변환. mate>0이면 그 쪽이 마지막 수를
// 두므로 2*mate-1수, mate<0(메이트 당하는 쪽)이면 2*|mate|수. 이 값은 둘 차례가 누구든 한 수마다 1씩 줄어든다.
export function matePliesOf(mate) { return mate === 0 ? 0 : (mate > 0 ? 2 * mate - 1 : 2 * Math.abs(mate)); }
export function fmtEvalCp(cp, mate, plies) {
  // (16차) "#"(체스 표기의 체크메이트 기호) 대신, 백/흑 수를 모두 합친 실제 남은 수(ply) 수를 M뒤에 붙여 표기한다.
  // (20차) mate 값을 백 관점으로 정규화하면(부호 반전) 둘 차례 정보가 사라져 남은 반수를 복원할 수 없다
  // (M5 다음이 M4가 아닌 M3으로 건너뛰던 원인). 정규화 시점에 계산해 둔 plies를 받으면 그대로 쓴다 —
  // 백/흑 어느 쪽이 두든 M5, M4, M3, M2, M1처럼 한 칸씩 줄어든다.
  if (mate != null) {
    const p = plies != null ? plies : matePliesOf(mate);
    if (p === 0) return "#";   // 이미 체크메이트(남은 수 0) — "-M0" 대신 메이트 기호로 표기
    return (mate > 0 ? "M" : "-M") + p;
  }
  if (cp == null) return null;
  const v = cp / 100; return (v >= 0 ? "+" : "") + v.toFixed(2);
}
// (20차) 포지션 평가(둘 차례 관점 {cp,mate}) → 백 관점 {cp}|{mate,win,plies} 객체. sansAfter = 그 포지션까지의 수순.
export function posEvalToWhite(ev, sansAfter, fenRoot) {
  if (!ev || (ev.cp == null && ev.mate == null)) return null;
  const s = plyIsWhite(sansAfter.length, fenRoot ? fenRoot.turn : "w") ? 1 : -1;
  if (ev.mate != null) return { mate: ev.mate * s, win: (ev.mate > 0) === (s === 1) ? "w" : "b", plies: matePliesOf(ev.mate) };
  return { cp: (ev.cp || 0) * s };
}
export function tierOf(loss) {
  if (loss <= 10) return "best";
  if (loss <= 35) return "excellent";
  if (loss <= 70) return "good";
  if (loss <= 100) return "inaccuracy";
  if (loss <= 200) return "mistake";
  return "blunder";
}
// (19차 기능3 → v0.3.8 완전 교체) 정확도 계산에 필요한 승률 기대값 모델은 그대로 재사용한다(공개된
// 승률 기대값 근사 — cp는 백 관점(양수=백 우세), 반환은 백의 기대 승률(0~100)). 이 함수 자체는
// EvalGraph·평가치 바 등 정확도와 무관한 다른 표시에도 쓰이므로 그대로 둔다.
export function winPctFromCp(cp) { const c = Math.max(-1200, Math.min(1200, cp)); return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1); }
// ===================== (v0.3.8) 독립 정확도 체계 — 사용자 설계 =====================
// 기존엔 chess.com 공개 근사 공식(수 하나의 승률 손실 → exp 감쇠로 그 수의 정확도, 게임 전체는
// 정확도들의 조화평균)만 썼다. 사용자가 손으로 유도한 모델로 완전히 교체한다:
//   · f(n) = n번째 수를 둔 뒤 실제 평가(승률%), g(n) = n번째 수를 두기 전 최선수 기준 평가(승률%).
//     한 수의 손실(f·g의 격차)은 이미 기존에도 쓰던 winBefore-winAfter와 같다.
//   · h(n) = "구간 n까지의 누적 정확도" — 시작부터 n번째 자기 수까지의 손실을 평균 낸 뒤 그 평균을
//     정확도로 변환한 값. n이 커질수록(대국이 길어질수록) 평균이 희석되어 수 하나가 전체에 미치는
//     영향이 자연히 줄어든다 — 그래서 오프닝/미들게임/엔드게임 구간 정확도도 "그 구간만"이 아니라
//     "시작부터 그 구간 끝까지"의 누적값으로 정의한다(사용자 확인 — 아래 reviewPhaseAccuracy 참고).
//   · 날카로움 보정 — 그 수를 두기 전 포지션의 엔진 상위 1·2·3위 후보 수 평가(승률%)의 표준편차가
//     작을수록(비슷한 값의 대안이 여럿이라 "무난한" 포지션) 그 수의 손실을 더 관대하게(작게), 표준편차가
//     클수록(정답이 사실상 하나뿐인 날카로운 포지션) 더 엄격하게(크게) 취급한다 — 즉 "같은 손실이라도
//     무난한 포지션에서 난 손실은 덜 아프고, 날카로운 포지션에서 난 손실은 더 아프다"로 보정한다.
//     손실이 아니라 정확도 자체에 곱하면 손실이 0인(완벽하게 둔) 수까지 포지션 난이도로 깎이는 부작용이
//     생겨(0에 무엇을 곱해도 0이어야 함) 손실 쪽에 곱한다. 보정 기준(SHARP_REF_*)은 그때그때 대국의
//     상대적 분포가 아니라 고정된 절대 기준값이다 — 상대 기준으로 하면 "모든 수가 다 날카로웠던 대국"과
//     "모든 수가 다 무난했던 대국"이 보정 후 똑같아지는 문제가 생긴다(내부적으로 실측 확인함).
//   · 마지막으로 전체를 하나의 튜닝 상수(NEW_ACC_CALIB)로 스케일한다 — chess.com 체감 수치와의
//     유사도는 이 상수(와 아래 다른 상수들)만 조정하면 원하는 만큼 다시 맞출 수 있다.
const NEW_ACC_DECAY = 0.055;      // 누적 평균 손실(승률%p) → 정확도 변환 감쇠 계수(기존 ACC_DECAY와 형태는 같되 독립된 튜닝 상수)
export const SHARP_REF_MEAN = 8;         // "평균적으로 무난한" 포지션의 후보 표준편차(승률%p) 절대 기준값 — 실측 없이 상식적으로 잡은 값, 튜닝 가능
export const SHARP_REF_SD = 8;           // 위 기준 근방에서 보정이 완만하게 갈리는 폭
const NEW_ACC_SHARP_LO = 0.85;    // 아주 무난한 포지션에서 손실에 곱하는 배율 하한(관대)
const NEW_ACC_SHARP_HI = 1.15;    // 아주 날카로운 포지션에서 손실에 곱하는 배율 상한(엄격)
const NEW_ACC_CALIB = 1.0;        // 전체 스케일 보정 — chess.com 근사치에 맞추는 최종 튜닝 손잡이
// (사용자 재피드백, v0.3.9) "블런더 하나가 깎는 정확도가 너무 커" — 실제 대국(openchesskr vs
// HaunthHenge, 무난한 수 8개 + 블런더 1개인 9수짜리 상대편)으로 비교해 보니 chess.com은 72.1인데
// 이 체계는 40.2로 나왔다. 원인은 조화평균 자체의 구조 — harmonicMean = n / Σ(1/acc_i)라 acc_i가
// 아주 작은 항 하나가 분모를 지배해 그 수 하나의 개별 정확도(이 사례는 약 7점)가 나머지 8개 만점
// 수를 거의 다 덮어써 버린다. NEW_ACC_DECAY(감쇠 자체)를 완화하면 부정확·실수 같은 가벼운 감점까지
// 전부 함께 관대해져 버리므로, 대신 "한 수가 조화평균에 기여할 수 있는 몫의 하한"만 따로 둔다 —
// 개별 정확도가 이 값보다 낮아도 조화평균 계산에서는 이 값으로 취급해, 아무리 심한 블런더라도
// 그 수 하나가 나머지 좋은 수들을 압도하지 못하게 막는다. 이 값(22) 아래에서는 조화평균이 사실상
// "그 정도로 나쁜 수들만 계속 뒀을 때의 하한"이 되므로, 위 실제 대국(8×100 + 1×22 → 조화평균
// 71.7)이 chess.com의 72.1과 거의 일치하도록 역산해 골랐다. 이 값보다 이미 높은(=덜 심각한) 수의
// 정확도는 전혀 건드리지 않으므로, 부정확·실수처럼 개별 정확도가 이미 22보다 높은 수들의 감점
// 강도는 이전과 동일하게 유지된다 — 유독 극단적인 블런더의 "쏠림"만 완화하는 정밀한 손질이다.
const NEW_ACC_HARMONIC_FLOOR = 22;
// (사용자 요청) 이론 수·최선 수(noPenalty로 분류된 수)는 그대로 손실 0을 유지하되, 그 외의 모든
// 감점 대상 수(우수·좋음·부정확·실수·놓친 수·블런더)는 손실을 이 배율만큼 키워 정확도를 더 엄격하게
// 매긴다 — "평균적으로 모든 게임에서 5~7%p 정도 낮아지게" 요청받아, 실제 기보(클린한 게임·블런더
// 있는 게임 둘 다)로 여러 배율을 재보 값이다.
export const NEW_ACC_PENALTY_MULT = 1.2;
// 모집단 표준편차 — gradeOne이 그 수를 두기 전 포지션의 후보 1·2·3위 평가(승률%)로 "날카로움"(sharp)을 잴 때 쓴다.
export function stdev(nums) {
  const n = nums.length; if (!n) return 0;
  const mean = nums.reduce((s, v) => s + v, 0) / n;
  return Math.sqrt(nums.reduce((s, v) => s + (v - mean) * (v - mean), 0) / n);
}
// 표준정규분포 누적분포함수(Φ) — 외부 통계 라이브러리 없이 Abramowitz&Stegun 근사(오차 <1.5e-7)로 계산.
export function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? 1 - p : p;
}
// 포지션 날카로움(sharp, 승률%p 표준편차) → 그 수의 손실에 곱할 배율. 절대 기준(SHARP_REF_MEAN/SD)
// 대비 이 포지션이 얼마나 날카로웠는지의 백분위(Φ)를 [LO,HI] 구간으로 매핑한다.
// (v0.3.9 기능) 사용자 요청 — 설정 탭에서 이 "포지션 변동성 보정"(chess.com 실제 방식을 본뜬 날카로움
// 가중치) 자체를 끌 수 있게 한다. on=false면 항상 배율 1(보정 없음, 손실을 그대로 씀)을 돌려준다.
export function sharpLossMultiplier(sharp, on = true) {
  if (!on) return 1;
  const z = ((sharp || 0) - SHARP_REF_MEAN) / SHARP_REF_SD;
  return NEW_ACC_SHARP_LO + (NEW_ACC_SHARP_HI - NEW_ACC_SHARP_LO) * normalCdf(z);
}
// 손실(승률%p, 한 수 또는 평균) → 정확도(0~100). 기존 moveAccuracy와 같은 곡선 형태
// (103.1668·exp(-k·x)-3.1669)를 그대로 재사용한다.
export function newAccuracyFromAvgLoss(avgLossWinPct) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-NEW_ACC_DECAY * Math.max(0, avgLossWinPct)) - 3.1669));
}
// (사용자 재피드백) 실제 대국(같은 게임을 chess.com에서 리뷰하면 58.8/72.8인데 이 체계는 82.1/83.2로
// 나옴 — 전체적으로 너무 높고, 두 진영 차이도 거의 안 남)으로 원인을 찾았다. 처음엔 "그 수들의 손실을
// 먼저 평균 낸 뒤 그 평균 하나만 정확도로 변환"했는데(옛 구현), 이 변환 곡선(exp 감쇠)은 아래로 볼록
// (convex)이라 옌센 부등식에 의해 "손실을 먼저 평균 → 한 번 변환"은 "각 수를 먼저 변환 → 그 정확도를
// 평균"보다 항상 같거나 높게 나온다 — 즉 무난한 수(손실 0)가 많은 대국일수록 실제로는 뼈아픈 블런더
// 한두 개가 있어도 그 평균 손실 자체가 옅게 희석돼 버려, 블런더의 타격이 거의 반영되지 않았다.
// chess.com의 실제 방식(공개적으로 알려진 대로 "각 수의 정확도를 구한 뒤 조화평균")과 같은 순서로
// 바꾼다 — ① 수 하나하나의 손실(날카로움 보정 포함)을 그 자리에서 바로 정확도로 변환하고, ② 그
// 정확도들을 조화평균(harmonic mean)으로 누적한다. 조화평균은 산술평균보다 낮은 값(블런더처럼 낮은
// 값)에 훨씬 민감해(1/x의 평균이라 x가 작을수록 그 항이 급격히 커짐) 가끔 한 번 나는 블런더도 전체
// 정확도를 눈에 띄게 끌어내린다 — "게임이 길어질수록 수 하나의 영향이 자연히 옅어진다"는 설계 의도는
// n으로 나누는 구조 자체(조화평균도 결국 n/Σ(1/acc_i)로, n이 커질수록 각 항의 상대적 비중이 줄어듦)로
// 그대로 유지된다. 손실이 정확히 0인 수는 어떤 방식으로도 정확도 100을 그대로 유지한다(0에 무엇을
// 곱해도 0 → newAccuracyFromAvgLoss(0)=100).
// (v0.3.9 사용자 요청 — 구조적 버그 수정) "부정확한 수인데 누적 정확도가 오히려 오른다" — 조화평균은
// "전체 평균"이라 수학적으로는 있을 수 있는 일이다(그 수 자신의 개별 정확도가 지금까지의 누적
// 평균보다 높으면, 감점 대상인 수여도 평균을 끌어올린다). 하지만 사용자에게는 "감점되는 등급의 수인데
// 정확도가 오른다"는 게 명백한 모순으로 보인다 — 부정확·실수·놓친 수·블런더(MUST_NOT_INCREASE_KINDS)
// 부터는 누적 정확도가 그 수 때문에 절대 오르지 않도록(직전 값 이하로) 눌러 놓는다. 좋은 수·우수한
// 수 이상(손실이 있어도 noPenalty거나 상대적으로 가벼운 등급)은 그대로 자연스럽게 오르내리게 둔다
// (사용자 확인 — "좋은 수부터는 증가·감소 둘 다 가능"). 이 클램프가 호출부마다 다르게 적용되면
// 리빌 애니메이션의 누적 곡선과 최종 요약의 정확도가 서로 어긋나므로, kinds를 받는 이 함수 자체에서
// 한 번만 구현해 모든 호출부(analyzeGame 최종 점수·리뷰 요약 구간 정확도·리빌 애니메이션 곡선)가
// 항상 같은 규칙을 공유하게 한다.
export const MUST_NOT_INCREASE_KINDS = new Set(["inaccuracy", "mistake", "blunder", "miss"]);
export function newCumulativeAccuracy(losses, sharps, n, sharpOn = true, kinds = null) {
  if (n <= 0 || !losses.length) return null;
  let sumInvAcc = 0;
  let clamped = null;
  let value = null;
  for (let i = 0; i < n; i++) {
    const adjLoss = losses[i] * sharpLossMultiplier(sharps[i], sharpOn);
    const acc = newAccuracyFromAvgLoss(adjLoss);
    sumInvAcc += 1 / Math.max(NEW_ACC_HARMONIC_FLOOR, acc); // 극단적 블런더 한 수가 조화평균을 혼자 지배하지 못하도록 하한을 둔다(위 NEW_ACC_HARMONIC_FLOOR 설명 참고).
    const harmonicMean = (i + 1) / sumInvAcc;
    value = Math.round(Math.max(0, Math.min(100, harmonicMean * NEW_ACC_CALIB)) * 10) / 10;
    if (clamped != null && kinds && MUST_NOT_INCREASE_KINDS.has(kinds[i])) value = Math.min(value, clamped);
    clamped = value;
  }
  return value;
}
