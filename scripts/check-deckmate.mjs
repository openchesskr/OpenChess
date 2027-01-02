// 데크메이트 규칙 검사 — src/lib/deckmate.js. (v0.9.0) 카드 체계를 새로 짜면서 검사도 새로 썼다.
//  ① 카드 네 갈래와 손패 장수(일반 9·결합 3·공격 1·특수 최대 3), 일반 카드 중복 없음 ② 카드 → 수 읽기(구분·조커·x·+·오프닝·캐슬링·프로모션) ③ 둘 수 있는 수 목록 = 읽히는 수
//  ④ 등장 확률(상위 수의 글자, 구분 카드, 조커는 드물게) ⑤ 봇끼리 한 판: 매 동작 뒤 손패 구성·합법 수·종료 ⑥ 교체 보정과 계산 시간 ⑦ 이론 데이터 동기 ⑧ 화면·로비 연결
//  공격 카드·시간 역행·제한 시간은 check-deckmate-special.mjs.
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { SNAP } from "../src/data/snapTree.js";
import { DM_BOOK_DATA } from "../src/data/deckmateBook.js";
import { buildDeckmateBook } from "./build-deckmate-book.mjs";
import {
  DM_WILD, DM_SEP, DM_BAN, DM_LOCK, DM_REWIND, DM_OPENING_PLIES, DM_SWAPS, DM_SPECIAL_SLOTS, DM_BOT_LEVELS, dmQuota, dmSlotKind, dmClass, dmIsSpecial, dmPhase, dmReadCombo, dmPlayable, dmWeights, dmTopMoves, dmDecentMoves,
  dmBookMoves, dmBookSan, dmSpecialsFor, dmCardText, dmRng, dmInitState, dmSyncHand, dmStep, dmBotTurn, dmBanFor, dmCanMove, dmOutcome, dmUpgrade, DM_RULES_V, dmSwapsLeft, dmSwapInfo, DM_SWAP_CARDS, dmReadyFor,
} from "../src/lib/deckmate.js";

const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const START = new Chess().fen();
const rd = (fen, chs, ban, pick) => dmReadCombo(new Chess(fen), Array.isArray(chs) ? chs : [...chs], ban || null, null, pick);
const san = (r) => (r.ok ? r.move.san : r.reason);
/** 손패가 규칙대로인가 — 어긋나면 이유, 맞으면 "" */
function handFault(hand, fen, plies) {
  const q = dmQuota(dmPhase(fen, plies)), n = {};
  for (const c of hand) n[dmSlotKind(c.ch)] = (n[dmSlotKind(c.ch)] || 0) + 1;
  for (const k of Object.keys(q)) if ((n[k] || 0) !== q[k]) return `${k} ${n[k] || 0}장(정해진 ${q[k]}장)`;
  const normal = hand.filter((c) => dmClass(c.ch) === "normal").map((c) => c.ch);
  if (new Set(normal).size !== normal.length) return "일반 카드 중복 " + normal.join("");
  if (hand.filter((c) => dmIsSpecial(c.ch)).length > DM_SPECIAL_SLOTS) return "특수 카드가 세 자리를 넘음";
  for (const ch of [DM_WILD, DM_SEP, DM_REWIND]) if (hand.filter((c) => c.ch === ch).length > 1) return ch + " 카드가 두 장";
  return new Set(hand.map((c) => c.id)).size === hand.length ? "" : "카드 id 중복";
}

// ①
ok(dmQuota("opening").comb === 3 && dmQuota("opening").book === 1 && dmQuota("middlegame").comb === 3 && dmQuota("middlegame").book === 0 && dmQuota("endgame").comb === 3 && ["opening", "middlegame", "endgame"].every((p) => dmQuota(p).attack === 1), "단계별 장수(오프닝: 결합 2 + 오프닝 카드 1, 그 뒤: 결합 3)가 다름");
ok(["K", "e", "4"].every((c) => dmClass(c) === "normal") && ["x", "+", DM_SEP, DM_WILD].every((c) => dmClass(c) === "comb") && ["@e4", "O-O", "=f8"].every((c) => dmClass(c) === "special") && [DM_BAN, DM_LOCK, DM_REWIND].every((c) => dmClass(c) === "attack"), "카드 네 갈래 분류 오류");
for (let i = 0; i < 25; i++) { const st = dmInitState(dmRng(i)); for (const c of ["w", "b"]) { const f = handFault(st.piles[c].hand, START, 0); ok(!f, "처음 손패: " + f); } }

