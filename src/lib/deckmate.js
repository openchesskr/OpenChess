// (v0.8.6, 사용자 요청) 데크메이트 — 체스 기보를 카드로 조합해 두는 체스 카드게임의 규칙(화면과 분리된 순수 로직).
//  화면은 src/app/deckmate.jsx, 서버는 api/_lib/deckmate.js, 검사는 scripts/check-deckmate.mjs.
//
//  (v0.9.0, 사용자 요청) 카드 체계를 새로 짰다 — 뽑는 덱과 버린 더미는 없다. 손패에 종류마다 정해진 장수가 늘 있고, 쓰거나 바꾼 카드 자리에 같은 종류의 새 카드가 바로 온다.
//  · 일반 카드 9장: 기물(K Q R B N)·열(a~h)·행(1~8) 3장씩, 손패 안에서 같은 카드는 없다. SAN의 글자 하나씩을 맡는다.
//  · 결합 카드 3장(v0.9.7부터 오프닝에도): x(잡는 수), +(체크), 구분(~, 같은 칸으로 갈 수 있는 기물이 둘 이상일 때의 식별자 한 자리), 조커(?, 일반 카드 아무 글자, 드물게).
//    x·+는 넣지 않아도 수가 된다(넣으면 그 자리에 새 카드가 온다). (v0.9.1 BUG-340) 폰이 잡는 수는 기보대로 출발 열 카드가 꼭 필요하다(exd5 = e d 5, d 5만으로는 안 됨).
//  · 특수 카드(화면 우하단 세 자리 고정): 오프닝(@, 한 장이 수 하나, 오프닝에 늘 1장), 캐슬링(O-O·O-O-O)·프로모션(=f8 …, Q·R·B·N 카드와 함께)은 다음 수에 가능하면 새 카드가 올 때 자동으로 들어오고, 못 쓰게 되면 사라진다.
//  · 공격 카드 1장(v0.9.7, 예전 3장. 셋 중 하나가 온다): 금지(!, 뒤에 일반·결합 카드 한 장 → 상대가 그 글자 카드를 두 턴 동안 못 씀), 잠금(&, 상대가 다음 한 턴이 끝날 때까지 교체 불가), 시간 역행(<, 상대가 방금 둔 수를 되돌림).
//    (v0.9.6, 사용자 요청) 공격 카드는 종류와 상관없이 내 차례로 3턴에 한 번(DM_ATTACK_EVERY). 1턴에 쓰면 내가 수를 세 번 둔 뒤인 4턴에 다시 쓴다(끝없는 되돌리기도 막힌다).
//    금지·잠금은 낸 뒤에 수를 둘 턴을 하나 더 얻는다(시계도 새로). 역행은 되돌린 뒤 상대가 다시 둔다.
//    역행: 포지션·기보·상대에게 걸린 금지와 잠금의 남은 턴이 그 수를 두기 전으로 돌아가고, 상대가 냈던 카드는 이전과 다른 카드로 바뀐다.
//  · 등장 확률: 그 포지션의 상위 수(Stockfish가 화면에서 계산해 top으로 넘긴다, lib/deckmateEngine.js. 없으면 얕은 평가)를 글자로 쪼개 많이 나오는 글자일수록 잘 나온다(dmWeights). 상위 수에 식별자가 필요한 수가 있으면 구분 카드 확률이 크게 오른다.
//  · 교체: (v0.9.1, 사용자 요청) 한 턴에 기회 DM_SWAP_ROUNDS번, 기회마다 DM_SWAP_CARDS장까지. 다 채우면 저절로, 덜 채워도 완료(swap_done)하면 그 기회가 끝난다. 상대 턴에도 된다. 바꾼 카드로 좋은 수를 완성할 수 있으면 그 글자가 잘 나온다.
//    교체를 다 썼거나 잠겼는데 둘 수 있는 수가 없으면 카드를 바꿔 꼭 둘 수 있게 해 준다(dmRescue) — 카드 때문에 대국이 끝나는 일은 없다.
//  · 한 차례 30초(손패로 둘 수 있는 수가 없으면 15초). 지나면 dmTimeout.
//  · 체크메이트로 승리. 스테일메이트·기물 부족·3회 반복·50수 규칙은 무승부. 80수(한쪽 40수)가 지나면 남은 기물 점수가 높은 쪽 승리.
import { Chess } from "chess.js";
import { DM_BOOK_DATA } from "../data/deckmateBook.js";
import { bookPositionKey, ecoHash } from "./ecoHash.js";

/** 규칙 판 번호 — 저장된 상태(deckmate_games.piles.v)가 다르면 서버가 손패를 새 규칙으로 다시 나눠 준다(dmUpgrade) */
export const DM_RULES_V = 2;
export const DM_PLY_LIMIT = 80, DM_OPENING_PLIES = 20;
export const DM_WILD = "?", DM_SEP = "~", DM_BOOK = "@", DM_BAN = "!", DM_LOCK = "&", DM_REWIND = "<";
/** 종류별 장수 — (v0.9.7, 사용자 요청) 결합 카드는 늘 3장, 공격 카드는 늘 1장 */
export const DM_QUOTA = { piece: 3, file: 3, rank: 3, comb: 3, attack: 1 };
export const dmQuota = (phase) => ({ ...DM_QUOTA, book: phase === "opening" ? 1 : 0 });
/** 특수 카드 자리 수(오프닝 + 캐슬링 + 프로모션) */
export const DM_SPECIAL_SLOTS = 3;
export const DM_BAN_TURNS = 2;
/** 공격 카드를 다시 쓸 때까지 내가 둬야 하는 수(쓴 차례의 수 포함) */
export const DM_ATTACK_EVERY = 3;
export const DM_TURN_MS = 30000, DM_STUCK_MS = 15000;
/** 교체 기회(내 수와 내 수 사이에 쓰는 횟수), 기회마다 바꿀 수 있는 장수, 둘을 곱한 한 턴의 최대 장수 */
export const DM_SWAP_ROUNDS = 3, DM_SWAP_CARDS = 5, DM_SWAPS = DM_SWAP_ROUNDS * DM_SWAP_CARDS;
/** 교체 상황 — used: 쓴 장수(완료로 버린 몫 포함, 그래서 5의 배수면 진행 중인 기회가 없다). 반환 { rounds: 남은 기회(진행 중 포함), cards: 이번 기회에 더 바꿀 장수, open: 진행 중인가 } */
export function dmSwapInfo(used, locked = false) {
  const left = locked ? 0 : Math.max(0, DM_SWAPS - (used || 0));
  return { rounds: Math.ceil(left / DM_SWAP_CARDS), cards: left ? left % DM_SWAP_CARDS || DM_SWAP_CARDS : 0, open: left % DM_SWAP_CARDS > 0 };
}
const PIECES = "KQRBN", PROMO = "QRBN", FILES = "abcdefgh", RANKS = "12345678";
const LETTERS = { piece: [...PIECES], file: [...FILES], rank: [...RANKS] };
export const DM_PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** (사용자 요청) 게임 단계 — 오프닝: 20차례(백·흑 10수씩) 전, 엔드게임: 폰·킹을 뺀 기물 점수 합이 양쪽 합쳐 26 이하(시작 62), 그 사이는 미들게임. 엔드게임 조건이 먼저다. */
export const DM_ENDGAME_MATERIAL = 26;
export const DM_PHASES = ["opening", "middlegame", "endgame"];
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

