// (v0.8.9, 사용자 요청) 데크메이트 특수 카드(승진·캐슬링)와 제한 시간 검사 — src/lib/deckmate.js, 화면 연결은 src/app/deckmate.jsx.
//  ① 승진 카드: 다음 수에 승진할 수 있으면 칸·잡는 방법마다 한 장, 기물 카드와 함께만 ② 캐슬링 카드: 방향마다 한 장, 한쪽을 쓰면 나머지도 사라짐, 이론 카드에는 캐슬링 없음
//  ③ 특수 카드는 장수·덱·교체·금지에 끼지 않음 ④ 시계 30초/15초와 시간 초과 처리 ⑤ 두 단 받침대 ⑥ 화면·서버 연결
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import {
  DM_BAN, DM_WILD, DM_DECK_SIZE, DM_HAND, DM_TURN_MS, DM_STUCK_MS, DM_SWAPS_PER_TURN, DM_OPENING_PLIES, dmRng, dmNewDeck, dmDraw, dmInitState, dmStep, dmReadCombo, dmPlayable, dmSpecialsFor, dmSyncSpecials, dmIsSpecial,
  dmCardText, dmCardKind, dmBookSan, dmRefreshBooks, dmBanFor, dmCanMove, dmTurnMs, dmNextClock, dmTimeout, dmBotTurn, dmPhase, DM_BOT_LEVELS,
} from "../src/lib/deckmate.js";

const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const read = (fen, chs, ban) => dmReadCombo(new Chess(fen), chs, ban || null);
const cards = (chs, tag = "h") => chs.map((ch, i) => ({ id: tag + i + ch, ch }));
const none = { hand: [], deck: [], discard: [] };
const specials = (pile) => pile.hand.filter((c) => dmIsSpecial(c.ch)).map((c) => c.ch).join();

// ① 승진
ok(dmSpecialsFor("4r2k/5P2/8/8/8/8/8/K7 w - - 0 40", "w").map(dmCardText).join() === "f8=,fxe8=", "승진 카드가 칸·잡는 방법마다 한 장씩이 아님");
ok(dmSpecialsFor("4r2k/5P2/8/8/8/8/8/4K3 w - - 0 40", "w").map(dmCardText).join() === "fxe8=", "체크를 막지 못하는 승진까지 카드로 줌");
ok(dmSpecialsFor("4r2k/8/5P2/8/8/8/8/4K3 w - - 0 40", "w").length === 0, "아직 승진할 수 없는데 승진 카드가 생김");
const P2 = "4r2k/5P2/8/8/8/8/8/K7 w - - 0 40";
for (const p of "QRBN") ok(read(P2, ["=f8", p]).ok && read(P2, ["=f8", p]).move.promotion === p.toLowerCase(), "f8= + " + p + "로 승진하지 못함");
ok(read(P2, ["=fxe8", "x", "N"]).ok && read(P2, ["=fxe8", "x", "N"]).bonus === 1, "잡으며 승진 + x 보너스 오류");
ok(read(P2, ["=f8", DM_WILD]).move.promotion === "q" && read(P2, ["=f8", DM_WILD], ["Q"]).move.promotion === "r", "만능 카드 승진(퀸, 금지면 다음 기물) 오류");
ok(read(P2, ["=f8"]).reason === "promo_piece" && read(P2, ["=f8", "K"]).reason === "promo_piece" && read(P2, ["=f8", "Q", "R"]).reason === "promo_piece", "승진 카드가 기물 카드 한 장 없이 읽힘");
ok(read(P2, ["f", "8"]).reason === "promo_card", "좌표 카드만으로 승진이 됨(승진 카드를 써야 함)");
ok(read(P2, ["=f8", "Q"], ["Q"]).reason === "banned", "금지된 기물로 승진함");
{ // 승진할 수 있으면 Q·R·B·N 카드가 뽑힌다 + 손패에 기물 카드가 없어도 보정이 채운다
  const got = new Set();
  for (let i = 0; i < 30; i++) for (const c of dmDraw({ hand: [], deck: dmNewDeck("p" + i, dmRng(i)), discard: [] }, 12, dmRng(i), { fen: P2, color: "w", plies: 60 }).hand) if (dmCardKind(c.ch) === "piece") got.add(c.ch);
  ok("QRBN".split("").every((c) => got.has(c)), "승진할 수 있는데 뽑히지 않는 기물 카드가 있음: " + [...got].join(""));
  // 둘 수 있는 수가 승진뿐인 포지션(킹은 갇힘)에서도 막히지 않는다
  const only = "8/5P2/8/8/8/1q6/7k/K7 w - - 0 60";
  const legal = new Chess(only).moves({ verbose: true });
  ok(legal.length > 0 && legal.every((m) => m.promotion), "검사용 포지션이 승진뿐이 아님: " + legal.map((m) => m.san));
  const W = { hand: [...cards(["a", "b", "c", "d", "1", "2", "3", "4"]), ...cards(["=f8"], "s")], deck: dmNewDeck("w", dmRng(3)), discard: [] };
  const r = dmStep({ fen: only, swaps: DM_SWAPS_PER_TURN - 1, piles: { w: W, b: none } }, 60, "w", "swap", [W.hand[0].id], dmRng(4));
  ok(r.ok && !r.outcome && dmPlayable(new Chess(only), r.state.piles.w.hand).length > 0, "승진 말고 둘 수가 없는데 마지막 교체가 기물 카드를 채워 주지 않음");
  ok(dmBanFor({ fen: only, piles: { bans: { w: ["f", "8"] } } }, "w") === null, "승진뿐인데 그 칸 금지가 풀리지 않음");
}