// ② 읽기
ok(san(rd(START, "e4")) === "e4" && san(rd(START, "4e")) === "e4" && san(rd(START, "Nf3")) === "Nf3" && san(rd(START, "e5")) === "none_pawn" && san(rd(START, "Ne5")) === "none" && san(rd(START, "eN")) === "form", "기본 기보 읽기 오류");
const RR = "4k3/8/8/8/R6R/8/8/4K3 w - - 0 1", KN = "4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1";
ok(san(rd(KN, "Nd2")) === "ambiguous", "식별자가 필요한 수가 구분 카드 없이 읽힘");
{ const r = rd(KN, "N~d2"); ok(r.reason === "pick" && r.options.map((m) => m.san).sort().join() === "Nbd2,Nfd2", "구분 카드가 고를 수들을 주지 않음"); }
ok(san(rd(KN, "N~d2", null, "Nbd2")) === "Nbd2" && san(rd(KN, "N~bd2")) === "Nbd2" && san(rd(KN, "N~3d2")) === "Nfd2" && san(rd(KN, "N~d2", null, "Nc3")) === "pick", "구분 카드로 고른 수(Nbd2)를 못 읽음");
ok(san(rd(START, "N~f3")) === "sep_use" && san(rd(KN, "Nbd2")) === "ambiguous", "구분이 필요 없는 수에 구분 카드가 먹히거나, 구분 카드 없이 출발 열을 넣어도 읽힘");
{ const FF = "5r1k/8/8/8/5R2/8/8/K4R2 w - - 0 1", r = rd("R4r1R/8/8/8/8/8/8/K6k w - - 0 1", "R~xf8"); ok(r.reason === "pick" && r.options.length === 2 && san(rd(FF, "Rf8")) === "Rxf8+", "Rff8처럼 같은 글자가 둘 필요한 수를 구분 카드로 둘 수 없음"); }
const PX = "rnbqkbnr/ppp1pppp/8/3p4/2P1P3/8/PP1P1PPP/RNBQKBNR w KQkq - 0 2";
ok(san(rd(PX, "d5")) === "pawn_file" && rd(PX, "d5").files.join() === "c,e" && san(rd(PX, "ed5")) === "exd5" && san(rd(PX, "cxd5")) === "cxd5" && rd(PX, "~d5").reason === "pick", "두 폰이 잡을 수 있는 칸의 구분 오류");
ok(san(rd(PX, "exd5")) === "exd5" && san(rd(PX, "xe5")) === "x" && san(rd(PX, "e5+")) === "plus" && san(rd(PX, "exxd5")) === "dup" && san(rd(RR, "Ra8+")) === "Ra8+", "x·+ 규칙 오류");
ok(rd(START, ["N", DM_WILD, "3"]).reason === "pick" && san(rd(START, ["N", DM_WILD, "3"], null, "Nc3")) === "Nc3" && san(rd(START, [DM_WILD, "f", "3"], null, "Nf3")) === "Nf3" && san(rd(START, ["e", DM_WILD], ["4"])) === "e3", "조커 카드 읽기·고르기·금지 글자 오류");
ok(san(rd(START, "e4", ["4"])) === "banned" && san(rd(START, [DM_BAN, "e"])) === "attack", "금지된 카드나 공격 카드가 기보로 읽힘");
ok(san(rd(START, ["@e4"])) === "e4" && san(rd(START, ["@e4", "e"])) === "book" && san(rd(START, ["@Nf6"])) === "book_gone", "오프닝 카드 읽기 오류");
const CA = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", PR = "4r2k/5P2/8/8/8/8/8/K7 w - - 0 40";
ok(dmSpecialsFor(CA, "w").join() === "O-O,O-O-O" && dmSpecialsFor(CA, "b").join() === "O-O,O-O-O" && san(rd(CA, ["O-O"])) === "O-O" && san(rd(CA, "Kg1")) === "castle_card" && san(rd(CA, ["O-O", "e"])) === "castle", "캐슬링 카드 오류");
ok(dmSpecialsFor(PR, "w").map(dmCardText).join() === "fxe8=,f8=" && san(rd(PR, ["=f8", "Q"])) === "f8=Q+" && san(rd(PR, ["=fxe8", "x", "N"])) === "fxe8=N" && san(rd(PR, ["=f8"])) === "promo_piece" && san(rd(PR, ["f", "8"])) === "promo_card" && rd(PR, ["=f8", DM_WILD], ["Q"]).move.promotion === "r", "프로모션 카드 오류");
ok(dmSpecialsFor("7k/PPPP4/8/8/8/8/8/R3K2R w KQ - 0 40", "w").length === 3 && dmSpecialsFor(CA, "w", 1).join() === "O-O", "특수 카드가 자리 수(3)를 넘게 들어옴");

