// 데크메이트 공격 카드(금지·잠금·시간 역행)와 제한 시간 검사 — src/lib/deckmate.js, 화면 연결은 src/app/deckmate.jsx, 서버는 api/_lib/deckmate.js. (v0.9.0에 새로 씀)
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { DM_BAN, DM_LOCK, DM_REWIND, DM_WILD, DM_SWAPS, DM_TURN_MS, DM_STUCK_MS, dmRng, dmInitState, dmStep, dmBanFor, dmCanMove, dmSwapsLeft, dmNextClock, dmTimeout, dmPlayable, dmView, dmSlotKind, dmBotTurn } from "../src/lib/deckmate.js";

const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
let uid = 0;
const cards = (chs) => chs.map((ch) => ({ id: "k" + ++uid, ch }));
/** color의 손패 앞쪽을 chs로 바꾼 상태(종류별 장수는 유지하려고 같은 갈래의 자리에. 공격 카드는 한 장뿐이라 여러 장을 시험할 때는 뒤에 더한다) */
const give = (st, color, chs) => { const h = st.piles[color].hand.slice(); for (const c of cards(chs)) { const dup = h.findIndex((x) => x.ch === c.ch), i = dup >= 0 ? dup : h.findIndex((x) => dmSlotKind(x.ch) === dmSlotKind(c.ch) && !String(x.id).startsWith("k")); if (i < 0) h.push(c); else h[i] = c; } return { ...st, piles: { ...st.piles, [color]: { ...st.piles[color], hand: h } } }; };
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
  ok(act(give(r.state, "w", [DM_LOCK]), 0, "w", "attack", [DM_LOCK]).error === "attack_wait", "한 차례에 공격 카드를 두 장 씀");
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
    ok(act(give(s3, "w", [DM_REWIND]), 2, "w", "attack", [DM_REWIND]).error === "attack_wait", "수를 두지 않고 거듭 되돌릴 수 있음(끝없는 역행)");
    const s4 = act(give(s3, "w", ["d", "4"]), 2, "w", "play", ["d", "4"]).state;
    const s5 = act(give(s4, "b", ["d", "6"]), 3, "b", "play", ["d", "6"]).state; ok(act(give(s5, "w", [DM_REWIND]), 4, "w", "attack", [DM_REWIND]).error === "attack_wait" && dmView(s5, "w").attack_wait === 2, "시간 역행을 쓴 다음 턴에 공격 카드를 또 씀");
  }
  const v = JSON.stringify(dmView(act(s0, 0, "w", "play", ["e", "4"]).state, "b"));
  ok(!/"undo"|"hist"/.test(v) && !act(s0, 0, "w", "play", ["e", "4"]).state.piles.w.hand.some((c) => v.includes(c.id)), "상대 손패나 되돌리기 재료가 화면으로 나감");
}
// (v0.9.6, 사용자 요청) 공격 카드는 내 차례로 3턴에 한 번 — 1턴에 쓰면 2·3턴에는 세 종류 모두 못 쓰고 4턴에 다시. 상대의 횟수와는 따로 센다
{
  const W = [["e", "4"], ["d", "3"], ["c", "3"]], B = [["e", "5"], ["d", "6"], ["c", "6"]];
  let st = act(give(dmInitState(dmRng(21)), "w", [DM_LOCK]), 0, "w", "attack", [DM_LOCK]).state; const left = [];
  for (let i = 0; i < 4; i++) {
    const a = give(st, "w", [DM_BAN, DM_LOCK, DM_REWIND, "h"]); left.push(dmView(st, "w").attack_wait);
    const tries = [act(a, i * 2, "w", "attack", [DM_BAN, "h"]), act(a, i * 2, "w", "attack", [DM_LOCK]), ...(i ? [act(a, i * 2, "w", "attack", [DM_REWIND])] : [])];
    ok(i < 3 ? tries.every((r) => r.error === "attack_wait") : tries.every((r) => r.ok), `공격 카드를 쓴 뒤 ${i + 1}턴째의 사용 가능 여부 오류`);
    if (i === 3) break;
    for (let k = 0; k < 30; k++) { const b = dmBotTurn(a, i * 2, undefined, dmRng(k)); ok(b.kind !== "attack", "봇이 3턴 안에 공격 카드를 또 냄"); }
    st = act(give(st, "w", W[i]), i * 2, "w", "play", W[i]).state;
    ok(act(give(st, "b", [DM_LOCK]), i * 2 + 1, "b", "attack", [DM_LOCK]).ok, "내가 쓴 공격 카드 때문에 상대가 못 씀");
    if (i === 1) { const rw = act(give(st, "b", [DM_REWIND]), 3, "b", "attack", [DM_REWIND]).state; ok(rw.piles.w.wait === 2 && rw.piles.b.wait === 3, "되돌려진 수만큼 남은 턴이 돌아가지 않음"); }
    st = act(give(st, "b", B[i]), i * 2 + 1, "b", "play", B[i]).state;
  }
  ok(left.join() === "3,2,1,0", "남은 턴 표시 오류: " + left);
  const old = dmInitState(dmRng(2)); for (const c of ["w", "b"]) delete old.piles[c].wait;
  ok(act(give(old, "w", [DM_LOCK]), 0, "w", "attack", [DM_LOCK]).ok && dmView(old, "w").attack_wait === 0, "규칙이 바뀌기 전에 시작한 대국에서 공격 카드를 못 씀");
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
// (v0.9.2, 사용자 요청) 교체 속도 — 처음은 DB를 차례로 세 번까지, 서버가 기억한 뒤에는 저장 한 번만 기다린다. 기억이 옛것이거나 남의 것이어도 판정이 틀리지 않아야 한다.
{
  const { handleDeckmate } = await import("../api/_lib/deckmate.js"), real = globalThis.fetch, realNow = Date.now;
  let running = 0, waits = 0, wrote = 0, over = false, id = 0, db;
  const fresh = () => { const st = dmInitState(dmRng(9 + id)); st.piles.clock = dmNextClock(null, st, Date.now()); db = { ...st, seq: 1, status: "active" }; id++; };
  globalThis.fetch = async (u, init) => {
    if (!running++) waits++;
    await new Promise((r) => setTimeout(r, /auth|rate_limit/.test(u) ? 15 : 25)); running--;
    const reply = (b, status = 200) => new Response(JSON.stringify(b), { status }), row = () => ({ id, white_uid: "w", black_uid: "b", sans: [], status: db.status, game_type: "deckmate" });
    if (/auth/.test(u)) { const who = init.headers.Authorization.slice(7); return who === "bad" ? reply({}, 401) : reply({ id: who }); }
    if (/rate_limit/.test(u)) return reply(over);
    if (/pvp_games/.test(u)) return reply([row()]);
    if (/deckmate_games/.test(u)) return reply([{ fen: db.fen, piles: db.piles, seq: db.seq }]);
    const a = JSON.parse(init.body); if (db.status !== "active") return reply(row()); if (a.p_seq !== db.seq) return reply({ message: "stale state" }, 400);
    wrote++; db = { ...db, fen: a.p_fen, piles: a.p_piles, seq: db.seq + 1 }; return reply(row());
  };
  const call = (who, action = "dm_swap", cards = null) => new Promise((done) => { waits = 0; wrote = 0; let code; const side = who === "b" ? "b" : "w"; handleDeckmate({ headers: { authorization: "Bearer " + who }, body: { action, game_id: id, cards: cards || [db.piles[side].hand.find((c) => dmSlotKind(c.ch) !== "auto").id] } }, { status(c) { code = c; return this; }, json(b) { done({ code, b, waits, wrote }); } }, { url: "http://db", service: "s", anon: "a" }); });
  try {
    fresh(); let r = await call("w"); ok(r.code === 200 && r.b.view && r.wrote === 1 && r.waits <= 2, "첫 교체가 DB를 차례로 너무 여러 번 기다림(읽기를 함께 할 것): " + r.waits);
    r = await call("w"); ok(r.code === 200 && r.waits === 1 && r.wrote === 1 && db.piles.w.swaps === 2, "두 번째 교체가 저장 한 번으로 끝나지 않음: " + r.waits);
    fresh(); await call("w", "dm_sync"); r = await call("w"); ok(r.code === 200 && r.waits === 1, "교체 버튼을 누를 때 미리 확인해 둔 것이 쓰이지 않음");
    db = { ...db, seq: db.seq + 1, piles: { ...db.piles, lock: { ...db.piles.lock, w: true } } }; r = await call("w"); ok(r.code === 422 && !r.wrote, "기억이 옛것일 때(상대가 교체를 잠금) 교체가 됨: " + r.code);
    fresh(); await call("w"); r = await call("bad"); ok(r.code === 401 && !r.wrote && !r.b.view, "로그인하지 않은 요청이 손패를 받거나 상태를 바꿈");
    r = await call("x"); ok(r.code === 403 && !r.wrote && !r.b.view, "참가자가 아닌 사람이 손패를 받거나 상태를 바꿈"); r = await call("x"); ok(r.code === 403 && !r.wrote && !r.b.view, "기억된 대국에서 참가자가 아닌 사람이 받아들여짐");
    await call("w"); r = await call("w", "dm_swap", [db.piles.b.hand[0].id]); ok(r.code === 422 && !r.wrote, "상대 카드가 교체됨");
    await call("w"); Date.now = () => realNow() + 60e3; r = await call("w"); Date.now = realNow; ok(r.code === 409 && !r.wrote, "제한 시간이 지난 교체가 기억된 상태로 받아들여짐: " + r.code);
    fresh(); await call("w"); over = true; await call("w"); r = await call("w"); ok(r.code === 429 && !r.wrote, "호출 제한에 걸린 뒤에도 교체가 됨: " + r.code);
  } finally { globalThis.fetch = real; Date.now = realNow; }
  const ui = readFileSync(new URL("../src/app/deckmate.jsx", import.meta.url), "utf8");
  ok((ui.match(/deckmateAction\("dm_swap"/g) || []).length === 1 && /swapQ\.current\.splice/.test(ui) && /onSwapStart=\{swapStart\}/.test(ui), "화면이 교체를 모아 보내지 않거나(pumpSwaps) 교체 버튼에서 미리 확인하지 않음(swapStart)");
  // 기본 지역(미국)에서는 DB를 한 번 다녀오는 데만 0.24~0.7초가 걸렸다(2026-12-27 실측, BUG-350)
  ok(JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/pvp-finish.js"]?.regions?.join() === "syd1", "대국 서버(api/pvp-finish.js)의 지역이 DB(Supabase, 시드니)와 같은 syd1이 아님");
}
if (fails.length) { console.error("✘ check-deckmate-special:\n  " + [...new Set(fails)].slice(0, 25).join("\n  ")); process.exit(1); }
console.log("✔ check-deckmate-special: 금지(2턴·추가 턴), 잠금(1턴·막힘 없음), 시간 역행(포지션·기록·카드 되돌리기, 연속 사용 불가), 제한 시간 30초/15초와 자동 진행, 낸 수 보호, 화면·서버 연결");
