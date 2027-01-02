// (v0.8.7, 사용자 요청) 데크메이트 실시간 대전 서버 — api/pvp-finish.js가 body.action이 "dm_"로 시작하면 이 처리기로 넘긴다
//  (Vercel Hobby 서버리스 함수 12개 한도 때문에 별도 함수로 만들지 않는다. scripts/check-serverless-count.mjs).
//  · 덱·손패는 DB의 비공개 표(deckmate_games)에만 있고, 이 처리기만 service_role로 읽고 쓴다. 브라우저는 deckmate_view로 자기 손패만 본다.
//  · 카드·수 검증과 반영은 브라우저 봇 대전과 같은 src/lib/deckmate.js dmStep 하나 — 규칙이 두 곳으로 갈라지지 않는다.
//  · 섞기는 crypto 난수(브라우저가 덱 순서를 예측할 수 없게).
//  · 동시 요청은 seq로 막는다: 읽은 seq와 DB의 seq가 다르면 deckmate_commit이 거부('stale state')하고 409로 돌려준다.
//  actions: dm_sync(상태가 없으면 만든다, 옛 규칙 상태면 새 손패로) | dm_play(pick: 여러 수로 읽힐 때 고른 SAN) | dm_swap(상대 차례에도) | dm_swap_done(교체 기회를 다 채우지 않고 끝냄) | dm_attack(금지·잠금·시간 역행)
//   | dm_timeout(제한 시간이 지난 차례를 자동으로 진행 — 두 참가자 누구나, 시각은 서버가 판정) | dm_emote(code: 채팅과 같은 이모티콘)   — 요청 { action, game_id, cards: [카드 id …], pick, code, top, keep }
//  keep: 카드 칸에 올려 둔 카드 id(교체 보정이 이 카드를 피한다)
//  top { now, next }: 요청한 사람의 화면에서 Stockfish가 계산한 상위 수(uci). 그 사람의 새 카드 확률에만 쓰고, 합법 수가 아니면 버린다(lib/deckmate.js engineMoves).
//  반환의 view는 deckmate_view와 같은 모양(내 손패와 공개 정보만) — 화면이 다시 읽으러 가지 않아 새 카드가 바로 보인다.
import { randomInt } from "node:crypto";
import { DM_RULES_V, DM_TOP_N, dmInitState, dmStep, dmTimeout, dmNextClock, dmUpgrade, dmView } from "../../src/lib/deckmate.js";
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

// 제시간에 낸 카드가 통신 지연으로 늦게 닿는 만큼 봐준다. (v0.9.0, 사용자 요청) 그동안은 상대가 dm_timeout으로 차례를 넘겨 버릴 수 없다 — 제한 시간 안에 정한 수는 그대로 둬진다.
export const LATE_GRACE_MS = 3000;
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/, uciList = (a) => (Array.isArray(a) ? a.slice(0, DM_TOP_N).filter((u) => typeof u === "string" && UCI_RE.test(u)) : null);
const EMOTE_GAP_MS = 1000, EMOTE_RE = /^(milku|kokoa)_([1-9]|1[0-2])$/;
const ACTIONS = ["dm_sync", "dm_play", "dm_swap", "dm_swap_done", "dm_attack", "dm_timeout", "dm_emote"];
const validClock = (c) => !!c && Number.isFinite(c.at) && Number.isFinite(c.ms) && c.ms > 0;
const viewOf = (state, color, seq, now) => ({ ...dmView(state, color), seq, clock: state.piles.clock || null, emote: state.piles.emote || {}, now });