// (BUG-340) 폰이 잡는 수는 출발 열 카드 없이 읽히지 않는다 — 잡을 수 있는 폰이 하나뿐이어도, 앙파상도
{
  const P1 = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 30", EP = "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 30";
  ok(["d5", "xd5", "dx5", "d5x"].every((s) => rd(P1, s).reason === "pawn_file") && rd(P1, "d5").files.join() === "e", "폰이 잡는 수가 출발 열 없이(d x 5) 둬짐");
  ok(["ed5", "exd5", "edx5", "d5e"].every((s) => san(rd(P1, s)) === "exd5") && san(rd(P1, "e5")) === "e5" && san(rd(P1, "de5")) === "none_pawn" && san(rd(P1, "~d5")) === "pawn_file", "폰이 잡는 수(e d 5)나 미는 수를 잘못 읽음");
  ok(san(rd(EP, "d6")) === "pawn_file" && san(rd(EP, "ed6")) === "exd6" && san(rd(P1, ["d", "5", DM_WILD])) === "exd5", "앙파상이나 조커로 잡는 폰 수를 잘못 읽음");
}
// 교체 기회 — 한 턴에 3번, 기회마다 5장. 5장을 채우면 저절로, 덜 채워도 swap_done이면 끝
{
  let st = dmInitState(dmRng(6)); const one = (s) => dmStep(s, 0, "w", "swap", [s.piles.w.hand[0].id], dmRng(7)), done = (s) => dmStep(s, 0, "w", "swap_done", [], dmRng(7)), info = () => { const i = dmSwapInfo(st.piles.w.swaps); return [i.rounds, i.cards, i.open].join(); };
  ok(info() === "3,5,false" && done(st).error === "swaps", "처음 교체 기회가 3번, 5장이 아니거나 바꾸지 않고 끝내도 기회가 줄어듦");
  st = one(one(st).state).state; ok(info() === "3,3,true", "교체 두 장 뒤 이번 기회에 남은 장수가 다름 " + info());
  st = done(st).state; ok(info() === "2,5,false" && done(st).error === "swaps", "완료를 눌러도 교체 기회가 끝나지 않음 " + info());
  for (let i = 0; i < 5; i++) st = one(st).state; ok(info() === "1,5,false", "다섯 장을 채워도 교체 기회가 저절로 끝나지 않음 " + info());
  const r = dmStep(st, 0, "w", "swap", st.piles.w.hand.slice(0, 5).map((c) => c.id), dmRng(8)); st = r.state;
  ok(r.ok && info() === "0,0,false" && one(st).error === "swaps" && dmCanMove(st), "세 번을 다 쓴 뒤 더 바꿀 수 있거나, 둘 수 있는 수가 없음");
  ok(dmStep(dmStep(dmInitState(dmRng(6)), 0, "b", "swap", [dmInitState(dmRng(6)).piles.b.hand[0].id], dmRng(1)).state, 0, "b", "swap_done", [], dmRng(1)).ok, "상대 차례에 교체를 끝낼 수 없음");
}

