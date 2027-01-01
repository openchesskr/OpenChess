// (v0.9.5, 사용자 요청) 프리무브. 상대 차례에 미리 입력해 두는 수. chess.com처럼 여러 개를 쌓고, 내 차례가 되면 앞에서부터 하나씩 둔다.
//  상대가 무엇을 둘지 모르므로 입력할 때는 기물이 움직이는 모양만 본다(막힌 길, 내 기물이 있는 칸도 된다: 되잡기). 합법인지는 둘 때 확인한다.
//  수 하나: { from: [r, c], to: [r, c], promo?: "Q" | "R" | "B" | "N" }
import { buildSan, canMove, fenLegalDests, replaySans } from "./chessRules.js";

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const has = (list, sq) => list.some((d) => same(d, sq));
const EMPTY = Array.from({ length: 8 }, () => Array(8).fill(null));

/** 프리무브로 입력할 수 있는 칸. 다른 기물은 없는 셈 친다. */
export function premoveDests(board, fr, fc, color) {
  const p = board[fr] && board[fr][fc]; if (!p || p.c !== color) return [];
  const home = color === "w" ? 7 : 0, out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === fr && c === fc) continue;
    if (canMove(EMPTY, p.t, color, fr, fc, r, c, false) || (p.t === "P" && canMove(EMPTY, "P", color, fr, fc, r, c, true))) out.push([r, c]);
  }
  if (p.t === "K" && fr === home && fc === 4) for (const [rc, kc] of [[7, 6], [0, 2]]) {
    const rook = board[home][rc];
    if (rook && rook.t === "R" && rook.c === color) out.push([home, kc]);
  }
  return out;
}
export const canPremoveTo = (board, from, to, color) => has(premoveDests(board, from[0], from[1], color), to);

/** 승격할 기물을 골라야 하는 수인가. */
export const isPromotion = (board, from, to) => { const p = board[from[0]][from[1]]; return !!p && p.t === "P" && to[0] === (p.c === "w" ? 0 : 7); };

/** 입력해 둔 수를 모두 둔 것처럼 기물을 옮긴 보드(화면에 보여 주고, 이어지는 프리무브를 입력하는 데 쓴다). */
export function premoveBoard(board, moves, color) {
  if (!moves.length) return board;
  const b = board.map((row) => row.slice());
  for (const { from, to, promo } of moves) {
    const p = b[from[0]][from[1]];
    if (!p || p.c !== color) continue;   // 그 사이에 잡힌 기물
    b[from[0]][from[1]] = null;
    b[to[0]][to[1]] = promo ? { ...p, t: promo } : p;
    if (p.t === "K" && from[1] === 4 && Math.abs(to[1] - 4) === 2) {
      const rc = to[1] === 6 ? 7 : 0, rook = b[to[0]][rc];
      if (rook && rook.t === "R" && rook.c === color) { b[to[0]][rc] = null; b[to[0]][to[1] === 6 ? 5 : 3] = rook; }
    }
  }
  return b;
}

/** 지금 포지션에서 이 수를 실제로 둘 수 있으면 SAN, 아니면 null. rights가 없으면 수순에서 캐슬링 권리를 구한다. */
export function legalSan({ board, sans, rights, ep, color }, { from, to, promo }) {
  const dests = fenLegalDests(from[0], from[1], color, board, rights || replaySans(sans).rights, ep);
  return has(dests, to) ? buildSan(board, from[0], from[1], to[0], to[1], color, ep, promo) : null;
}