export async function handleDeckmate(req, res, env) {
  const { action, game_id, cards, pick, code, top, keep } = req.body || {};
  const gameId = Number(game_id);
  if (!ACTIONS.includes(action) || !Number.isSafeInteger(gameId) || gameId <= 0 || (action === "dm_emote" && !EMOTE_RE.test(String(code)))) { res.status(400).json({ error: "bad request" }); return; }
  const run = (user, loaded) => attempt(env, loaded, { action, gameId, uid: user.id, cards: Array.isArray(cards) ? cards.map(String) : [], pick: typeof pick === "string" ? pick : null, code, held: Array.isArray(keep) ? keep.slice(0, 18).map(String) : null, top: { now: uciList(top && top.now), next: uciList(top && top.next) } });
  // (v0.9.2, 사용자 요청) 교체는 방금 확인한 로그인과 기억해 둔 손패로 바로 판정하고 저장 한 번만 기다린다. 기억이 옛것이면 DB가 seq로 거부하므로 틀린 상태가 저장되지 않는다.
  //  그 밖의 실패도 기억 탓일 수 있어 아래의 보통 경로로 처음부터 다시 판정한다.
  const token = bearer(req), known = FAST.includes(action) ? recall(users, token) : null, kept = known && recall(games, gameId);
  let counted = false;
  if (kept) {
    const key = "dm:" + known.id;
    if (recall(blocked, key)) { res.status(429).json({ error: "rate limited" }); return; }
    counted = true;
    const [out, over] = await Promise.all([run(known, kept), rateLimited(env, [[key, 240, 60]])]);   // 제한에 걸리면 이미 저장된 이 교체까지만 인정하고 다음부터 막는다
    if (over) remember(blocked, key, true, 60e3);
    if (out.status === 200) { res.status(200).json(out.body); return; }
    games.delete(gameId);
    if (over) { res.status(429).json({ error: "rate limited" }); return; }
  }
  // 로그인 확인과 호출 제한을 하는 동안 대국과 손패를 함께 읽어 둔다(차례로 다섯 번이던 DB 왕복이 세 번). 확인이 끝나기 전에는 아무것도 쓰거나 돌려주지 않는다.
  const first = token ? load(env, gameId) : null;
  if (first) first.catch(() => { });
  const user = await authUser(env, req);
  if (!user) { res.status(401).json({ error: "login required" }); return; }
  remember(users, token, user, 120e3);
  if (!counted && await rateLimited(env, [["dm:" + user.id, 240, 60]])) { res.status(429).json({ error: "rate limited" }); return; }
  // 교체는 상대 차례에도 되므로 두 사람의 요청이 자주 겹친다 — 다른 요청이 먼저 반영됐으면(stale) 새 상태를 읽어 다시 판정한다
  for (let i = 0; i < 4; i++) {
    const out = await run(user, await (i ? load(env, gameId) : first));
    if (out.body.error !== "stale" || i === 3) { res.status(out.status).json(out.body); return; }
  }
}
// 이 서버가 떠 있는 동안의 짧은 기억: 확인한 로그인(토큰 → 사용자, 2분), 마지막으로 읽거나 저장한 대국(5분), 호출 제한에 걸린 사용자
const FAST = ["dm_swap", "dm_swap_done"], users = new Map(), games = new Map(), blocked = new Map();
const bearer = (req) => { const h = String((req.headers && req.headers.authorization) || ""); return h.startsWith("Bearer ") ? h.slice(7) : ""; };
const recall = (map, key) => { const e = map.get(key); if (e && e.until > Date.now()) return e.v; map.delete(key); return null; };
const remember = (map, key, v, ms) => { map.delete(key); map.set(key, { v, until: Date.now() + ms }); if (map.size > 500) map.delete(map.keys().next().value); };
const keep = (gameId, game, st) => { if (game && game.status === "active") remember(games, gameId, { g: { ok: true, body: [game] }, st }, 300e3); else games.delete(gameId); };
const readState = async (env, gameId) => { const s = await rest(env, "/rest/v1/deckmate_games?game_id=eq." + gameId + "&select=fen,piles,seq"); return s.ok && s.body && s.body[0]; };
/** 대국과 비공개 상태를 한꺼번에 읽는다. 둘이 어긋나게 읽혀도(그 사이 상대가 둠) 손패의 seq가 옛것이면 저장이 거부되어 다시 읽는다. */
async function load(env, gameId) {
  const [g, st] = await Promise.all([rest(env, "/rest/v1/pvp_games?id=eq." + gameId + "&select=id,white_uid,black_uid,sans,status,game_type"), readState(env, gameId)]);
  return { g, st };
}
const fail = (status, error) => ({ status, body: { error } });
async function attempt(env, { g, st }, { action, gameId, uid, cards, pick, code, top, held }) {
  const game = g.ok && g.body && g.body[0];
  if (!game) return fail(404, "game not found");
  if (game.game_type !== "deckmate") return fail(400, "wrong game type");
  const color = uid === game.white_uid ? "w" : uid === game.black_uid ? "b" : null;
  if (!color) return fail(403, "not a participant");

  if (!st) {
    if (game.status !== "active") return { status: 200, body: { ok: true, finished: true } };
    const init = dmInitState(cryptoRng);
    init.piles.clock = dmNextClock(null, init, Date.now());   // 차례 시계는 비공개 상태(piles.clock)에 함께 — deckmate_view가 돌려준다
    const r = await rpc(env, "deckmate_init", { p_game_id: gameId, p_fen: init.fen, p_piles: init.piles });
    if (!r.ok || !(st = await readState(env, gameId))) return fail(502, "init failed");
  }
  const plies = Array.isArray(game.sans) ? game.sans.length : 0, now = Date.now();
  const commit = async (state, turn = null, status = null, reason = null) => {
    const c = await rpc(env, "deckmate_commit", { p_game_id: gameId, p_seq: st.seq, p_fen: state.fen, p_piles: state.piles, p_swaps: 0, p_turn: turn, p_status: status, p_reason: reason });
    if (c.ok) keep(gameId, c.body, { fen: state.fen, piles: state.piles, seq: st.seq + 1 }); else games.delete(gameId);
    return c.ok ? { game: c.body } : fail(/stale state/.test(JSON.stringify(c.body || "")) ? 409 : 502, /stale state/.test(JSON.stringify(c.body || "")) ? "stale" : "commit failed");
  };
  // 옛 규칙(덱) 상태로 진행 중이던 대국은 새 손패로, (BUG-302) 시계가 없거나 망가진 상태는 "시간이 지났다"로 보지 않고 지금부터 새로 잰다
  let state = { fen: st.fen, piles: st.piles };
  if (game.status === "active" && (st.piles.v !== DM_RULES_V || !validClock(st.piles.clock))) {
    state = dmUpgrade(state, plies, cryptoRng);
    state = { ...state, piles: { ...state.piles, clock: null } }; state.piles.clock = dmNextClock(null, state, now);
    const c = await commit(state); if (!c.game) return c;
    st = { ...st, seq: st.seq + 1 };
    if (action === "dm_timeout") return fail(409, "not expired");
  }
  if (action === "dm_sync") { const k = recall(games, gameId); if (!k || k.st.seq < st.seq) keep(gameId, game, st); return { status: 200, body: { ok: true } }; }
  if (game.status !== "active") return fail(409, "game over");

  const clock = state.piles.clock, turn = state.fen.split(" ")[1], over = now - (clock.at + clock.ms);
  if (action === "dm_emote") {
    const prev = (state.piles.emote || {})[color];
    if (prev && now - prev.at < EMOTE_GAP_MS) return fail(429, "too fast");
    state = { ...state, piles: { ...state.piles, emote: { ...(state.piles.emote || {}), [color]: { code, at: now, n: ((prev && prev.n) || 0) + 1 } } } };
    const c = await commit(state);
    return c.game ? { status: 200, body: { ok: true, game: c.game, view: viewOf(state, color, st.seq + 1, now) } } : c;
  }
  let step;
  if (action === "dm_timeout") {
    if (over < (color === turn ? 0 : LATE_GRACE_MS)) return fail(409, "not expired");
    step = dmTimeout(state, plies, turn, cryptoRng, color === turn ? top : {});
  } else if (color === turn && over >= LATE_GRACE_MS) return fail(409, "expired");   // (BUG-302) 제한 시간이 지난 뒤의 동작은 받지 않는다 — 화면이 dm_timeout을 청한다
  else step = dmStep(state, plies, color, action.slice(3), cards, cryptoRng, { pick, top, keep: held });
  if (!step.ok) return fail(422, step.error);
  const next = { ...step.state, piles: { ...step.state.piles } };
  next.piles.clock = step.outcome ? null : dmNextClock(state, next, now, step.fresh);
  const { status, reason } = dmStatusOf(step.outcome);
  const c = await commit(next, step.turn, status, reason);
  if (!c.game) return c;
  return { status: 200, body: { ok: true, game: c.game, view: viewOf(next, color, st.seq + 1, now), drawn: action === "dm_timeout" && turn !== color ? [] : step.drawn, auto: step.auto || null } };
}