// ③ 목록의 모든 수가 실제로 그 수로 읽힌다 + 무작위 포지션
const fens = [];
{ const rng = dmRng(9); for (let g = 0; g < 10; g++) { const c = new Chess(); for (let i = 0; i < 48 && !c.isGameOver(); i++) { if (i % 6 === 5) fens.push([c.fen(), i]); const ms = c.moves(); c.move(ms[Math.floor(rng() * ms.length)]); } } }
{
  const rng = dmRng(4); let stuck = 0, seps = 0, sepNeed = 0, sepIdle = 0, idle = 0, wild = 0, comb = 0, pcaps = 0;
  for (const [fen, plies] of fens) {
    const color = fen.split(" ")[1], hand = dmSyncHand([], fen, color, plies, rng).hand, chess = new Chess(fen), f = handFault(hand, fen, plies);
    ok(!f, "무작위 포지션 손패: " + f);
    const ps = dmPlayable(chess, hand); if (!ps.length) stuck++;
    for (const p of ps) if (p.move.piece === "p" && p.move.captured && !p.move.promotion && !dmIsSpecial(p.cards[0].ch)) { pcaps++; const cs = p.cards.map((c) => c.ch); ok([p.move.from[0], DM_SEP, DM_WILD].some((c) => cs.includes(c)), `(BUG-340) ${p.move.san}가 출발 열 없이 목록에 나옴(${cs.join(" ")})`); }
    for (const p of ps) { const r = dmReadCombo(chess, p.cards.map((c) => c.ch), null, null, p.pick); ok(r.ok && r.move.san === p.move.san, `목록의 수 ${p.move.san}가 카드 ${p.cards.map((c) => c.ch).join(" ")}로 읽히지 않음(${r.reason})`); }
    // ④ 등장 확률
    const w = dmWeights(fen, color, plies), need = dmTopMoves(fen, color).some((m) => m.piece !== "p" && /^[KQRBN][a-h1-8]x?[a-h][1-8]/.test(m.san)), has = hand.some((c) => c.ch === DM_SEP);
    if (need) { ok(w[DM_SEP] >= 10 * w[DM_WILD], "상위 수에 식별자가 필요한데 구분 카드 확률이 오르지 않음"); sepNeed++; seps += has; } else if (w[DM_SEP] < 1) { idle++; sepIdle += has; }
    comb += hand.filter((c) => dmSlotKind(c.ch) === "comb").length; wild += hand.filter((c) => c.ch === DM_WILD).length;
    ok(w[DM_WILD] < w.x && w[DM_WILD] < w["+"], "조커 카드가 x·+보다 잘 나옴");
  }
  ok(pcaps > 0, "폰이 잡는 수가 목록에 한 번도 없음");
  ok(stuck / fens.length < 0.3, `새 손패로 둘 수 있는 수가 없는 비율 ${(100 * stuck / fens.length).toFixed(0)}%(30% 미만이어야 함)`);
  // 구분 카드 — Nbd2가 이론 수인 포지션과 구분이 필요 없는 처음 포지션에서 새 손패 100번
  const NB = "rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/5N2/PP2PPPP/RNBQKB1R w KQkq - 0 4";
  for (let i = 0; i < 100; i++) { if (dmWeights(NB, "w", 6)[DM_SEP] >= 1) { sepNeed++; seps += dmSyncHand([], NB, "w", 6, rng).hand.some((c) => c.ch === DM_SEP); } idle++; sepIdle += dmSyncHand([], START, "w", 0, rng).hand.some((c) => c.ch === DM_SEP); }
  ok(sepNeed >= 100 && seps / sepNeed > 0.6 && sepIdle / idle < 0.35, `구분 카드: 필요할 때 ${seps}/${sepNeed}, 평소 ${sepIdle}/${idle}`);
  ok(wild / comb < 0.1, `조커 카드가 결합 카드의 ${(100 * wild / comb).toFixed(0)}%(10% 미만이어야 함)`);
  let held = 0; for (let i = 0; i < 400; i++) held += dmSyncHand([], fens[i % fens.length][0], i % 2 ? "b" : "w", fens[i % fens.length][1], rng).hand.some((c) => c.ch === DM_WILD);
  ok(held / 400 < 0.2, `손패에 조커가 있는 비율 ${(held / 4).toFixed(0)}%(20% 미만이어야 함, 예전 25%)`);
  const w0 = dmWeights(START, "w", 0);
  ok(w0.N > 3 * w0.Q && w0["4"] > 5 * w0["8"], "상위 수의 글자가 더 잘 나오지 않음(처음 포지션)");
}

