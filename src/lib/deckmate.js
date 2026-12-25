// (v0.8.6, 사용자 요청) 데크메이트 — 체스 기보 표기를 한 글자씩 잘라 만든 카드로 수를 조합해 두는 체스 카드게임의 규칙(화면과 분리된 순수 로직).
//  화면은 src/app/deckmate.jsx, 검사는 scripts/check-deckmate.mjs.
//
//  규칙
//  · 덱(한 사람 66장): 기물 K1·Q2·R2·B3·N3, 파일 a~h 각 2장(c~f는 3장), 랭크 1~8 각 2장(3~6은 3장), 기호 x 3장·+ 2장, 만능 카드(?) 3장, 이론 카드(@) 4장, 금지 카드(!) 3장.
//    (가운데 파일·랭크를 늘린 이유: 시뮬레이션에서 덱이 고르면 손패로 둘 수가 없는 차례가 40%까지 나왔다 — scripts/check-deckmate.mjs ⑦)
//  · 손패 8장(오프닝에는 늘 이론 2·기물 2·파일 2·랭크 2장, DM_OPENING_MIX). 내 차례에 카드를 골라 기보를 만들면 그 수를 둔다. 기물 글자(폰은 없음) + 도착 칸(파일·랭크)이 기본이고,
//    같은 칸으로 갈 수 있는 기물이 둘 이상이면 출발 파일·랭크 카드를 더 넣는다. 캐슬링과 승진은 글자 카드로 만들 수 없고 특수 카드로만 둔다.
//  · (v0.8.9, 사용자 요청) 특수 카드 — 덱 66장에 들지 않고, 손패 장수(8~10장)에도 세지 않고, 교체·버리기 대상도 아니다. 포지션을 보고 자동으로 들어오고 사라진다(dmSyncSpecials).
//    승진 카드("=f8" → 화면 f8=, "=fxg8" → fxg8=): 폰이 다음 수에 승진할 수 있으면 칸·잡는 방법마다 한 장. 손패의 Q·R·B·N 카드(만능 카드는 퀸)와 함께 내면 그 기물로 승진한다.
//    캐슬링 카드("O-O"·"O-O-O"): 다음 수에 캐슬링할 수 있으면 방향마다 한 장, 새 카드를 뽑을 때 함께 들어온다. 혼자(또는 +와) 낸다. 한쪽으로 캐슬링하면 남은 카드는 사라진다.
//  · (v0.8.9, 사용자 요청) 제한 시간 — 한 차례 30초(손패로 둘 수 있는 수가 없으면 15초). 지나면 dmTimeout: 둘 수 있는 수가 있으면 무작위로 하나 두고,
//    없으면 둘 수 있는 수가 생길 때까지 손패를 전부 교체한 뒤 15초를 더 준다.
//  · 기호 카드: x는 잡는 수, +는 체크(메이트 포함)일 때만 넣을 수 있고, 맞게 넣으면 카드를 1장 더 뽑는다(손패 최대 10장).
//  · 만능 카드는 기물·파일·랭크 중 아무 글자 하나를 대신한다.
//  · 카드 교체(장수 제한 없음): (v0.8.7, 사용자 요청) 패스는 없다 — 실제 체스처럼 내 차례에는 반드시 수를 둔다. 교체는 차례를 넘기지 않고 차례마다 3번까지.
//    마지막 교체에는 교체 보정이 꼭 걸리고, 그래도 못 두면 내 카드 전부(손패+덱+버린 더미)에서 수를 만들어 손패에 넣는다(BUG-273).
//    내 카드를 전부 모아도 둘 수 있는 수를 만들 수 없을 때만: 체크가 아니면 무승부, 체크를 받고 있으면 패배.
//  · 체크메이트로 승리. 스테일메이트·기물 부족·3회 반복·50수 규칙은 무승부. 80수(한쪽 40수)가 지나면 남은 기물 점수가 높은 쪽 승리.
//  (v0.8.7, 사용자 요청) 오프닝 최적화
//  · 이론 카드(@, 덱에 4장): 카드 한 장이 수 하나(e4·Nf3·d4 …)다. 오프닝(처음 20차례) 동안만 뽑히고, 내 차례가 오면 지금 포지션의
//    이론 수(src/data/deckmateBook.js, 많이 두는 수일수록 자주) 중 하나가 정해진다. 이론에서 벗어난 포지션이면 오프닝에서 흔히 두는 수 중에서.
//    정해진 수를 더 둘 수 없게 되면 다음 내 차례에 다시 정해진다. x·+ 기호 카드는 함께 낼 수 있다(규칙은 같다). 오프닝 손패에는 늘 2장이다.
//  · 숫자(랭크) 카드는 포지션에 맞춰 나온다: 오프닝에는 백 3~5·흑 4~6 위주, 그 밖의 숫자는 내 기물이 그 줄로 갈 수 있을 때만(오프닝에는 절반 확률로).
//    오프닝이 지나면 내 기물이 갈 수 있는 줄의 숫자만 나온다. 나올 숫자가 덱에 없으면 아무 카드나.
//  · (사용자 요청) 기물 카드는 지금 움직일 수 있는 기물만 나온다(첫 수에는 N만 — Q·R·B·K는 길이 막혀 안 나옴).
//  · (사용자 요청) 교체 보정: 교체에서는 85% 확률로(이번 차례 마지막 교체는 꼭), 남긴 카드와 새로 뽑은 카드를 합쳐 "나쁘지 않은 수"
//    (얕은 평가로 가장 좋은 수와 1점 안쪽, 메이트당하지 않음)를 둘 수 있게 필요한 카드를 덱에서 먼저 뽑는다(dmAssistPick). 나머지 장은 평소대로.
import { Chess } from "chess.js";
import { DM_BOOK_DATA } from "../data/deckmateBook.js";
import { bookPositionKey, ecoHash } from "./ecoHash.js";

// (사용자 요청) 교체 장수 제한 없음 — 손패 전부까지(DM_SWAP_MAX = 손패 최대 장수)
export const DM_HAND = 8, DM_HAND_MAX = 10, DM_SWAP_MAX = DM_HAND_MAX, DM_PLY_LIMIT = 80;
export const DM_WILD = "?", DM_BOOK = "@", DM_OPENING_PLIES = 20;
/** (사용자 요청) 금지 카드 — 미들게임부터. 다른 카드 1장(엔드게임은 2장)과 함께 내면 그 글자를 상대가 다음 수 기보에 쓰지 못한다. 차례는 그대로(내고 나서 수를 둔다). */
export const DM_BAN = "!";
/** (사용자 요청) 금지 카드가 덜 나오게 — 한 번 뽑을 때(dmDraw 한 번) 금지 카드가 나올 수 있는 확률, 손패에는 1장까지.
 *  카드마다 확률을 걸면 덱 위에 남은 금지 카드가 뽑을 때마다 다시 굴려져 거의 다 나왔다(봇끼리 60판, 한 판 금지 15.9번 → 14.5번). 지금 방식으로 9번. */
export const DM_BAN_DRAW_P = 0.2, DM_BAN_HOLD = 1;
/** (사용자 요청) 이론 카드는 손패에 2장까지, 처음 손패에 2장 */
export const DM_BOOK_HOLD = 2;
/** (v0.8.9, 사용자 요청) 오프닝 손패 구성은 늘 같다 — 이론 2장(필수)·기물 2장·파일 2장·랭크 2장(합 8장 = DM_HAND). 처음 손패·수를 둔 뒤 채우기·교체(전부 교체 포함) 모두.
 *  파일·랭크가 늘 2장씩이라 폰 수(e4, exd5)를 좌표만으로 만들 재료도 끊기지 않는다. 만능 카드는 미들게임부터 나온다. */
export const DM_OPENING_MIX = { book: 2, piece: 2, file: 2, rank: 2 };
export const DM_TURN_MS = 30000, DM_STUCK_MS = 15000;
const PIECES = "KQRBN", PROMO = "QRBN", FILES = "abcdefgh", RANKS = "12345678";
export const DM_DECK_SPEC = { K: 1, Q: 2, R: 2, B: 3, N: 3, ...Object.fromEntries([...FILES, ...RANKS].map((c) => [c, "cdef3456".includes(c) ? 3 : 2])), x: 3, "+": 2, [DM_WILD]: 3, [DM_BOOK]: 4, [DM_BAN]: 3 };
export const DM_DECK_SIZE = Object.values(DM_DECK_SPEC).reduce((a, b) => a + b, 0);
/** (v0.8.7) 차례마다 교체 횟수 — 교체는 차례를 넘기지 않는다(패스 없음) */
export const DM_SWAPS_PER_TURN = 3;
/** 이번 차례에 남은 교체 횟수 */
export const dmSwapsLeft = (swapsThisTurn) => Math.max(0, DM_SWAPS_PER_TURN - (swapsThisTurn || 0));
export const DM_PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** (사용자 요청) 게임 단계 — 오프닝: 20차례(백·흑 10수씩) 전, 엔드게임: 폰·킹을 뺀 기물 점수 합이 양쪽 합쳐 26 이하(시작 62), 그 사이는 미들게임.
 *  엔드게임 조건이 먼저다(오프닝에 기물을 다 바꿔도 엔드게임). 이론 카드는 오프닝에만, x·+ 카드는 미들게임부터 나온다. */
