// (v0.8.6, 사용자 요청) 데크메이트 규칙 검사 — src/lib/deckmate.js.
//  ① 덱 59장 구성 ② 카드 글자 → 수 읽기(모호함·기호·만능·캐슬링·승진) ③ 둘 수 있는 수 목록이 읽기와 일치
//  ④ 봇끼리 끝까지 두어도 규칙 위반 없이 끝남(시드 고정) ⑤ (v0.8.9) 오프닝 손패의 종류별 장수가 늘 같음(이론 2·기물 2·파일 2·랭크 2)
//  ⑧ (v0.8.7) 이론 카드(한 장 = 수 하나, 오프닝에만, 내 차례에 지금 포지션의 이론 수)·숫자 카드 조절(오프닝 백 3~5·흑 4~6, 갈 수 있는 줄)·이론 데이터 동기화
//  ⑨ (v0.8.7) 교체 보정: 무료 교체 뒤 남긴 카드 + 새 카드로 나쁘지 않은 수를 둘 수 있는 비율, 계산 시간
//  ⑥ 화면 연결(플레이 탭 블록 → 데크메이트 화면, v0.8.7 실시간 대전: 서버 검증·비공개 손패·시계·기권)
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { SNAP } from "../src/data/snapTree.js";
import { DM_BOOK_DATA } from "../src/data/deckmateBook.js";
import { buildDeckmateBook } from "./build-deckmate-book.mjs";
import {
  DM_DECK_SPEC, DM_DECK_SIZE, DM_HAND, DM_HAND_MAX, DM_WILD, dmSwapsLeft, DM_SWAPS_PER_TURN, dmShuffle, dmNewDeck, dmDraw, dmReadCombo, dmPlayable, dmPickCards, dmPassFen, dmOutcome,
  DM_BOOK, DM_OPENING_PLIES, DM_BOOK_HOLD, dmPhase, DM_BAN, dmBanFor, dmReadBan, dmBanSize, dmPassedFiles, DM_END_WILD_P, dmDecentMoves, dmAssistPick, DM_ASSIST_P, dmBookSan, dmBookMoves, dmRefreshBooks, dmCardKind,
  dmBotTurn, DM_BOT_LEVELS, dmRng, dmInitState, dmStep, DM_OPENING_MIX,
} from "../src/lib/deckmate.js";

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const rd = (fen, s) => dmReadCombo(new Chess(fen), [...s]);

// ①
ok(DM_DECK_SIZE === 66 && dmNewDeck("t").length === 66 && DM_DECK_SPEC[DM_BOOK] === 4 && DM_DECK_SPEC[DM_BAN] === 3, "덱이 66장(이론 카드 4장, 금지 카드 3장 포함)이 아님");