// ⑤ 봇끼리 — 난이도마다 한 판, 매 동작 뒤 손패·금지·합법성
let acts = 0, turns = 0, stuckTurns = 0;
for (let g = 0; g < 3; g++) {
  const rng = dmRng(70 + g); let st = dmInitState(rng), plies = 0, out = null, n = 0;
  for (; !out && n < 900; n++) {
    const color = st.fen.split(" ")[1], bt = dmBotTurn(st, plies, DM_BOT_LEVELS[g % 3], rng), before = st, ban = dmBanFor(st, color);
    if (!st.piles[color].swaps && !st.piles[color].attacked) { turns++; if (!dmCanMove(st)) stuckTurns++; }
    const r = dmStep(st, plies, color, bt.kind, bt.cards.map((c) => c.id), rng, { pick: bt.pick }); acts++;
    if (!r.ok) { fails.push(`봇의 ${bt.kind} 실패: ${r.error}`); break; }
    if (r.move) { const c = new Chess(before.fen); c.move(r.move.san); ok(c.fen() === r.state.fen, "둔 수와 새 포지션이 다름"); ok(!ban || !bt.cards.some((x) => ban.includes(x.ch)), "금지된 카드로 수를 둠"); }
    if (r.turn) plies += r.turn.k === "undo" ? -1 : 1;
    ok((plies % 2 === 0) === (r.state.fen.split(" ")[1] === "w"), "기록의 수와 차례가 어긋남");
    st = r.state; out = r.outcome;
    if (!out) for (const c of ["w", "b"]) { const f = handFault(st.piles[c].hand, st.fen, plies); if (f) { fails.push(`${bt.kind} 뒤 손패(${plies}번째 수): ${f}`); out = {}; } }
    if (!out) ok(dmCanMove(st) || dmSwapsLeft(st, st.fen.split(" ")[1]) > 0, "둘 수도 바꿀 수도 없는 차례가 생김(막힘)");
  }
  ok(out && out.reason, "봇 대국이 끝나지 않음");
}
ok(stuckTurns / turns < 0.2, `실전에서 둘 수 있는 수가 없는 차례 ${stuckTurns}/${turns}(20% 미만이어야 함)`);

// 3회 반복 (BUG-325) — 상태에는 FEN만 있으므로 지나온 포지션(hist)으로 세야 한다
{
  let st = dmInitState(dmRng(1)), out = null, p = 0;
  const seq = ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"];
  for (const s of seq) { const c = p % 2 ? "b" : "w", h = [...s].map((ch, i) => ({ id: "t" + p + i, ch })); st = { ...st, piles: { ...st.piles, bans: { w: [], b: [] }, [c]: { ...st.piles[c], hand: h } } }; const r = dmStep(st, p, c, "play", h.map((x) => x.id), dmRng(p)); if (!r.ok) { fails.push("반복 수순 " + r.error); break; } st = r.state; out = r.outcome; p++; if (p < seq.length) ok(!out, "3회 반복 전에 끝남"); }
  ok(out && out.reason === "draw" && out.winner === null, "(BUG-325) 같은 포지션이 3번 나와도 무승부가 되지 않음");
}
ok(dmOutcome(new Chess("R5k1/5ppp/8/8/8/8/8/K7 b - - 0 1"), 10).winner === "w" && dmOutcome(new Chess("4k3/8/8/8/8/8/8/K2R4 w - - 0 60"), 80).winner === "w", "체크메이트·40수 제한 판정 오류");
{ const old = { fen: PX, piles: { w: { hand: [], deck: [], discard: [] }, b: { hand: [], deck: [], discard: [] } } }, up = dmUpgrade(old, 2, dmRng(3)); ok(up.fen === PX && up.piles.v === DM_RULES_V && !handFault(up.piles.w.hand, PX, 2), "옛 규칙으로 진행 중이던 대국을 새 손패로 옮기지 못함"); }

