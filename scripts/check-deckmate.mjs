// (v0.8.6, 사용자 요청) 데크메이트 규칙 검사 — src/lib/deckmate.js.
//  ① 덱 59장 구성 ② 카드 글자 → 수 읽기(모호함·기호·만능·캐슬링·승진) ③ 둘 수 있는 수 목록이 읽기와 일치
//  ④ 봇끼리 끝까지 두어도 규칙 위반 없이 끝남(시드 고정) ⑤ 메이트 러시 문제(퍼즐 150개)가 모두 한 수 메이트이고 손패로 만들 수 있음
//  ⑥ 화면 연결(플레이 탭 블록 → 데크메이트 화면, 실시간 대전은 준비 중으로 막힘)
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import {
  DM_DECK_SPEC, DM_DECK_SIZE, DM_HAND, DM_HAND_MAX, DM_WILD, dmSwapPasses, dmShuffle, dmNewDeck, dmDraw, dmReadCombo, dmPlayable, dmPickCards, dmPassFen, dmOutcome,
  dmBotTurn, DM_BOT_LEVELS, dmRng, dmMateInOneFrom, dmRushHand, dmRushScore, dmMinimalChars,
} from "../src/lib/deckmate.js";

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const rd = (fen, s) => dmReadCombo(new Chess(fen), [...s]);

// ①
ok(DM_DECK_SIZE === 59 && dmNewDeck("t").length === 59, "덱이 59장이 아님");

// ②
const START = new Chess().fen();
ok(rd(START, "e4").ok && rd(START, "e4").move.san === "e4", "e4를 못 읽음");
ok(rd(START, "Nf3").ok && rd(START, "Nf3").move.san === "Nf3", "Nf3를 못 읽음");
ok(rd(START, "Nc3").ok && rd(START, "Nc3").move.from === "b1", "Nc3(나이트 하나만 감)를 못 읽음");
ok(!rd(START, "e5").ok && rd(START, "e5").reason === "none", "백이 e5로 갈 수 없는데 읽힘");
ok(rd(START, "4e").reason === "form", "순서가 틀린 카드(4e)가 기보 모양으로 읽힘");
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

// ④ 봇끼리 한 판 — 카드·덱 수가 보존되고 수가 모두 합법, 반드시 끝난다
for (const [li, seed] of [[0, 1], [1, 2], [2, 3], [1, 4]]) {
  const rng = dmRng(seed);
  const c = new Chess(); let fen = c.fen(), plies = 0, guard = 0;
  const pile = { w: dmDraw({ hand: [], deck: dmNewDeck("w", rng), discard: [] }, DM_HAND, rng), b: dmDraw({ hand: [], deck: dmNewDeck("b", rng), discard: [] }, DM_HAND, rng) };
  let out = null, swaps = 0;
  while (!(out = dmOutcome(new Chess(fen), plies)) && guard++ < 400) {
    const side = new Chess(fen).turn(), P = pile[side];
    const turn = dmBotTurn(fen, P.hand, DM_BOT_LEVELS[li], rng);
    const ids = new Set(turn.cards.map((x) => x.id));
    if (turn.cards.some((x) => !P.hand.includes(x))) { fails.push("봇이 손패에 없는 카드를 씀"); break; }
    const rest = P.hand.filter((x) => !ids.has(x.id));
    if (turn.kind === "play") {
      const cc = new Chess(fen); const r = dmReadCombo(cc, turn.cards.map((x) => x.ch));
      if (!r.ok || r.move.from !== turn.move.from || r.move.to !== turn.move.to) { fails.push(`봇 수 ${turn.move.san}를 그 카드로 읽지 못함`); break; }
      cc.move(r.move); fen = cc.fen(); plies++; swaps = 0;
      pile[side] = dmDraw({ hand: rest, deck: P.deck, discard: [...P.discard, ...turn.cards] }, Math.min(DM_HAND_MAX, Math.max(DM_HAND, rest.length) + r.bonus), rng);   // 화면(deckmate.jsx applyTurn)과 같은 규칙
    } else {
      const inCheck = new Chess(fen).inCheck();
      pile[side] = dmDraw({ hand: rest, deck: P.deck, discard: [...P.discard, ...turn.cards] }, P.hand.length, rng);   // 교체는 손패 장수 그대로
      if (dmSwapPasses(inCheck, swaps)) { fen = dmPassFen(fen); plies++; swaps = 0; } else swaps++;
    }
    const total = (s) => pile[s].hand.length + pile[s].deck.length + pile[s].discard.length;
    if (total("w") !== DM_DECK_SIZE || total("b") !== DM_DECK_SIZE) { fails.push("카드 수가 덱 장수에서 바뀜(손패+덱+버린 더미)"); break; }
  }
  ok(!!out, `봇끼리 대국(난이도 ${li}, 시드 ${seed})이 400차례 안에 끝나지 않음`);
}