// ②
const START = new Chess().fen();
ok(rd(START, "e4").ok && rd(START, "e4").move.san === "e4", "e4를 못 읽음");
ok(rd(START, "Nf3").ok && rd(START, "Nf3").move.san === "Nf3", "Nf3를 못 읽음");
ok(rd(START, "Nc3").ok && rd(START, "Nc3").move.from === "b1", "Nc3(나이트 하나만 감)를 못 읽음");
ok(!rd(START, "e5").ok && rd(START, "e5").reason === "none_pawn" && rd(START, "Ne5").reason === "none", "백이 e5로 갈 수 없는데 읽힘");
// (v0.8.9, 사용자 요청) 폰 수는 기물 카드 없이 좌표만으로 — 전진·잡기(출발 파일은 겹칠 때만)·앙파상·승진, 도착 칸 두 장은 순서가 바뀌어도 읽는다
ok(rd(START, "4e").ok && rd(START, "4e").move.san === "e4" && rd(START, "f4N").reason === "form", "폰 도착 칸을 거꾸로 고르면(4e) 읽히지 않거나, 기물 카드의 순서까지 풀림");
{
  const P = (fen, s, san) => { const r = rd(fen, s); ok(r.ok && r.move.san === san && r.move.piece === "p", "좌표만으로 폰 수 " + san + "(" + s + ")를 못 둠"); };
  P("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "d5", "exd5"); P("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "ed5", "exd5"); P("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e5", "e5");
  P("4k3/8/8/3p4/2P1P3/8/8/4K3 w - - 0 1", "cd5", "cxd5"); ok(rd("4k3/8/8/3p4/2P1P3/8/8/4K3 w - - 0 1", "d5").reason === "ambiguous", "두 폰이 잡을 수 있는 d5가 모호함이 아님");
  P("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "d6", "exd6"); P("3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1", "d8", "exd8=Q+");
  // 모든 폰 수는 기물 카드 없이 좌표 카드(많아야 4장)만으로 만들 수 있다
  const rng = dmRng(21);
  for (let g = 0; g < 6; g++) { const c = new Chess(); for (let i = 0; i < 40 && !c.isGameOver(); i++) {
    const all = c.moves({ verbose: true });
    if (i % 5 === 4) for (const m of all) if (m.piece === "p" && (!m.promotion || m.promotion === "q")) { const r = dmReadCombo(c, [...m.from, ...m.to]); if (!r.ok || r.move.from !== m.from || r.move.to !== m.to) fails.push("좌표 카드만으로 둘 수 없는 폰 수 " + m.san + ": " + c.fen()); }
    c.move(all[Math.floor(rng() * all.length)]);
  } }
}
ok(rd(START, "e4+").reason === "plus", "체크가 아닌 수에 + 카드가 허용됨");
ok(rd(START, "xe4").reason === "x", "잡지 않는 수에 x 카드가 허용됨");
const AMB = "4k3/8/8/8/8/8/4K3/R6R w - - 0 1";   // 룩 둘 다 d1로 갈 수 있음
ok(rd(AMB, "Rd1").reason === "ambiguous", "두 룩이 갈 수 있는 Rd1이 모호함으로 판정되지 않음");
ok(rd(AMB, "Rad1").ok && rd(AMB, "Rad1").move.from === "a1", "출발 파일 카드(Rad1)로 모호함이 풀리지 않음");
ok(rd("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1", "Kg1").ok && rd("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1", "Kg1").move.flags.includes("k"), "킹 + g1이 캐슬링으로 읽히지 않음");
ok(rd(START, DM_WILD + "f3").ok === false && rd(START, DM_WILD + "f3").reason === "ambiguous", "만능 카드 ?f3(Nf3·f3)가 모호함으로 판정되지 않음");
ok(rd(START, "N" + DM_WILD + "3").reason === "ambiguous" && rd(START, "Ng" + DM_WILD).ok === false, "만능 카드 해석 오류");
const PROMO = "8/4P3/8/8/8/8/k7/4K3 w - - 0 1";
ok(rd(PROMO, "e8").ok && rd(PROMO, "e8").move.promotion === "q", "승진이 자동 퀸이 아님");
const CAP = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";
{ const r = rd(CAP, "xd5"); ok(r.ok && r.bonus === 1 && r.move.captured === "p", "x 카드를 맞게 넣은 잡는 수에 보너스가 없음"); }
ok(rd(CAP, "xxd5").reason === "dup", "x 카드 두 장이 허용됨");

// ③ 둘 수 있는 수 = 그 카드로 실제로 읽히는 수
{
  const rng = dmRng(7);
  for (let g = 0; g < 40; g++) {
    const c = new Chess();
    for (let i = 0; i < 14 && !c.isGameOver(); i++) { const ms = c.moves(); c.move(ms[Math.floor(rng() * ms.length)]); }
    if (c.isGameOver()) continue;
    const hand = dmDraw({ hand: [], deck: dmNewDeck("p", rng), discard: [] }, DM_HAND, rng).hand;
    for (const p of dmPlayable(c, hand)) {
      const r = dmReadCombo(c, p.cards.map((x) => x.ch));
      if (!r.ok || r.move.from !== p.move.from || r.move.to !== p.move.to) { fails.push(`둘 수 있다고 한 수(${p.move.san})를 그 카드(${p.cards.map((x) => x.ch).join("")})로 읽지 못함: ${c.fen()}`); break; }
      if (new Set(p.cards.map((x) => x.id)).size !== p.cards.length || p.cards.some((x) => !hand.includes(x))) { fails.push("둘 수 있는 수가 손패에 없는 카드나 같은 카드를 두 번 씀"); break; }
    }
  }
  ok(dmPickCards([{ id: "a", ch: DM_WILD }, { id: "b", ch: "4" }], ["e", "4"]).map((x) => x.id).join() === "a,b", "만능 카드로 모자란 글자를 채우지 못함");
  ok(dmPickCards([{ id: "b", ch: "4" }], ["e", "4"]) === null, "모자란 글자가 있는데 카드를 만들 수 있다고 함");
  ok(dmPassFen(START).split(" ")[1] === "b", "교체(패스)가 차례를 넘기지 않음");
}

// ④ 봇끼리 한 판 — dmStep(봇 대전 화면·실시간 대전 서버가 함께 쓰는 한 차례 진행)으로. 카드·덱 수가 보존되고 수가 모두 합법, 반드시 끝난다.
//   (v0.8.7) dmStep이 남의 차례·손패에 없는 카드·중복을 거부하는지(교체 장수는 제한 없음)도 본다(서버 검증이 이 함수 하나라서).
let banCount = 0;
for (const [li, seed] of [[0, 1], [1, 2], [2, 3], [1, 4]]) {
  const rng = dmRng(seed);
  let st = dmInitState(rng), plies = 0, guard = 0, out = null;
  while (!out && guard++ < 500) {
    const side = new Chess(st.fen).turn(), other = side === "w" ? "b" : "w", P = st.piles[side];
    if (guard === 1) {
      ok(!dmStep(st, plies, other, "swap", [st.piles[other].hand[0].id], rng).ok, "dmStep이 남의 차례 동작을 받음");
      ok(!dmStep(st, plies, side, "play", [st.piles[other].hand[0].id], rng).ok, "dmStep이 상대 카드를 받음");
      ok(!dmStep(st, plies, side, "swap", [P.hand[0].id, P.hand[0].id], rng).ok, "dmStep이 같은 카드 두 번을 받음");
      ok(dmStep(st, plies, side, "swap", P.hand.map((c) => c.id), rng).ok, "(교체 장수 제한 없음) dmStep이 손패 전부 교체를 거부");
    }
    const myBan = dmBanFor(st, side);
    const turn = dmBotTurn(st.fen, P.hand, DM_BOT_LEVELS[li], rng, { plies, banned: myBan, banUsed: !!(st.piles.bans && st.piles.bans[other]) });
    const r = dmStep(st, plies, side, turn.kind, turn.cards.map((x) => x.id), rng);
    if (!r.ok) { fails.push(`봇 동작(${turn.kind} ${turn.move ? turn.move.san : ""})을 dmStep이 거부: ${r.error}`); break; }
    if (turn.kind === "play" && (r.move.from !== turn.move.from || r.move.to !== turn.move.to)) { fails.push(`봇 수 ${turn.move.san}를 그 카드로 읽지 못함`); break; }
    if (turn.kind === "ban") { banCount++; if (r.turn || new Chess(r.state.fen).turn() !== side || !r.state.piles.bans[other]) { fails.push("금지 카드가 차례를 넘기거나 금지를 걸지 않음"); break; } }
    if (r.turn && myBan && r.turn.cards.some((c) => myBan.includes(c))) { fails.push("금지된 글자로 수를 둠: " + r.turn.san); break; }
    if (r.turn && r.state.piles.bans && r.state.piles.bans[side]) { fails.push("수를 둔 뒤에도 내게 걸린 금지가 남음"); break; }
    if (r.turn) plies++;
    if (r.turn && r.turn.k !== "play") { fails.push("패스 차례가 생김(v0.8.7: 교체는 차례를 넘기지 않음)"); break; }
    if (turn.kind === "swap" && !r.outcome && r.state.swaps >= DM_SWAPS_PER_TURN && dmStep(r.state, plies, side, "swap", [r.state.piles[side].hand[0].id], rng).ok) { fails.push("한 차례에 교체를 3번 할 수 있음"); break; }
    st = r.state; out = r.outcome;
    const total = (s) => st.piles[s].hand.length + st.piles[s].deck.length + st.piles[s].discard.length;
    if (total("w") !== DM_DECK_SIZE || total("b") !== DM_DECK_SIZE) { fails.push("카드 수가 덱 장수에서 바뀜(손패+덱+버린 더미)"); break; }
  }
  ok(!!out, `봇끼리 대국(난이도 ${li}, 시드 ${seed})이 500번 동작 안에 끝나지 않음`);
}
ok(banCount > 0, "봇끼리 4판에서 금지 카드를 한 번도 쓰지 않음");

// ④-2 (v0.8.7) 패스 없음: 교체를 다 쓰고도 둘 수 있는 수가 없으면 — 체크가 아니면 무승부, 체크 중이면 패배
{
  const mk = (ch, n, tag) => Array.from({ length: n }, (_, i) => ({ id: tag + ch + i, ch }));
  const stuck = (fen, side) => {
    const P = { hand: mk("a", 8, "h"), deck: mk("1", 20, "d"), discard: [] }, other = { hand: [], deck: [], discard: [] };
    const st = { fen, swaps: DM_SWAPS_PER_TURN - 1, piles: side === "w" ? { w: P, b: other } : { w: other, b: P } };
    return dmStep(st, 30, side, "swap", P.hand.slice(0, 3).map((c) => c.id), dmRng(5));
  };
  const chk = stuck("7k/8/8/8/8/8/8/K6R b - - 0 1", "b");   // 흑 킹이 h파일 룩에 체크, 손패·덱으로 Kg8·Kg7을 못 만듦
  ok(chk.ok && chk.outcome && chk.outcome.reason === "nomove_check" && chk.outcome.winner === "w", "체크 중 교체를 다 써도 못 두는데 패배가 아님");
  const quiet = stuck("7k/8/8/8/8/8/8/K6R w - - 0 1", "w");
  ok(quiet.ok && quiet.outcome && quiet.outcome.reason === "nomove" && quiet.outcome.winner === null, "교체를 다 써도 못 두는데 무승부가 아님");
  const first = (() => { const P = { hand: mk("a", 8, "h"), deck: mk("1", 20, "d"), discard: [] }; return dmStep({ fen: "7k/8/8/8/8/8/8/K6R w - - 0 1", swaps: 0, piles: { w: P, b: { hand: [], deck: [], discard: [] } } }, 30, "w", "swap", [P.hand[0].id], dmRng(5)); })();
  ok(first.ok && !first.outcome && first.state.swaps === 1 && first.state.fen.split(" ")[1] === "w", "첫 교체가 차례를 넘기거나 대국을 끝냄");
  // (BUG-273) 지는 쪽이 마지막 교체를 1장만 해서(둘 수 있는 카드는 덱 깊숙이) 무승부로 끝내지 못한다 — 내 카드 전부에서 수를 만들어 손패에 넣는다
  {
    const P = { hand: mk("K", 8, "h"), deck: [...mk("1", 30, "d"), { id: "E", ch: "e" }, { id: "F", ch: "4" }], discard: [] };
    const r = dmStep({ fen: START, swaps: DM_SWAPS_PER_TURN - 1, piles: { w: P, b: { hand: [], deck: [], discard: [] } } }, 30, "w", "swap", [P.hand[0].id], dmRng(8));
    const tot = r.ok ? r.state.piles.w.hand.length + r.state.piles.w.deck.length + r.state.piles.w.discard.length : 0;
    ok(r.ok && !r.outcome && dmPlayable(new Chess(START), r.state.piles.w.hand).length > 0 && tot === 40 && r.state.piles.w.hand.length === 8,
      "(BUG-273) 마지막 교체 1장으로 둘 수 있는 수가 없는 손패를 만들어 대국을 무승부로 끝낼 수 있음(또는 카드 수가 바뀜)");
  }
  // 마지막 교체는 버린 더미까지 써서 둘 수 있는 수를 꼭 만든다(카드가 있으면)
  const P = { hand: mk("a", 8, "h"), deck: mk("1", 10, "d"), discard: [{ id: "K1", ch: "K" }, { id: "b2", ch: "b" }, { id: "x2", ch: "2" }] };
  const last = dmStep({ fen: "7k/8/8/8/8/8/8/K6R w - - 0 1", swaps: DM_SWAPS_PER_TURN - 1, piles: { w: P, b: { hand: [], deck: [], discard: [] } } }, 30, "w", "swap", P.hand.slice(0, 3).map((c) => c.id), dmRng(5));
  ok(last.ok && !last.outcome && dmPlayable(new Chess(last.state.fen), last.state.piles.w.hand).length > 0, "마지막 교체가 버린 더미의 카드로 둘 수 있는 수를 만들지 않음");
}

// ④-3 (사용자 요청) 엔드게임 카드 규칙 + 금지 카드
{
  // 엔드게임 ① 통과한 폰: 백 e폰(앞·옆 파일에 흑 폰 없음) → e·8 카드가 잘 나온다
  const EG = "4k3/8/8/8/4P3/8/6p1/R3K3 w - - 0 40";
  ok(dmPhase(EG, 40) === "endgame" && [...dmPassedFiles(EG, "w")].join() === "e" && [...dmPassedFiles(EG, "b")].join() === "g", "통과한 폰 판정 오류");
  let promo = 0, promoBase = 0, kings = 0, wilds = 0, wildsMid = 0, N = 60;
  for (let i = 0; i < N; i++) {
    const rng = dmRng(1500 + i);
    const d = dmDraw({ hand: [], deck: dmNewDeck("E" + i, rng), discard: [] }, 8, rng, { fen: EG, color: "w", plies: 40 });
    promo += d.hand.filter((c) => c.ch === "e" || c.ch === "8").length;
    if (d.hand.some((c) => c.ch === "K")) kings++;
    const big = dmDraw({ hand: [], deck: dmNewDeck("W" + i, rng), discard: [] }, 30, rng, { fen: EG, color: "w", plies: 40 });
    wilds += big.hand.filter((c) => c.ch === DM_WILD).length;
    const MG = "r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R2QK2R w - - 0 30";
    const mid = dmDraw({ hand: [], deck: dmNewDeck("W" + i, rng), discard: [] }, 30, rng, { fen: MG, color: "w", plies: 40 });
    wildsMid += mid.hand.filter((c) => c.ch === DM_WILD).length;
    const base = dmDraw({ hand: [], deck: dmNewDeck("E" + i, rng), discard: [] }, 8, rng, { fen: MG, color: "w", plies: 40 });
    promoBase += base.hand.filter((c) => c.ch === "e" || c.ch === "8").length;
  }
  ok(kings === N, `엔드게임 손패에 K 카드가 늘 들어오지 않음(${kings}/${N})`);
  ok(promo > promoBase * 1.3, `엔드게임에 통과한 폰의 파일·승진 줄 카드가 더 잘 나오지 않음(${promo} 대 미들게임 ${promoBase})`);
  ok(wilds >= wildsMid, `엔드게임 만능 카드가 미들게임보다 적음(${wilds} 대 ${wildsMid})`);

  // 금지 카드 조합 규칙
  ok(dmBanSize("opening") === 0 && dmBanSize("middlegame") === 1 && dmBanSize("endgame") === 2, "금지 카드 장수 규칙 오류");
  ok(dmReadBan([DM_BAN, "e"], "opening").reason === "ban_phase" && dmReadBan([DM_BAN, "e"], "middlegame").ok && dmReadBan([DM_BAN, "e", "4"], "middlegame").reason === "ban_count"
    && dmReadBan([DM_BAN, "e", "4"], "endgame").ok && dmReadBan([DM_BAN, "e"], "endgame").reason === "ban_count" && dmReadBan([DM_BAN, "x"], "middlegame").reason === "ban_kind"
    && dmReadBan([DM_BAN, DM_WILD], "middlegame").reason === "ban_kind" && dmReadBan([DM_BAN, "e"], "middlegame", true).reason === "ban_used" && dmReadBan([DM_BAN, "e", "e"], "endgame").reason === "dup", "금지 카드 조합 읽기 오류");
  // dmStep: 금지는 차례를 넘기지 않고, 상대는 다음 수에 그 글자를 못 쓰고(만능 카드로도), 수를 두면 풀린다
  const MF = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 30";
  const W = { hand: [{ id: "B1", ch: DM_BAN }, { id: "N1", ch: "N" }, { id: "c1", ch: "c" }, { id: "33", ch: "3" }, { id: "b1", ch: "b" }, { id: "51", ch: "5" }, { id: "x1", ch: "f" }, { id: "y1", ch: "1" }], deck: dmNewDeck("bw", dmRng(2)).filter((c) => c.ch !== DM_BAN), discard: [] };
  const Bk = { hand: [{ id: "n2", ch: "N" }, { id: "f2", ch: "f" }, { id: "62", ch: "6" }, { id: "w2", ch: DM_WILD }, { id: "a2", ch: "a" }, { id: "d2", ch: "d" }, { id: "42", ch: "4" }, { id: "g2", ch: "g" }], deck: dmNewDeck("bb", dmRng(3)), discard: [] };
  const st0 = { fen: MF, swaps: 0, piles: { w: W, b: Bk } };
  const b1 = dmStep(st0, 30, "w", "ban", ["B1", "N1"], dmRng(4));
  ok(b1.ok && !b1.turn && b1.state.fen === MF && b1.state.piles.bans.b.join() === "N" && b1.state.piles.w.hand.length === 8, "금지 카드가 차례를 넘기거나 금지를 걸지 않음(또는 손패를 채우지 않음)");
  const again = b1.state.piles.w.hand.find((c) => c.ch === DM_BAN);
  if (again) ok(dmStep(b1.state, 30, "w", "ban", [again.id, b1.state.piles.w.hand.find((c) => dmCardKind(c.ch) === "file").id], dmRng(4)).error === "ban_used", "한 차례에 금지 카드를 두 번 냄");
  const p1 = dmStep(b1.state, 30, "w", "play", ["c1", "33"], dmRng(5));   // c3
  ok(p1.ok && p1.turn && p1.state.piles.bans.b.join() === "N", "금지를 건 쪽이 수를 두자 금지가 풀림");
  ok(dmStep(p1.state, 31, "b", "play", ["n2", "f2", "62"], dmRng(6)).error === "banned", "금지된 N 카드로 수를 둠");
  ok(dmStep(p1.state, 31, "b", "play", ["w2", "f2", "62"], dmRng(6)).ok === false, "금지된 글자를 만능 카드로 채워 수를 둠");
  ok(!dmPlayable(new Chess(p1.state.fen), p1.state.piles.b.hand, dmBanFor(p1.state, "b")).some((x) => x.move.piece === "n"), "금지 중에 나이트 수가 둘 수 있는 수로 나옴");
  const p2 = dmStep(p1.state, 31, "b", "play", ["d2", "62"], dmRng(6));   // d6
  ok(p2.ok && !p2.state.piles.bans.b, "금지당한 쪽이 수를 둔 뒤에도 금지가 남음");
  // 금지 글자를 빼면 둘 수 있는 수가 없으면 금지가 풀린다(금지로 상대를 "둘 수 없음"에 몰 수 없음)
  const lone = { fen: "7k/8/8/8/8/8/8/K6R b - - 0 50", swaps: 0, piles: { w: { hand: [], deck: [], discard: [] }, b: { hand: [], deck: [], discard: [] }, bans: { b: ["K"] } } };
  ok(dmBanFor(lone, "b") === null, "둘 수 있는 수가 킹 수뿐인데 K 금지가 풀리지 않음");
}

// ⑤ (v0.8.9, 사용자 요청) 오프닝 손패 구성은 늘 같다 — 이론 2·기물 2·파일 2·랭크 2. 처음 손패, 수를 둔 뒤, 손패 전부 교체를 세 번 거듭해도, 몇 장만 바꿔도.
{
  const mix = (hand) => { const m = {}; for (const c of hand) { const k = dmCardKind(c.ch); m[k] = (m[k] || 0) + 1; } return Object.keys(m).sort().map((k) => k + m[k]).join(" "); };
  const WANT = Object.keys(DM_OPENING_MIX).sort().map((k) => k + DM_OPENING_MIX[k]).join(" ");
  ok(Object.values(DM_OPENING_MIX).reduce((a, b) => a + b, 0) === DM_HAND && DM_OPENING_MIX.book === 2, "오프닝 구성 합이 손패 장수와 다르거나 이론 카드가 2장이 아님");
  let turns = 0, stuck = 0;
  for (let i = 0; i < 12 && !fails.length; i++) {
    const rng = dmRng(4000 + i); let st = dmInitState(rng), plies = 0;
    for (const c of ["w", "b"]) ok(mix(st.piles[c].hand) === WANT, "처음 손패 구성이 다름: " + mix(st.piles[c].hand));
    while (plies < DM_OPENING_PLIES - 1) {
      const side = new Chess(st.fen).turn();
      if (dmPhase(st.fen, plies) !== "opening") break;
      if (!dmPlayable(new Chess(st.fen), st.piles[side].hand).length) stuck++;
      turns++;
      const swaps = (i + plies) % 4;   // 0~3번: 전부 교체 또는 일부 교체
      let end = false;
      for (let k = 0; k < swaps; k++) {
        const h = st.piles[side].hand, ids = (i % 2 ? h : h.slice(0, 1 + (k + plies) % 7)).map((c) => c.id);
        const r = dmStep(st, plies, side, "swap", ids, rng);
        if (!r.ok || r.outcome) { fails.push("오프닝 교체 실패: " + (r.error || r.outcome.reason)); end = true; break; }
        st = r.state;
        if (mix(st.piles[side].hand) !== WANT) { fails.push(`오프닝 교체 ${ids.length}장 뒤 손패 구성이 다름: ${mix(st.piles[side].hand)}`); end = true; break; }
      }
      if (end) break;
      const ps = dmPlayable(new Chess(st.fen), st.piles[side].hand);
      if (!ps.length) { const r = dmStep(st, plies, side, "swap", [st.piles[side].hand[0].id], rng); if (r.ok) { st = r.state; continue; } break; }
      const p = ps[Math.floor(rng() * ps.length)], r = dmStep(st, plies, side, "play", p.cards.map((c) => c.id), rng);
      if (!r.ok || r.outcome) break;
      st = r.state; plies++;
      if (dmPhase(st.fen, plies) === "opening") for (const c of ["w", "b"]) if (mix(st.piles[c].hand) !== WANT) { fails.push("수를 둔 뒤 손패 구성이 다름: " + mix(st.piles[c].hand)); plies = 99; }
    }
  }
  ok(turns > 150 && stuck / turns < 0.05, `오프닝에 손패로 둘 수 없는 차례가 많음(${stuck}/${turns})`);
}

// ⑦ 둘 수 있는 차례 비율 — 무작위 포지션에서 손패(+ 무료 교체 한 번)로 수를 만들 수 없는 비율이 20% 아래(덱 구성이 바뀌어 게임이 막히지 않게)
{
  const rng = dmRng(9), fens = [];
  for (let g = 0; g < 30; g++) { const c = new Chess(); for (let i = 0; i < 30 && !c.isGameOver(); i++) { if (i % 3 === 0) fens.push(c.fen()); const ms = c.moves(); c.move(ms[Math.floor(rng() * ms.length)]); } }
  let stuck = 0, n = 0;
  for (const f of fens) for (let k = 0; k < 3; k++) {
    const c = new Chess(f), color = c.turn();
    // (v0.8.7) 실제 대국처럼 포지션에 맞춰 뽑는다(오프닝 뒤: 이론 카드는 안 나오고 숫자는 갈 수 있는 줄만)
    const first = dmDraw({ hand: [], deck: dmNewDeck("s", rng), discard: [] }, DM_HAND, rng, { fen: f, color, plies: 30 });
    let hand = first.hand, rest = dmDraw({ hand: [], deck: first.deck, discard: [] }, 3, rng, { fen: f, color, plies: 30 }).hand;
    n++;
    if (dmPlayable(c, hand).length) continue;
    const t = dmBotTurn(f, hand, DM_BOT_LEVELS[0], rng); const ids = new Set(t.cards.map((x) => x.id));
    hand = [...hand.filter((x) => !ids.has(x.id)), ...rest.slice(0, t.cards.length)];
    if (!dmPlayable(c, hand).length) stuck++;
  }
  ok(stuck / n < 0.2, `무료 교체 뒤에도 둘 수 없는 차례가 ${(100 * stuck / n).toFixed(1)}%(20% 미만이어야 함)`);
  ok(DM_SWAPS_PER_TURN === 3 && dmSwapsLeft(0) === 3 && dmSwapsLeft(2) === 1 && dmSwapsLeft(3) === 0, "교체 횟수 규칙(차례마다 3번) 오류");
}

// ⑧ 이론 카드·숫자 카드 조절
{
  ok(buildDeckmateBook(SNAP.tree) === DM_BOOK_DATA, "src/data/deckmateBook.js가 오프닝 스냅샷과 어긋남 — node scripts/build-deckmate-book.mjs로 다시 만드세요");
  ok(["e4", "d4", "Nf3", "c4"].every((m) => dmBookMoves(START).includes(m)) && dmBookMoves(START).indexOf("e4") < 3, "시작 포지션의 이론 수(e4·d4·Nf3·c4)를 못 찾음");
  ok(rd(START, "").reason === "empty", "빈 카드 판정 오류");
  const bk = (fen, chs) => dmReadCombo(new Chess(fen), chs);
  ok(bk(START, ["@e4"]).ok && bk(START, ["@e4"]).move.san === "e4", "이론 카드 한 장(e4)으로 수를 못 둠");
  ok(bk(START, ["@e4", "e"]).reason === "book" && bk(START, ["@e4", "@d4"]).reason === "book", "이론 카드에 글자 카드나 다른 이론 카드를 섞어도 읽힘");
  ok(bk(START, ["@Nf6"]).reason === "book_gone" && bk(START, ["@"]).reason === "book_gone", "둘 수 없는 이론 수가 읽힘");
  const SC = "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2";
  ok(bk(SC, ["@exd5", "x"]).ok && bk(SC, ["@exd5", "x"]).bonus === 1 && bk(SC, ["@e5", "x"]).reason === "x", "이론 카드 + x 기호 규칙 오류");
  const W = new Set(), B = new Set(); let bookW = 0, bookB = 0, wSanOk = true, bAssigned = 0, nAfter = 0, bookAfter = 0;
  for (let i = 0; i < 60; i++) {
    const rng = dmRng(300 + i), st = dmInitState(rng);
    for (const c of st.piles.w.hand) { if (dmCardKind(c.ch) === "rank") W.add(c.ch); if (dmCardKind(c.ch) === "book") { bookW++; if (!dmBookMoves(START).includes(dmBookSan(c.ch))) wSanOk = false; } }
    for (const c of st.piles.b.hand) { if (dmCardKind(c.ch) === "rank") B.add(c.ch); if (dmCardKind(c.ch) === "book") { bookB++; if (dmBookSan(c.ch)) wSanOk = false; } }
    // 백이 한 수 두면 흑의 이론 카드가 흑 차례 포지션의 수로 정해진다
    const p = dmPlayable(new Chess(st.fen), st.piles.w.hand)[0];
    const r = dmStep(st, 0, "w", "play", p.cards.map((x) => x.id), rng);
    const bb = r.state.piles.b.hand.filter((c) => dmCardKind(c.ch) === "book");
    if (bb.length && bb.every((c) => bk(r.state.fen, [c.ch]).ok)) bAssigned++;
    // 오프닝이 지나면 이론 카드는 새로 뽑히지 않는다
    const late = dmDraw({ hand: [], deck: dmNewDeck("L", rng), discard: [] }, DM_HAND, rng, { fen: START, color: "w", plies: DM_OPENING_PLIES });
    nAfter++; if (late.hand.some((c) => dmCardKind(c.ch) === "book")) bookAfter++;
  }
  // (사용자 요청) 움직일 수 없는 기물 카드는 안 나온다 — 처음 손패의 기물 카드는 나이트뿐
  {
    const pcs = new Set();
    for (let i = 0; i < 60; i++) { const st = dmInitState(dmRng(900 + i)); for (const side of ["w", "b"]) for (const c of st.piles[side].hand) if (dmCardKind(c.ch) === "piece") pcs.add(c.ch); }
    ok([...pcs].every((ch) => ch === "N") && pcs.has("N"), "처음 손패에 움직일 수 없는 기물 카드가 나옴: " + [...pcs].join(""));
    const KN = dmDraw({ hand: [], deck: dmNewDeck("P", dmRng(6)), discard: [] }, 30, dmRng(6), { fen: "7k/8/8/8/8/8/8/K5N1 w - - 0 1", color: "w", plies: 40 });
    ok(KN.hand.filter((c) => dmCardKind(c.ch) === "piece").every((c) => "KN".includes(c.ch)), "킹·나이트만 있는데 다른 기물 카드가 나옴");
  }
  ok([...W].every((ch) => "345".includes(ch)) && W.size >= 2, "처음 백 손패의 숫자 카드가 3~5가 아님: " + [...W].sort().join(""));
  ok([...B].every((ch) => "456".includes(ch)) && B.size >= 2, "처음 흑 손패의 숫자 카드가 4~6이 아님: " + [...B].sort().join(""));
  ok(bookW === 60 * DM_BOOK_HOLD && bookB === 60 * DM_BOOK_HOLD, "처음 손패에 이론 카드가 꼭 2장 들어오지 않음");
  ok(wSanOk, "처음 백 이론 카드가 시작 포지션의 이론 수가 아니거나, 흑 이론 카드가 백이 두기 전에 정해짐");
  ok(bAssigned === 60, `백이 둔 뒤 흑 이론 카드가 흑 차례의 둘 수 있는 수로 정해지지 않음(${bAssigned}/60)`);
  ok(bookAfter === 0, "오프닝이 지났는데 이론 카드가 뽑힘");
  // (사용자 요청) 게임 단계 — 오프닝/미들게임/엔드게임, x·+는 미들게임부터, 이론 카드는 2장까지·오프닝에만
  {
    ok(dmPhase(START, 0) === "opening" && dmPhase(START, DM_OPENING_PLIES - 1) === "opening" && dmPhase(START, DM_OPENING_PLIES) === "middlegame"
      && dmPhase("4k3/pppp4/8/8/8/8/PPPP4/R3K2R w - - 0 1", 5) === "endgame" && dmPhase("r2qk2r/8/8/8/8/8/8/R2QK2R w - - 0 1", 40) === "middlegame", "게임 단계(dmPhase) 판정 오류");
    let symOpen = 0, symMid = 0, bookOver = 0;
    for (let i = 0; i < 40; i++) {
      const rng = dmRng(1200 + i);
      const op = dmDraw({ hand: [], deck: dmNewDeck("O" + i, rng), discard: [] }, 20, rng, { fen: START, color: "w", plies: 4 });
      symOpen += op.hand.filter((c) => dmCardKind(c.ch) === "sym").length;
      if (op.hand.filter((c) => dmCardKind(c.ch) === "book").length > DM_BOOK_HOLD) bookOver++;
      const mid = dmDraw({ hand: [], deck: dmNewDeck("M" + i, rng), discard: [] }, 20, rng, { fen: START, color: "w", plies: DM_OPENING_PLIES + 2 });
      symMid += mid.hand.filter((c) => dmCardKind(c.ch) === "sym").length;
    }
    ok(symOpen === 0, `오프닝에 x·+ 카드가 뽑힘(${symOpen}장)`);
    ok(symMid > 0, "미들게임에 x·+ 카드가 전혀 안 뽑힘");
    ok(bookOver === 0, `손패에 이론 카드가 ${DM_BOOK_HOLD}장을 넘게 뽑힘`);
    // (사용자 요청) 금지 카드는 덜 나오게: 손패 1장까지, 한 번 뽑을 때 20% 확률
    let banOver = 0, banDraws = 0;
    for (let i = 0; i < 200; i++) {
      const rng = dmRng(1700 + i);
      const d = dmDraw({ hand: [], deck: dmNewDeck("Q" + i, rng), discard: [] }, 8, rng, { fen: START, color: "w", plies: DM_OPENING_PLIES + 2 });
      const n = d.hand.filter((c) => c.ch === DM_BAN).length;
      if (n > 1) banOver++; if (n) banDraws++;
    }
    ok(banOver === 0, "손패에 금지 카드가 2장 이상 뽑힘");
    ok(banDraws > 10 && banDraws < 90, `금지 카드가 뽑히는 비율이 이상함(8장 뽑기 200번 중 ${banDraws}번)`);
    // 오프닝이 끝나면 손패의 이론 카드는 버린 더미로, 그만큼 새 카드가 들어온다(카드 수 보존)
    const hand = [{ id: "b1", ch: "@e4" }, { id: "b2", ch: "@" }, ...Array.from({ length: 6 }, (_, k) => ({ id: "n" + k, ch: "N" }))];
    const after = dmDraw({ hand, deck: dmNewDeck("Z", dmRng(3)).filter((c) => c.ch !== DM_BOOK), discard: [] }, 8, dmRng(3), { fen: START, color: "w", plies: DM_OPENING_PLIES });
    ok(after.hand.length === 8 && !after.hand.some((c) => dmCardKind(c.ch) === "book") && after.discard.filter((c) => c.ch === DM_BOOK).length === 2, "오프닝이 끝났는데 손패에 이론 카드가 남음");
  }
  // 정해진 수를 더 둘 수 없으면 내 차례에 다시 정해지고, 오프닝이 지나면 빈 카드가 된다
  const re = dmRefreshBooks([{ id: "z", ch: "@Nf6" }], START, "w", 2, dmRng(1));
  ok(bk(START, [re[0].ch]).ok, "둘 수 없게 된 이론 카드가 내 차례에 새 수로 바뀌지 않음");
  ok(dmRefreshBooks([{ id: "z", ch: "@Nf6" }], START, "w", DM_OPENING_PLIES, dmRng(1))[0].ch === DM_BOOK, "오프닝이 지났는데 이론 카드에 새 수가 정해짐");
  ok(dmRefreshBooks([{ id: "z", ch: "@Nf6" }], START, "b", 2, dmRng(1))[0].ch === "@Nf6", "상대 차례인데 이론 카드가 바뀜");
  // 숫자 카드는 갈 수 있는 줄만(오프닝 뒤) — 킹 a1(a2·b1·b2)·나이트 g1(e2·f3·h3)뿐이면 1~3만 나온다
  const KR = "7k/8/8/8/8/8/8/K5N1 w - - 0 1";
  const late = dmDraw({ hand: [], deck: dmNewDeck("K", dmRng(4)), discard: [] }, 30, dmRng(4), { fen: KR, color: "w", plies: 40 });
  ok(!late.hand.some((c) => "45678".includes(c.ch) && dmCardKind(c.ch) === "rank") && late.hand.some((c) => dmCardKind(c.ch) === "rank"), "갈 수 없는 줄(4~8)의 숫자 카드가 뽑히거나 숫자 카드가 아예 안 나옴");
}

// ⑨ 교체 보정 — 무작위 대국 포지션에서 봇이 고른 카드를 무료 교체한 뒤, 손패로 "나쁘지 않은 수"를 둘 수 있는 비율이 50% 이상
//  (보정 전 덱 그대로 뽑으면 약 19%). 판정은 빨라야 한다(교체마다 서버가 돈다): 평균 30ms 미만.
{
  ok(dmDecentMoves("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1")[0].move.san === "Rd8#", "메이트시키는 수가 나쁘지 않은 수 1순위가 아님");
  ok(dmDecentMoves("rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3").map((d) => d.move.san).join() === "Nxh4", "공짜 퀸(Nxh4)을 두고 다른 수도 나쁘지 않다고 봄");
  const rng = dmRng(77); let n = 0, good = 0, ms = 0, calls = 0;
  for (let g = 0; g < 12; g++) {
    const c = new Chess(); for (let i = 0; i < 24 && !c.isGameOver(); i++) { const mv = c.moves(); c.move(mv[Math.floor(rng() * mv.length)]); }
    if (c.isGameOver()) continue;
    const fen = c.fen(), color = c.turn();
    for (let k = 0; k < 4; k++) {
      const st = { fen, swaps: 0, piles: { w: null, b: null } };
      const pile = dmDraw({ hand: [], deck: dmNewDeck(color, rng), discard: [] }, DM_HAND, rng, { fen, color, plies: 30 });
      st.piles[color] = pile; st.piles[color === "w" ? "b" : "w"] = { hand: [], deck: [], discard: [] };
      const bot = dmBotTurn(fen, pile.hand, DM_BOT_LEVELS[0], rng);
      const swapIds = (bot.kind === "swap" ? bot.cards : pile.hand.slice(0, 3)).map((x) => x.id);
      const t0 = performance.now();
      const r = dmStep(st, 30, color, "swap", swapIds, rng);
      ms += performance.now() - t0; calls++;
      if (!r.ok) { fails.push("교체 실패 " + r.error); continue; }
      n++;
      const dec = new Set(dmDecentMoves(fen).map((d) => d.move.from + d.move.to));
      if (dmPlayable(new Chess(fen), r.state.piles[color].hand).some((p) => dec.has(p.move.from + p.move.to))) good++;
    }
  }
  ok(n >= 30 && good / n >= 0.5, `무료 교체 뒤 나쁘지 않은 수를 둘 수 있는 비율 ${(100 * good / n).toFixed(0)}%(50% 이상이어야 함)`);
  // (BUG-274) 시간 검사는 빌드 기계 속도에 흔들리지 않게 — 30ms 넘으면 경고만, 150ms(예전 0.2초짜리 판정 같은 큰 퇴행)를 넘을 때만 실패.
  //  예전엔 30ms 미만이어야 통과였는데, 이 컨테이너에서 18ms인 계산이 더 느린 Vercel 빌드 기계에서 30ms를 넘어 배포가 들쭉날쭉 실패했다.
  const avg = ms / calls;
  if (avg >= 30) console.warn(`⚠ check-deckmate: 교체 한 번 계산이 평균 ${avg.toFixed(1)}ms(목표 30ms 미만, 빌드 기계가 느리면 넘을 수 있음)`);
  ok(avg < 150, `교체 한 번 계산이 평균 ${avg.toFixed(1)}ms(150ms 미만이어야 함 — 큰 성능 퇴행)`);
  ok(DM_ASSIST_P > 0.5 && DM_ASSIST_P < 1, "교체 보정 확률은 확률이어야 함(0.5~1 사이, 늘 보장하면 카드 운이 사라짐)");
  // 보정은 남긴 카드로 이미 둘 수 있으면 덱을 건드리지 않고, 교체한 장수보다 많이 뽑지 않는다
  const START2 = new Chess().fen();
  ok(dmAssistPick(START2, [{ id: "e", ch: "e" }, { id: "4", ch: "4" }], dmNewDeck("w", rng), 1, rng).length === 0, "이미 둘 수 있는 손패(e4)인데 보정이 카드를 더 고름");
  const pick = dmAssistPick(START2, [{ id: "Q", ch: "Q" }], dmNewDeck("w", rng), 2, rng);
  ok(Array.isArray(pick) && pick.length <= 2 && pick.length > 0, "교체 2장 보정이 1~2장을 고르지 않음");
}

// ⑥ 화면 연결
{
  // (v0.8.7 BUG-264) 손패 부채꼴 간격은 실제 손패 칸 폭(fanRef)으로 — 고정 폭 기준이면 좁은 화면에서 카드가 넘친다
  const dm = readFileSync(new URL("../src/app/deckmate.jsx", import.meta.url), "utf8");
  const area = dm.slice(dm.indexOf("function DmHandArea("), dm.indexOf("function DmButton("));
  ok(/useBoxSize\(/.test(area) && /ref=\{fanRef\}/.test(area) && /fan\.w/.test(area), "손패 카드 간격이 손패 칸의 실제 폭을 재지 않음(BUG-264: 좁은 화면에서 넘침)");
  ok(!/\b520 \/ Math\.max/.test(area), "손패 카드 간격이 고정 폭(520px) 기준으로 돌아감(BUG-264)");
  // (v0.8.7) 카드를 놓는 빈칸(DeckCardSlot)이 보이고, 만드는 중인 기보는 오류 대신 안내(BUG-272)
  ok(/<DeckCardSlot active=/.test(area) && /aria-label=\{t\("카드를 놓는 칸"\)\}/.test(area), "기보 슬롯이 카드 모양 빈칸(DeckCardSlot)으로 그려지지 않음");
  // (BUG-299) 금지 카드 조합은 ok여도 수(move)가 없다 — 보드 미리보기는 previewOf 하나로만(move를 바로 읽으면 화면이 멈춘다)
  ok(/const previewOf = [^\n]*read\.ok && read\.move \?/.test(dm) && (dm.match(/<DmBoard [^\n]*preview=\{previewOf\(/g) || []).length === (dm.match(/<DmBoard /g) || []).length, "(BUG-299) 보드 미리보기가 previewOf를 거치지 않음 — 금지 카드를 고르면 화면이 멈춘다");
  // (v0.8.9) 가능한 수 보기·한 기기로 둘이
  ok(/data-dm-hint=/.test(dm) && (dm.match(/hint=\{hint\}/g) || []).length >= 2, "가능한 수 보기 버튼이 봇 대전·실시간 대전에 연결되지 않음");
  ok(/local=\{mode === "local"\}/.test(dm) && /rotate: flips \* 180/.test(dm) && !/PUZZLE_PATH|dmRushHand/.test(dm), "한 기기로 둘이 두는 모드(화면 회전)가 없거나 메이트 러시가 남음");
  ok(/const building = [^;]*read\.reason === "form"/.test(area) && /building \? t\("이어서 도착 칸 카드를 고르세요"\)/.test(area), "(BUG-272) 만드는 중인 기보(B, Bd)에 빨간 오류가 뜸");
}
{
  const play = readFileSync(new URL("../src/app/play.jsx", import.meta.url), "utf8");
  ok(/const DeckmateScreen = lazy\(\(\) => import\("\.\/deckmate\.jsx"\)\)/.test(play), "플레이 탭이 데크메이트 화면(deckmate.jsx)을 지연 로딩하지 않음");
  ok(/<DeckmateButton [^>]*onClick=/.test(play) && !/출시 예정"\)\}/.test(play.slice(play.indexOf("function DeckmateButton("), play.indexOf("function DeckmateButton(") + 3000)), "데크메이트 블록이 아직 출시 예정(누를 수 없음)");
  // (v0.8.7) 실시간 대전 출시 — 로비가 준비 중으로 막히지 않고, 서버 검증 경로(API dm_*·비공개 상태표·참가자 전용 view)와 시계·기권·재접속이 연결돼 있다.
  const hub = play.slice(play.indexOf("function DeckmateHub("), play.indexOf("function DeckmateHub(") + 2500);
  ok(!/pvpSoon/.test(hub), "데크메이트 로비가 실시간 대전을 아직 준비 중으로 막음");
  ok(/mode="pvp"/.test(play) && /forfeitRpc="deckmate_forfeit"/.test(hub) && /initialGame=\{initialGame\}/.test(hub), "데크메이트 로비에 실시간 대전 화면·기권·재접속(initialGame)이 연결되지 않음");
  ok(/MG_TIME_CONTROL = \{ deckmate: "300-5" \}/.test(play), "데크메이트 대전 시계(300-5)가 매칭·도전장에 쓰이지 않음");
  const sql = readFileSync(new URL("../supabase-setup.sql", import.meta.url), "utf8");
  ok(/revoke all on public\.deckmate_games from anon, authenticated;/.test(sql), "deckmate_games(덱·손패)가 브라우저 역할에 막혀 있지 않음");
  ok(/'deckmate_view', 'deckmate_forfeit',/.test(sql) && !/'deckmate_commit'|'deckmate_init'/.test(sql.slice(sql.indexOf("do $acl$"))), "deckmate_view·forfeit만 로그인 허용 목록에 있어야 함(commit·init은 서버 전용)");
  ok(/new\.game_type in \([^)]*'deckmate'/.test(sql), "데크메이트 대전 결과가 레이팅 트리거에 들어가지 않음");
  const api = readFileSync(new URL("../api/_lib/deckmate.js", import.meta.url), "utf8");
  ok(/dmStep\(/.test(api) && /cryptoRng/.test(api) && /deckmate_commit/.test(api), "데크메이트 서버가 dmStep·crypto 난수·deckmate_commit을 쓰지 않음");
  const dm = readFileSync(new URL("../src/app/deckmate.jsx", import.meta.url), "utf8");
  ok(/dmStep\(/.test(dm.slice(dm.indexOf("export function DeckmateBotGame"), dm.indexOf("export function DeckmatePvpGame"))), "봇 대전이 서버와 같은 dmStep을 쓰지 않음(규칙이 갈라짐)");
}

if (fails.length) { console.error("✘ check-deckmate:\n  " + fails.slice(0, 30).join("\n  ")); process.exit(1); }
console.log("✔ check-deckmate: 덱 66장(금지 카드 포함), 교체 보정(나쁘지 않은 수 50% 이상·계산 150ms 미만), 이론 카드(한 장 = 수, 오프닝에만, 내 차례에 이론 수)·숫자 카드 조절(백 3~5·흑 4~6, 갈 수 있는 줄), 카드 → 수 읽기(모호함·기호·만능·캐슬링·승진), 둘 수 있는 수 일치, 봇 대국 4판 종료·카드 보존, 오프닝 손패 구성 고정(교체·수 뒤에도), 폰 수는 좌표만으로, 무료 교체 뒤 막힘 20% 미만, 화면 연결");
