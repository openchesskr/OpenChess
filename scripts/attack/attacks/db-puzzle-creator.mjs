// (v0.8.7 BUG-266) 퍼즐 생성자 편집 저장 — 예전 puzzle_creator_save RPC는 브라우저가 직접 불러 정답 트리를 검증 없이 통째로 바꿀 수 있었다
//  (불법 수·초대형 트리·마음대로 넣은 필드). 이제 /api/puzzle-share(mode: creator_save)가 chess.js로 검증한 뒤 서버 전용 RPC(puzzle_creator_save_verified)로 저장한다.
//  API의 Supabase 요청은 가짜 fetch가 이 샌드박스 DB로 그대로 옮긴다(service_role 신분) — 네트워크에 나가지 않는다.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const mkRes = () => { const r = { code: 200, body: null, status(c) { r.code = c; return r; }, setHeader() { }, json(b) { r.body = b; return r; } }; return r; };
const lit = (v) => (v === null || v === undefined ? "null" : typeof v === "number" ? String(v) : typeof v === "string" ? "$q$" + v + "$q$" : "$q$" + JSON.stringify(v) + "$q$::jsonb");
function fakeFetch(sb) {
  return async (url, opt = {}) => {
    const u = new URL(String(url)), body = opt.body ? JSON.parse(opt.body) : {};
    const reply = (status, obj) => new Response(JSON.stringify(obj), { status });
    if (u.pathname === "/auth/v1/user") { const tok = ((opt.headers || {}).Authorization || "").slice(7); return /^[0-9a-f-]{36}$/.test(tok) ? reply(200, { id: tok }) : reply(401, {}); }
    if (u.pathname === "/rest/v1/rpc/rate_limit_hit") return reply(200, false);
    if (u.pathname === "/rest/v1/puzzles") {
      const no = Number((u.searchParams.get("no") || "").replace("eq.", ""));
      const r = sb.as("service_role", null, `select coalesce(json_agg(t), '[]') from (select ${u.searchParams.get("select")} from public.puzzles where no = ${no}) t;`);
      return r.ok ? new Response(r.out, { status: 200 }) : reply(400, { message: r.err });
    }
    let m;
    if ((m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname))) {
      const args = Object.entries(body).map(([k, v]) => `${k} => ${lit(v)}`).join(", ");
      const r = sb.as("service_role", null, `select public.${m[1]}(${args}); select 'null';`);
      return r.ok ? new Response("null", { status: 200 }) : reply(400, { message: r.err });
    }
    return reply(404, {});
  };
}
async function withApi(sb, fn) {
  Object.assign(process.env, { VITE_SUPABASE_URL: "https://sb.test", VITE_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "svc" });
  const { default: handler } = await import(pathToFileURL(resolve("api", "puzzle-share.js")).href + "?t=" + Math.random());
  const real = globalThis.fetch; globalThis.fetch = fakeFetch(sb);
  try { return await fn(async (uid, body) => { const r = mkRes(); await handler({ method: "POST", headers: uid ? { authorization: "Bearer " + uid } : {}, body }, r); return r; }); }
  finally { globalThis.fetch = real; }
}
const treeOf = (sb) => { const r = sb.admin(`select data->'tree' from public.puzzles where no=111111;`); return r.ok ? r.out.trim() : ""; };
const ILLEGAL = { children: [{ san: "e4", children: [{ san: "Ke7" }, { san: "Qxh8" }] }] };
const GOOD = { children: [{ san: "e4", q: 1, why: ["threat:P"], note: "중앙 장악", children: [{ san: "e5", children: [{ san: "Nf3", q: 1 }] }] }] };
const GOOD_LINES = [{ tag: "L1", solution: ["e4", "e5", "Nf3"] }];

export default [
  { id: "BUG-266a", kind: "attack", title: "퍼즐 생성자가 편집 저장 RPC를 브라우저에서 직접 불러 검증 없이 불법 트리로 바꾸는가",
    async run({ sb, U }) {
      const before = treeOf(sb);
      const old = sb.as("authenticated", U.victim, `select public.puzzle_creator_save(111111, '${JSON.stringify(ILLEGAL)}'::jsonb, '[]'::jsonb);`);
      const direct = sb.as("authenticated", U.victim, `select public.puzzle_creator_save_verified('${U.victim}', 111111, '${JSON.stringify(ILLEGAL)}'::jsonb, '[]'::jsonb);`);
      const after = treeOf(sb);
      return { breached: old.ok || direct.ok || after !== before, evidence: `옛 RPC 직접 호출 ${old.ok ? "성공" : "거부"} · 서버 전용 RPC 직접 호출 ${direct.ok ? "성공" : "거부"} · 트리 ${after === before ? "그대로" : "바뀜"}` };
    } },
  { id: "BUG-266b", kind: "attack", title: "/api/puzzle-share creator_save: 불법 수·긴 설명·남의 퍼즐·게스트 거부, 생성자의 합법 편집은 저장·1시간 주기 유지",
    async run({ sb, U }) {
      return withApi(sb, async (call) => {
        const save = (uid, tree, lines = GOOD_LINES) => call(uid, { mode: "creator_save", no: 111111, tree, lines });
        const before = treeOf(sb);
        const illegal = await save(U.victim, ILLEGAL);
        const longNote = await save(U.victim, { children: [{ ...GOOD.children[0], note: "가".repeat(400) }] });
        const badWhy = await save(U.victim, { children: [{ ...GOOD.children[0], why: [{ x: 1 }] }] });
        const other = await save(U.mallory, GOOD);
        const guest = await save(null, GOOD);
        const unchanged = treeOf(sb) === before;
        const ok = await save(U.victim, GOOD);
        const saved = treeOf(sb);
        const again = await save(U.victim, GOOD);
        const good = illegal.code === 400 && longNote.code === 400 && badWhy.code === 400 && other.code === 403 && guest.code === 401 && unchanged
          && ok.code === 200 && /"note": "중앙 장악"/.test(saved) && again.code === 429;
        return { breached: !good, evidence: `불법 수 ${illegal.code} · 긴 설명 ${longNote.code} · 잘못된 이유 키 ${badWhy.code} · 남의 퍼즐 ${other.code} · 게스트 ${guest.code} · 거부 동안 트리 ${unchanged ? "그대로" : "바뀜"} · 생성자 합법 편집 ${ok.code}(${/"note": "중앙 장악"/.test(saved) ? "저장됨" : "안 됨"}) · 곧바로 다시 ${again.code}` };
      });
    } },
];
