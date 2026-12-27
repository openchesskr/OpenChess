// 데크메이트 공격 카드(금지·잠금·시간 역행)와 제한 시간 검사 — src/lib/deckmate.js, 화면 연결은 src/app/deckmate.jsx, 서버는 api/_lib/deckmate.js. (v0.9.0에 새로 씀)
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { DM_BAN, DM_LOCK, DM_REWIND, DM_WILD, DM_SWAPS, DM_TURN_MS, DM_STUCK_MS, dmRng, dmInitState, dmStep, dmBanFor, dmCanMove, dmSwapsLeft, dmNextClock, dmTimeout, dmPlayable, dmView, dmSlotKind } from "../src/lib/deckmate.js";

const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
let uid = 0;
const cards = (chs) => chs.map((ch) => ({ id: "k" + ++uid, ch }));
/** color의 손패 앞쪽을 chs로 바꾼 상태(종류별 장수는 유지하려고 같은 갈래의 자리에) */
const give = (st, color, chs) => { const h = st.piles[color].hand.slice(); for (const c of cards(chs)) { const dup = h.findIndex((x) => x.ch === c.ch), i = dup >= 0 ? dup : h.findIndex((x) => dmSlotKind(x.ch) === dmSlotKind(c.ch) && !String(x.id).startsWith("k")); h[i] = c; } return { ...st, piles: { ...st.piles, [color]: { ...st.piles[color], hand: h } } }; };
const ids = (st, color, chs) => { const left = st.piles[color].hand.slice(); return chs.map((ch) => { const i = left.findIndex((c) => c.ch === ch); return i < 0 ? "none" : left.splice(i, 1)[0].id; }); };
const act = (st, plies, color, kind, chs, seed = 1, opts) => dmStep(st, plies, color, kind, ids(st, color, chs), dmRng(seed), opts);
const START = new Chess().fen();