// ② 캐슬링
const CA = "r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 8";
ok(dmSpecialsFor(CA, "w").join() === "O-O,O-O-O" && dmSpecialsFor(CA, "b").join() === "O-O,O-O-O", "양쪽 캐슬링이 가능한데 카드 2장이 아님");
ok(read(CA, ["O-O"]).ok && read(CA, ["O-O"]).move.san === "O-O" && read(CA, ["O-O-O"]).move.san === "O-O-O", "캐슬링 카드 한 장으로 캐슬링하지 못함");
ok(read(CA, ["O-O", "K"]).reason === "castle" && read(CA, ["K", "g", "1"]).reason === "castle_card" && read(CA, ["O-O"], ["K"]).reason === "banned", "캐슬링 카드 규칙 오류(혼자·글자 카드 불가·K 금지)");
{
  const mk = (tag) => dmDraw({ hand: [], deck: dmNewDeck(tag, dmRng(tag.length)), discard: [] }, DM_HAND, dmRng(5), { fen: CA, color: tag[0], plies: 14 });
  const w = mk("w"), b = mk("bb"); w.hand = dmSyncSpecials(w.hand, CA, "w"); b.hand = dmSyncSpecials(b.hand, CA, "b");
  ok(w.hand.length === DM_HAND + 2, "캐슬링 카드가 손패 8장에 더해지지 않음");
  const id = w.hand.find((c) => c.ch === "O-O").id, r = dmStep({ fen: CA, swaps: 0, piles: { w, b } }, 14, "w", "play", [id], dmRng(6));
  ok(r.ok && r.move.san === "O-O" && specials(r.state.piles.w) === "", "한쪽으로 캐슬링했는데 나머지 캐슬링 카드가 남음");
  const n = (p) => p.hand.filter((c) => !dmIsSpecial(c.ch)).length + p.deck.length + p.discard.length;
  ok(r.ok && n(r.state.piles.w) === DM_DECK_SIZE && ![...r.state.piles.w.deck, ...r.state.piles.w.discard].some((c) => dmIsSpecial(c.ch)), "특수 카드가 덱이나 버린 더미에 섞임");
  // ③ 교체·금지에 쓸 수 없다
  ok(dmStep({ fen: CA, swaps: 0, piles: { w, b } }, 14, "w", "swap", [id], dmRng(6)).error === "special", "특수 카드가 교체됨");
  // 캐슬링이 막 가능해지면(Bf1이 나감) 내가 새 카드를 뽑을 때 함께 들어온다
  const near = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
  const N = { hand: cards(["B", "c", "4", "N", "d", "3", "a", "5"]), deck: dmNewDeck("n", dmRng(9)), discard: [] };
  const m = dmStep({ fen: near, swaps: 0, piles: { w: N, b: { ...none, deck: dmNewDeck("k", dmRng(8)) } } }, 24, "w", "play", N.hand.slice(0, 3).map((c) => c.id), dmRng(7));
  ok(m.ok && specials(m.state.piles.w) === "O-O" && m.drawn.some((x) => m.state.piles.w.hand.find((c) => c.id === x && c.ch === "O-O")), "캐슬링이 가능해졌는데 새 카드를 뽑을 때 캐슬링 카드가 함께 들어오지 않음");
  // 이론 카드에는 캐슬링이 없다
  const seen = new Set(); for (let i = 0; i < 80; i++) for (const c of dmRefreshBooks(cards(["@", "@"]), CA, "w", 14, dmRng(i))) seen.add(dmBookSan(c.ch));
  ok(seen.size > 2 && ![...seen].some((x) => /^O-O/.test(x)), "이론 카드에 캐슬링이 들어감: " + [...seen]);
}
// 봇끼리 두어도 특수 카드는 늘 지금 포지션과 일치하고 덱 장수가 보존된다 — 승진 직전 포지션 포함
let promos = 0, castles = 0;
for (const [i, fen0] of [CA, CA, "8/P1k5/8/8/8/8/5K1p/8 w - - 0 45", "8/1P2k3/8/8/8/8/4K1p1/8 b - - 0 45"].entries()) {
  const rng = dmRng(60 + i); let st = dmInitState(rng), plies = fen0 === CA ? 14 : 44, out = null;
  st = { ...st, fen: fen0, piles: { ...st.piles } }; for (const c of ["w", "b"]) st.piles[c] = { ...st.piles[c], hand: dmSyncSpecials(st.piles[c].hand, fen0, c) };
  for (let k = 0; k < 90 && !out; k++) {
    const side = new Chess(st.fen).turn(), opp = side === "w" ? "b" : "w", b = dmBotTurn(st.fen, st.piles[side].hand, DM_BOT_LEVELS[0], rng, { plies, banned: dmBanFor(st, side), banUsed: !!(st.piles.bans && st.piles.bans[opp]) });
    if (b.cards.some((c) => dmIsSpecial(c.ch)) && b.kind !== "play") { fails.push("봇이 특수 카드를 교체·금지에 씀"); break; }
    const r = dmStep(st, plies, side, b.kind, b.cards.map((c) => c.id), rng);
    if (!r.ok) { fails.push("봇 동작 거부 " + r.error); break; }
    if (r.move && r.move.promotion) promos++; if (r.move && /^O-O/.test(r.move.san)) castles++;
    if (r.turn) plies++; st = r.state; out = r.outcome;
    const now = new Chess(st.fen).turn();
    if (!out && specials(st.piles[now]) !== dmSpecialsFor(st.fen, now).join()) { fails.push("차례가 된 쪽의 특수 카드가 포지션과 다름: " + specials(st.piles[now]) + " / " + dmSpecialsFor(st.fen, now)); break; }
    for (const c of ["w", "b"]) if (st.piles[c].hand.filter((x) => !dmIsSpecial(x.ch)).length + st.piles[c].deck.length + st.piles[c].discard.length !== DM_DECK_SIZE) { fails.push("카드 수가 바뀜"); out = true; break; }
  }
}
ok(promos > 0 && castles > 0, `봇끼리 두는 동안 승진(${promos})·캐슬링(${castles})이 한 번도 없음`);