// ⑥ 교체 — 종류 유지·다른 글자·자리 유지·상대 차례에도, 나쁘지 않은 수를 완성하는 비율, 계산 시간
{
  const rng = dmRng(21); let good = 0, n = 0, ms = 0, calls = 0;
  for (const [fen, plies] of fens) {
    const base = dmInitState(rng), me = fen.split(" ")[1], st = { fen, piles: { ...base.piles, w: { ...base.piles.w, hand: dmSyncHand([], fen, "w", plies, rng).hand }, b: { ...base.piles.b, hand: dmSyncHand([], fen, "b", plies, rng).hand } } };
    for (const c of ["w", "b"]) {
      const i = Math.floor(rng() * 14), card = st.piles[c].hand[i]; if (!card || dmSlotKind(card.ch) === "auto") continue;
      const r = dmStep(st, plies, c, "swap", [card.id], rng), now = r.ok && r.state.piles[c].hand[i];
      ok(r.ok && now.id !== card.id && dmSlotKind(now.ch) === dmSlotKind(card.ch) && (now.ch !== card.ch || dmSlotKind(card.ch) === "book") && r.state.piles[c].swaps === 1 && !handFault(r.state.piles[c].hand, fen, plies), "교체가 같은 종류의 다른 카드를 같은 자리에 주지 않음(" + (r.error || card.ch) + ")");
    }
    const dec = new Set(dmDecentMoves(fen).map((d) => d.move.san)), can = (h) => dmPlayable(new Chess(fen), h).some((p) => dec.has(p.move.san));
    if (can(st.piles[me].hand)) continue;
    n++; let s = st;
    // 사람처럼 바꾼다 — 모자란 카드가 가장 적은 수를 골라, 그 종류에서 그 수에 안 쓰는 카드를 바꾼다
    for (let k = 0; k < 3; k++) {
      const have = new Set(s.piles[me].hand.map((c) => c.ch));
      const goal = dmDecentMoves(fen).map(({ move: m }) => { const need = [...(m.piece === "p" ? (m.captured ? m.from[0] : "") : m.piece.toUpperCase()), ...m.to]; return { need, miss: need.filter((c) => !have.has(c)) }; }).filter((g) => g.miss.length).sort((a, b) => a.miss.length - b.miss.length)[0];
      const kind = goal ? dmSlotKind(goal.miss[0]) : "comb", out = s.piles[me].hand.find((c) => dmSlotKind(c.ch) === kind && !(goal && goal.need.includes(c.ch)));
      const t0 = performance.now(), r = dmStep(s, plies, me, "swap", [out.id], rng); ms += performance.now() - t0; calls++;
      s = r.state; if (can(s.piles[me].hand)) { good++; break; }
    }
  }
  ok(n < 5 || good / n >= 0.5, `교체 세 번 안에 나쁘지 않은 수를 만들 수 있는 비율 ${good}/${n}(절반 이상이어야 함)`);
  // (BUG-274) 시간 검사는 빌드 기계 속도에 흔들리지 않게 — 큰 퇴행만 실패
  ok(calls === 0 || ms / calls < 200, `교체 한 번 계산이 평균 ${(ms / calls).toFixed(1)}ms(200ms 미만이어야 함)`);
  const st = dmInitState(dmRng(5)), ids = st.piles.w.hand.map((c) => c.id);
  ok(dmStep(st, 0, "w", "swap", ids.slice(0, DM_SWAP_CARDS + 1)).error === "swaps" && dmStep(st, 0, "b", "swap", [st.piles.b.hand[0].id]).ok && dmStep(st, 0, "b", "play", [st.piles.b.hand[0].id]).error === "turn", "교체 횟수 한도나 상대 차례 교체 규칙 오류");
  const c0 = { ...st, fen: CA, piles: { ...st.piles, w: { ...st.piles.w, hand: dmSyncHand(st.piles.w.hand, CA, "w", 30, dmRng(2)).hand } } }, oo = c0.piles.w.hand.find((c) => c.ch === "O-O");
  ok(oo && dmStep(c0, 30, "w", "swap", [oo.id]).error === "special" && !c0.piles.w.hand.some((c) => c.ch[0] === "@"), "캐슬링 카드가 자동으로 들어오지 않거나 교체됨, 또는 오프닝 카드가 미들게임에 남음");
}

