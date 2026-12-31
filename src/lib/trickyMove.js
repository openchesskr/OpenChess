// (v0.9.4, 사용자 요청) TRICKY 키워드와 까다로운 수(!?) 등급의 "수의 성격" 조건 — 셋 중 하나면 된다(손실 기준은 moveQuality.js trickyFits).
//   ① 정적 희생(isSacrifice)  ② 이 수로 새로 생긴 전술: 핀·스큐어·포크·디스커버드·더블 체크·백랭크(lib/mecTactics.js), 메이트 위협, 기물 가두기
//   ③ 함정: 상대에게 이득으로 보이는 잡기가 있는데, 잡으면 메이트를 당하거나 더 큰 기물을 잃음(이 수로 새로 생긴 것만)
// 엔진 없이 보드만 본다. 분석 탭은 평가가 들어올 때마다 여러 번 부르므로 보드 객체별로 결과를 기억한다.
import { boardToFen, applySan, canMove, exposesKing, isAttacked, kingPos } from "./chessRules.js";
import { VAL, isSacrifice, seeSquare, canCaptureSquareLegally, hasSaferSquare } from "./moveQuality.js";
import { moveTactics } from "./mecTactics.js";

export const TRICKY_TACTICS = new Set(["doubleCheck", "discoveredCheck", "fork", "skewer", "pinAbs", "pinRel", "discoveredAttack", "backRank"]);
const flip = (c) => (c === "w" ? "b" : "w");
const PROFIT = 2;   // 함정으로 되찾는 이득이 미끼보다 이만큼(점) 더 커야 한다

// 캐슬링 권리·앙파상은 보드에 없으므로, 그 수를 둘 수 있을 만큼만 채운다
function fenFor(board, san, color) {
  const r = color === "w" ? 7 : 0, at = (c, t) => board[r][c] && board[r][c].t === t && board[r][c].c === color;
  const rights = /^O-O/.test(san) && at(4, "K") ? (at(7, "R") ? "K" : "") + (at(0, "R") ? "Q" : "") : "";
  const m = /^[a-h]x([a-h])([1-8])/.exec(san), ep = m && !board[8 - Number(m[2])]["abcdefgh".indexOf(m[1])] ? m[1] + m[2] : "-";
  return boardToFen(board, 0, (color === "w" ? rights : rights.toLowerCase()) || "-", ep, color);
}
const play = (board, m) => { const b = board.map((row) => row.slice()), p = b[m[0]][m[1]]; b[m[2]][m[3]] = p.t === "P" && (m[2] === 0 || m[2] === 7) ? { ...p, t: "Q" } : p; b[m[0]][m[1]] = null; return b; };
// side가 둘 수 있는 잡기 [fr, fc, tr, tc]
function captures(board, side) {
  const out = [];
  for (let tr = 0; tr < 8; tr++) for (let tc = 0; tc < 8; tc++) {
    const v = board[tr][tc]; if (!v || v.c === side || v.t === "K") continue;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.c === side && canMove(board, p.t, side, r, c, tr, tc, true) && !exposesKing(board, r, c, tr, tc, side, null)) out.push([r, c, tr, tc]);
    }
  }
  return out;
}
const inCheck = (board, side) => { const k = kingPos(board, side); return !!k && isAttacked(board, k[0], k[1], flip(side)); };
// 이 잡기로 얻는 순이득(점) — 잡은 기물에서 되잡혀 잃는 만큼을 뺀다
const netOf = (board, m, side) => { const v = VAL[board[m[2]][m[3]].t], b = play(board, m); return v - (canCaptureSquareLegally(b, m[2], m[3], flip(side)) ? seeSquare(b, m[2], m[3], flip(side)) : 0); };