// 봇의 빠른 탐색(chess.js 내부 함수)과 공개 함수로 한 탐색이 같은 수를 고르는가 — chess.js를 올렸을 때 어긋나면 여기서 걸린다
{
  const fns = ["_moves", "_makeMove", "_undoMove"], saved = fns.map((k) => Chess.prototype[k]);
  ok(saved.every((f) => typeof f === "function"), "chess.js 내부 함수가 없어 봇 탐색이 느린 길로 돌아감");
  for (const [i, f] of [CA, P2, "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"].entries()) {
    const c = new Chess(f), ints = c._moves().map((m) => [m.captured || "", m.promotion || ""].join()).sort().join("|"), pub = c.moves({ verbose: true }).map((m) => [m.captured || "", m.promotion || ""].join()).sort().join("|");
    ok(ints === pub, "빠른 수 생성이 합법 수 목록과 다름: " + f);
    for (const m of c._moves()) { const before = c.fen(); c._makeMove(m); c._undoMove(); if (c.fen() !== before) { fails.push("빠른 수 되돌리기가 포지션을 바꿈"); break; } }
  }
}

// ④ 제한 시간
{
  ok(DM_TURN_MS === 30000 && DM_STUCK_MS === 15000 && dmTurnMs(true) === 30000 && dmTurnMs(false) === 15000, "제한 시간이 30초/15초가 아님");
  const st = dmInitState(dmRng(12)); st.piles.clock = dmNextClock(null, st, 1000);
  ok(st.piles.clock.at === 1000 && st.piles.clock.ms === dmTurnMs(dmCanMove(st)), "첫 차례 시계 오류");
  const seen = new Set();
  for (let i = 0; i < 25; i++) { const r = dmTimeout(st, 0, "w", dmRng(i)); ok(r.ok && r.auto === "play" && r.turn.auto === true && dmPlayable(new Chess(st.fen), st.piles.w.hand).some((p) => p.move.san === r.move.san), "시간 초과 때 손패로 둘 수 있는 수를 두지 않음"); seen.add(r.move.san); }
  ok(seen.size > 1, "시간 초과 때 두는 수가 무작위가 아님");
  ok(dmTimeout(st, 0, "b").error === "turn", "차례가 아닌 쪽이 시간 초과 처리됨");
  const moved = dmTimeout(st, 0, "w", dmRng(1)); ok(dmNextClock(st, moved.state, 5000).at === 5000, "차례가 바뀌었는데 시계가 새로 시작하지 않음");
  // 둘 수 있는 수가 없는 손패 → 전부 교체(횟수를 쓴다), 특수 카드는 그대로, 15초를 새로
  const bad = { hand: cards(["Q", "Q", "h", "h", "7", "7", "8", "8"]), deck: dmNewDeck("t", dmRng(2)), discard: [] };
  const s0 = { fen: new Chess().fen(), swaps: 0, piles: { w: bad, b: { ...none, deck: dmNewDeck("u", dmRng(2)) } } }; s0.piles.clock = dmNextClock(null, s0, 0);
  ok(!dmCanMove(s0) && s0.piles.clock.ms === 15000, "둘 수 있는 수가 없는데 15초가 아님");
  for (let i = 0; i < 12; i++) {
    const r = dmTimeout(s0, DM_OPENING_PLIES + 2, "w", dmRng(100 + i));
    ok(r.ok && r.auto === "swap" && !r.turn && !r.outcome && dmCanMove(r.state) && r.state.swaps >= 1 && r.state.swaps <= DM_SWAPS_PER_TURN && !r.state.piles.w.hand.some((c) => bad.hand.includes(c)), "시간 초과 자동 교체가 둘 수 있는 손패를 만들지 않음");
    const ck = dmNextClock(s0, r.state, 15000); ok(ck.at === 15000 && ck.ms === 15000, "자동 교체 뒤 15초를 새로 주지 않음");
  }
  const sw = dmStep(st, 0, "w", "swap", [st.piles.w.hand[0].id], dmRng(3)); if (dmCanMove(st)) ok(dmNextClock(st, sw.state, 9000).at === 1000, "교체로 시간을 다시 벌 수 있음");
}

