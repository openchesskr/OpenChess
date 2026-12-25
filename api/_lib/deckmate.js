// (v0.8.7, 사용자 요청) 데크메이트 실시간 대전 서버 — api/pvp-finish.js가 body.action이 "dm_"로 시작하면 이 처리기로 넘긴다
//  (Vercel Hobby 서버리스 함수 12개 한도 때문에 별도 함수로 만들지 않는다. scripts/check-serverless-count.mjs).
//  · 덱·손패는 DB의 비공개 표(deckmate_games)에만 있고, 이 처리기만 service_role로 읽고 쓴다. 브라우저는 deckmate_view로 자기 손패만 본다.
//  · 카드·수 검증과 반영은 브라우저 봇 대전과 같은 src/lib/deckmate.js dmStep 하나 — 규칙이 두 곳으로 갈라지지 않는다.
//  · 섞기는 crypto 난수(브라우저가 덱 순서를 예측할 수 없게).
//  · 동시 요청은 seq로 막는다: 읽은 seq와 DB의 seq가 다르면 deckmate_commit이 거부('stale state')하고 409로 돌려준다.
//  actions: dm_sync(상태가 없으면 만든다) | dm_play | dm_swap | dm_ban(금지 카드, piles.bans에 저장) | dm_timeout(제한 시간이 지난 차례를 자동으로 진행 — 두 참가자 누구나, 시각은 서버가 판정)  — 요청 { action, game_id, cards: [카드 id …] }
import { randomInt } from "node:crypto";
import { dmInitState, dmStep, dmTimeout, dmNextClock } from "../../src/lib/deckmate.js";
import { authUser, rateLimited } from "./server.js";

export const cryptoRng = () => randomInt(0, 2 ** 32) / 2 ** 32;

/** 대국 결과(dmOutcome) → pvp_games status·result_reason */
export function dmStatusOf(outcome) {
  if (!outcome) return { status: null, reason: null };
  return { status: outcome.winner === "w" ? "white_won" : outcome.winner === "b" ? "black_won" : "draw", reason: "dm_" + outcome.reason };
}

async function rest(env, path, init = {}) {
  const r = await fetch(env.url + path, { ...init, headers: { apikey: env.service, Authorization: "Bearer " + env.service, "Content-Type": "application/json", ...(init.headers || {}) } });
  const text = await r.text();
  let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { ok: r.ok, status: r.status, body };
}
const rpc = (env, name, args) => rest(env, "/rest/v1/rpc/" + name, { method: "POST", body: JSON.stringify(args) });

export async function handleDeckmate(req, res, env) {
  const { action, game_id, cards } = req.body || {};
  const gameId = Number(game_id);
  if (!["dm_sync", "dm_play", "dm_swap", "dm_ban", "dm_timeout"].includes(action) || !Number.isSafeInteger(gameId) || gameId <= 0) { res.status(400).json({ error: "bad request" }); return; }
  const user = await authUser(env, req);
  if (!user) { res.status(401).json({ error: "login required" }); return; }
  if (await rateLimited(env, [["dm:" + user.id, 240, 60]])) { res.status(429).json({ error: "rate limited" }); return; }

  const g = await rest(env, "/rest/v1/pvp_games?id=eq." + gameId + "&select=id,white_uid,black_uid,sans,status,game_type");
  const game = g.ok && g.body && g.body[0];
  if (!game) { res.status(404).json({ error: "game not found" }); return; }
  if (game.game_type !== "deckmate") { res.status(400).json({ error: "wrong game type" }); return; }
  const color = user.id === game.white_uid ? "w" : user.id === game.black_uid ? "b" : null;
  if (!color) { res.status(403).json({ error: "not a participant" }); return; }

  let s = await rest(env, "/rest/v1/deckmate_games?game_id=eq." + gameId + "&select=fen,piles,swaps,seq");
  let st = s.ok && s.body && s.body[0];
  if (!st) {
    if (game.status !== "active") { res.status(200).json({ ok: true, finished: true }); return; }
    const init = dmInitState(cryptoRng);
    init.piles.clock = dmNextClock(null, init, Date.now());   // (v0.8.9) 차례 시계는 비공개 상태(piles.clock)에 함께 — deckmate_view가 돌려준다
    const r = await rpc(env, "deckmate_init", { p_game_id: gameId, p_fen: init.fen, p_piles: init.piles });
    if (!r.ok) { res.status(502).json({ error: "init failed" }); return; }
    s = await rest(env, "/rest/v1/deckmate_games?game_id=eq." + gameId + "&select=fen,piles,swaps,seq");
    st = s.ok && s.body && s.body[0];
    if (!st) { res.status(502).json({ error: "init failed" }); return; }
  }
  if (action === "dm_sync") { res.status(200).json({ ok: true }); return; }
  if (game.status !== "active") { res.status(409).json({ error: "game over" }); return; }

  const plies = Array.isArray(game.sans) ? game.sans.length : 0;
  const state = { fen: st.fen, piles: st.piles, swaps: st.swaps }, clock = st.piles.clock, now = Date.now();
  let step;
  if (action === "dm_timeout") {
    if (clock && now < clock.at + clock.ms) { res.status(409).json({ error: "not expired" }); return; }
    step = dmTimeout(state, plies, st.fen.split(" ")[1], cryptoRng);
  } else step = dmStep(state, plies, color, action.slice(3), Array.isArray(cards) ? cards.map(String) : [], cryptoRng);
  if (!step.ok) { res.status(422).json({ error: step.error }); return; }
  if (!step.outcome) step.state.piles.clock = dmNextClock(state, step.state, now);
  const { status, reason } = dmStatusOf(step.outcome);
  const c = await rpc(env, "deckmate_commit", {
    p_game_id: gameId, p_seq: st.seq, p_fen: step.state.fen, p_piles: step.state.piles, p_swaps: step.state.swaps,
    p_turn: step.turn, p_status: status, p_reason: reason,
  });
  if (!c.ok) {
    const stale = c.body && /stale state/.test(JSON.stringify(c.body));
    res.status(stale ? 409 : 502).json({ error: stale ? "stale" : "commit failed" }); return;
  }
  res.status(200).json({ ok: true, game: c.body, drawn: action === "dm_timeout" && st.fen.split(" ")[1] !== color ? [] : step.drawn, bonus: step.bonus, auto: step.auto || null });
}
