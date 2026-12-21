// (v0.8.6, 사용자 요청) 데크메이트 규칙 검사 — src/lib/deckmate.js.
//  ① 덱 59장 구성 ② 카드 글자 → 수 읽기(모호함·기호·만능·캐슬링·승진) ③ 둘 수 있는 수 목록이 읽기와 일치
//  ④ 봇끼리 끝까지 두어도 규칙 위반 없이 끝남(시드 고정) ⑤ 메이트 러시 문제(퍼즐 150개)가 모두 한 수 메이트이고 손패로 만들 수 있음
//  ⑥ 화면 연결(플레이 탭 블록 → 데크메이트 화면, v0.8.7 실시간 대전: 서버 검증·비공개 손패·시계·기권)
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import {
  DM_DECK_SPEC, DM_DECK_SIZE, DM_HAND, DM_HAND_MAX, DM_WILD, dmSwapPasses, dmShuffle, dmNewDeck, dmDraw, dmReadCombo, dmPlayable, dmPickCards, dmPassFen, dmOutcome,
  dmBotTurn, DM_BOT_LEVELS, dmRng, dmInitState, dmStep, dmMateInOneFrom, dmRushHand, dmRushScore, dmMinimalChars,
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

// ④ 봇끼리 한 판 — dmStep(봇 대전 화면·실시간 대전 서버가 함께 쓰는 한 차례 진행)으로. 카드·덱 수가 보존되고 수가 모두 합법, 반드시 끝난다.
//   (v0.8.7) dmStep이 남의 차례·손패에 없는 카드·중복·4장 교체를 거부하는지도 본다(서버 검증이 이 함수 하나라서).
for (const [li, seed] of [[0, 1], [1, 2], [2, 3], [1, 4]]) {
  const rng = dmRng(seed);
  let st = dmInitState(rng), plies = 0, guard = 0, out = null;
  while (!out && guard++ < 400) {
    const side = new Chess(st.fen).turn(), other = side === "w" ? "b" : "w", P = st.piles[side];
    if (guard === 1) {
      ok(!dmStep(st, plies, other, "swap", [st.piles[other].hand[0].id], rng).ok, "dmStep이 남의 차례 동작을 받음");
      ok(!dmStep(st, plies, side, "play", [st.piles[other].hand[0].id], rng).ok, "dmStep이 상대 카드를 받음");
      ok(!dmStep(st, plies, side, "swap", [P.hand[0].id, P.hand[0].id], rng).ok, "dmStep이 같은 카드 두 번을 받음");
      ok(!dmStep(st, plies, side, "swap", P.hand.slice(0, 4).map((c) => c.id), rng).ok, "dmStep이 4장 교체를 받음");
    }
    const turn = dmBotTurn(st.fen, P.hand, DM_BOT_LEVELS[li], rng);
    const r = dmStep(st, plies, side, turn.kind, turn.cards.map((x) => x.id), rng);
    if (!r.ok) { fails.push(`봇 동작(${turn.kind} ${turn.move ? turn.move.san : ""})을 dmStep이 거부: ${r.error}`); break; }
    if (turn.kind === "play" && (r.move.from !== turn.move.from || r.move.to !== turn.move.to)) { fails.push(`봇 수 ${turn.move.san}를 그 카드로 읽지 못함`); break; }
    if (r.turn) plies++;
    st = r.state; out = r.outcome;
    const total = (s) => st.piles[s].hand.length + st.piles[s].deck.length + st.piles[s].discard.length;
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
  // (v0.8.7 BUG-264) 손패 부채꼴 간격은 실제 손패 칸 폭(fanRef)으로 — 고정 폭 기준이면 좁은 화면에서 카드가 넘친다
  const dm = readFileSync(new URL("../src/app/deckmate.jsx", import.meta.url), "utf8");
  const area = dm.slice(dm.indexOf("function DmHandArea("), dm.indexOf("function DmButton("));
  ok(/useBoxSize\(/.test(area) && /ref=\{fanRef\}/.test(area) && /fan\.w/.test(area), "손패 카드 간격이 손패 칸의 실제 폭을 재지 않음(BUG-264: 좁은 화면에서 넘침)");
  ok(!/\b520 \/ Math\.max/.test(area), "손패 카드 간격이 고정 폭(520px) 기준으로 돌아감(BUG-264)");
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
console.log("✔ check-deckmate: 덱 59장, 카드 → 수 읽기(모호함·기호·만능·캐슬링·승진), 둘 수 있는 수 일치, 봇 대국 4판 종료·카드 보존, 메이트 러시 퍼즐 손패, 무료 교체 뒤 막힘 20% 미만, 화면 연결");