// ⑤ 메이트 러시
{
  const data = JSON.parse(readFileSync(new URL("../src/data/puzzlePath.json", import.meta.url), "utf8"));
  let n = 0;
  const rng = dmRng(11);
  for (const [, list] of data) for (const [fen, uci] of list) {
    const q = dmMateInOneFrom(fen, uci);
    if (!q) { fails.push("퍼즐에서 한 수 메이트를 만들지 못함: " + fen); continue; }
    n++;
    const hand = dmRushHand(q.fen, DM_HAND, rng);
    if (!hand || hand.length !== DM_HAND) { fails.push("메이트 러시 손패를 만들지 못함: " + q.fen); continue; }
    const c = new Chess(q.fen);
    const mateOk = dmPlayable(c, hand).some((p) => { c.move(p.move); const m = c.isCheckmate(); c.undo(); return m; });
    if (!mateOk) fails.push("메이트 러시 손패로 메이트를 만들 수 없음: " + q.fen);
  }
  ok(n >= 140, `메이트 러시 문제가 ${n}개뿐(퍼즐 150개에서 만들어야 함)`);
  ok(dmRushScore(3, 0, 0) === 130 && dmRushScore(4, 1, 8) === 3 * 190 && dmRushScore(3, 0, 2) === 195, "메이트 러시 점수 공식이 바뀜");
  ok(dmMinimalChars(new Chess(START), new Chess(START).moves({ verbose: true }).find((m) => m.san === "Nf3")).join("") === "Nf3", "Nf3의 최소 카드가 Nf3가 아님");
}

// ⑦ 둘 수 있는 차례 비율 — 무작위 포지션에서 손패(+ 무료 교체 한 번)로 수를 만들 수 없는 비율이 20% 아래(덱 구성이 바뀌어 게임이 막히지 않게)
{
  const rng = dmRng(9), fens = [];
  for (let g = 0; g < 30; g++) { const c = new Chess(); for (let i = 0; i < 30 && !c.isGameOver(); i++) { if (i % 3 === 0) fens.push(c.fen()); const ms = c.moves(); c.move(ms[Math.floor(rng() * ms.length)]); } }
  let stuck = 0, n = 0;
  for (const f of fens) for (let k = 0; k < 3; k++) {
    const c = new Chess(f), deck = dmNewDeck("s", rng);
    let hand = deck.slice(0, DM_HAND), rest = deck.slice(DM_HAND);
    n++;
    if (dmPlayable(c, hand).length) continue;
    const t = dmBotTurn(f, hand, DM_BOT_LEVELS[0], rng); const ids = new Set(t.cards.map((x) => x.id));
    hand = [...hand.filter((x) => !ids.has(x.id)), ...rest.slice(0, t.cards.length)];
    if (!dmPlayable(c, hand).length) stuck++;
  }
  ok(stuck / n < 0.2, `무료 교체 뒤에도 둘 수 없는 차례가 ${(100 * stuck / n).toFixed(1)}%(20% 미만이어야 함)`);
  ok(dmSwapPasses(false, 0) === false && dmSwapPasses(false, 1) === true && dmSwapPasses(true, 3) === false, "교체 규칙(첫 교체 무료, 체크 중 무료) 오류");
}

// ⑥ 화면 연결
{
  const play = readFileSync(new URL("../src/app/play.jsx", import.meta.url), "utf8");
  ok(/const DeckmateScreen = lazy\(\(\) => import\("\.\/deckmate\.jsx"\)\)/.test(play), "플레이 탭이 데크메이트 화면(deckmate.jsx)을 지연 로딩하지 않음");
  ok(/<DeckmateButton [^>]*onClick=/.test(play) && !/출시 예정"\)\}/.test(play.slice(play.indexOf("function DeckmateButton("), play.indexOf("function DeckmateButton(") + 3000)), "데크메이트 블록이 아직 출시 예정(누를 수 없음)");
  ok(/pvpSoon/.test(play) && /pvpSoon \? t\("실시간 대전 준비 중"\)/.test(play), "데크메이트 로비에서 실시간 대전이 준비 중으로 막히지 않음(서버 대전 미구현)");
}

if (fails.length) { console.error("✘ check-deckmate:\n  " + fails.slice(0, 30).join("\n  ")); process.exit(1); }
console.log("✔ check-deckmate: 덱 59장, 카드 → 수 읽기(모호함·기호·만능·캐슬링·승진), 둘 수 있는 수 일치, 봇 대국 4판 종료·카드 보존, 메이트 러시 퍼즐 손패, 무료 교체 뒤 막힘 20% 미만, 화면 연결");
