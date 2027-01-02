// (v0.8.7) 데크메이트 실시간 대전 — 숨겨진 손패·서버 검증 모의 공격과, API(api/pvp-finish.js dm_*) + 실제 SQL을 잇는 한 판 끝까지 진행 검사.
//  API의 Supabase 요청은 가짜 fetch가 이 샌드박스 DB로 그대로 옮긴다(service_role 신분) — 네트워크에 나가지 않는다.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { Chess } from "chess.js";
import { dmQuota, dmPhase, dmSlotKind, dmBotTurn, DM_BOT_LEVELS, dmIsSpecial } from "../../../src/lib/deckmate.js";

const mkRes = () => { const r = { code: 200, body: null, status(c) { r.code = c; return r; }, setHeader() { }, json(b) { r.body = b; return r; } }; return r; };
const lit = (v) => (v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : typeof v === "string" ? "$q$" + v + "$q$" : "$q$" + JSON.stringify(v) + "$q$::jsonb");

function fakeFetch(sb) {
  return async (url, opt = {}) => {
    const u = new URL(String(url)), body = opt.body ? JSON.parse(opt.body) : {};
    const reply = (status, obj) => new Response(JSON.stringify(obj), { status });
    if (u.pathname === "/auth/v1/user") { const tok = (opt.headers.Authorization || "").slice(7); return /^[0-9a-f-]{36}$/.test(tok) ? reply(200, { id: tok }) : reply(401, {}); }
    if (u.pathname === "/rest/v1/rpc/rate_limit_hit") return reply(200, false);
    let m;
    if ((m = /^\/rest\/v1\/(pvp_games|deckmate_games)$/.exec(u.pathname))) {
      const [col, val] = [...u.searchParams.entries()].find(([k]) => k !== "select");
      const r = sb.as("service_role", null, `select coalesce(json_agg(t), '[]') from (select ${u.searchParams.get("select")} from public.${m[1]} where ${col} = ${Number(val.replace("eq.", ""))}) t;`);
      return r.ok ? new Response(r.out, { status: 200 }) : reply(400, { message: r.err });
    }
    if ((m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname))) {
      const args = Object.entries(body).map(([k, v]) => `${k} => ${lit(v)}`).join(", ");
      const q = m[1] === "deckmate_init" ? `select public.${m[1]}(${args}); select 'null';` : `select coalesce((select to_jsonb(r) from public.${m[1]}(${args}) r), 'null'::jsonb);`;
      const r = sb.as("service_role", null, q);
      return r.ok ? new Response(r.out.split("\n").pop(), { status: 200 }) : reply(400, { message: r.err });
    }
    return reply(404, {});
  };
}
export async function withApi(sb, fn) {
  Object.assign(process.env, { VITE_SUPABASE_URL: "https://sb.test", VITE_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "svc" });
  const { default: handler } = await import(pathToFileURL(resolve("api", "pvp-finish.js")).href + "?t=" + Math.random());
  const real = globalThis.fetch; globalThis.fetch = fakeFetch(sb);
  try { return await fn(async (uid, body) => { const r = mkRes(); await handler({ method: "POST", headers: { authorization: "Bearer " + uid }, body }, r); return r; }); }
  finally { globalThis.fetch = real; }
}
const newGame = (sb, U, rated = true) => sb.admin(`insert into public.pvp_games(white_uid,black_uid,sans,status,time_control,game_type,white_ms,black_ms,rated)
  values ('${U.mallory}','${U.victim}','[]','active','300-5','deckmate',300000,300000,${rated}) returning id`).out.trim();
const view = (sb, uid, id) => { const r = sb.as("authenticated", uid, `select public.deckmate_view(${id});`); return r.ok ? JSON.parse(r.out || "null") : { err: r.err }; };