// 금지 — 뒤에 한 장, 상대가 자기 수 두 번 동안 못 씀, 차례 유지(추가 턴)와 새 시계
{
  const s0 = give(dmInitState(dmRng(3)), "w", [DM_BAN, DM_LOCK, "e", "4", "d", "x"]);
  ok(act(s0, 0, "w", "attack", [DM_BAN]).error === "ban_count" && act(s0, 0, "w", "attack", [DM_BAN, "e", "4"]).error === "ban_count" && act(s0, 0, "w", "attack", ["e"]).error === "attack_alone" && act(s0, 0, "w", "play", [DM_BAN, "e"]).error === "attack", "금지 카드 조합 규칙 오류");
  ok(act(s0, 0, "w", "attack", [DM_BAN, s0.piles.w.hand.find((c) => c.ch[0] === "@").ch]).error === "ban_kind" && act(s0, 0, "w", "attack", [DM_BAN, "x"]).ok, "금지할 수 있는 카드(일반·결합) 오류");
  const r = act(s0, 0, "w", "attack", [DM_BAN, "e"]);
  ok(r.ok && r.fresh && !r.turn && r.state.fen === s0.fen && r.banned === "e" && r.state.piles.ev.k === "ban", "금지 카드를 낸 뒤 차례가 유지되지 않음");
  ok(r.state.piles.w.hand.length === s0.piles.w.hand.length && !r.state.piles.w.hand.some((c) => ids(s0, "w", [DM_BAN, "e"]).includes(c.id)), "금지에 쓴 두 장이 새 카드로 채워지지 않음");
  ok(act(give(r.state, "w", [DM_LOCK]), 0, "w", "attack", [DM_LOCK]).error === "attack_used", "한 차례에 공격 카드를 두 장 씀");
  let st = act(give(r.state, "w", ["d", "4"]), 0, "w", "play", ["d", "4"]).state;
  ok(dmBanFor(st, "b").join() === "e" && dmView(st, "b").bans.b[0].n === 2, "상대에게 금지가 걸리지 않음");
  st = give(st, "b", ["e", "5", "d", DM_WILD]);
  ok(act(st, 1, "b", "play", ["e", "5"]).error === "banned", "금지된 카드로 수를 둠");
  st = act(st, 1, "b", "play", ["d", "5"]).state; ok(dmBanFor(st, "b").join() === "e" && st.piles.bans.b[0].n === 1, "금지가 한 턴 만에 풀림");
  st = act(give(st, "w", ["c", "4"]), 2, "w", "play", ["c", "4"]).state;
  st = act(give(st, "b", ["c", "6"]), 3, "b", "play", ["c", "6"]).state; ok(!dmBanFor(st, "b") && !st.piles.bans.b.length, "금지가 두 턴 뒤에도 풀리지 않음");
  // 금지로 둘 수가 하나도 없어지면 그 차례에는 풀린다
  const only = { ...dmInitState(dmRng(1)), fen: "7k/8/8/8/8/8/5q2/7K w - - 0 1" }; only.piles.bans = { w: [{ ch: "K", n: 2 }], b: [] };
  ok(new Chess(only.fen).moves().length === 0 || dmBanFor(only, "w") === null, "금지 카드로 상대가 어떤 수도 표현할 수 없게 됨");
}
// 잠금 — 상대가 다음 수를 둘 때까지 교체 불가, 그래도 꼭 둘 수 있다
{
  const s0 = give(dmInitState(dmRng(5)), "w", [DM_LOCK, "e", "4"]), r = act(s0, 0, "w", "attack", [DM_LOCK]);
  ok(r.ok && r.fresh && r.state.piles.lock.b && dmSwapsLeft(r.state, "b") === 0, "잠금 카드가 상대의 교체를 막지 않음");
  ok(dmStep(r.state, 0, "b", "swap", [r.state.piles.b.hand[0].id]).error === "locked", "잠겼는데 교체됨");
  for (let i = 0; i < 20; i++) { const st = act(give(r.state, "w", ["e", "4"]), 0, "w", "play", ["e", "4"], i).state; ok(dmCanMove(st) && st.piles.lock.b, "교체가 잠긴 채 둘 수 있는 수도 없음"); const p = dmPlayable(new Chess(st.fen), st.piles.b.hand)[0], n = dmStep(st, 1, "b", "play", p.cards.map((c) => c.id), dmRng(i), { pick: p.pick }).state; ok(!n.piles.lock.b && dmSwapsLeft(n, "b") >= DM_SWAPS, "잠금이 한 턴 뒤 풀리지 않음"); }
}
// 시간 역행 — 상대의 직전 수·기록·걸린 상태가 돌아가고, 냈던 카드는 다른 카드로, 차례는 상대에게
{
  const s0 = give(dmInitState(dmRng(8)), "w", ["e", "4"]);
  ok(act(give(s0, "w", [DM_REWIND]), 0, "w", "attack", [DM_REWIND]).error === "rewind_none", "되돌릴 수가 없는데 역행이 됨");
  for (let i = 0; i < 25; i++) {
    const s1 = give(act(s0, 0, "w", "play", ["e", "4"], i).state, "b", ["N", "f", "6"]); s1.piles = { ...s1.piles, bans: { w: [], b: [{ ch: "a", n: 1 }] }, b: { ...s1.piles.b, swaps: 2 } };
    const s2 = act(s1, 1, "b", "play", ["N", "f", "6"], i); ok(s2.ok && !s2.state.piles.bans.b.length, "준비 수 실패 " + s2.error);
    const back = act(give(s2.state, "w", [DM_REWIND]), 2, "w", "attack", [DM_REWIND], 500 + i);
    if (!back.ok) { fails.push("시간 역행 실패 " + back.error); break; }
    const P = back.state.piles;
    ok(back.turn.k === "undo" && back.state.fen === s1.fen && P.hist.length === 2 && P.bans.b[0].n === 1 && P.b.swaps === 2 && P.w.rewound && !P.undo, "시간 역행이 포지션·기록·금지·교체 횟수를 되돌리지 않음");
    const kept = new Set(s2.state.piles.b.hand.map((c) => c.id)), fresh = P.b.hand.filter((c) => !kept.has(c.id));
    ok(P.b.hand.length === s1.piles.b.hand.length && fresh.length >= 3 && !fresh.some((c) => ["N", "f", "6"].includes(c.ch)), "냈던 카드가 이전과 다른 카드로 바뀌지 않음");
    if (i) continue;
    // 상대가 다시 두면, 나는 수를 두기 전까지 다시 되돌릴 수 없다
    const s3 = act(give(back.state, "b", ["e", "5"]), 1, "b", "play", ["e", "5"]).state;
    ok(act(give(s3, "w", [DM_REWIND]), 2, "w", "attack", [DM_REWIND]).error === "rewind_twice", "수를 두지 않고 거듭 되돌릴 수 있음(끝없는 역행)");
    const s4 = act(give(s3, "w", ["d", "4"]), 2, "w", "play", ["d", "4"]).state;
    const s5 = act(give(s4, "b", ["d", "6"]), 3, "b", "play", ["d", "6"]).state; ok(act(give(s5, "w", [DM_REWIND]), 4, "w", "attack", [DM_REWIND]).ok, "수를 둔 뒤에도 역행을 다시 쓸 수 없음");
  }
  const v = JSON.stringify(dmView(act(s0, 0, "w", "play", ["e", "4"]).state, "b"));
  ok(!/"undo"|"hist"/.test(v) && !act(s0, 0, "w", "play", ["e", "4"]).state.piles.w.hand.some((c) => v.includes(c.id)), "상대 손패나 되돌리기 재료가 화면으로 나감");
}
// 제한 시간
{
  ok(DM_TURN_MS === 30000 && DM_STUCK_MS === 15000, "제한 시간이 30초/15초가 아님");
  const st = give(dmInitState(dmRng(12)), "w", [DM_LOCK, "e", "4"]); st.piles.clock = dmNextClock(null, st, 1000);
  ok(st.piles.clock.at === 1000 && st.piles.clock.ms === 30000, "첫 차례 시계 오류");
  const lk = act(st, 0, "w", "attack", [DM_LOCK]); ok(dmNextClock(st, lk.state, 7000, lk.fresh).at === 7000, "공격 카드 뒤 추가 턴의 시계가 새로 시작하지 않음");
  const sw = dmStep(st, 0, "w", "swap", [st.piles.w.hand[1].id], dmRng(2)); if (dmCanMove(sw.state)) ok(dmNextClock(st, sw.state, 9000, sw.fresh).at === 1000, "교체로 시간을 다시 벌 수 있음");
  const seen = new Set();
  for (let i = 0; i < 20; i++) { const r = dmTimeout(st, 0, "w", dmRng(i)); ok(r.ok && r.auto === "play" && r.turn.auto === true, "시간 초과 때 수를 두지 않음"); if (r.ok) seen.add(r.move.san); }
  ok(seen.size > 1 && dmTimeout(st, 0, "b").error === "turn", "시간 초과의 수가 무작위가 아니거나 차례가 아닌 쪽이 처리됨");
  const bad = { ...st, piles: { ...st.piles, lock: { w: true, b: false }, w: { ...st.piles.w, swaps: DM_SWAPS, hand: cards(["Q", "R", "K", "h", "g", "a", "8", "7", "1", "+", "x", DM_BAN, DM_LOCK, DM_LOCK]) } } };
  for (let i = 0; i < 12; i++) { const r = dmTimeout(bad, 30, "w", dmRng(100 + i)); ok(!dmCanMove(bad) && r.ok && r.auto === "swap" && !r.turn && dmCanMove(r.state), "시간 초과 자동 교체가 둘 수 있는 손패를 만들지 않음"); }
}
// 화면·서버 연결
{
  const f = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), dm = f("src/app/deckmate.jsx"), api = f("api/_lib/deckmate.js"), sql = f("supabase-setup.sql");
  ok((dm.match(/<DmLayout /g) || []).length === 2 && (dm.match(/<DmHandArea /g) || []).length === 2 && (dm.match(/<DmRewind /g) || []).length === 2, "두 화면이 같은 틀·손패·시간 역행 연출을 쓰지 않음");
  ok(/swallow\.current = true/.test(dm) && /const sg = turned \? -1 : 1/.test(dm) && /touchAction: "none"/.test(dm), "카드 끌기가 누르기와 겹치거나, 뒤집힌 화면·터치에서 어긋남");
  // (사용자 요청) 제한 시간 안에 낸 수는 연출·전송 중에 시간이 끝나도 그대로 둬진다 — 화면은 낸 뒤 시간 초과를 청하지 않고, 서버는 유예 동안 상대의 청도 받지 않는다
  ok(/const expired = [^;]*!busy && !playing/.test(dm) && /running: myTurn/.test(dm) && /over < \(color === turn \? 0 : LATE_GRACE_MS\)/.test(api) && /color === turn && over >= LATE_GRACE_MS/.test(api) && +/LATE_GRACE_MS = (\d+)/.exec(api)[1] >= 2000, "제한 시간 안에 낸 수가 시간 초과로 밀려날 수 있음");
  ok(/dmNextClock\(state, next, now, step\.fresh\)/.test(api) && /'clock', v_st\.piles -> 'clock'/.test(sql) && /p_turn ->> 'k' = 'undo'/.test(sql) && /sans - \(-1\)/.test(sql), "서버 시계나 시간 역행의 기록 되돌리기가 연결되지 않음");
  const view = sql.slice(sql.indexOf("function public.deckmate_view"), sql.indexOf("function public.deckmate_init"));
  ok(!/'undo',|'hist'/.test(view) && Object.keys(dmView(dmInitState(dmRng(1)), "w")).every((k) => view.includes("'" + k + "'")), "deckmate_view가 dmView와 다른 모양이거나 비공개 재료를 내보냄");
}
// (v0.9.2, 사용자 요청) 교체 속도 — 서버는 DB를 차례로 세 번까지만 기다린다(읽기는 함께). 화면은 누른 카드를 모아 한 번에 한 요청만 보낸다.
{
  const { handleDeckmate } = await import("../api/_lib/deckmate.js"), real = globalThis.fetch, st = dmInitState(dmRng(9)); st.piles.clock = dmNextClock(null, st, Date.now());
  let running = 0, waits = 0, wrote = 0, user = { id: "w" };
  globalThis.fetch = async (u) => {
    if (!running++) waits++;
    await new Promise((r) => setTimeout(r, /auth|rate_limit/.test(u) ? 20 : 30)); running--;
    if (/commit|init/.test(u)) wrote++;
    const body = /auth/.test(u) ? user : /rate_limit/.test(u) ? false : /pvp_games/.test(u) ? [{ id: 1, white_uid: "w", black_uid: "b", sans: [], status: "active", game_type: "deckmate" }] : /deckmate_games/.test(u) ? [{ fen: st.fen, piles: st.piles, seq: 1 }] : { id: 1 };
    return new Response(JSON.stringify(body), { status: body ? 200 : body === false ? 200 : 401 });
  };
  const call = () => new Promise((done) => { let code; handleDeckmate({ headers: { authorization: "Bearer t" }, body: { action: "dm_swap", game_id: 1, cards: [st.piles.w.hand.find((c) => dmSlotKind(c.ch) !== "auto").id] } }, { status(c) { code = c; return this; }, json(b) { done({ code, b }); } }, { url: "http://db", service: "s", anon: "a" }); });
  try {
    const r = await call(); ok(r.code === 200 && r.b.view && wrote === 1, "교체 요청이 처리되지 않음"); ok(waits <= 2, "교체 한 번에 DB를 차례로 너무 여러 번 기다림(읽기를 함께 할 것): " + waits);
    user = null; wrote = 0; const no = await call(); ok(no.code === 401 && !wrote && !no.b.view, "로그인하지 않은 요청이 손패를 받거나 상태를 바꿈");
    user = { id: "x" }; const other = await call(); ok(other.code === 403 && !wrote && !other.b.view, "참가자가 아닌 사람이 손패를 받거나 상태를 바꿈");
  } finally { globalThis.fetch = real; }
  // 기본 지역(미국)에서는 DB를 한 번 다녀오는 데만 0.24~0.7초가 걸렸다(2026-12-27 실측, BUG-350)
  ok(JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/pvp-finish.js"]?.regions?.join() === "icn1", "대국 서버(api/pvp-finish.js)의 지역이 서울(icn1)이 아님");
  const ui = readFileSync(new URL("../src/app/deckmate.jsx", import.meta.url), "utf8");
  ok((ui.match(/deckmateAction\("dm_swap"/g) || []).length === 1 && /swapQ\.current\.splice/.test(ui), "화면이 교체를 모아 보내지 않음(pumpSwaps)");
}
if (fails.length) { console.error("✘ check-deckmate-special:\n  " + [...new Set(fails)].slice(0, 25).join("\n  ")); process.exit(1); }
console.log("✔ check-deckmate-special: 금지(2턴·추가 턴), 잠금(1턴·막힘 없음), 시간 역행(포지션·기록·카드 되돌리기, 연속 사용 불가), 제한 시간 30초/15초와 자동 진행, 낸 수 보호, 화면·서버 연결");