/** 카드 종류 — piece·file·rank(일반) / sym(x +)·sep·wild(결합) / book·castle·promo(특수) / ban·lock·rewind(공격) */
export function dmCardKind(ch) {
  if (ch === DM_WILD) return "wild";
  if (ch === DM_SEP) return "sep";
  if (ch === DM_BAN) return "ban";
  if (ch === DM_LOCK) return "lock";
  if (ch === DM_REWIND) return "rewind";
  if (ch && ch[0] === DM_BOOK) return "book";
  if (ch && ch[0] === "=") return "promo";
  if (ch && ch[0] === "O") return "castle";
  if (ch === "x" || ch === "+") return "sym";
  if (PIECES.includes(ch)) return "piece";
  if (FILES.includes(ch)) return "file";
  return "rank";
}
/** 장수를 세는 묶음 — piece·file·rank·comb·attack·book·auto(캐슬링·프로모션) */
export function dmSlotKind(ch) {
  const k = dmCardKind(ch);
  return k === "sym" || k === "sep" || k === "wild" ? "comb" : k === "ban" || k === "lock" || k === "rewind" ? "attack" : k === "castle" || k === "promo" ? "auto" : k;
}
/** 카드 네 갈래 — normal·comb·special·attack */
export const dmClass = (ch) => { const s = dmSlotKind(ch); return s === "piece" || s === "file" || s === "rank" ? "normal" : s === "book" || s === "auto" ? "special" : s; };
/** 우하단 특수 자리에 놓이는 카드인가 */
export const dmIsSpecial = (ch) => dmClass(ch) === "special";
/** 교체할 수 있는 카드인가 — 캐슬링·프로모션은 포지션이 정하므로 바꿀 수 없다 */
export const dmCanSwap = (ch) => dmSlotKind(ch) !== "auto";
/** 금지 카드와 함께 낼 수 있는 카드인가 */
export const dmCanBan = (ch) => { const c = dmClass(ch); return c === "normal" || c === "comb"; };
const isCastle = (m) => m.flags.includes("k") || m.flags.includes("q");
const castleCh = (m) => (m.flags.includes("k") ? "O-O" : "O-O-O");
const promoCh = (m) => "=" + (m.captured ? m.from[0] + "x" : "") + m.to;
/** 카드에 적힐 글자 — 프로모션 카드는 f8=, fxg8= */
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
// ── 오프닝 카드(이론 수) ──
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
/** color가 지금(차례가 아니면 다음 차례에 둘 수 있을지 어림해서) 쓸 수 있는 캐슬링·프로모션 카드 글자, room장까지.
 *  프로모션 먼저(비싼 기물을 잡는 것부터), 캐슬링은 킹 쪽부터. */
export function dmSpecialsFor(fen, color, room = DM_SPECIAL_SLOTS) {
  const got = new Map();
  for (const m of movesFor(fen, color) || []) {
    if (m.captured === "k") continue;
    const ch = isCastle(m) ? castleCh(m) : m.promotion ? promoCh(m) : "";
    if (ch && !got.has(ch)) got.set(ch, isCastle(m) ? (ch === "O-O" ? -1 : -2) : DM_PIECE_VALUE[m.captured] || 0.5);
  }
  return [...got].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, room).map(([ch]) => ch);
}