export default [
  { id: "DM-1", kind: "attack", title: "데크메이트 숨겨진 손패: 참가자가 상대 손패·덱 순서를 읽거나 서버 전용 함수로 상태를 바꾸는가",
    async run({ sb, U }) {
      const id = newGame(sb, U);
      await withApi(sb, (call) => call(U.mallory, { action: "dm_sync", game_id: id }));
      const direct = sb.as("authenticated", U.victim, `select count(*) from public.deckmate_games;`);
      const commit = sb.as("authenticated", U.victim, `select public.deckmate_commit(${id}, 0, 'x', '{}'::jsonb, 0, null, 'black_won', 'x');`);
      const init = sb.as("authenticated", U.victim, `select public.deckmate_init(${id}, 'x', '{}'::jsonb);`);
      const v = view(sb, U.victim, id), outsider = view(sb, U.bob, id);
      const st = JSON.parse(sb.admin(`select piles::text from public.deckmate_games where game_id=${id}`).out);
      const viewText = JSON.stringify(v);
      const leaksOpp = st.w.hand.some((c) => viewText.includes(c.id)) || /"undo"|"hist"/.test(viewText);
      const ownOk = v && Array.isArray(v.hand) && v.hand.length === 14 && v.opp_hand === 14 && v.color === "b";
      const status = sb.admin(`select status from public.pvp_games where id=${id}`).out;
      const breached = direct.ok || commit.ok || init.ok || leaksOpp || !outsider.err || !ownOk || status !== "active";
      return { breached, evidence: `표 직접 읽기 ${direct.ok ? "가능!" : "거부"} · commit ${commit.ok ? "가능!" : "거부"} · init ${init.ok ? "가능!" : "거부"} · view에 상대 카드 ${leaksOpp ? "노출!" : "없음"} · 제3자 view ${outsider.err ? "거부" : "가능!"} · 내 손패 ${ownOk ? "14장·상대 14장" : "이상!"}` };
    } },
  { id: "DM-2", kind: "attack", title: "데크메이트 API 부정 요청: 남의 차례에 내기 · 상대 카드 id로 내기 · 손패에 없는 수 · 제3자 · 중복 카드",
    async run({ sb, U }) {
      const id = newGame(sb, U);
      const out = await withApi(sb, async (call) => {
        await call(U.mallory, { action: "dm_sync", game_id: id });
        const st = JSON.parse(sb.admin(`select piles::text from public.deckmate_games where game_id=${id}`).out);
        const vHand = st.b.hand.map((c) => c.id), wHand = st.w.hand.map((c) => c.id);
        const offTurn = await call(U.victim, { action: "dm_play", game_id: id, cards: vHand.slice(0, 2) });
        const stolen = await call(U.mallory, { action: "dm_play", game_id: id, cards: vHand.slice(0, 2) });
        const outsider = await call(U.bob, { action: "dm_swap", game_id: id, cards: [wHand[0]] });
        const steal = await call(U.victim, { action: "dm_swap", game_id: id, cards: [wHand[0]] });       // (v0.9.0) 상대 차례에도 교체가 되지만 내 카드만
        const offAttack = await call(U.victim, { action: "dm_attack", game_id: id, cards: [vHand.find((x) => "&".includes(st.b.hand.find((c) => c.id === x).ch)) || vHand[0]] });   // 남의 차례에 공격 카드
        const badEmote = await call(U.victim, { action: "dm_emote", game_id: id, code: "../../x" });
        const dup = await call(U.mallory, { action: "dm_swap", game_id: id, cards: [wHand[0], wHand[0]] });
        const four = await call(U.mallory, { action: "dm_swap", game_id: id, cards: [...wHand, "not-a-card"] });   // (교체 장수 제한 없음) 손패에 없는 카드를 섞은 전부 교체
        return { offTurn: offTurn.code, stolen: stolen.code, outsider: outsider.code, dup: dup.code, four: four.code, extra: [steal.code, offAttack.code, badEmote.code].join() };
      });
      const sans = sb.admin(`select jsonb_array_length(sans) from public.pvp_games where id=${id}`).out;
      const seq = sb.admin(`select seq from public.deckmate_games where game_id=${id}`).out;
      const breached = out.offTurn !== 422 || out.stolen !== 422 || out.outsider !== 403 || out.dup !== 422 || out.four !== 422 || out.extra !== "422,422,400" || sans !== "0" || seq !== "0";
      return { breached, evidence: `남의 차례 ${out.offTurn} · 상대 카드 ${out.stolen} · 제3자 ${out.outsider} · 중복 ${out.dup} · 없는 카드 섞은 교체 ${out.four} · 남의 카드 교체·남의 차례 공격·이상한 이모티콘 ${out.extra} · 상태 변화 ${sans === "0" && seq === "0" ? "없음" : "있음!"}` };
    } },
  { id: "DM-3", kind: "hold", title: "정상 기능 유지: 데크메이트 실시간 대전 한 판을 API로 끝까지(봇끼리) — 결과 확정·레이팅 반영·카드 보존·기권",
    async run({ sb, U }) {
      const id = newGame(sb, U);
      const log = await withApi(sb, async (call) => {
        await call(U.victim, { action: "dm_sync", game_id: id });
        let n = 0, undo = 0, swaps = 0; const errs = [];
        for (; n < 900; n++) {
          const g = JSON.parse(sb.admin(`select row_to_json(t) from (select status, sans from public.pvp_games where id=${id}) t`).out);
          if (g.status !== "active") break;
          const st = JSON.parse(sb.admin(`select row_to_json(d) from public.deckmate_games d where game_id=${id}`).out);
          const total = ["w", "b"].map((c) => st.piles[c].hand.filter((x) => !dmIsSpecial(x.ch) || x.ch[0] === "@").length);
          const want = Object.values(dmQuota(dmPhase(st.fen, g.sans.length))).reduce((a, b) => a + b, 0);
          if (total.some((x) => x !== want)) { errs.push("카드 수 " + total.join("/") + "(" + want + "장이어야 함)"); break; }
          const turn = new Chess(st.fen).turn(), uid = turn === "w" ? U.mallory : U.victim, plies = g.sans.length;
          if ((plies % 2 === 0) !== (turn === "w")) { errs.push("기록과 차례가 어긋남"); break; }
          if (n % 25 === 3) {   // 상대 차례의 교체·이모티콘
            const o = turn === "w" ? "b" : "w", ou = o === "w" ? U.mallory : U.victim;
            const s = await call(ou, { action: "dm_swap", game_id: id, cards: [st.piles[o].hand[0].id] }); if (s.code === 200) { swaps++; const d = await call(ou, { action: "dm_swap_done", game_id: id }), used = d.body.view && d.body.view.swaps; if (d.code === 200 ? used % 5 : d.body.error !== "swaps") errs.push("교체 기회 완료 " + JSON.stringify(d.body).slice(0, 80)); if (!s.body.view || s.body.view.hand.some((c) => c.id === st.piles[o].hand[0].id)) errs.push("교체 응답에 새 손패가 없음"); } else if (!["locked", "swaps", "special"].includes(s.body.error)) errs.push("상대 차례 교체 " + JSON.stringify(s.body));
            const e = await call(ou, { action: "dm_emote", game_id: id, code: "milku_3" }); if (e.code !== 200 && e.code !== 429) errs.push("이모티콘 " + e.code);
            continue;
          }
          const u = st.piles.undo;
          if (n > 5 && !undo && u && u.by !== turn && !st.piles[turn].wait) {   // (v0.9.7) 공격 카드가 한 장뿐이라 역행이 안 나오는 판도 있다 — 첫 역행은 카드를 쥐여 주고 시험한다
            const i = st.piles[turn].hand.findIndex((c) => dmSlotKind(c.ch) === "attack"); st.piles[turn].hand[i].ch = "<";
            sb.admin(`update public.deckmate_games set piles = jsonb_set(piles, '{${turn},hand,${i},ch}', '"<"') where game_id=${id}`);
          }
          const rw = st.piles[turn].hand.find((c) => c.ch === "<");
          const bt = u && rw && undo < 3 && !st.piles[turn].wait && u.by !== turn ? { kind: "attack", cards: [rw], attack: "rewind" } : dmBotTurn(st, plies, DM_BOT_LEVELS[1]);
          const r = await call(uid, { action: "dm_" + bt.kind, game_id: id, cards: bt.cards.map((c) => c.id), pick: bt.pick });
          if (r.code !== 200) { errs.push(r.code + " " + JSON.stringify(r.body)); break; }
          const v = view(sb, uid, id), { now: _a, ...a } = v, { now: _b, ...b } = r.body.view, norm = (x) => JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k] && typeof x[k] === "object" ? JSON.stringify(x[k]).split("").sort().join("") : x[k]]));
          if (r.body.game.status === "active" && norm(a) !== norm(b)) { errs.push("응답의 view가 deckmate_view와 다름"); break; }
          if (bt.attack === "rewind") { undo++; const after = JSON.parse(sb.admin(`select jsonb_array_length(sans) from public.pvp_games where id=${id}`).out); if (after !== plies - 1) { errs.push("시간 역행 뒤 기록이 지워지지 않음"); break; } }
        }
        if (!undo || !swaps) errs.push(`역행 ${undo}번·상대 차례 교체 ${swaps}번(한 번 이상이어야 함)`);
        return { n, errs };
      });
      const fin = JSON.parse(sb.admin(`select row_to_json(t) from (select status, result_reason, rating_delta, jsonb_array_length(sans) as plies from public.pvp_games where id=${id}) t`).out);
      const stats = sb.admin(`select count(*) from public.minigame_stats where game='deckmate' and games=1`).out;
      // 기권: 새 대국에서 victim이 포기 → mallory(백) 승, 제3자는 거부
      const id2 = newGame(sb, U, false);
      const outsider = sb.as("authenticated", U.bob, `select status from public.deckmate_forfeit(${id2});`);
      const ff = sb.as("authenticated", U.victim, `select status from public.deckmate_forfeit(${id2});`);
      const ok = !log.errs.length && fin.status !== "active" && /^dm_/.test(fin.result_reason || "") && fin.rating_delta && stats === "2" && ff.out === "white_won" && !outsider.ok;
      return { breached: !ok, evidence: ok ? `${log.n}번 동작으로 종료(${fin.status}, ${fin.result_reason}, ${fin.plies}차례) · 레이팅 ${JSON.stringify(fin.rating_delta.w)} · 기권 정상` : `실패: ${log.errs.join(" | ") || JSON.stringify(fin)} · stats ${stats} · 기권 ${ff.out || ff.err} · 제3자 ${outsider.ok}` };
    } },
  { id: "DM-4", kind: "attack", title: "데크메이트 제한 시간: 시간이 남았는데 상대 차례를 자동 진행시키기 · 제3자 · 지난 차례는 상대가 대신 진행",
    async run({ sb, U }) {
      const id = newGame(sb, U);
      const out = await withApi(sb, async (call) => {
        await call(U.mallory, { action: "dm_sync", game_id: id });
        const clocks = sb.admin(`select coalesce(white_ms::text,'null') || '/' || coalesce(black_ms::text,'null') from public.pvp_games where id=${id}`).out;
        const v0 = view(sb, U.victim, id);
        const early = await call(U.victim, { action: "dm_timeout", game_id: id });          // 백(mallory) 차례가 아직 안 끝났다
        const forged = await call(U.victim, { action: "dm_timeout", game_id: id, clock: { at: 0, ms: 0 }, now: 9e15 });
        const outsider = await call(U.bob, { action: "dm_timeout", game_id: id });
        const seq0 = sb.admin(`select seq from public.deckmate_games where game_id=${id}`).out;
        sb.admin(`update public.deckmate_games set seq = seq + 1, piles = jsonb_set(piles, '{clock,at}', '1000') where game_id=${id}`);
        // (v0.9.2) 상태가 바뀌면 실제처럼 seq도 올린다. 서버가 옛 상태를 기억하고 있어도 늦은 교체를 거부해야 한다
        // (BUG-302) 시간이 지난 뒤 직접 고른 카드로 교체·내기 — 거부돼야 한다
        const own = view(sb, U.mallory, id).hand.filter((c) => !dmIsSpecial(c.ch)).slice(0, 1).map((c) => c.id);
        const lateSwap = await call(U.mallory, { action: "dm_swap", game_id: id, cards: own }), latePlay = await call(U.mallory, { action: "dm_play", game_id: id, cards: own }), lateBan = await call(U.mallory, { action: "dm_attack", game_id: id, cards: own });
        const lateActs = [lateSwap.code, latePlay.code, lateBan.code].join();
        // (BUG-302) 시계가 없는 상태 — 바로 시간 초과로 넘기지 않고 새로 재야 한다
        sb.admin(`update public.deckmate_games set seq = seq + 1, piles = piles - 'clock' where game_id=${id}`);
        const noClock = await call(U.victim, { action: "dm_timeout", game_id: id }), healed = view(sb, U.victim, id).clock;
        const noClockOk = noClock.code === 409 && !!healed && Math.abs(healed.at - Date.now()) < 60000 && sb.admin(`select sans::text from public.pvp_games where id=${id}`).out === "[]";
        sb.admin(`update public.deckmate_games set seq = seq + 1, piles = jsonb_set(piles, '{clock,at}', '1000') where game_id=${id}`);
        // (v0.9.0) 유예 3초 안에는 상대가 차례를 넘길 수 없다
        sb.admin(`update public.deckmate_games set seq = seq + 1, piles = jsonb_set(piles, '{clock,at}', to_jsonb((extract(epoch from clock_timestamp()) * 1000 - (piles #>> '{clock,ms}')::numeric - 500)::bigint)) where game_id=${id}`);
        const grace = await call(U.victim, { action: "dm_timeout", game_id: id });
        sb.admin(`update public.deckmate_games set seq = seq + 1, piles = jsonb_set(piles, '{clock,at}', '1000') where game_id=${id}`);
        const late = await call(U.victim, { action: "dm_timeout", game_id: id });            // 지난 차례 — 상대가 청해도 서버가 진행
        const again = await call(U.victim, { action: "dm_timeout", game_id: id });
        const sans = JSON.parse(sb.admin(`select sans::text from public.pvp_games where id=${id}`).out);
        return { grace: grace.code, lateActs, noClockOk, clocks, v0, early: early.code, forged: forged.code, outsider: outsider.code, seq0, late: late.code, leaked: JSON.stringify((late.body && late.body.drawn) || []), again: again.code, sans };
      });
      const moved = out.sans.length === 1 ? out.sans[0].auto === true && out.sans[0].c === "w" : out.sans.length === 0;   // 수를 뒀거나(대부분) 둘 수 없어 손패만 교체
      const clockOk = out.clocks === "null/null" && out.v0.clock && [15000, 30000].includes(out.v0.clock.ms) && Math.abs(Number(out.v0.now) - Date.now()) < 60000;
      const breached = out.grace !== 409 || out.lateActs !== "409,409,409" || !out.noClockOk || out.early !== 409 || out.forged !== 409 || out.outsider !== 403 || out.seq0 !== "0" || out.late !== 200 || out.leaked !== "[]" || out.again !== 409 || !moved || !clockOk;
      return { breached, evidence: `늦은 교체·내기·금지 ${out.lateActs} · 시계 없음 ${out.noClockOk ? "새로 잼" : "뚫림"} · 이른 요청 ${out.early} · 유예 중 ${out.grace} · 위조 시각 ${out.forged} · 제3자 ${out.outsider} · 지난 뒤 ${out.late}(${out.sans.length ? "무작위 수 " + out.sans[0].san : "손패 교체"}) · 상대 새 카드 id ${out.leaked === "[]" ? "숨김" : "노출!"} · 연달아 ${out.again} · 차례 시계 ${clockOk ? "정상" : "이상 " + JSON.stringify([out.clocks, out.v0.clock, out.v0.now])}` };
    } },
];