// ⑦ 이론 데이터
ok(buildDeckmateBook(SNAP.tree) === DM_BOOK_DATA, "src/data/deckmateBook.js가 오프닝 스냅샷과 어긋남 — node scripts/build-deckmate-book.mjs로 다시 만드세요");
ok(["e4", "d4", "Nf3", "c4"].every((m) => dmBookMoves(START).includes(m)), "시작 포지션의 이론 수를 못 찾음");
ok(dmPhase(START, DM_OPENING_PLIES - 1) === "opening" && dmPhase(START, DM_OPENING_PLIES) === "middlegame" && dmPhase("4k3/pppp4/8/8/8/8/PPPP4/R3K2R w - - 0 1", 5) === "endgame", "게임 단계 판정 오류");
for (let i = 0; i < 20; i++) { const st = dmInitState(dmRng(300 + i)), bw = st.piles.w.hand.find((c) => c.ch[0] === "@"), bb = st.piles.b.hand.find((c) => c.ch[0] === "@"); ok(dmBookMoves(START).includes(dmBookSan(bw.ch)) && !dmBookSan(bb.ch), "처음 오프닝 카드: 백은 이론 수, 흑은 백이 둔 뒤 정해져야 함"); }

// (v0.9.7) 상대 차례에 미리 올려놓기 — 차례만 바꿔 읽고, 교체 뒤의 보정(rescue)은 칸에 올려 둔 카드를 피한다
{
  const AF = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", early = (fen, c, chs) => { const r = dmReadyFor(fen, c); return san(dmReadCombo(r.chess, [...chs], null, r.moves)); };
  ok(early(AF, "w", "Nf3") === "Nf3" && early(AF, "w", "e4") === "none_pawn" && early(AF, "b", "e5") === "e5" && dmReadyFor(AF, "b").moves === null, "상대 차례에 미리 올려놓은 카드를 잘못 읽음");
  ok(early("4k3/8/8/8/8/8/4R3/K7 b - - 0 1", "w", "Re8") === "none", "상대 킹을 잡는 수가 미리보기로 나옴");
  let moved = 0, tried = 0;
  for (let i = 0; i < 60; i++) {
    const s0 = dmInitState(dmRng(900 + i)), hand = s0.piles.w.hand.map((c) => ({ ...c }));
    const n = {}; for (const c of hand) { const k = dmSlotKind(c.ch), set = { piece: "KQR", file: "abh", rank: "678", comb: "x+x" }[k]; n[k] = (n[k] || 0) + 1; if (set) c.ch = set[n[k] - 1]; else if (k === "book") c.ch = "@Zz9"; }
    const st = { ...s0, piles: { ...s0.piles, w: { ...s0.piles.w, hand, swaps: DM_SWAPS - 1 } } }, keep = ["piece", "file", "rank"].map((k) => hand.find((c) => dmSlotKind(c.ch) === k).id), out = hand.filter((c) => dmSlotKind(c.ch) === "attack")[0].id;
    if (dmCanMove(st)) continue;
    const r = dmStep(st, 0, "w", "swap", [out], dmRng(i), { keep }); tried++;
    ok(r.ok && dmCanMove(r.state), "교체 뒤 둘 수 있는 수가 없음"); if (keep.some((id) => !r.state.piles.w.hand.some((c) => c.id === id))) moved++;
  }
  ok(tried > 30 && moved === 0, `교체 보정이 칸에 올려 둔 카드를 바꿈 ${moved}/${tried}`);
}