// ── 상위 수와 등장 확률 ──
export const DM_DECENT_MARGIN = 1.0, DM_TOP_N = 8;
/** 지금 차례 쪽의 "나쁘지 않은 수" — [{ move, score }] 좋은 순. 상대 최선 응수 뒤 평가가 최선과 margin 안쪽이고 메이트당하지 않는 수 */
export function dmDecentMoves(fen, margin = DM_DECENT_MARGIN, top = null) {
  const eng = engineMoves(fen, fen.split(" ")[1], top);
  if (eng) return eng.map((move, i) => ({ move, score: -i }));
  const scored = dmScoredMoves(fen);
  return scored.length ? scored.filter((x) => x.score >= scored[0].score - margin && x.score > -900) : [];
}
/** 합법 수 전부를 얕은 평가 점수로 줄 세운다(좋은 순) — 엔진 결과가 없을 때(엔진이 아직 안 켜짐, 시간 초과를 상대가 대신 넘김) "상위 수"를 대신한다. */
const scoredCache = new Map();   // 같은 포지션을 여러 번 묻는다(가중치·교체 보정·봇) — 가장 느린 계산이라 최근 것을 기억
export function dmScoredMoves(fen) {
  const hit = scoredCache.get(fen);
  if (hit) return hit;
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
    if (m.captured === "k") continue;   // 차례만 바꿔 어림할 때(상대가 체크 중) 킹을 잡는 수는 뺀다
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
  scored.sort((a, b) => b.score - a.score);
  if (scoredCache.size >= 24) scoredCache.delete(scoredCache.keys().next().value);
  scoredCache.set(fen, scored);
  return scored;
}
/** (v0.9.7, 사용자 요청) color가 지금 포지션에서 둘 수 있는 수를 읽을 재료 { chess, moves } — 상대 차례면 차례만 바꿔, 미리 올려놓은 카드가 지금 둘 수 있는 수인지 본다 */
export function dmReadyFor(fen, color) {
  const chess = new Chess(fen);
  if (chess.turn() === color) return { chess, moves: null };
  return { chess, moves: (movesFor(fen, color) || []).filter((m) => m.captured !== "k") };
}
/** 차례가 아닌 쪽이면 차례만 바꾼 FEN */
export const dmFenFor = (fen, color) => { const f = fen.split(" "); if (f[1] !== color) { f[1] = color; f[3] = "-"; } return f.join(" "); };
/** 엔진 줄(MultiPV, { uci, cp, mate }) → 상위 수 uci: 최선과 1점 안쪽, 적으면 4개까지 채움 */
export function dmPickLines(lines) {
  const val = (l) => (l.mate != null ? (l.mate > 0 ? 100000 - l.mate : -100000 - l.mate) : l.cp || 0), ls = (lines || []).filter((l, i, all) => l && l.uci && all.findIndex((x) => x && x.uci === l.uci) === i);   // 깊이가 바뀌는 중에는 같은 수가 두 줄에 나올 수 있다
  if (!ls.length) return [];
  const best = val(ls[0]), near = ls.filter((l) => val(l) >= best - DM_DECENT_MARGIN * 100 && val(l) > -90000);
  return (near.length >= 4 ? near : ls.slice(0, 4)).slice(0, DM_TOP_N).map((l) => l.uci);
}
/** 엔진 상위 수(uci 배열)를 이 포지션의 합법 수로 — 화면이 보낸 값이라 모양·개수·합법 여부를 여기서 거른다. 남는 수가 없으면 null(얕은 평가로) */
function engineMoves(fen, color, top) {
  if (!Array.isArray(top) || !top.length) return null;
  const legal = new Map((movesFor(fen, color) || []).filter((m) => m.captured !== "k").map((m) => [m.from + m.to + (m.promotion || ""), m]));
  const out = [...new Set(top.slice(0, DM_TOP_N))].map((u) => legal.get(u)).filter(Boolean);
  return out.length ? out : null;
}
/** 상위 수 — 엔진 결과(top)가 있으면 그것, 없으면 얕은 평가에서 최선과 1점 안쪽의 수 중 DM_TOP_N개(적으면 점수 순으로 4개까지 채움) */
export function dmTopMoves(fen, color, top = null) {
  const eng = engineMoves(fen, color, top); if (eng) return eng;
  let all; try { all = dmScoredMoves(dmFenFor(fen, color)); } catch { return []; }
  const near = all.filter((x) => x.score >= all[0].score - DM_DECENT_MARGIN && x.score > -900).slice(0, DM_TOP_N);
  return (near.length >= 4 ? near : all.slice(0, 4)).map((x) => x.move);
}
/** 같은 칸으로 갈 수 있는 같은 기물이 둘 이상인가(SAN에 식별자가 붙는 수) */
const isAmbiguous = (m, legal) => legal.filter((o) => o.piece === m.piece && o.to === m.to && !o.promotion && !isCastle(o)).length > 1;
/** 등장 확률 — { 카드 글자: 가중치 }. 상위 수를 글자로 쪼개 센 개수만큼 무거워진다. */
export const DM_SEP_BASE = 0.2, DM_SEP_NEEDED = 3, DM_WILD_W = 0.1;   // (v0.9.7, 사용자 요청) 조커는 예전(0.25)의 절반쯤 나오게
export const DM_ATTACK_W = { [DM_BAN]: 0.45, [DM_LOCK]: 0.35, [DM_REWIND]: 0.2 };
export function dmWeights(fen, color, plies, top = null) {
  const w = { ...DM_ATTACK_W, x: 0.8, "+": 0.7, [DM_SEP]: DM_SEP_BASE, [DM_WILD]: DM_WILD_W };
  const legal = (movesFor(fen, color) || []).filter((m) => m.captured !== "k"), plain = legal.filter((m) => !m.promotion && !isCastle(m));
  const movers = new Set(plain.map((m) => m.piece.toUpperCase())), reach = new Set(plain.flatMap((m) => [...m.to, ...(m.piece === "p" && m.captured ? [m.from[0]] : [])]));
  if (legal.some((m) => m.promotion)) for (const c of PROMO) movers.add(c);
  for (const c of PIECES) w[c] = movers.has(c) ? 1 : 0.2;
  for (const c of FILES + RANKS) w[c] = reach.has(c) ? 1 : 0.3;
  let caps = 0, checks = 0, sep = false;
  for (const m of dmTopMoves(fen, color, top)) {
    if (m.promotion) { w[m.promotion.toUpperCase()] += 1.2; continue; }
    if (isCastle(m)) continue;
    if (m.piece !== "p") w[m.piece.toUpperCase()] += 1.2;
    w[m.to[0]] += 1.2; w[m.to[1]] += 1.2;
    if (m.piece === "p" && m.captured) w[m.from[0]] += 1.2;   // exd5의 e
    if (m.captured) caps++;
    if (/[+#]$/.test(m.san)) checks++;
    if (isAmbiguous(m, plain)) sep = true;
  }
  w.x += Math.min(caps, 4) * 0.4; w["+"] += Math.min(checks, 3) * 0.5;
  if (sep) w[DM_SEP] = DM_SEP_NEEDED;
  if (dmPhase(fen, plies) === "endgame") {   // 통과한 폰을 미는 카드와 K 카드
    const passed = dmPassedFiles(fen, color);
    for (const m of plain) if (m.piece === "p" && !m.captured && passed.has(m.from[0])) { w[m.to[0]] += 1; w[m.to[1]] += 1; }
    if (movers.has("K")) w.K += 1;
  }
  return w;
}

// ── 카드 만들기 ──
const newId = (color, rng) => color + "-" + Math.floor(rng() * 0xffffffff).toString(36) + Math.floor(rng() * 0xffffffff).toString(36);
const pickWeighted = (cands, w, rng) => {
  const tot = cands.reduce((a, c) => a + (w[c] || 0.01), 0); let r = rng() * tot;
  for (const c of cands) { r -= w[c] || 0.01; if (r < 0) return c; }
  return cands[cands.length - 1];
};
// 묶음 kind에서 지금 손패(hand)에 더할 수 있는 글자들 — 일반 카드는 중복 없음, x·+는 두 장까지, 구분·조커·역행은 한 장까지
function candidates(kind, hand, not) {
  const n = (ch) => hand.filter((c) => c.ch === ch).length;
  const all = kind === "comb" ? ["x", "+", DM_SEP, DM_WILD] : kind === "attack" ? [DM_BAN, DM_LOCK, DM_REWIND] : LETTERS[kind];
  const cap = (ch) => (ch === "x" || ch === "+" || ch === DM_BAN || ch === DM_LOCK ? 2 : 1);
  const ok = all.filter((ch) => n(ch) < cap(ch)), fresh = ok.filter((ch) => !not || !not.has(ch));
  return fresh.length ? fresh : ok;
}
const makeCard = (kind, hand, color, w, rng, not) => ({ id: newId(color, rng), ch: kind === "book" ? DM_BOOK : pickWeighted(candidates(kind, hand, not), w, rng) });

/** 손패를 지금 단계·포지션에 맞춘다 — 종류별 장수를 채우고(남으면 빼고), 오프닝 카드를 넣거나 빼고, 캐슬링·프로모션 카드를 맞춘다. 있던 카드의 순서와 id는 그대로. 반환 { hand, drawn } */
export function dmSyncHand(hand, fen, color, plies, rng = Math.random, w = null, top = null) {
  const q = dmQuota(dmPhase(fen, plies)), drawn = [];
  let out = [];
  const have = {};
  for (const c of hand) { const k = dmSlotKind(c.ch); if (k === "auto") continue; have[k] = (have[k] || 0) + 1; if (have[k] <= q[k]) out.push(c); }
  for (const k of Object.keys(q)) for (let i = have[k] || 0; i < q[k]; i++) { w = w || dmWeights(fen, color, plies, top); const c = makeCard(k, out, color, w, rng); out.push(c); drawn.push(c.id); }
  const autos = hand.filter((c) => dmSlotKind(c.ch) === "auto");
  for (const ch of dmSpecialsFor(fen, color, DM_SPECIAL_SLOTS - q.book)) { const c = autos.find((x) => x.ch === ch); if (c) out.push(c); else { const n = { id: newId(color, rng), ch }; out.push(n); drawn.push(n.id); } }
  return { hand: dmRefreshBooks(out, fen, color, plies, rng), drawn };
}
/** 손패의 오프닝 카드에 수를 정한다 — color 차례일 때만: 아직 안 정해졌거나 정해진 수를 더 둘 수 없으면 새로 정한다. */
export function dmRefreshBooks(hand, fen, color, plies, rng = Math.random) {
  if (fen.split(" ")[1] !== color || !hand.some((c) => dmCardKind(c.ch) === "book")) return hand;
  const legal = new Set((movesFor(fen, color) || []).map((m) => stripMark(m.san)));
  return hand.map((c) => {
    if (dmCardKind(c.ch) !== "book" || legal.has(stripMark(dmBookSan(c.ch)))) return c;
    return { ...c, ch: DM_BOOK + pickBookSan(fen, color, new Set(), rng) };
  });
}
/** ids 자리의 카드를 같은 종류의 새 카드로 바꾼다(자리 그대로, 이전과 다른 글자). 캐슬링·프로모션은 빼기만 한다.
 *  not: 종류와 상관없이 다시 나오면 안 되는 글자들, assist: 바꾼 카드로 나쁘지 않은 수를 완성할 수 있으면 그 글자가 잘 나오게. 반환 { hand, drawn, map(옛 id → 새 id) } */
function replaceCards(hand, ids, { fen, color, plies, rng, banned = null, not = null, assist = false, w = null, top = null }) {
  const gone = new Set(ids), drawn = [], map = {};
  let out = hand.filter((c) => !gone.has(c.id) || dmSlotKind(c.ch) !== "auto");
  w = w || dmWeights(fen, color, plies, top);
  for (let i = 0; i < out.length; i++) {
    const old = out[i]; if (!gone.has(old.id)) continue;
    const kind = dmSlotKind(old.ch), rest = out.filter((c, j) => j !== i && (j < i || !gone.has(c.id)));
    const avoid = new Set([old.ch, ...(not || [])]);
    let card;
    if (kind === "book") { const san = stripMark(dmBookSan(old.ch)), next = fen.split(" ")[1] === color ? pickBookSan(fen, color, new Set([san, ...(not || []).map((x) => stripMark(dmBookSan(x)))]), rng) : ""; card = { id: newId(color, rng), ch: DM_BOOK + next }; }
    else {
      let use = w;
      if (assist && kind !== "attack") { const good = helping(fen, rest, kind, candidates(kind, rest, avoid), banned, top); if (good.size) { use = { ...w }; for (const [ch, x] of good) use[ch] = Math.max(1, use[ch] || 0) * x; } }
      card = makeCard(kind, rest, color, use, rng, avoid);
    }
    out[i] = card; drawn.push(card.id); map[old.id] = card.id;
  }
  return { hand: out, drawn, map };
}
/** 교체 보정 — 새 카드가 나쁘지 않은 수를 완성하면(또는 완성에 한 걸음 다가가면) 그 글자의 가중치에 곱하는 값 */
export const DM_ASSIST_X = 12, DM_ASSIST_STEP_X = 5;
/** kind 묶음에서 나쁘지 않은 수에 필요한 글자들 → 배수. 모자란 카드가 가장 적은 수부터 본다(1장이면 완성, 2~3장이면 한 걸음). 이미 둘 수 있으면 비어 있다. */
function helping(fen, hand, kind, cands, banned, top) {
  const legal = movesFor(fen, fen.split(" ")[1]) || [], have = new Set(hand.map((c) => c.ch)), out = new Map(), wild = have.has(DM_WILD) && !(banned && banned.includes(DM_WILD)) ? 1 : 0;
  let least = 9;
  for (const { move } of dmDecentMoves(fen, undefined, top)) for (const s of spellings(move, legal)) {
    if (banned && s.some((c) => banned.includes(c))) continue;
    const miss = s.filter((ch) => !have.has(ch));
    if (miss.some((ch) => dmSlotKind(ch) === "auto")) continue;
    if (miss.length <= wild && miss.every((ch) => dmClass(ch) === "normal")) return new Map();
    const fit = miss.filter((ch) => cands.includes(ch));
    if (!fit.length || miss.length > least) continue;
    if (miss.length < least) { least = miss.length; out.clear(); }
    for (const ch of fit) out.set(ch, miss.length === 1 ? DM_ASSIST_X : DM_ASSIST_STEP_X);
  }
  return out;
}

// ── 기보 읽기 ──
const moveKey = (m) => m.from + m.to + (m.promotion || "");
/** 수 m을 만드는 카드 글자 배열들(짧은 것부터) */
function spellings(m, legal) {
  if (isCastle(m)) return [[castleCh(m)]];
  if (m.promotion) return [[promoCh(m), m.promotion.toUpperCase()]];
  const dest = [...m.to], amb = isAmbiguous(m, legal);
  if (m.piece === "p") return m.captured ? [[m.from[0], ...dest], ...(amb ? [[DM_SEP, ...dest]] : [])] : [dest];
  const pc = m.piece.toUpperCase();
  return amb ? [[pc, DM_SEP, ...dest]] : [[pc, ...dest]];
}
/**
 * 고른 카드 글자들(고른 순서)을 지금 포지션의 수로 읽는다.
 *  기물(폰은 없음) + 열 + 행이 기본. x는 잡는 수, +는 체크하는 수에 더할 수 있다. 같은 칸으로 갈 수 있는 같은 기물이 둘 이상이면 구분 카드를 더하고(출발 열·행 카드를 함께 넣어 정할 수도 있다),
 *  폰이 잡는 수는 출발 열 카드가 꼭 필요하다(e x d 5. 뒤에 넣은 d 5 e도 읽는다). 잡을 수 있는 폰이 둘이면 열 카드 대신 구분 카드도 된다. 그래도 여러 수가 남으면 reason "pick"과 options(고를 수들)를 준다 — pick(SAN)으로 하나를 고른다.
 * 반환: { ok: true, move(verbose) } | { ok: false, reason, options? }
 * reason: "empty" | "form" | "none" | "none_pawn" | "pawn_file"(폰이 잡는 수에 출발 열 카드가 없음, files: 필요한 열) | "ambiguous"(구분 카드 필요) | "sep_use"(구분이 필요 없는 수) | "pick" | "x" | "plus" | "dup" | "banned" | "attack"(공격 카드를 기보에 섞음)
 *   | "book"·"book_gone" | "castle"·"castle_card" | "promo_card"·"promo_piece" | "special_gone"
 */
export function dmReadCombo(chess, chars, banned = null, moves = null, pick = null) {   // moves: 이미 구한 합법 수 목록이 있으면 넘긴다 — 수 생성이 가장 느리다
  if (!chars.length) return { ok: false, reason: "empty" };
  if (chars.some((c) => dmClass(c) === "attack")) return { ok: false, reason: "attack" };
  if (banned && banned.length && chars.some((c) => banned.includes(c))) return { ok: false, reason: "banned" };
  const count = (ch) => chars.filter((c) => c === ch).length, xs = count("x"), ps = count("+"), seps = count(DM_SEP);
  if (xs > 1 || ps > 1 || seps > 1) return { ok: false, reason: "dup" };
  const legal = moves || chess.moves({ verbose: true }), isCheck = (m) => /[+#]$/.test(m.san);
  const done = (move) => (xs && !move.captured ? { ok: false, reason: "x" } : ps && !isCheck(move) ? { ok: false, reason: "plus" } : { ok: true, move });
  const core = chars.filter((c) => c !== "x" && c !== "+" && c !== DM_SEP), special = core.filter(dmIsSpecial);
  if (special.length) {
    const kind = dmCardKind(special[0]), rest = core.filter((c) => !dmIsSpecial(c));
    if (kind === "promo") {
      if (seps || special.length > 1 || rest.length !== 1 || !(PROMO.includes(rest[0]) || rest[0] === DM_WILD)) return { ok: false, reason: "promo_piece" };
      const as = rest[0] === DM_WILD ? [...PROMO].find((c) => !banned || !banned.includes(c)) : rest[0];   // 조커는 퀸(금지됐으면 다음 기물)
      const move = legal.find((m) => m.promotion && promoCh(m) === special[0] && m.promotion === as.toLowerCase());
      return move ? done(move) : { ok: false, reason: "special_gone" };
    }
    if (seps || special.length > 1 || rest.length) return { ok: false, reason: kind };
    const san = stripMark(dmBookSan(special[0])), move = kind === "castle" ? legal.find((m) => isCastle(m) && castleCh(m) === special[0]) : san && legal.find((m) => stripMark(m.san) === san);
    return move ? done(move) : { ok: false, reason: kind === "castle" ? "special_gone" : "book_gone" };
  }
  const found = new Map(), why = new Set(), files = new Set();
  let shaped = false;
  for (const s of expandWild(core, banned)) {
    const pcs = s.filter((c) => PIECES.includes(c)), rest = s.filter((c) => !PIECES.includes(c)).join("");
    if (pcs.length > 1) continue;
    const mm = /^([a-h1-8])?([a-h])([1-8])$/.exec(rest) || (/^[1-8][a-h]$/.test(rest) ? [0, undefined, rest[1], rest[0]] : !pcs.length && /^[a-h][1-8][a-h]$/.test(rest) ? [0, rest[2], rest[0], rest[1]] : null);   // 도착 칸 두 장은 고른 순서가 바뀌어도(4 e) 읽는다
    if (!mm) continue;
    shaped = true;
    const piece = (pcs[0] || "p").toLowerCase(), to = mm[2] + mm[3], ident = mm[1];
    for (const m of legal) {
      if (m.piece !== piece || m.to !== to) continue;
      if (m.promotion) { why.add("promo_card"); continue; }
      if (isCastle(m)) { why.add("castle_card"); continue; }
      const amb = isAmbiguous(m, legal);
      if (ident && !m.from.includes(ident)) continue;
      if (piece === "p" && ident && (!m.captured || ident !== m.from[0])) continue;
      if (piece === "p" && m.captured && !ident && !(seps && amb)) { why.add("pawn_file"); files.add(m.from[0]); continue; }
      if (!seps && piece !== "p" && (amb || ident)) { why.add(amb ? "ambiguous" : "none"); continue; }   // 기물 수의 출발 열·행 카드는 구분 카드와 함께만
      if (seps && !amb) { why.add("sep_use"); continue; }
      found.set(moveKey(m), m);
    }
  }
  let list = [...found.values()];
  if (!list.length) return { ok: false, reason: ["ambiguous", "pawn_file", "sep_use", "promo_card", "castle_card"].find((k) => why.has(k)) || (!shaped ? "form" : core.some((c) => PIECES.includes(c) || c === DM_WILD) ? "none" : "none_pawn"), files: [...files].sort() };
  if (xs) { list = list.filter((m) => m.captured); if (!list.length) return { ok: false, reason: "x" }; }
  if (ps) { list = list.filter(isCheck); if (!list.length) return { ok: false, reason: "plus" }; }
  if (list.length > 1) { const m = pick && list.find((x) => x.san === pick); return m ? done(m) : { ok: false, reason: "pick", options: list }; }
  return done(list[0]);
}
function expandWild(chars, banned) {
  const i = chars.indexOf(DM_WILD);
  if (i < 0) return [chars];
  return [...PIECES, ...FILES, ...RANKS].filter((c) => !banned || !banned.includes(c)).flatMap((c) => expandWild([...chars.slice(0, i), c, ...chars.slice(i + 1)], banned));   // 조커도 금지 글자가 될 수 없다
}
/** 공격 카드 읽기 — 반환 { ok: true, attack: "ban"|"lock"|"rewind", banned? } | { ok: false, reason: "ban_count"|"ban_kind"|"attack_alone"|"attack_wait"(wait: 남은 턴)|"rewind_none"|"banned" }
 *  ctx { wait(공격 카드를 다시 쓸 때까지 남은 턴), canRewind(되돌릴 상대 수가 있음), banned } */
export function dmReadAttack(chars, ctx = {}) {
  const at = chars.filter((c) => dmClass(c) === "attack"), rest = chars.filter((c) => dmClass(c) !== "attack");
  if (ctx.wait > 0) return { ok: false, reason: "attack_wait", wait: ctx.wait };
  if (at.length !== 1) return { ok: false, reason: "attack_alone" };
  const kind = dmCardKind(at[0]);
  if (kind === "ban") {
    if (rest.length !== 1) return { ok: false, reason: "ban_count" };
    if (!dmCanBan(rest[0])) return { ok: false, reason: "ban_kind" };
    if (ctx.banned && ctx.banned.includes(rest[0])) return { ok: false, reason: "banned" };
    return { ok: true, attack: "ban", banned: rest[0] };
  }
  if (rest.length) return { ok: false, reason: "attack_alone" };
  if (kind === "rewind" && !ctx.canRewind) return { ok: false, reason: "rewind_none" };
  return { ok: true, attack: kind };
}

/** 손패로 둘 수 있는 수 목록 — [{ move, cards(쓸 카드, 보너스 x·+ 포함), pick(SAN) }] */
export function dmPlayable(chess, hand, banned = null) {
  const legal = chess.moves({ verbose: true }), usable = hand.filter((c) => !banned || !banned.includes(c.ch)), out = [];
  const byCh = new Map(); for (const c of usable) if (!byCh.has(c.ch)) byCh.set(c.ch, c);
  const x = byCh.get("x"), plus = byCh.get("+"), wild = byCh.get(DM_WILD);
  const add = (move, cards) => {
    const at = Math.max(0, cards.length - 2), full = move.captured && x ? (dmIsSpecial(cards[0].ch) ? [...cards, x] : [...cards.slice(0, at), x, ...cards.slice(at)]) : cards;
    out.push({ move, cards: /[+#]$/.test(move.san) && plus ? [...full, plus] : full, pick: move.san });
  };
  for (const m of legal) for (const s of spellings(m, legal)) {
    let jokers = wild ? 1 : 0, bad = false;
    const cards = s.map((ch) => { const c = byCh.get(ch); if (c) return c; if (jokers && dmClass(ch) === "normal" && !(banned && banned.includes(ch)) && !(m.promotion && ch !== "Q")) { jokers--; return wild; } bad = true; return null; });
    if (!bad) { add(m, cards); break; }
  }
  for (const b of usable) if (dmCardKind(b.ch) === "book") { const san = stripMark(dmBookSan(b.ch)), m = san && legal.find((o) => stripMark(o.san) === san); if (m) add(m, [b]); }
  return out;
}

export function dmMaterial(chess, color) {
  let s = 0;
  chess.board().forEach((row) => row.forEach((p) => { if (p && p.color === color) s += DM_PIECE_VALUE[p.type]; }));
  return s;
}
/** 대국 결과 — null(진행 중) | { winner: "w"|"b"|null, reason }. hist: 지금까지 나온 포지션 키(지금 포지션 포함) */
export function dmOutcome(chess, plies, hist = null) {
  if (chess.isCheckmate()) return { winner: chess.turn() === "w" ? "b" : "w", reason: "mate" };
  if (chess.isStalemate()) return { winner: null, reason: "stalemate" };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: "material" };
  // (BUG-325) 상태에는 FEN만 있어 chess.js의 isThreefoldRepetition은 늘 false였다 — 지나온 포지션 키로 직접 센다
  if (chess.isDrawByFiftyMoves() || (hist && hist.filter((k) => k === hist[hist.length - 1]).length >= 3)) return { winner: null, reason: "draw" };
  if (plies >= DM_PLY_LIMIT) {
    const w = dmMaterial(chess, "w"), b = dmMaterial(chess, "b");
    return { winner: w > b ? "w" : b > w ? "b" : null, reason: "limit", score: { w, b } };
  }
  return null;
}

// ── 한 동작 진행(봇 대전·실시간 대전 서버가 함께 쓴다) ──
//  state: { fen, piles } — piles: { v, w: side, b: side, bans: { w: [{ ch, n }], b }, lock: { w, b }, hist: [포지션 키], undo, ev, clock? }
//   side: { hand, swaps(이번 턴에 쓴 교체 장수, dmSwapInfo), attacked(추가 턴 중), rewound(되돌린 뒤 아직 수를 두지 않음), wait(공격 카드를 다시 쓸 때까지 둬야 하는 수) }
//   bans[c]: c가 쓸 수 없는 글자와 남은 턴(c가 수를 둘 때마다 1씩 준다), lock[c]: c가 다음 수를 둘 때까지 교체 불가
//   undo: 마지막 수를 되돌릴 재료(브라우저에는 보내지 않는다), ev: 마지막 공격 카드 { n, by, k, ch? }(상대 화면 연출용)
const histKey = (fen) => ecoHash(bookPositionKey(fen));
const newSide = (hand) => ({ hand, swaps: 0, attacked: false, rewound: false, wait: 0 });
/** 공격 카드를 다시 쓸 때까지 남은 턴(0이면 쓸 수 있음). wait가 없는 저장 상태(규칙이 바뀌기 전에 시작한 대국)는 이번 차례에 쓴 것만 센다 */
export const dmAttackWait = (side) => (side.wait != null ? side.wait : side.attacked || side.rewound ? DM_ATTACK_EVERY : 0);
/** 처음 포지션의 엔진 상위 수(Stockfish 18 Lite로 미리 계산) — 첫 손패는 엔진이 켜지기 전에 나눠 준다 */
export const DM_START_TOP = { w: ["d2d4", "e2e4", "g1f3", "g2g3", "c2c4", "c2c3", "e2e3", "b1c3"], b: ["e7e5", "d7d5", "g8f6", "c7c5", "e7e6", "g7g6", "c7c6", "b8c6"] };
export function dmInitState(rng = Math.random) {
  const fen = new Chess().fen(), piles = { v: DM_RULES_V, bans: { w: [], b: [] }, lock: { w: false, b: false }, hist: [histKey(fen)], undo: null, ev: null };
  for (const c of ["w", "b"]) piles[c] = newSide(dmSyncHand([], fen, c, 0, rng, null, DM_START_TOP[c]).hand);
  return { fen, piles };
}
/** 옛 규칙(덱·버린 더미)으로 저장된 상태를 새 규칙 손패로 — 포지션은 그대로 */
export function dmUpgrade(state, plies, rng = Math.random) {
  if (state.piles && state.piles.v === DM_RULES_V) return state;
  const st = dmInitState(rng); st.fen = state.fen; st.piles.hist = [histKey(state.fen)];
  for (const c of ["w", "b"]) st.piles[c] = newSide(dmSyncHand([], state.fen, c, plies, rng).hand);
  return st;
}
/** 이번 턴에 더 바꿀 수 있는 장수(남은 기회를 모두 합쳐) */
export const dmSwapsLeft = (state, color) => { const s = state.piles[color]; return state.piles.lock[color] ? 0 : Math.max(0, DM_SWAPS - (s.swaps || 0)); };
/** 지금 color가 쓸 수 없는 글자 — 없으면 null. 금지 글자를 빼면 표현할 수 있는 합법 수가 하나도 없을 때는 그 차례에 금지가 풀린다(카드로 상대를 못 두게 만들 수 없게). */
export function dmBanFor(state, color) {
  const b = ((state.piles.bans && state.piles.bans[color]) || []).map((x) => x.ch);
  if (!b.length) return null;
  const chess = new Chess(state.fen);
  if (chess.turn() !== color) return b;
  const legal = chess.moves({ verbose: true });
  return legal.some((m) => spellings(m, legal).some((s) => !s.some((c) => b.includes(c)))) ? b : null;
}
/** 지금 차례 쪽이 손패로 둘 수 있는 수가 있나 */
export function dmCanMove(state) {
  const chess = new Chess(state.fen), c = chess.turn();
  return dmPlayable(chess, state.piles[c].hand, dmBanFor(state, c)).length > 0;
}
// 둘 수 있는 수가 없고 더 바꿀 수도 없으면(잠금·교체 다 씀) — 나쁘지 않은 수 하나를 골라 그 글자를 손패에 넣는다(같은 종류의 다른 카드 자리에)
//  keep: 카드 칸에 올려 둔 카드(id) — 같은 종류의 다른 카드부터 바꾼다
function rescue(state, color, rng, force = false, top = null, keep = null) {
  if (state.fen.split(" ")[1] !== color || (!force && dmSwapsLeft(state, color) > 0) || dmCanMove(state)) return { state, drawn: [] };
  const chess = new Chess(state.fen), legal = chess.moves({ verbose: true }), banned = dmBanFor(state, color), side = state.piles[color];
  if (!legal.length) return { state, drawn: [] };
  const hasAuto = (s) => s.every((ch) => dmSlotKind(ch) !== "auto" || side.hand.some((c) => c.ch === ch));
  const ways = [...dmDecentMoves(state.fen, undefined, top).map((d) => d.move), ...legal].flatMap((m, i) => spellings(m, legal).filter((s) => !(banned && s.some((c) => banned.includes(c))) && hasAuto(s)).map((s) => ({ s, i })));
  if (!ways.length) return { state, drawn: [] };
  const way = ways[Math.floor(rng() * Math.min(3, ways.length))].s, need = way.filter((ch) => !side.hand.some((c) => c.ch === ch));
  const hand = side.hand.slice(), drawn = [];
  for (const ch of need) { const k = dmSlotKind(ch), spare = (c) => dmSlotKind(c.ch) === k && !way.includes(c.ch) && !drawn.includes(c.id), j = hand.findIndex((c) => spare(c) && !(keep && keep.includes(c.id))), i = j >= 0 ? j : hand.findIndex(spare); if (i >= 0) { hand[i] = { id: newId(color, rng), ch }; drawn.push(hand[i].id); } }
  return { state: { ...state, piles: { ...state.piles, [color]: { ...side, hand } } }, drawn };
}
/**
 * color 쪽이 cardIds(고른 순서)로 kind("play" | "swap" | "attack" | "swap_done"(카드 없이, 진행 중인 교체 기회를 끝냄))를 한다. opts.pick: 여러 수로 읽힐 때 고른 SAN.
 * opts.top: color의 엔진 상위 수 { now: 지금 포지션, next: 이 동작 뒤의 포지션(내기·시간 역행) } — uci 배열. 상대 손패에는 쓰지 않는다(상대에게 불리한 값을 보낼 수 없게).
 * opts.keep: 카드 칸에 올려 둔 카드 id — 교체 뒤 둘 수 있게 해 주는 보정(rescue)이 이 카드는 되도록 건드리지 않는다.
 * 반환: { ok: false, error, options? } | { ok: true, state, turn, outcome, drawn(color가 새로 받은 카드 id), move, attack, banned, fresh(시계를 새로 줄지) }
 *  turn: 수를 뒀으면 공개 기록 한 칸 { c, k: "play", san, cards, … }, 역행이면 { k: "undo" }(기록의 마지막 칸을 지운다), 그 밖에는 null
 * error: "turn" | "cards" | "swaps" | "locked" | "special" | dmReadCombo·dmReadAttack의 reason
 */
export function dmStep(state, plies, color, kind, cardIds, rng = Math.random, opts = {}) {
  const piles = state.piles, P = piles[color], opp = color === "w" ? "b" : "w", myTurn = state.fen.split(" ")[1] === color;
  if (!myTurn && kind !== "swap" && kind !== "swap_done") return { ok: false, error: "turn" };   // 교체는 상대 차례에도 된다
  if (kind === "swap_done") {
    const used = P.swaps || 0; if (!dmSwapInfo(used).open) return { ok: false, error: "swaps" };
    const r = rescue({ ...state, piles: { ...piles, [color]: { ...P, swaps: Math.ceil(used / DM_SWAP_CARDS) * DM_SWAP_CARDS } } }, color, rng, false, opts.top && opts.top.now, opts.keep);
    return { ok: true, state: r.state, turn: null, outcome: null, drawn: r.drawn, move: null, attack: null, banned: null, fresh: false };
  }
  if (!Array.isArray(cardIds) || !cardIds.length || new Set(cardIds).size !== cardIds.length) return { ok: false, error: "cards" };
  const cards = cardIds.map((id) => P.hand.find((c) => c.id === id));
  if (cards.some((c) => !c)) return { ok: false, error: "cards" };
  const banned = dmBanFor(state, color), chars = cards.map((c) => c.ch), top = opts.top || {};
  const finish = (st, extra) => { const r = rescue(st, color, rng, false, top.now, opts.keep); return { ok: true, turn: null, outcome: null, move: null, attack: null, banned: null, fresh: false, ...extra, state: r.state, drawn: [...(extra.drawn || []), ...r.drawn] }; };

  if (kind === "swap") {
    if (cards.some((c) => !dmCanSwap(c.ch))) return { ok: false, error: "special" };
    if (piles.lock[color]) return { ok: false, error: "locked" };
    if (dmSwapInfo(P.swaps).cards < cards.length) return { ok: false, error: "swaps" };
    const r = replaceCards(P.hand, cardIds, { fen: state.fen, color, plies, rng, banned, assist: myTurn, top: top.now });
    const s = dmSyncHand(r.hand, state.fen, color, plies, rng, null, top.now);
    return finish({ ...state, piles: { ...piles, [color]: { ...P, hand: s.hand, swaps: (P.swaps || 0) + cards.length } } }, { drawn: [...r.drawn, ...s.drawn] });
  }
  if (kind === "attack") {
    const u = piles.undo, a = dmReadAttack(chars, { wait: dmAttackWait(P), canRewind: !!u && u.by === opp, banned });
    if (!a.ok) return { ok: false, error: a.reason };
    const ev = { n: ((piles.ev && piles.ev.n) || 0) + 1, by: color, k: a.attack, ...(a.banned ? { ch: a.banned } : {}) };
    if (a.attack !== "rewind") {
      const r = replaceCards(P.hand, cardIds, { fen: state.fen, color, plies, rng, banned, top: top.now }), next = { ...piles, ev, [color]: { ...P, hand: r.hand, attacked: true, wait: DM_ATTACK_EVERY } };
      if (a.attack === "ban") next.bans = { ...piles.bans, [opp]: [...piles.bans[opp].filter((x) => x.ch !== a.banned), { ch: a.banned, n: DM_BAN_TURNS }] };
      else next.lock = { ...piles.lock, [opp]: true };
      return finish({ ...state, piles: next }, { drawn: r.drawn, attack: a.attack, banned: a.banned || null, fresh: true });
    }
    // 시간 역행 — 상대의 마지막 수를 되돌린다. 상대가 냈던 카드 자리(그 뒤 새로 받은 카드)는 냈던 글자와도, 지금 글자와도 다른 카드로
    const O = piles[opp], live = u.slots.filter((s) => O.hand.some((c) => c.id === s.id)), nPlies = plies - 1;
    const oh = replaceCards(O.hand, live.map((s) => s.id), { fen: u.fen, color: opp, plies: nPlies, rng, not: u.cards, top: u.top });
    const mine = replaceCards(P.hand, cardIds, { fen: u.fen, color, plies: nPlies, rng, top: top.next });
    const next = { ...piles, ev, undo: null, hist: piles.hist.slice(0, -1), bans: { ...piles.bans, [opp]: u.bans }, lock: { ...piles.lock, [opp]: u.lock },
      [opp]: { hand: dmSyncHand(oh.hand, u.fen, opp, nPlies, rng, null, u.top).hand, swaps: u.swaps, attacked: u.attacked, rewound: u.rewound, wait: dmAttackWait(u) },
      [color]: { ...P, hand: dmSyncHand(mine.hand, u.fen, color, nPlies, rng, null, top.next).hand, rewound: true, wait: DM_ATTACK_EVERY } };
    const r = rescue({ ...state, fen: u.fen, piles: next }, opp, rng, false, u.top);
    return { ok: true, state: r.state, turn: { k: "undo" }, outcome: null, drawn: mine.drawn, move: null, attack: "rewind", banned: null, fresh: true };
  }
  if (kind !== "play") return { ok: false, error: "cards" };
  const chess = new Chess(state.fen), r = dmReadCombo(chess, chars, banned, null, opts.pick || null);
  if (!r.ok) return { ok: false, error: r.reason, options: r.options };
  chess.move(r.move);
  const fen = chess.fen(), nPlies = plies + 1, m = r.move, hist = [...piles.hist, histKey(fen)];
  const turn = { c: color, k: "play", san: m.san, cards: chars, from: m.from, to: m.to, flags: m.flags, captured: m.captured || null, promotion: m.promotion || null };
  const w = dmWeights(fen, color, nPlies, top.next), rep = replaceCards(P.hand, cardIds, { fen, color, plies: nPlies, rng, w }), s = dmSyncHand(rep.hand, fen, color, nPlies, rng, w);
  const undo = { by: color, fen: state.fen, top: (engineMoves(state.fen, color, top.now) || []).map((m) => m.from + m.to + (m.promotion || "")), cards: chars, slots: Object.values(rep.map).map((id) => ({ id })), bans: piles.bans[color], lock: piles.lock[color], swaps: P.swaps, attacked: P.attacked, rewound: P.rewound, wait: dmAttackWait(P) };
  const next = { ...piles, hist, undo, bans: { ...piles.bans, [color]: piles.bans[color].map((b) => ({ ch: b.ch, n: b.n - 1 })).filter((b) => b.n > 0) }, lock: { ...piles.lock, [color]: false },
    [color]: { hand: s.hand, swaps: 0, attacked: false, rewound: false, wait: Math.max(0, dmAttackWait(P) - 1) } };
  const outcome = dmOutcome(chess, nPlies, hist);
  let st = { ...state, fen, piles: next };
  if (!outcome) { next[opp] = { ...piles[opp], hand: dmSyncHand(piles[opp].hand, fen, opp, nPlies, rng).hand }; st = rescue(st, opp, rng).state; }   // 상대 차례가 됐다: 단계·특수 카드·오프닝 카드의 수를 맞추고, 잠겼는데 둘 수가 없으면 풀어 준다
  return { ok: true, state: st, turn, outcome, drawn: [...rep.drawn, ...s.drawn], move: m, attack: null, banned: null, fresh: false };
}
/** color에게 보여 줄 수 있는 것만 — 상대 손패·되돌리기 재료는 넣지 않는다. 서버는 같은 모양을 SQL deckmate_view로 돌려준다. */
export function dmView(state, color) {
  const p = state.piles, me = p[color], opp = color === "w" ? "b" : "w";
  return { fen: state.fen, color, hand: me.hand, swaps: me.swaps || 0, attacked: !!me.attacked, rewound: !!me.rewound, attack_wait: dmAttackWait(me), can_rewind: !!p.undo && p.undo.by === opp, opp_hand: p[opp].hand.length, bans: p.bans, lock: p.lock, ev: p.ev };
}

// ── 제한 시간(v0.8.9, 사용자 요청) ──
/** 이 차례에 주는 시간(ms) — 둘 수 있는 수가 있으면 30초, 없으면 15초 */
export const dmTurnMs = (canMove) => (canMove ? DM_TURN_MS : DM_STUCK_MS);
/** 동작 뒤의 시계 { at(시작 시각), ms(주는 시간) } — 차례가 바뀌거나 공격 카드로 턴을 하나 더 얻으면(fresh) 새로, 같은 차례에 둘 수 있는 수가 없다가 생기면 15초를 새로, 그 밖에는 그대로 흐른다 */
export function dmNextClock(prev, next, now, fresh = false) {
  const can = dmCanMove(next);
  if (fresh || !prev || !(prev.piles && prev.piles.clock) || prev.fen.split(" ")[1] !== next.fen.split(" ")[1]) return { at: now, ms: dmTurnMs(can) };
  return can && !dmCanMove(prev) ? { at: now, ms: DM_STUCK_MS } : prev.piles.clock;
}
/** 시간 초과 — 둘 수 있는 수가 있으면 그중 무작위로 하나를 두고(auto "play"), 없으면 일반·결합 카드를 전부 바꿔 둘 수 있게 만든다(auto "swap", 교체 횟수·잠금과 상관없이).
 *  반환: dmStep과 같은 모양 + auto, cards(낸 카드) */
export function dmTimeout(state, plies, color, rng = Math.random, top = {}) {
  const chess = new Chess(state.fen), banned = dmBanFor(state, color);
  if (chess.turn() !== color) return { ok: false, error: "turn" };
  const P = state.piles[color], ps = dmPlayable(chess, P.hand, banned);
  if (ps.length) {
    const p = ps[Math.min(ps.length - 1, Math.floor(rng() * ps.length))], r = dmStep(state, plies, color, "play", p.cards.map((c) => c.id), rng, { pick: p.pick, top });
    return r.ok ? { ...r, turn: { ...r.turn, auto: true }, auto: "play", cards: p.cards } : r;
  }
  const s = replaceCards(P.hand, P.hand.filter((c) => dmCanBan(c.ch)).map((c) => c.id), { fen: state.fen, color, plies, rng, banned, assist: true, top: top.now });
  const r = rescue({ ...state, piles: { ...state.piles, [color]: { ...P, hand: s.hand } } }, color, rng, true, top.now), now = new Set(r.state.piles[color].hand.map((c) => c.id));
  return { ok: true, state: r.state, turn: null, outcome: null, drawn: [...s.drawn, ...r.drawn].filter((id) => now.has(id)), move: null, attack: null, banned: null, fresh: false, auto: "swap", cards: [] };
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
/** 봇의 한 동작(top: 엔진 상위 수 { now: 봇, opp: 상대 }, 금지·교체할 카드를 고를 때) — { kind: "play", cards, pick, move } | { kind: "attack", cards, attack, banned? } | { kind: "swap", cards } */
export function dmBotTurn(state, plies, level = DM_BOT_LEVELS[1], rng = Math.random, top = {}) {
  const chess = new Chess(state.fen), me = chess.turn(), opp = me === "w" ? "b" : "w", P = state.piles[me], banned = dmBanFor(state, me);
  const playable = dmPlayable(chess, P.hand, banned), find = (ch) => !dmAttackWait(P) && P.hand.find((c) => c.ch === ch);
  let best = null, bestV = -Infinity;
  for (const p of playable) {
    chess.move(p.move);
    let v = chess.isCheckmate() ? 2000 : level.depth === 0 ? evalFor(chess, me) : worstReply(chess, me, !!level.look);
    chess.undo();
    v += (rng() - 0.5) * level.noise + (p.cards.length - 2) * 0.05;   // x·+를 함께 내 카드를 새로 받는 수를 조금 더 좋아한다
    if (v > bestV) { bestV = v; best = p; }
  }
  if (bestV < 1900) {
    // 시간 역행: 상대의 마지막 수로 2점 넘게 잃었거나 곧 메이트당할 때
    const rw = find(DM_REWIND), u = state.piles.undo;
    if (rw && u && u.by === opp) {
      const lost = evalFor(new Chess(u.fen), me) - evalFor(chess, me);
      if ((lost >= 2 || bestV <= -900) && rng() < (level.depth === 0 ? 0.35 : 0.85)) return { kind: "attack", attack: "rewind", cards: [rw] };
    }
    // 금지: 둘 수의 카드를 빼고 남는 카드 중 상대 상위 수에 가장 많이 나오는 글자, 잠금은 그냥 가끔
    const used = new Set(best ? best.cards.map((c) => c.id) : []), ban = find(DM_BAN), lock = find(DM_LOCK), roll = rng();
    if (ban && best && roll < 0.3) {
      const w = dmWeights(state.fen, opp, plies, top.opp), have = new Set((state.piles.bans[opp] || []).map((b) => b.ch));
      const t = P.hand.filter((c) => !used.has(c.id) && dmClass(c.ch) === "normal" && !have.has(c.ch) && !(banned && banned.includes(c.ch))).sort((a, b) => w[b.ch] - w[a.ch])[0];
      if (t) return { kind: "attack", attack: "ban", cards: [ban, t], banned: t.ch };
    } else if (lock && best && !state.piles.lock[opp] && roll < 0.5) return { kind: "attack", attack: "lock", cards: [lock] };
  }
  if (best) return { kind: "play", move: best.move, cards: best.cards, pick: best.pick };
  // 못 두면 등장 확률이 낮은(쓸모가 적은) 일반 카드부터 이번 기회에 바꿀 수 있는 만큼 교체
  const w = dmWeights(state.fen, me, plies, top.now), n = dmSwapInfo(P.swaps, state.piles.lock[me]).cards;
  return { kind: "swap", cards: P.hand.filter((c) => dmClass(c.ch) === "normal").sort((a, b) => w[a.ch] - w[b.ch] + (rng() - 0.5) * 0.5).slice(0, Math.max(1, n)) };
}
