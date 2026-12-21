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
// (v0.8.7 5단계, BUG-267) 옛 퍼즐: 문제 표시 없는 2라인 트리와, 그 부분 트리인 다시 분류본(1라인, 문제 수 1)
const LEGACY = { children: [{ san: "e4", children: [{ san: "e5", children: [{ san: "Nf3", tag: "L1" }] }, { san: "c5", children: [{ san: "Nf3", tag: "L2" }] }] }] };
const QGOOD = { children: [{ san: "e4", q: 1, children: [{ san: "e5", children: [{ san: "Nf3", tag: "L1" }] }] }] };
// 클라이언트 treeLinesOf와 같은 규칙: 통과 가능한 가지의 끝 중 내 수(홀수 길이)로 끝나는 것
const clientLines = (t) => { let n = 0; (function w(node, d) { const k = (node.children || []).filter((x) => x && x.pass !== false); if (!k.length) { if (d % 2 === 1) n++; return; } for (const x of k) w(x, d + 1); })(t, 0); return n; };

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
  { id: "BUG-267a", kind: "attack", title: "옛 퍼즐 다시 분류본(qtree): 남의 퍼즐·게스트·새 수 끼워 넣기·가짜 태그·문제 수 없는 라인·직접 RPC 호출 거부",
    async run({ sb, U }) {
      sb.admin(`update public.puzzles set data = jsonb_set(data, '{tree}', '${JSON.stringify(LEGACY)}'::jsonb) where no=111111;`);
      return withApi(sb, async (call) => {
        const cls = (uid, qtree) => call(uid, { mode: "quiz_classify", no: 111111, qtree });
        const guest = await cls(null, QGOOD);
        const other = await cls(U.mallory, QGOOD);
        const added = await cls(U.victim, { children: [{ san: "e4", q: 1, children: [{ san: "e5", children: [{ san: "Nc3", tag: "L1" }] }] }] });
        const forged = await cls(U.victim, { children: [{ san: "e4", q: 1, children: [{ san: "e5", children: [{ san: "Nf3", tag: "L99" }] }] }] });
        const noQuiz = await cls(U.victim, { children: [{ san: "e4", children: [{ san: "e5", children: [{ san: "Nf3", tag: "L1" }] }] }] });
        const direct = sb.as("authenticated", U.victim, `select public.puzzle_quiz_save_verified('${U.victim}', 111111, '${JSON.stringify(QGOOD)}'::jsonb);`);
        const q = sb.admin(`select coalesce(data ? 'qtree', false) from public.puzzles where no=111111;`);
        const none = q.ok && /f/.test(q.out.trim());
        const good = guest.code === 401 && other.code === 403 && added.code === 400 && forged.code === 400 && noQuiz.code === 400 && !direct.ok && none;
        return { breached: !good, evidence: `게스트 ${guest.code} · 남의 퍼즐 ${other.code} · 새 수 ${added.code} · 가짜 태그 ${forged.code} · 문제 수 없는 라인 ${noQuiz.code} · 직접 RPC ${direct.ok ? "성공" : "거부"} · qtree ${none ? "없음" : "생김"}` };
      });
    } },
  { id: "BUG-267b", kind: "hold", title: "다시 분류본 저장 뒤 서버 라인 수 = 클라이언트 라인 수(treeLinesOf 규칙), 생성자가 트리를 고치면 다시 분류본은 버려짐",
    async run({ sb, U }) {
      sb.admin(`update public.puzzles set data = jsonb_set(data, '{tree}', '${JSON.stringify(LEGACY)}'::jsonb) where no=111111;`);
      return withApi(sb, async (call) => {
        const cnt = () => { const r = sb.admin(`select public._puzzle_line_count(111111);`); return r.ok ? Number(r.out.trim()) : -1; };
        const before = cnt();
        const ok = await call(U.victim, { mode: "quiz_classify", no: 111111, qtree: QGOOD });
        const after = cnt();
        const client = clientLines(QGOOD);
        const save = await call(U.dev, { mode: "creator_save", no: 111111, tree: GOOD, lines: GOOD_LINES });
        const q = sb.admin(`select coalesce(data ? 'qtree', false) from public.puzzles where no=111111;`);
        const dropped = q.ok && /f/.test(q.out.trim());
        const good = before === 2 && ok.code === 200 && after === 1 && client === after && save.code === 200 && dropped;
        return { breached: !good, evidence: `원본 라인 ${before} · 다시 분류 저장 ${ok.code} · 서버 라인 ${after} / 클라이언트 ${client} · 트리 편집 ${save.code} 뒤 다시 분류본 ${dropped ? "버려짐" : "남음"}` };
      });
    } },
];