// ⑧ 화면·로비 연결
{
  const f = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), dm = f("src/app/deckmate.jsx"), play = f("src/app/play.jsx"), sql = f("supabase-setup.sql"), api = f("api/_lib/deckmate.js");
  ok(/const RACK_COLS = 9, RACK_CELLS = 18/.test(dm) && /data-cell=\{i\}/.test(dm) && /\(box\.w - 16 - gap/.test(dm), "배치대가 9칸 × 2단이 아니거나 카드 폭이 실제 폭을 재지 않음(BUG-264)");
  ok(/const building = [^;]*read\.reason === "form"/.test(dm), "(BUG-272) 만드는 중인 기보(B, Bd)에 빨간 오류가 뜸");
  ok(/const previewOf = [^\n]*read\.ok && read\.move \?/.test(dm) && (dm.match(/<DmBoard [^\n]*preview=\{previewOf\(/g) || []).length === (dm.match(/<DmBoard /g) || []).length, "(BUG-299) 보드 미리보기가 previewOf를 거치지 않음 — 공격 카드를 고르면 화면이 멈춘다");
  ok((dm.match(/preview=\{previewOf\(rew \? null : read, true\)\}/g) || []).length === 2 && (dm.match(/canPick = myTurn \|\|/g) || []).length === 2 && (dm.match(/canPick=\{canPick\}/g) || []).length === 4, "상대 차례에 카드를 미리 올려놓거나 보드에서 미리 볼 수 없음");
  ok(!/setSel\(\[\]\); if \(onSwapStart\)/.test(dm) && /keep: selRef\.current/.test(dm) && /keep: sel \}/.test(dm) && /pick, top, keep: held \}/.test(api), "교체를 시작하면 칸에 올려 둔 카드가 내려감");
  ok((dm.match(/data-dm-coord=/g) || []).length === 2, "보드에 좌표가 없음");
  ok(/local=\{mode === "local"\}/.test(dm) && /rotate: flips \* 180/.test(dm), "한 기기로 둘이 두는 모드(화면 회전)가 없음");
  ok(/const DeckmateScreen = lazy\(\(\) => import\("\.\/deckmate\.jsx"\)\)/.test(play) && /<DeckmateButton [^>]*onClick=/.test(play), "플레이 탭이 데크메이트 화면을 지연 로딩하지 않거나 블록을 누를 수 없음");
  const hub = play.slice(play.indexOf("function DeckmateHub("), play.indexOf("// 봇 난이도 키"));
  ok(/mode="pvp"/.test(play) && /forfeitRpc="deckmate_forfeit"/.test(hub) && /initialGame=\{initialGame\}/.test(hub), "로비에 실시간 대전 화면·기권·재접속이 연결되지 않음");
  ok((hub.match(/onReview=\{onOpenReview\}/g) || []).length === 3 && /<PlayResultModal copy=/.test(play) && /onReview\(\{ sans, fenRoot: null, color \}\)/.test(play), "대국 종료가 일반 대국과 같은 결과 카드·리뷰로 이어지지 않음(세 모드 모두)");
  // 카드 규칙이 바뀌면 이 값도 바꿔, 옛 화면과 새 화면이 같은 대전에 짝지어지지 않게 한다. 앞의 0은 대국 전체 시계가 없다는 뜻.
  ok(/MG_TIME_CONTROL = \{ deckmate: "0-0030" \}/.test(play), "데크메이트 대전 시간 값이 다름");
  ok(/revoke all on public\.deckmate_games from anon, authenticated;/.test(sql) && /'deckmate_view', 'deckmate_forfeit',/.test(sql) && !/'deckmate_commit'|'deckmate_init'/.test(sql.slice(sql.indexOf("do $acl$"))), "손패 표나 서버 전용 함수가 브라우저에 열려 있음");
  ok(/new\.game_type in \([^)]*'deckmate'/.test(sql), "데크메이트 대전 결과가 레이팅 트리거에 들어가지 않음");
  ok(/dmStep\(/.test(api) && /cryptoRng/.test(api) && /dmStep\(/.test(dm.slice(dm.indexOf("export function DeckmateBotGame"), dm.indexOf("export function DeckmatePvpGame"))), "봇 대전과 서버가 같은 dmStep을 쓰지 않음");
}

if (fails.length) { console.error("✘ check-deckmate:\n  " + [...new Set(fails)].slice(0, 30).join("\n  ")); process.exit(1); }
console.log(`✔ check-deckmate: 손패 구성(일반 9·결합 3·공격 1·특수 최대 3, 일반 중복 없음), 카드 → 수 읽기와 목록 일치, 상위 수에 따른 등장 확률, 봇 대국 3판(${acts}번 동작) 막힘 없이 종료, 3회 반복 무승부, 교체, 화면 연결`);