export const DM_ENDGAME_MATERIAL = 26;
export const DM_PHASES = ["opening", "middlegame", "endgame"];
/** 금지 카드와 함께 낼 카드 장수 — 오프닝 0(못 냄), 미들게임 1, 엔드게임 2 */
export const dmBanSize = (phase) => (phase === "middlegame" ? 1 : phase === "endgame" ? 2 : 0);
// (사용자 요청) 엔드게임 카드 규칙: ① 통과한 폰의 파일·승진 줄 카드가 잘 나옴 ② 킹이 움직일 수 있으면 손패에 K 카드 1장 보장 ③ 만능 카드 확률 2배
export const DM_END_PROMO_P = 0.3, DM_END_WILD_P = 0.05;
/** color의 통과한 폰(앞쪽과 옆 파일에 상대 폰이 없음)이 있는 파일들 */
export function dmPassedFiles(fen, color) {
  const rows = fen.split(" ")[0].split("/").map((r) => r.replace(/\d/g, (d) => ".".repeat(+d)));   // rows[0] = 8랭크
  const out = new Set(), mine = color === "w" ? "P" : "p", theirs = color === "w" ? "p" : "P";
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    if (rows[r][f] !== mine) continue;
    let blocked = false;
    for (let rr = 0; rr < 8 && !blocked; rr++) {
      if (color === "w" ? rr >= r : rr <= r) continue;
      for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) if (rows[rr][ff] === theirs) blocked = true;
    }
    if (!blocked) out.add(FILES[f]);
  }
  return out;
}
export function dmPhase(fen, plies) {
  let m = 0;
  for (const ch of fen.split(" ")[0]) { const v = { n: 3, b: 3, r: 5, q: 9 }[ch.toLowerCase()]; if (v) m += v; }
  if (m <= DM_ENDGAME_MATERIAL) return "endgame";
  return plies < DM_OPENING_PLIES ? "opening" : "middlegame";
}

/** 카드 종류 — 화면 색 구분용 */
export function dmCardKind(ch) {
  if (ch === DM_WILD) return "wild";
  if (ch && ch[0] === DM_BOOK) return "book";
  if (ch === DM_BAN) return "ban";
  if (ch && ch[0] === "=") return "promo";
  if (ch && ch[0] === "O") return "castle";
  if (ch === "x" || ch === "+") return "sym";
  if (PIECES.includes(ch)) return "piece";
  if (FILES.includes(ch)) return "file";
  return "rank";
}

/** 특수 카드(승진·캐슬링)인가 — 덱에 들지 않고 포지션에 따라 들어오고 사라진다 */
export const dmIsSpecial = (ch) => { const k = dmCardKind(ch); return k === "promo" || k === "castle"; };
const isCastle = (m) => m.flags.includes("k") || m.flags.includes("q");
const castleCh = (m) => (m.flags.includes("k") ? "O-O" : "O-O-O");
const promoCh = (m) => "=" + (m.captured ? m.from[0] + "x" : "") + m.to;
/** 카드에 적힐 글자 — 승진 카드는 f8=, fxg8= */
export const dmCardText = (ch) => (dmCardKind(ch) === "promo" ? ch.slice(1) + "=" : ch);

/** 시드 고정 난수(mulberry32) — 검사·재현용. rng를 넘기지 않으면 Math.random */
export function dmRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function dmShuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
let _uid = 0;
export function dmNewDeck(owner, rng = Math.random) {
  const cards = [];
  Object.entries(DM_DECK_SPEC).forEach(([ch, n]) => { for (let i = 0; i < n; i++) cards.push({ id: owner + "-" + ch + "-" + i + "-" + (++_uid), ch }); });
  return dmShuffle(cards, rng);
}

// ── 이론 카드·숫자 카드 조절(v0.8.7) ──
/** 이론 카드에 정해진 수(SAN). 아직 안 정해졌으면 "" */
export const dmBookSan = (ch) => (ch && ch[0] === DM_BOOK ? ch.slice(1) : "");
let _book = null;
function bookMap() {
  if (!_book) { _book = new Map(); for (const part of DM_BOOK_DATA.split("|")) { const i = part.indexOf(":"); if (i > 0) _book.set(part.slice(0, i), part.slice(i + 1).split(",")); } }
  return _book;
}
/** 이 포지션(차례 포함)의 이론 수 — 많이 두는 순. 이론 밖이면 [] */
export function dmBookMoves(fen) { return bookMap().get(ecoHash(bookPositionKey(fen))) || []; }
// 이론에서 벗어난 포지션에서 쓰는, 오프닝에서 흔히 두는 수(많이 두는 순)
const COMMON_OPENING = {
  w: ["e4", "d4", "Nf3", "c4", "Nc3", "g3", "e3", "Bc4", "Bb5", "Be2", "Bg2", "d3", "Bd3", "Bf4", "Bg5", "c3", "h3", "Re1", "Nbd2"],
  b: ["e5", "c5", "Nf6", "d5", "e6", "c6", "g6", "d6", "Nc6", "Bc5", "Be7", "Bg7", "Bb4", "Bd6", "Bf5", "Bg4", "a6", "h6", "Re8"],
};
const stripMark = (san) => san.replace(/[+#]$/, "");
/** color 쪽의 합법 수 — 차례가 아니면 차례만 바꿔 계산(카드 조절용 어림). 실패하면 null */
function movesFor(fen, color) {
  try { const f = fen.split(" "); if (f[1] !== color) { f[1] = color; f[3] = "-"; } return new Chess(f.join(" ")).moves({ verbose: true }); } catch { return null; }
}
/** 지금 포지션에서 이론 카드에 줄 수 — 많이 두는 수일수록 자주(가중치 5,4,3,2,1). avoid: 손패의 다른 이론 카드 수. 없으면 "" */
function pickBookSan(fen, color, avoid, rng) {
  const legal = movesFor(fen, color);
  if (!legal) return "";
  const bySan = new Map(legal.filter((m) => !m.promotion && !isCastle(m)).map((m) => [stripMark(m.san), m.san]));
  const turnOk = fen.split(" ")[1] === color;
  let cand = (turnOk ? dmBookMoves(fen) : []).map(stripMark).filter((s) => bySan.has(s) && !avoid.has(s)).slice(0, 5);
  if (!cand.length) cand = COMMON_OPENING[color].filter((s) => bySan.has(s) && !avoid.has(s)).slice(0, 6);
  if (!cand.length) return "";
  const w = cand.map((_, i) => cand.length - i), tot = w.reduce((a, b) => a + b, 0);
  let r = rng() * tot;
  for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r < 0) return bySan.get(cand[i]); }
  return bySan.get(cand[cand.length - 1]);
}
const OPENING_RANKS = { w: "345", b: "456" };
/** color가 지금(차례가 아니면 다음 차례에 둘 수 있을지 어림해서) 쓸 수 있는 특수 카드 글자 — 캐슬링 먼저, 승진은 칸 순서 */
export function dmSpecialsFor(fen, color) {
  const out = [];
  for (const m of movesFor(fen, color) || []) { const ch = isCastle(m) ? castleCh(m) : m.promotion ? promoCh(m) : ""; if (ch && !out.includes(ch)) out.push(ch); }
  return out.sort((a, b) => (a[0] === "O" ? 0 : 1) - (b[0] === "O" ? 0 : 1) || (a < b ? -1 : 1));
}
/** 손패의 특수 카드를 포지션에 맞춘다 — 이미 있는 카드는 그대로(id 유지), 쓸 수 없게 된 카드는 버리고, 새로 쓸 수 있게 된 카드를 더한다 */
export function dmSyncSpecials(hand, fen, color) {
  const want = dmSpecialsFor(fen, color), have = hand.filter((c) => dmIsSpecial(c.ch));
  if (want.length === have.length && want.every((ch) => have.some((c) => c.ch === ch))) return hand;
  return [...hand.filter((c) => !dmIsSpecial(c.ch)), ...want.map((ch) => have.find((c) => c.ch === ch) || { id: color + "-" + ch + "-" + fen.split(" ")[5] + "-" + (++_uid), ch })];
}
/** 뽑기 조건 — ctx { fen, color, plies }. 숫자 카드: 오프닝 기본 줄은 항상, 내 기물이 갈 수 있는 줄은 오프닝에 절반 확률·그 뒤엔 항상. 이론 카드: 오프닝에만. */
function drawRule(ctx) {
  if (!ctx) return null;
  const phase = dmPhase(ctx.fen, ctx.plies), opening = phase === "opening";
  // 캐슬링·승진은 특수 카드로 두므로, 글자 카드를 고를 때는 빼고 센다(승진할 수 있으면 Q·R·B·N 카드는 나온다)
  const all = movesFor(ctx.fen, ctx.color), legal = all && all.filter((m) => !m.promotion && !isCastle(m));
  const promo = !!all && all.some((m) => m.promotion);
  let books = ctx.books || 0;   // 손패에 이미 있는 이론 카드 장수 — 2장까지
  let bans = ctx.bans || 0;     // 손패에 이미 있는 금지 카드 장수 — 1장까지
  let banOk;                    // 이번 뽑기에서 금지 카드가 나올 수 있나 — 처음 볼 때 한 번만 굴린다
  const reach = new Set((legal || []).map((m) => m.to[1]));
  const movers = new Set((legal || []).map((m) => m.piece.toUpperCase()));   // (사용자 요청) 지금 움직일 수 있는 기물
  if (promo) for (const c of PROMO) movers.add(c);
  const base = opening ? OPENING_RANKS[ctx.color] : "";
  const kindOk = (k) => (k === "book" ? opening && books < DM_BOOK_HOLD : k === "ban" ? !opening && bans < DM_BAN_HOLD : k === "sym" || k === "wild" ? !opening : true);
  // 엔드게임 ①: 통과한 폰을 밀 수 있는 파일·숫자 카드가 잘 나오게(승진 줄 숫자는 승진 카드가 대신해 뺐다, v0.8.9)
  const passed = phase === "endgame" ? dmPassedFiles(ctx.fen, ctx.color) : new Set();
  const prefer = new Set((legal || []).filter((m) => m.piece === "p" && !m.captured && passed.has(m.from[0])).flatMap((m) => [m.to[0], m.to[1]]));
  return { opening, phase, kindOk, prefer, kingMoves: !!legal && movers.has("K"), fits: (card) => { const k = dmCardKind(card.ch); return k === "piece" ? !legal || movers.has(card.ch) : k === "rank" ? !legal || base.includes(card.ch) || reach.has(card.ch) : true; }, took(card) { const k = dmCardKind(card.ch); if (k === "book") books++; if (k === "ban") bans++; }, accept(card, rng) {
    const k = dmCardKind(card.ch);
    if (!kindOk(k)) return false;
    if (prefer.has(card.ch)) return true;
    if (k === "ban") { if (banOk === undefined) banOk = rng() < DM_BAN_DRAW_P; return banOk; }
    if (k === "book") return true;
    if (k === "piece") return !legal || movers.has(card.ch);   // 움직일 수 없는 기물 카드는 뽑지 않는다(첫 수의 Q·B·R·K 등)
    if (k !== "rank") return true;
    if (!legal || (!reach.size && !opening)) return true;
    if (base.includes(card.ch)) return true;
    if (!reach.has(card.ch)) return false;
    return opening ? rng() < 0.5 : true;
  } };
}
/** 손패의 이론 카드를 지금 포지션에 맞춘다 — color 차례일 때만: 아직 안 정해졌거나 정해진 수를 더 둘 수 없으면 새로 정한다(오프닝이 지나면 비워 둔다). */
export function dmRefreshBooks(hand, fen, color, plies, rng = Math.random) {
  if (fen.split(" ")[1] !== color) return hand;
  let legal = null;
  const avoid = new Set();
  return hand.map((c) => {
    if (dmCardKind(c.ch) !== "book") return c;
    const san = dmBookSan(c.ch);
    if (san) {
      if (!legal) legal = new Set((movesFor(fen, color) || []).map((m) => stripMark(m.san)));
      if (legal.has(stripMark(san)) && !avoid.has(stripMark(san))) { avoid.add(stripMark(san)); return c; }
    }
    const next = dmPhase(fen, plies) === "opening" ? pickBookSan(fen, color, avoid, rng) : "";
    if (next) avoid.add(stripMark(next));
    return next || san ? { ...c, ch: DM_BOOK + next } : c;
  });
}