// color가 놓은 함정들 — "미끼 잡기 > 응징" 키의 집합
function traps(board, color) {
  const enemy = flip(color), out = new Set();
  if (inCheck(board, color)) return out;
  const own = new Set(captures(board, color).filter((m) => netOf(board, m, color) >= PROFIT).map((m) => m[2] + "" + m[3] + board[m[2]][m[3]].t));   // 미끼와 상관없이 이미 걸려 있던 기물
  for (const bait of captures(board, enemy)) {
    const gain = netOf(board, bait, enemy); if (gain <= 0) continue;
    const b = play(board, bait), key = bait.join("");
    for (const m of captures(b, color)) {
      if (m[2] === bait[2] && m[3] === bait[3]) continue;   // 단순 되잡기는 netOf에 이미 들어 있다
      if (own.has(m[2] + "" + m[3] + b[m[2]][m[3]].t)) continue;
      if (netOf(b, m, color) >= gain + PROFIT) out.add(key + ">" + m.join(""));
    }
    for (const san of mates(b, color)) out.add(key + ">" + san);
  }
  return out;
}
// color가 한 수로 메이트할 수 있는 체크 수(룩·비숍·퀸·나이트만 — 흔한 함정은 이걸로 충분하다)
function mates(board, color) {
  const enemy = flip(color), out = [], k = kingPos(board, enemy); if (!k) return out;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== color || !"QRBN".includes(p.t)) continue;
    for (let tr = 0; tr < 8; tr++) for (let tc = 0; tc < 8; tc++) {
      const v = board[tr][tc]; if (v && (v.c === color || v.t === "K")) continue;
      if (!canMove(board, p.t, color, r, c, tr, tc, !!v)) continue;
      const m = [r, c, tr, tc], b = play(board, m);
      if (isAttacked(b, k[0], k[1], color) && !inCheck(b, color) && !hasEscape(b, enemy)) out.push(m.join(""));
    }
  }
  return out;
}
function hasEscape(board, side) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== side) continue;
    for (let tr = 0; tr < 8; tr++) for (let tc = 0; tc < 8; tc++) {
      const v = board[tr][tc]; if (v && v.c === side) continue;
      if (canMove(board, p.t, side, r, c, tr, tc, !!v) && !exposesKing(board, r, c, tr, tc, side, null)) return true;
    }
  }
  return false;
}
// 공격받는데 안전한 칸이 하나도 없는 상대 기물(폰·킹 제외)의 칸들
function trapped(board, color) {
  const enemy = flip(color), out = new Set();
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== enemy || p.t === "K" || p.t === "P") continue;
    if (seeSquare(board, r, c, color) >= PROFIT && canCaptureSquareLegally(board, r, c, color) && !hasSaferSquare(board, r, c, p.t, enemy)) out.add(r + "" + c);
  }
  return out;
}
const isNew = (a, b) => { for (const k of a) if (!b.has(k)) return true; return false; };

const _cache = new WeakMap();
/** 까다로운 성격의 이유 — "sacrifice" | "trap" | "trappedPiece" | "mateThreat" | 전술 이름(TRICKY_TACTICS) | null */
export function trickyReason(board, san, color) {
  if (!board || !san) return null;
  let m = _cache.get(board); if (!m) { m = new Map(); _cache.set(board, m); }
  const key = san + "|" + color; if (m.has(key)) return m.get(key);
  let why = null; try { why = find(board, san, color); } catch { why = null; }
  m.set(key, why); return why;
}
function find(board, san, color) {
  if (isSacrifice(board, san, color)) return "sacrifice";
  const t = moveTactics(fenFor(board, san, color), san.replace(/[!?]+$/, ""), false).find((x) => TRICKY_TACTICS.has(x.kind));
  if (t) return t.kind;
  const after = applySan(board, san, color); if (!after) return null;
  if (isNew(trapped(after, color), trapped(board, color))) return "trappedPiece";
  if (inCheck(after, flip(color))) return null;
  if (!mates(board, color).length && mates(after, color).length) return "mateThreat";
  return isNew(traps(after, color), traps(board, color)) ? "trap" : null;
}
