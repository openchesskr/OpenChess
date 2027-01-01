// (v0.9.5, 사용자 요청) 보드 편집 — 실제 대국에서 나올 수 없는 포지션은 저장하지 못하게 한다.
import { kingPos, isAttacked } from "./chessRules.js";
import { t } from "./i18n.js";

/** 저장할 수 없는 이유(문구) 하나, 문제없으면 null. 메이트·스테일메이트처럼 이미 끝난 포지션은 막지 않는다. */
export function positionProblem(board, turn) {
  const n = { w: { all: 0 }, b: { all: 0 } };
  let edgePawn = false;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p) continue;
    n[p.c].all++; n[p.c][p.t] = (n[p.c][p.t] || 0) + 1;
    if (p.t === "P" && (r === 0 || r === 7)) edgePawn = true;
  }
  if (n.w.K !== 1) return t("백 킹은 정확히 1개 필요");
  if (n.b.K !== 1) return t("흑 킹은 정확히 1개 필요");
  if (edgePawn) return t("1랭크와 8랭크에는 폰을 둘 수 없음");
  for (const s of [n.w, n.b]) {
    if ((s.P || 0) > 8) return t("폰은 한쪽에 8개까지");
    if (s.all > 16) return t("기물은 한쪽에 16개까지");
    const promoted = [["Q", 1], ["R", 2], ["B", 2], ["N", 2]].reduce((a, [k, base]) => a + Math.max(0, (s[k] || 0) - base), 0);
    if (promoted > 8 - (s.P || 0)) return t("승격으로도 나올 수 없는 기물 수");
  }
  const wk = kingPos(board, "w"), bk = kingPos(board, "b");
  if (Math.max(Math.abs(wk[0] - bk[0]), Math.abs(wk[1] - bk[1])) <= 1) return t("두 킹이 붙어 있을 수 없음");
  const other = turn === "w" ? "b" : "w", ok = turn === "w" ? bk : wk;
  if (isAttacked(board, ok[0], ok[1], turn)) return t("차례가 아닌 쪽의 킹이 체크를 받고 있음");
  // 한 수로 생기는 체크는 많아야 둘(디스커버드 더블 체크)
  const mk = turn === "w" ? wk : bk;
  let checkers = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (!board[r][c] || board[r][c].c !== other) continue;
    const only = board.map((row) => row.map((p) => (p && p.c === other ? { ...p, c: "x" } : p)));   // 길막이는 그대로 두고 이 기물의 공격만 본다
    only[r][c] = board[r][c];
    if (isAttacked(only, mk[0], mk[1], other)) checkers++;
  }
  return checkers > 2 ? t("킹이 셋 이상의 기물에게 동시에 체크받을 수 없음") : null;
}

/** 앙파상 칸이 배치·차례와 맞을 때만 남긴다(방금 두 칸 전진한 상대 폰이 있고 지나온 칸이 비어 있을 때). */
export function cleanEp(board, turn, ep) {
  if (!ep) return null;
  const [r, c] = ep, back = turn === "w" ? -1 : 1, p = board[r - back] && board[r - back][c];
  return r === (turn === "w" ? 2 : 5) && p && p.t === "P" && p.c !== turn && !board[r][c] && !board[r + back][c] ? ep : null;
}