// ⑤⑥ 화면·서버 연결
{
  const dm = readFileSync(new URL("../src/app/deckmate.jsx", import.meta.url), "utf8"), api = readFileSync(new URL("../api/_lib/deckmate.js", import.meta.url), "utf8"), sql = readFileSync(new URL("../supabase-setup.sql", import.meta.url), "utf8"), anim = readFileSync(new URL("../src/components/deckmateAnim.jsx", import.meta.url), "utf8");
  ok((dm.match(/<DmLayout /g) || []).length === 2 && (dm.match(/boardRef=\{boardRef\}/g) || []).length === 2 && /onPlay=\{playMine\}/.test(dm), "두 화면이 같은 게임 화면 틀(DmLayout)·끌어서 내기(boardRef·onPlay)를 쓰지 않음");
  ok(/swallow\.current = true/.test(dm) && /const sg = turned \? -1 : 1/.test(dm) && /touchAction: "none"/.test(dm), "카드 끌기가 누르기와 겹치거나, 뒤집힌 화면·터치에서 어긋남");
  ok(/dmTimeout\(/.test(dm) && /deckmateAction\("dm_timeout"/.test(dm), "시간 초과 처리가 화면에 연결되지 않음");
  ok(/now < clock\.at \+ clock\.ms/.test(api) && /color === turn && now >= clock\.at \+ clock\.ms \+ LATE_GRACE_MS/.test(api) && /if \(!clock && game\.status === "active"/.test(api) && /dmNextClock\(state, step\.state, now\)/.test(api) && /'clock', v_st\.piles -> 'clock'/.test(sql), "서버가 남은 시간을 판정하지 않거나 시계를 돌려주지 않음");
  const back = anim.slice(anim.indexOf("export function DeckCardBack("), anim.indexOf("function useBoxPx("));
  ok(/FacetPieceAt type="N"/.test(back) && !/FacetDiamond/.test(back) && /<DeckCardBack live=/.test(dm), "카드 덱 뒷면이 금빛 나이트 연출이 아님");
}
if (fails.length) { console.error("✘ check-deckmate-special:\n  " + [...new Set(fails)].slice(0, 25).join("\n  ")); process.exit(1); }
console.log(`✔ check-deckmate-special: 승진 카드(기물 카드와 함께)·캐슬링 카드(한쪽을 쓰면 나머지 사라짐)·덱 장수 보존(승진 ${promos}, 캐슬링 ${castles}), 제한 시간 30초/15초와 자동 진행, 끌어서 내기·화면 틀·서버 판정 연결`);