// ── 교체 보정(v0.8.7) ──
export const DM_ASSIST_P = 0.85, DM_DECENT_MARGIN = 1.0;
/** 지금 차례 쪽의 "나쁘지 않은 수" — [{ move, score }] 좋은 순. 상대 최선 응수 뒤 평가가 최선과 margin 안쪽이고 메이트당하지 않는 수 */
export function dmDecentMoves(fen, margin = DM_DECENT_MARGIN) {
  const chess = new Chess(fen), me = chess.turn();
  const scored = [];
  // 빠른 판정(교체마다 서버·브라우저에서 돈다 — 응수를 하나하나 두어 보면 한 번에 0.2초가 걸려 교체가 굼떴다):
  //  내 수 뒤 평가(기물 + 중앙)에서, 상대가 공격하는 내 기물 중 가장 크게 잃는 값을 뺀다.
  //  잃는 값 = 지켜지지 않으면 기물 값, 지켜지면 (기물 값 − 가장 싼 공격자 값)과 0 중 큰 값. 메이트시키는 수는 최고점.
  const opp = me === "w" ? "b" : "w";
  // 오프닝에서는 평가가 거의 같아(Na3도 e4와 비슷) 이론 수에 +0.4, 가장자리 나이트에 −0.2 — 보정이 실전다운 수를 더 자주 완성하게
  const theory = new Set(dmBookMoves(fen).map(stripMark));
  const style = (m) => (theory.has(stripMark(m.san)) ? 0.4 : 0) - (m.piece === "n" && "ah".includes(m.to[0]) ? 0.2 : 0);
  for (const m of chess.moves({ verbose: true })) {
    if (/#$/.test(m.san)) { scored.push({ move: m, score: 2000 }); continue; }
    chess.move(m);
    let loss = 0;
    chess.board().forEach((row) => row.forEach((p) => {
      if (!p || p.color !== me || p.type === "k") return;
      const att = chess.attackers(p.square, opp);
      if (!att.length) return;
      const val = DM_PIECE_VALUE[p.type];
      const cheapest = Math.min(...att.map((sq) => DM_PIECE_VALUE[chess.get(sq).type] || 0.5));
      const l = chess.isAttacked(p.square, me) ? Math.max(0, val - cheapest) : val;
      if (l > loss) loss = l;
    }));
    const v = evalFor(chess, me) - loss + style(m);
    chess.undo();
    scored.push({ move: m, score: v });
  }
  if (!scored.length) return [];
  const best = Math.max(...scored.map((x) => x.score));
  return scored.filter((x) => x.score >= best - margin && x.score > -900).sort((a, b) => b.score - a.score);
}
/** 손패 hand(남긴 카드)에 덱에서 최대 k장을 더해 나쁘지 않은 수 하나를 만들 수 있게 하는 덱 카드 id 목록. 못 만들면 null.
 *  좋은 수일수록·더 적은 장으로 될수록 자주 고르되(상위 몇 개 중 무작위), 이미 손패로 둘 수 있으면 [](보정 불필요). */
export function dmAssistPick(fen, hand, deck, k, rng = Math.random, anyLegal = false, banned = null, room = null) {   // room: 오프닝에 종류마다 더 받을 수 있는 장수(dmRoom)
  const chess = new Chess(fen);
  let decent = dmDecentMoves(fen);
  if (!decent.length) return null;
  const okSet = new Set(decent.map((d) => moveKey(d.move)));
  if (dmPlayable(chess, hand, banned).some((p) => okSet.has(moveKey(p.move)))) return [];
  const first = assistOptions(chess, decent, hand, deck, k, rng, banned, room);
  if (first || !anyLegal) return first;
  // (마지막 교체) 나쁘지 않은 수를 못 만들면 둘 수 있는 아무 수라도 — 이미 손패로 둘 수 있으면 그대로
  if (dmPlayable(chess, hand, banned).length) return [];
  decent = chess.moves({ verbose: true }).map((m) => ({ move: m, score: 0 }));
  return assistOptions(chess, decent, hand, deck, k, rng, banned, room);
}
const moveKey = (m) => m.from + m.to + (m.promotion || "");
/** 수 m을 만드는 카드 글자 배열들(짧은 것부터) — 캐슬링·승진은 특수 카드 */
function spellings(m) {
  if (isCastle(m)) return [[castleCh(m)]];
  if (m.promotion) return [[promoCh(m), m.promotion.toUpperCase()]];
  const pc = m.piece === "p" ? "" : m.piece.toUpperCase();
  return [pc + m.to, pc + m.from[0] + m.to, pc + m.from[1] + m.to, pc + m.from + m.to].map((x) => [...x]);
}
function assistOptions(chess, decent, hand, deck, k, rng, banned = null, room = null) {
  const kindOfId = room && new Map(deck.map((c) => [c.id, dmCardKind(c.ch)]));
  const fits = (need) => { if (!room) return true; const n = {}; return need.every((id) => { const kd = kindOfId.get(id); n[kd] = (n[kd] || 0) + 1; return n[kd] <= (room[kd] || 0); }); };
  const options = [], legal = chess.moves({ verbose: true });
  decent.forEach((d, rank) => {
    for (const s of spellings(d.move)) {
      const r = dmReadCombo(chess, s, banned, legal);
      if (!r.ok || moveKey(r.move) !== moveKey(d.move)) continue;
      // 손패로 채울 수 있는 글자는 손패로, 모자란 글자는 덱의 같은 글자 카드(없으면 덱의 만능 카드)로
      const pool = hand.slice(), dpool = deck.slice(), need = [];
      let ok = true;
      for (const ch of s) {
        const i = pool.findIndex((c) => c.ch === ch);
        if (i >= 0) { pool.splice(i, 1); continue; }
        let j = dpool.findIndex((c) => c.ch === ch);
        if (dmIsSpecial(ch)) { ok = false; break; }   // 특수 카드는 덱에서 나오지 않는다
        if (j < 0) j = dpool.findIndex((c) => c.ch === DM_WILD);
        if (j < 0) { const w = pool.findIndex((c) => c.ch === DM_WILD); if (w >= 0) { pool.splice(w, 1); continue; } ok = false; break; }
        need.push(dpool[j].id); dpool.splice(j, 1);
      }
      if (ok && need.length <= k && fits(need)) { options.push({ need, w: (decent.length - rank) / (1 + need.length) }); break; }
    }
  });
  if (!options.length) return null;
  options.sort((a, b) => b.w - a.w);
  const top = options.slice(0, 4), tot = top.reduce((a, b) => a + b.w, 0);
  let r = rng() * tot;
  for (const o of top) { r -= o.w; if (r < 0) return o.need; }
  return top[top.length - 1].need;
}

/** 오프닝 손패에 종류마다 더 들어갈 수 있는 장수 — DM_OPENING_MIX에서 지금 손패를 뺀 값 */
export function dmRoom(hand) {
  const room = { ...DM_OPENING_MIX };
  for (const c of hand) { const k = dmCardKind(c.ch); if (room[k]) room[k]--; }
  return room;
}
/** 오프닝 채우기 — 모자란 종류를 하나씩. 덱에서 조건(accept)에 맞는 새 글자 → 버린 더미의 새 글자(오래 전에 버린 것부터) → 같은 글자라도 → 조건 없이 그 종류 아무 카드나 */
function drawOpening(pile, n, rng, rule, resetBook) {
  const { hand, deck, discard, drawn } = pile;
  const room = dmRoom(hand);
  for (const kind of Object.keys(DM_OPENING_MIX)) while (room[kind] > 0 && hand.length < n) {
    const has = new Set(hand.filter((c) => kind !== "book").map((c) => c.ch));
    const ofKind = (c) => dmCardKind(c.ch) === kind;
    const pickFrom = (test) => { for (const from of [deck, discard]) { const i = from.findIndex(test); if (i >= 0) return resetBook(from.splice(i, 1)[0]); } return null; };
    const c = pickFrom((x) => ofKind(x) && !has.has(x.ch) && rule.accept(x, rng)) || pickFrom((x) => ofKind(x) && rule.fits(x)) || pickFrom(ofKind);
    if (!c) break;
    hand.push(c); drawn.push(c.id); rule.took(c); room[kind]--;
  }
}

/** 손패를 n장까지 채운다. 덱이 비면 버린 더미를 섞어 덱으로. 반환: { hand, deck, discard, drawn } (drawn: 새로 뽑은 카드 id)
 *  ctx { fen, color, plies }를 주면 포지션에 맞춰 뽑는다(drawRule): 조건에 맞는 카드 중 덱 위쪽 것부터, 맞는 카드가 없으면 버린 더미까지 섞고, 그래도 없으면 아무 카드나. */
export function dmDraw(pile, n, rng = Math.random, ctx = null) {
  let { hand, deck, discard } = pile; deck = deck.slice(); discard = discard.slice();
  const special = hand.filter((c) => dmIsSpecial(c.ch)); hand = hand.filter((c) => !dmIsSpecial(c.ch));   // 특수 카드는 장수에 세지 않는다 — 뽑기가 끝나면 맨 뒤에 되돌린다
  const drawn = [];
  const resetBook = (c) => (dmCardKind(c.ch) === "book" ? { ...c, ch: DM_BOOK } : c);
  // (사용자 요청) 오프닝이 지나면 손패의 이론 카드는 버린 더미로 가고 그만큼 새로 뽑는다
  if (ctx && dmPhase(ctx.fen, ctx.plies) !== "opening") {
    const gone = hand.filter((c) => dmCardKind(c.ch) === "book");
    if (gone.length) { hand = hand.filter((c) => dmCardKind(c.ch) !== "book"); discard.push(...gone.map(resetBook)); }
  }
  const rule = drawRule(ctx && { ...ctx, books: hand.filter((c) => dmCardKind(c.ch) === "book").length, bans: hand.filter((c) => c.ch === DM_BAN).length });
  const allowed = (c) => !rule || rule.kindOk(dmCardKind(c.ch));
  // 교체 보정 — 나쁘지 않은 수를 완성할 카드를 덱에서 먼저(ctx.assist, 내 차례일 때만)
  if (ctx && ctx.assist && ctx.fen.split(" ")[1] === ctx.color && hand.length < n && (ctx.assist === "always" || rng() < DM_ASSIST_P)) {
    // 마지막 교체(always)는 버린 더미의 카드도 쓰고, 나쁘지 않은 수가 안 되면 아무 합법 수라도 완성한다
    const last = ctx.assist === "always", pool = (last ? [...deck, ...discard] : deck).filter(allowed);
    const need = dmAssistPick(ctx.fen, [...hand, ...special], pool, n - hand.length, rng, last, ctx.banned || null, rule.opening ? dmRoom(hand) : null);
    for (const id of need || []) {
      let i = deck.findIndex((c) => c.id === id);
      if (i >= 0) { const c = deck.splice(i, 1)[0]; hand.push(c); drawn.push(c.id); rule && rule.took(c); continue; }
      i = discard.findIndex((c) => c.id === id);
      if (i >= 0) { const c = resetBook(discard.splice(i, 1)[0]); hand.push(c); drawn.push(c.id); rule && rule.took(c); }
    }
  }
  if (rule && rule.opening) drawOpening({ hand, deck, discard, drawn }, n, rng, rule, resetBook);   // 종류별 장수 고정 — 아래 반복문은 카드가 모자랄 때만 돈다
  while (hand.length < n) {
    if (!deck.length) { if (!discard.length) break; deck = dmShuffle(discard.map(resetBook), rng); discard = []; }
    let i = 0;
    if (rule) {
      i = -1;
      if (rule.phase === "endgame") {
        if (rng() < DM_END_WILD_P) i = deck.findIndex((c) => c.ch === DM_WILD);   // ③ 만능 카드 2배
        if (i < 0 && rule.prefer.size && rng() < DM_END_PROMO_P) i = deck.findIndex((c) => rule.prefer.has(c.ch));   // ① 승진
      }
      if (i < 0) i = deck.findIndex((c) => rule.accept(c, rng));
      if (i < 0 && discard.length) { deck = dmShuffle([...deck, ...discard.map(resetBook)], rng); discard = []; i = deck.findIndex((c) => rule.accept(c, rng)); }
      if (i < 0) i = deck.findIndex(allowed);
      if (i < 0) i = deck.findIndex((c) => dmCardKind(c.ch) !== "book");
      if (i < 0) i = 0;
    }
    const c = deck.splice(i, 1)[0]; hand.push(c); drawn.push(c.id); rule && rule.took(c);
  }
  // 엔드게임 ②: 킹이 움직일 수 있으면 손패에 K 카드 1장 — 이번에 새로 뽑은 카드 하나를 덱으로 돌려보내고 K를 넣는다(장수 그대로)
  if (rule && rule.phase === "endgame" && rule.kingMoves && !hand.some((c) => c.ch === "K") && drawn.length) {
    let k = deck.findIndex((c) => c.ch === "K"), from = deck;
    if (k < 0) { k = discard.findIndex((c) => c.ch === "K"); from = discard; }
    const backId = [...drawn].reverse().find((id) => { const c = hand.find((h) => h.id === id); return c && c.ch !== DM_WILD; });
    if (k >= 0 && backId) {
      const K = from.splice(k, 1)[0], bi = hand.findIndex((h) => h.id === backId), back = hand.splice(bi, 1)[0];
      deck.splice(Math.floor(rng() * (deck.length + 1)), 0, back);
      hand.push(K); drawn.splice(drawn.indexOf(backId), 1, K.id);
    }
  }
  if (ctx) hand = dmRefreshBooks(hand, ctx.fen, ctx.color, ctx.plies, rng);
  return { hand: [...hand, ...special], deck, discard, drawn };
}

// 수 하나의 "핵심 표기" 판정 — 카드 글자열(기호 제외)을 이 수로 읽을 수 있는가
function readsAs(core, m) {
  const mm = /^([KQRBN])?([a-h])?([1-8])?([a-h])([1-8])$/.exec(core);
  if (!mm) return false;
  const [, pc, ff, fr, tf, tr] = mm;
  if ((pc ? pc.toLowerCase() : "p") !== m.piece) return false;
  if (m.to !== tf + tr) return false;
  if (ff && m.from[0] !== ff) return false;
  if (fr && m.from[1] !== fr) return false;
  return !m.promotion && !isCastle(m);   // 승진·캐슬링은 특수 카드로만
}
const WILD_SUBS = [...PIECES, ...FILES, ...RANKS];
function expandWild(s, banned) {
  const i = s.indexOf(DM_WILD);
  if (i < 0) return [s];
  const out = [];
  WILD_SUBS.forEach((c) => { if (!banned || !banned.includes(c)) expandWild(s.slice(0, i) + c + s.slice(i + 1), banned).forEach((x) => out.push(x)); });   // 만능 카드도 금지 글자가 될 수 없다
  return out;
}
/** 이론 수(SAN)를 기보로 쓸 때의 글자 — 캐슬링은 킹 수(K) */
const sanTokens = (san) => (/^O-O/.test(san) ? ["K"] : [...stripMark(san).replace(/[x=]/g, "")]);

/**
 * 고른 카드 글자들(고른 순서)을 지금 포지션의 수로 읽는다.
 * 반환: { ok: true, move(verbose), bonus(기호 보너스 장수), sym: { x, plus } } | { ok: false, reason }
 * reason: "empty" | "form"(기보 모양이 아님) | "none"(그런 수 없음) | "none_pawn"(기물 카드 없이 좌표만 골랐는데 그리로 갈 폰이 없음) | "ambiguous"(출발 칸 카드 필요) | "x"(잡는 수가 아님) | "plus"(체크가 아님) | "dup"(같은 기호 두 장)
 *   | "castle"(캐슬링 카드에 다른 카드를 섞음) | "castle_card"·"promo_card"(글자 카드로 캐슬링·승진을 만들려 함) | "promo_piece"(승진 카드에 기물 카드 한 장이 필요) | "special_gone"(지금 쓸 수 없는 특수 카드)
 */
export function dmReadCombo(chess, chars, banned = null, moves = null) {   // moves: 이미 구한 합법 수 목록(chess.moves({ verbose: true }))이 있으면 넘긴다 — 같은 포지션을 여러 번 읽을 때 수 생성이 가장 느리다
  if (!chars.length) return { ok: false, reason: "empty" };
  if (chars.some((c) => dmCardKind(c) === "ban")) return { ok: false, reason: "ban_play" };
  if (banned && banned.length && chars.some((c) => banned.includes(c))) return { ok: false, reason: "banned" };
  const special = chars.filter(dmIsSpecial);
  if (special.length) {
    const sx = chars.filter((c) => c === "x").length, sp = chars.filter((c) => c === "+").length;
    if (sx > 1 || sp > 1) return { ok: false, reason: "dup" };
    const castle = dmCardKind(special[0]) === "castle", rest = chars.filter((c) => !dmIsSpecial(c) && c !== "x" && c !== "+");
    if (castle && (special.length > 1 || rest.length)) return { ok: false, reason: "castle" };
    if (!castle && (special.length > 1 || rest.length !== 1 || !(PROMO.includes(rest[0]) || rest[0] === DM_WILD))) return { ok: false, reason: "promo_piece" };
    const legal = moves || chess.moves({ verbose: true });
    const as = castle ? "" : rest[0] === DM_WILD ? [...PROMO].find((c) => !banned || !banned.includes(c)) : rest[0];   // 만능 카드는 퀸(금지됐으면 다음 기물)
    const move = legal.find((m) => (castle ? isCastle(m) && castleCh(m) === special[0] : m.promotion && promoCh(m) === special[0] && m.promotion === as.toLowerCase()));
    if (!move) return { ok: false, reason: "special_gone" };
    if (banned && banned.length && sanTokens(move.san).some((c) => banned.includes(c))) return { ok: false, reason: "banned" };
    if (sx && !move.captured) return { ok: false, reason: "x" };
    if (sp && !/[+#]$/.test(move.san)) return { ok: false, reason: "plus" };
    return { ok: true, move, bonus: sx + sp, sym: { x: !!sx, plus: !!sp } };
  }
  const books = chars.filter((c) => dmCardKind(c) === "book");
  if (books.length) {
    // 이론 카드: 한 장이 수 하나. 함께 낼 수 있는 건 x·+ 기호 카드뿐
    if (books.length > 1 || chars.some((c) => dmCardKind(c) !== "book" && c !== "x" && c !== "+")) return { ok: false, reason: "book" };
    const bx = chars.filter((c) => c === "x").length, bp = chars.filter((c) => c === "+").length;
    if (bx > 1 || bp > 1) return { ok: false, reason: "dup" };
    const san = stripMark(dmBookSan(books[0]));
    const move = san && (moves || chess.moves({ verbose: true })).find((m) => stripMark(m.san) === san);
    if (!move) return { ok: false, reason: "book_gone" };
    if (banned && banned.length && sanTokens(move.san).some((c) => banned.includes(c))) return { ok: false, reason: "banned" };
    if (bx && !move.captured) return { ok: false, reason: "x" };
    if (bp && !/[+#]$/.test(move.san)) return { ok: false, reason: "plus" };
    return { ok: true, move, bonus: bx + bp, sym: { x: !!bx, plus: !!bp } };
  }
  const xs = chars.filter((c) => c === "x").length, ps = chars.filter((c) => c === "+").length;
  if (xs > 1 || ps > 1) return { ok: false, reason: "dup" };
  let core = chars.filter((c) => c !== "x" && c !== "+").join("");
  // (v0.8.9, 사용자 요청) 폰 수는 기물 카드 없이 좌표만으로 — 도착 칸 두 장은 고른 순서가 바뀌어도(4 e) 같은 칸(e4)으로 읽는다
  if (/^[1-8][a-h?]$/.test(core)) core = core[1] + core[0];
  const legal = moves || chess.moves({ verbose: true });
  const found = new Map();
  for (const s of expandWild(core, banned)) {
    if (!/^([KQRBN])?([a-h])?([1-8])?([a-h])([1-8])$/.test(s)) continue;
    for (const m of legal) if (readsAs(s, m)) found.set(m.from + m.to + (m.promotion || ""), m);
  }
  if (!found.size) {
    const c = /^(K?)(?:[a-h]?[1-8]?)([a-h][1-8])$/.exec(core);
    if (c && legal.some((m) => m.to === c[2] && (c[1] ? isCastle(m) : m.promotion))) return { ok: false, reason: c[1] ? "castle_card" : "promo_card" };
  }
  if (!found.size) return { ok: false, reason: /^[KQRBN?]?[a-h?]?[1-8?]?[a-h?][1-8?]$/.test(core) ? (/^[a-h1-8]+$/.test(core) ? "none_pawn" : "none") : "form" };
  if (found.size > 1) return { ok: false, reason: "ambiguous" };
  const move = [...found.values()][0];
  const capture = !!move.captured, check = /[+#]$/.test(move.san);
  if (xs && !capture) return { ok: false, reason: "x" };
  if (ps && !check) return { ok: false, reason: "plus" };
  return { ok: true, move, bonus: xs + ps, sym: { x: !!xs, plus: !!ps } };
}

/** 손패(카드 배열)로 그 글자들을 만들 수 있으면 쓸 카드 id 배열(글자 순서), 없으면 null. 모자란 글자는 만능 카드로. */
export function dmPickCards(hand, chars) {
  const pool = hand.slice(), used = [];
  const missing = [];
  for (const ch of chars) {
    const i = pool.findIndex((c) => c.ch === ch);
    if (i >= 0) { used.push(pool[i]); pool.splice(i, 1); } else { missing.push(used.length); used.push(null); }
  }
  for (const at of missing) {
    const i = pool.findIndex((c) => c.ch === DM_WILD);
    if (i < 0) return null;
    used[at] = pool[i]; pool.splice(i, 1);
  }
  return used;
}

/** 손패로 둘 수 있는 수 목록 — [{ move, cards(쓸 카드, 보너스 기호 포함) }] */
export function dmPlayable(chess, hand, banned = null) {
  const out = [], legal = chess.moves({ verbose: true });
  for (const m of legal) {
    if (m.promotion || isCastle(m)) continue;   // 아래 특수 카드에서
    // 가장 짧은 표기부터, 만능 카드 때문에 모호해지면 출발 칸 글자를 더한 표기로 — 실제로 그 카드로 이 수가 읽히는 것만
    const pc = m.piece === "p" ? "" : m.piece.toUpperCase();
    let cards = null;
    for (const s of [pc + m.to, pc + m.from[0] + m.to, pc + m.from[1] + m.to, pc + m.from + m.to]) {
      if (banned && [...s].some((c) => banned.includes(c))) continue;
      const pick = dmPickCards(hand, [...s]);
      if (!pick) continue;
      const r = dmReadCombo(chess, pick.map((c) => c.ch), banned, legal);
      if (r.ok && r.move.from === m.from && r.move.to === m.to) { cards = pick; break; }
    }
    if (!cards) continue;
    // 보너스 기호를 붙일 수 있으면 붙인다(x는 도착 칸 앞, +는 맨 뒤)
    const ids = new Set(cards.map((c) => c.id));
    const rest = hand.filter((c) => !ids.has(c.id));
    if (m.captured) { const x = rest.find((c) => c.ch === "x"); if (x) { cards = [...cards.slice(0, cards.length - 2), x, ...cards.slice(-2)]; ids.add(x.id); } }
    if (/[+#]$/.test(m.san)) { const p = rest.find((c) => c.ch === "+" && !ids.has(c.id)); if (p) cards = [...cards, p]; }
    out.push({ move: m, cards });
  }
  // 특수 카드 — 캐슬링은 한 장, 승진은 손패의 기물 카드마다(같은 기물은 한 번, 만능 카드는 퀸 카드가 없을 때)
  for (const c of hand) {
    const k = dmCardKind(c.ch);
    if (k !== "castle" && k !== "promo") continue;
    const seen = new Set();
    for (const w of k === "castle" ? [null] : [...hand.filter((h) => PROMO.includes(h.ch)), ...hand.filter((h) => h.ch === DM_WILD)]) {
      const r = dmReadCombo(chess, w ? [c.ch, w.ch] : [c.ch], banned, legal);
      if (!r.ok || seen.has(r.move.san)) continue;
      seen.add(r.move.san);
      const cards = w ? [c, w] : [c];
      if (r.move.captured) { const x = hand.find((h) => h.ch === "x"); if (x) cards.push(x); }
      if (/[+#]$/.test(r.move.san)) { const p = hand.find((h) => h.ch === "+"); if (p) cards.push(p); }
      out.push({ move: r.move, cards });
    }
  }
  // 이론 카드 — 한 장으로 두는 수(기호 보너스를 붙일 수 있으면 붙인다)
  for (const b of hand) {
    if (dmCardKind(b.ch) !== "book") continue;
    const r = dmReadCombo(chess, [b.ch], banned, legal);
    if (!r.ok) continue;
    let cards = [b];
    if (r.move.captured) { const x = hand.find((c) => c.ch === "x"); if (x) cards.push(x); }
    if (/[+#]$/.test(r.move.san)) { const p = hand.find((c) => c.ch === "+"); if (p) cards.push(p); }
    out.push({ move: r.move, cards });
  }
  return out;
}

/** 차례 넘기기(교체) — 체스 규칙에 없는 "패스"라 FEN의 차례만 바꾼다(앙파상 칸은 지운다). 체크 중이면 쓰지 않는다. */
export function dmPassFen(fen) {
  const f = fen.split(" ");
  f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
  if (f[1] === "w") f[5] = String((+f[5] || 1) + 1);
  return f.join(" ");
}

export function dmMaterial(chess, color) {
  let s = 0;
  chess.board().forEach((row) => row.forEach((p) => { if (p && p.color === color) s += DM_PIECE_VALUE[p.type]; }));
  return s;
}
/** 대국 결과 — null(진행 중) | { winner: "w"|"b"|null, reason } */
export function dmOutcome(chess, plies) {
  if (chess.isCheckmate()) return { winner: chess.turn() === "w" ? "b" : "w", reason: "mate" };
  if (chess.isStalemate()) return { winner: null, reason: "stalemate" };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: "material" };
  if (chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves()) return { winner: null, reason: "draw" };
  if (plies >= DM_PLY_LIMIT) {
    const w = dmMaterial(chess, "w"), b = dmMaterial(chess, "b");
    return { winner: w > b ? "w" : b > w ? "b" : null, reason: "limit", score: { w, b } };
  }
  return null;
}

// ── 한 차례 진행(봇 대전·실시간 대전 서버가 함께 쓴다) ──
// (v0.8.7) 실시간 대전은 서버(api/_lib/deckmate.js)가 이 함수로 카드·수를 검증해 반영하고, 봇 대전 화면도 같은 함수를 써 규칙이 한 곳에만 있다.
//  state: { fen, piles: { w: {hand, deck, discard}, b: {...} }, swaps(이번 차례 교체 횟수) }, plies: 지금까지 끝난 차례 수(수 + 넘김)
/** 처음 상태 — 양쪽 덱을 섞고 손패 8장씩 */
export function dmInitState(rng = Math.random) {
  const strip = (p) => ({ hand: p.hand, deck: p.deck, discard: p.discard });
  const fen = new Chess().fen();
  // 처음 손패에는 이론 카드 2장(DM_BOOK_HOLD)이 꼭 들어온다(덱에서 꺼내 손패 첫 장으로) — 흑의 이론 수는 백이 둔 뒤 흑 차례에 정해진다
  const open = (color) => {
    const deck = dmNewDeck(color, rng), first = [];
    for (let k = 0; k < DM_BOOK_HOLD; k++) first.push(...deck.splice(deck.findIndex((c) => c.ch === DM_BOOK), 1));
    return strip(dmDraw({ hand: first, deck, discard: [] }, DM_HAND, rng, { fen, color, plies: 0 }));
  };
  return { fen, swaps: 0, piles: { w: open("w"), b: open("b") } };
}
/** (금지 카드) 지금 color가 지켜야 하는 금지 글자 — 없으면 null. 금지 글자를 빼고는 둘 수 있는 합법 수가 하나도 없으면 금지가 풀린다
 *  (금지 카드로 상대를 "둘 수 없음" 패배·무승부로 몰 수 없게). state.piles.bans[color] = 상대가 건 금지 글자 */
export function dmBanFor(state, color) {
  const b = state && state.piles && state.piles.bans && state.piles.bans[color];
  if (!b || !b.length) return null;
  const chess = new Chess(state.fen);
  if (chess.turn() !== color) return b;
  const legal = chess.moves({ verbose: true });
  for (const m of legal) for (const s of spellings(m)) {
    if (s.some((c) => b.includes(c))) continue;
    const r = dmReadCombo(chess, s, b, legal);
    if (r.ok && moveKey(r.move) === moveKey(m)) return b;
  }
  return null;
}
/** 금지 카드 조합 읽기 — chars(고른 카드 글자). 반환 { ok, banned } | { ok: false, reason }
 *  reason: ban_phase(오프닝) | ban_count(미들게임 1장·엔드게임 2장과 함께) | ban_kind(기물·파일·랭크 카드만) | ban_used(차례마다 한 번) | dup */
export function dmReadBan(chars, phase, used = false) {
  const n = dmBanSize(phase);
  if (!n) return { ok: false, reason: "ban_phase" };
  if (used) return { ok: false, reason: "ban_used" };
  if (chars.filter((c) => c === DM_BAN).length !== 1) return { ok: false, reason: "ban_count" };
  const rest = chars.filter((c) => c !== DM_BAN);
  if (rest.length !== n) return { ok: false, reason: "ban_count" };
  if (rest.some((c) => !["piece", "file", "rank"].includes(dmCardKind(c)))) return { ok: false, reason: "ban_kind" };
  if (new Set(rest).size !== rest.length) return { ok: false, reason: "dup" };
  return { ok: true, banned: rest };
}
/**
 * color 쪽이 cardIds(고른 순서)로 kind("play" | "swap" | "ban")를 한다.
 * 반환: { ok: false, error } | { ok: true, state, turn(수를 두었으면 공개 기록 한 칸, 교체·금지면 null), outcome(dmOutcome), drawn(새로 뽑은 카드 id), bonus, move, banned }
 * error: "turn"(내 차례 아님) | "cards"(손패에 없는 카드·중복) | "swaps"(이번 차례 교체를 다 씀) | dmReadCombo·dmReadBan의 reason
 * outcome.reason에 (v0.8.7) "nomove"(교체를 다 써도 둘 수 없음, 무승부)·"nomove_check"(체크 중 그렇게 됨, 패배)가 더해졌다.
 * (금지 카드) piles.bans = { w, b }: 그 색이 다음 수에 쓸 수 없는 글자. 금지는 차례를 넘기지 않고, 차례마다 한 번. 금지당한 쪽이 수를 두면 풀린다.
 */
export function dmStep(state, plies, color, kind, cardIds, rng = Math.random) {
  const chess = new Chess(state.fen);
  if (chess.turn() !== color) return { ok: false, error: "turn" };
  const P = state.piles[color], opp = color === "w" ? "b" : "w";
  if (!Array.isArray(cardIds) || !cardIds.length || new Set(cardIds).size !== cardIds.length) return { ok: false, error: "cards" };
  const cards = cardIds.map((id) => P.hand.find((c) => c.id === id));
  if (cards.some((c) => !c)) return { ok: false, error: "cards" };
  const ids = new Set(cardIds), rest = P.hand.filter((c) => !ids.has(c.id));
  const bans = { w: null, b: null, ...((state.piles && state.piles.bans) || {}) };
  const myBan = dmBanFor(state, color);
  let fen = state.fen, swaps = state.swaps || 0, turn = null, bonus = 0, move = null, nPlies = plies, banned = null;
  if (kind === "play") {
    const r = dmReadCombo(chess, cards.map((c) => c.ch), myBan);
    if (!r.ok) return { ok: false, error: r.reason };
    chess.move(r.move); fen = chess.fen(); bonus = r.bonus; move = r.move; nPlies++; swaps = 0;
    bans[color] = null;   // 내게 걸린 금지는 이 수로 끝
    turn = { c: color, k: "play", san: r.move.san, cards: cards.map((c) => c.ch), bonus, from: r.move.from, to: r.move.to, flags: r.move.flags, captured: r.move.captured || null, promotion: r.move.promotion || null };
  } else if (kind === "swap") {
    if (cards.some((c) => dmIsSpecial(c.ch))) return { ok: false, error: "special" };   // 특수 카드는 교체 대상이 아니다
    if (!dmSwapsLeft(state.swaps)) return { ok: false, error: "swaps" };   // 이번 차례 교체를 다 씀
    swaps = swaps + 1;   // 교체는 차례를 넘기지 않는다
  } else if (kind === "ban") {
    const r = dmReadBan(cards.map((c) => c.ch), dmPhase(fen, plies), !!(bans[opp] && bans[opp].length));
    if (!r.ok) return { ok: false, error: r.reason };
    banned = r.banned; bans[opp] = banned;   // 차례는 그대로 — 이어서 수를 둔다
  } else return { ok: false, error: "cards" };
  const nOf = (h) => h.filter((c) => !dmIsSpecial(c.ch)).length;   // 특수 카드는 손패 장수에 세지 않고, 내도 버린 더미로 가지 않는다
  const keep = kind === "play" ? Math.min(DM_HAND_MAX, Math.max(DM_HAND, nOf(rest)) + bonus) : nOf(P.hand);
  // 교체에는 교체 보정(이번 차례 마지막 교체는 꼭), 금지 카드를 낸 뒤 채우는 카드는 평소대로
  const lastSwap = kind === "swap" && !dmSwapsLeft(swaps);
  const np = dmDraw({ hand: rest, deck: P.deck, discard: [...P.discard, ...cards.filter((c) => !dmIsSpecial(c.ch))] }, keep, rng,
    { fen, color, plies: nPlies, banned: myBan, assist: kind === "swap" ? (lastSwap ? "always" : true) : false });
  const wasSpecial = new Set(np.hand.filter((c) => dmIsSpecial(c.ch)).map((c) => c.id));
  np.hand = dmSyncSpecials(np.hand, fen, color);
  np.drawn = [...np.drawn, ...np.hand.filter((c) => dmIsSpecial(c.ch) && !wasSpecial.has(c.id)).map((c) => c.id)];
  let outcome = turn ? dmOutcome(new Chess(fen), nPlies) : null;
  // 교체를 다 썼는데(마지막 교체, 또는 교체를 다 쓴 뒤 금지 카드를 냄) 손패로 둘 수 있는 수가 없으면 — (BUG-273) 교체 장수·버린 카드 선택으로
  //  대국을 끝낼 수 없게, 내 카드 전부(손패+덱+버린 더미)에서 수를 만들 수 있으면 그 카드를 손패로 바꿔 넣는다(대신 손패의 다른 카드가 버린 더미로).
  //  전부 모아도 만들 수 없을 때만 대국 끝: 체크가 아니면 무승부, 체크를 받고 있으면 패배.
  if (kind !== "play" && !dmSwapsLeft(swaps) && !dmPlayable(chess, np.hand, myBan).length) {
    const ph = dmPhase(fen, nPlies), okKind = (c) => { const k = dmCardKind(c.ch); return k === "sym" || k === "ban" || k === "wild" ? ph !== "opening" : k === "book" ? ph === "opening" : true; };
    const special = np.hand.filter((c) => dmIsSpecial(c.ch)), plain = np.hand.filter((c) => !dmIsSpecial(c.ch));
    const all = [...plain, ...np.deck.filter(okKind), ...np.discard.filter(okKind)];
    const need = dmAssistPick(fen, special, all, plain.length, rng, true, myBan);
    if (need && need.length) {
      const needSet = new Set(need), pull = all.filter((c) => needSet.has(c.id) && !np.hand.some((h) => h.id === c.id));
      // 돌려줄 카드는 새로 넣을 카드와 같은 종류부터(오프닝의 종류별 장수가 그대로 남게), 모자라면 아무 카드나
      const spare = plain.filter((c) => !needSet.has(c.id)), give = [];
      for (const p of pull) { const i = spare.findIndex((c) => dmCardKind(c.ch) === dmCardKind(p.ch)); if (spare.length) give.push(spare.splice(Math.max(0, i), 1)[0]); }
      const giveSet = new Set(give.map((c) => c.id));
      const pulled = pull.map((c) => (dmCardKind(c.ch) === "book" ? { ...c, ch: DM_BOOK } : c));
      np.hand = [...np.hand.filter((c) => !giveSet.has(c.id)), ...pulled];
      np.deck = np.deck.filter((c) => !needSet.has(c.id));
      np.discard = [...np.discard.filter((c) => !needSet.has(c.id)), ...give];
      np.drawn = [...np.drawn, ...pulled.map((c) => c.id)];
    }
    if (!dmPlayable(chess, np.hand, myBan).length) outcome = chess.inCheck() ? { winner: opp, reason: "nomove_check" } : { winner: null, reason: "nomove" };
  }
  const piles = { ...state.piles, [color]: { hand: np.hand, deck: np.deck, discard: np.discard }, bans };
  if (turn && !outcome) {
    const O = { ...piles[opp], hand: dmSyncSpecials(piles[opp].hand, fen, opp) };   // 이 수로 상대가 캐슬링·승진할 수 있게(없게) 됐으면 특수 카드도 맞춘다
    // 오프닝이 끝났으면 상대 손패의 이론 카드도 새 카드로(dmDraw가 버리고 다시 채움), 아니면 이론 수만 새 포지션에 맞춘다
    if (dmPhase(fen, nPlies) !== "opening" && O.hand.some((c) => dmCardKind(c.ch) === "book")) {
      const d = dmDraw(O, nOf(O.hand), rng, { fen, color: opp, plies: nPlies });
      piles[opp] = { hand: d.hand, deck: d.deck, discard: d.discard };
    } else piles[opp] = { ...O, hand: dmRefreshBooks(O.hand, fen, opp, nPlies, rng) };
  }
  return { ok: true, state: { fen, swaps, piles }, turn, outcome, drawn: np.drawn, bonus, move, banned };
}

// ── 제한 시간(v0.8.9, 사용자 요청) ──
/** 지금 차례 쪽이 손패로 둘 수 있는 수가 있나 */
export function dmCanMove(state) {
  const chess = new Chess(state.fen), c = chess.turn();
  return dmPlayable(chess, state.piles[c].hand, dmBanFor(state, c)).length > 0;
}
/** 이 차례에 주는 시간(ms) — 둘 수 있는 수가 있으면 30초, 없으면 15초 */
export const dmTurnMs = (canMove) => (canMove ? DM_TURN_MS : DM_STUCK_MS);
/** 동작 뒤의 시계 { at(시작 시각), ms(주는 시간) } — 차례가 바뀌면 새로, 같은 차례에 둘 수 있는 수가 없다가 생기면 15초를 새로, 그 밖에는 그대로 흐른다 */
export function dmNextClock(prev, next, now) {
  const can = dmCanMove(next);
  if (!prev || !(prev.piles && prev.piles.clock) || prev.fen.split(" ")[1] !== next.fen.split(" ")[1]) return { at: now, ms: dmTurnMs(can) };
  return can && !dmCanMove(prev) ? { at: now, ms: DM_STUCK_MS } : prev.piles.clock;
}
/** 시간 초과 — 둘 수 있는 수가 있으면 그중 무작위로 하나를 두고(auto "play"), 없으면 둘 수 있는 수가 생길 때까지 손패를 전부 교체한다(auto "swap", 교체 횟수를 쓴다).
 *  반환: dmStep과 같은 모양 + auto, cards(낸 카드) */
export function dmTimeout(state, plies, color, rng = Math.random) {
  const chess = new Chess(state.fen);
  if (chess.turn() !== color) return { ok: false, error: "turn" };
  const ps = dmPlayable(chess, state.piles[color].hand, dmBanFor(state, color));
  if (ps.length) {
    const p = ps[Math.min(ps.length - 1, Math.floor(rng() * ps.length))], r = dmStep(state, plies, color, "play", p.cards.map((c) => c.id), rng);
    return r.ok ? { ...r, turn: { ...r.turn, auto: true }, auto: "play", cards: p.cards } : r;
  }
  // 교체를 이미 다 썼는데 둘 수 없으면(보통은 dmStep이 먼저 끝낸다) 마지막 교체를 한 번 더 돌려 결론을 낸다
  let st = dmSwapsLeft(state.swaps) ? state : { ...state, swaps: DM_SWAPS_PER_TURN - 1 }, r = null;
  do {
    r = dmStep(st, plies, color, "swap", st.piles[color].hand.filter((c) => !dmIsSpecial(c.ch)).map((c) => c.id), rng);
    if (!r.ok) return r;
    st = r.state;
  } while (!r.outcome && dmSwapsLeft(st.swaps) && !dmCanMove(st));
  return { ...r, auto: "swap", cards: [] };
}

// ── 봇 ──
// 단순 평가: 기물 점수 + 중앙 약간. 쉬움: 내 수 직후 평가 + 큰 흔들림, 보통: 상대 최선 응수까지, 어려움: 응수 뒤 내 잡기 기회까지.
const CENTER = { d4: 0.25, e4: 0.25, d5: 0.25, e5: 0.25, c4: 0.1, f4: 0.1, c5: 0.1, f5: 0.1 };
function evalFor(chess, color) {
  if (chess.isCheckmate()) return chess.turn() === color ? -1000 : 1000;
  if (chess.isDraw()) return 0;
  let s = 0;
  chess.board().forEach((row) => row.forEach((p) => {
    if (!p) return;
    const v = DM_PIECE_VALUE[p.type] + (CENTER[p.square] || 0);
    s += p.color === color ? v : -v;
  }));
  return s;
}
// (v0.8.9) 탐색 전용 빠른 수 생성 — chess.js의 moves({ verbose: true })·move()는 수마다 기보와 앞뒤 FEN을 만들어 봇 계산의 대부분을 차지했다.
//  내부 함수(_moves·_makeMove·_undoMove)가 있으면 바로 쓰고, chess.js가 바뀌어 없어지면 공개 함수로 돌아간다(결과는 같다 — check-deckmate-special이 비교).
const hasFast = (c) => typeof c._moves === "function" && typeof c._makeMove === "function" && typeof c._undoMove === "function";
const fastMoves = (c) => (hasFast(c) ? c._moves() : c.moves({ verbose: true }));
const fastMake = (c, m) => (hasFast(c) ? c._makeMove(m) : c.move(m));
const fastUndo = (c) => (hasFast(c) ? c._undoMove() : c.undo());
// 상대 최선 응수 뒤의 평가(상대는 카드 제약 없이 가장 좋은 수를 둔다고 보수적으로 가정).
//  look: 응수 뒤 내 쪽에 바로 잡을 수 있는 기물이 있으면 그 값의 절반을 더한다(어려움 — 깊이 2 탐색은 브라우저에서 수 초가 걸려 대신 쓴다).
function worstReply(chess, color, look) {
  const replies = fastMoves(chess);
  if (!replies.length) return evalFor(chess, color);
  let worst = Infinity;
  for (const r of replies) {
    fastMake(chess, r);
    let v = evalFor(chess, color);
    if (look && v > -900) {
      let grab = 0;
      for (const m of fastMoves(chess)) if (m.captured) grab = Math.max(grab, DM_PIECE_VALUE[m.captured]);
      v += grab * 0.5;
    }
    fastUndo(chess);
    if (v < worst) worst = v;
    if (worst <= -900) break;
  }
  return worst;
}
export const DM_BOT_LEVELS = [
  { key: "easy", depth: 0, noise: 2.5 },
  { key: "normal", depth: 1, noise: 0.6 },
  { key: "hard", depth: 1, look: true, noise: 0.1 },
];
/** 봇의 한 차례 — { kind: "play", move, cards } | { kind: "swap", cards(버릴 카드) } */
/** opts: { plies, banned(내게 걸린 금지 글자 — dmBanFor), banUsed(이번 차례 이미 금지 카드를 냄) } */
export function dmBotTurn(fen, hand, level = DM_BOT_LEVELS[1], rng = Math.random, opts = {}) {
  const chess = new Chess(fen), me = chess.turn();
  const playable = dmPlayable(chess, hand, opts.banned || null);
  if (playable.length) {
    let best = null, bestV = -Infinity;
    for (const p of playable) {
      chess.move(p.move);
      let v = chess.isCheckmate() ? 2000 : level.depth === 0 ? evalFor(chess, me) : worstReply(chess, me, !!level.look);
      chess.undo();
      v += (rng() - 0.5) * level.noise + (p.cards.length - 2) * 0.05;   // 기호 보너스를 챙기는 수를 조금 더 좋아한다
      if (v > bestV) { bestV = v; best = p; }
    }
    // 금지 카드: 둘 수의 카드를 빼고 남는 기물 카드(센 기물부터)·파일·랭크 카드로 상대 다음 수를 막는다 — 메이트면 그냥 둔다
    const ban = hand.find((c) => c.ch === DM_BAN), n = dmBanSize(dmPhase(fen, opts.plies || 0));
    if (ban && n && !opts.banUsed && bestV < 2000 && rng() < 0.7) {
      const used = new Set(best.cards.map((c) => c.id));
      const w = (c) => ({ Q: 9, R: 7, B: 6, N: 6, K: 5 })[c.ch] || ("cdef".includes(c.ch) ? 3 : "3456".includes(c.ch) ? 2 : 1);
      const pick = [];
      for (const c of hand.filter((c) => !used.has(c.id) && ["piece", "file", "rank"].includes(dmCardKind(c.ch))).sort((a, b) => w(b) - w(a)))
        if (pick.length < n && !pick.some((x) => x.ch === c.ch)) pick.push(c);
      if (pick.length === n) return { kind: "ban", cards: [ban, ...pick] };
    }
    return { kind: "play", move: best.move, cards: best.cards };
  }
  // 못 두면 쓸모가 적은 카드부터 교체: 기호 → 내 기물이 없는 글자 → 나머지(만능 카드는 남긴다)
  const mine = new Set(); chess.board().forEach((row) => row.forEach((p) => { if (p && p.color === me) mine.add(p.type.toUpperCase()); }));
  const score = (c) => (c.ch === DM_WILD ? 9 : c.ch === DM_BAN ? 5 : dmCardKind(c.ch) === "book" ? (dmReadCombo(chess, [c.ch]).ok ? 8 : 0) : c.ch === "x" || c.ch === "+" ? 0 : PIECES.includes(c.ch) && !mine.has(c.ch) ? 1 : 3 + rng());
  // 교체 장수 제한은 없지만 봇은 3장씩 — 쓸모없는 카드를 한꺼번에 다 바꾸면 메이트가 줄었다(봇끼리 60판 메이트 17 → 6)
  const cards = hand.filter((c) => !dmIsSpecial(c.ch)).sort((a, b) => score(a) - score(b)).slice(0, Math.min(3, DM_SWAP_MAX, hand.length));
  return { kind: "swap", cards };
}
