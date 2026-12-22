// (v0.8.8) 학습 탭 추가 학습 퍼즐 등록 — 서버만 openchesskr 명의로 넣는다. 브라우저가 study_puzzles_put을 직접 부르거나, 남의 퍼즐 번호를 덮거나,
//  /api/puzzle-share(mode: study)에 본문을 실어 보내 openchesskr 이름으로 임의 퍼즐을 올릴 수 있는지 실제 PostgreSQL에서 시험한다.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { idForNo } from "../ids.mjs";

const q = (o) => "$q$" + JSON.stringify(o) + "$q$::jsonb";
const mkRes = () => { const r = { code: 200, body: null, status(c) { r.code = c; return r; }, setHeader() { }, json(b) { r.body = b; return r; } }; return r; };
const last = (r) => String(r.out || "").trim().split("\n").pop();
const said = (r) => (r.ok ? "성공" : "거부");

export default [
  { id: "STUDY-1", kind: "attack", title: "study_puzzles_put(서버 전용)을 브라우저가 직접 부르거나, 서버 신분으로도 남의 퍼즐·잘못된 번호를 덮는가",
    async run({ sb, U }) {
      const item = { no: 111111, data: { id: "study:" + idForNo(111111), themes: ["study"] } };
      const put = "select public.study_puzzles_put(" + q([item]) + ");";
      const anon = sb.as("anon", null, put), auth = sb.as("authenticated", U.mallory, put);
      const wrong = sb.as("service_role", null, put);   // 번호가 id와 맞지 않음
      const plain = sb.as("service_role", null, "select public.study_puzzles_put(" + q([{ no: 111111, data: { id: idForNo(111111), themes: ["study"] } }]) + ");");   // study: 접두사 없음
      const kept = last(sb.admin("select data ->> 'orig' from public.puzzles where no = 111111;")) === "true";
      return { breached: anon.ok || auth.ok || wrong.ok || plain.ok || !kept, evidence: "anon " + said(anon) + " · 로그인 " + said(auth) + " · 번호 불일치 " + said(wrong) + " · 일반 id " + said(plain) + " · 기존 퍼즐 " + (kept ? "그대로" : "바뀜") };
    } },
  { id: "STUDY-2", kind: "attack", title: "/api/puzzle-share mode study: 보낸 본문은 무시되고, 카드의 퍼즐만 openchesskr 명의 공개 퍼즐로 한 번 등록된다(일일 퍼즐로 뽑히지 않음)",
    async run({ sb }) {
      Object.assign(process.env, { VITE_SUPABASE_URL: "https://sb.test", VITE_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "svc" });
      const { default: handler } = await import(pathToFileURL(resolve("api", "puzzle-share.js")).href + "?t=" + Math.random());
      const real = globalThis.fetch, reply = (o, status = 200) => new Response(typeof o === "string" ? o : JSON.stringify(o), { status });
      sb.admin("insert into public.theme_puzzles(theme, puzzle_id, fen, sol, rating) values ('fork', 'abc12', '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', '[\"Rd8#\"]', 900) on conflict do nothing;");
      let err = "";
      const inner = (v) => v.slice(4, -1);   // in.(a,b) → a,b
      const quoted = (v) => inner(v).split(",").map((x) => "'" + x + "'").join(",");
      globalThis.fetch = async (url, opt = {}) => {
        const u = new URL(String(url)), p = u.searchParams;
        if (u.pathname.endsWith("/rate_limit_hit")) return reply(false);
        let sql = null;
        if (u.pathname === "/rest/v1/puzzles") sql = "select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (select no, data ->> 'id' as id from public.puzzles where no in (" + inner(p.get("no")) + ")) t;";
        if (u.pathname === "/rest/v1/theme_puzzles") sql = "select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (select " + p.get("select") + " from public.theme_puzzles where puzzle_id in (" + quoted(p.get("puzzle_id")) + ") and theme in (" + quoted(p.get("theme")) + ")) t;";
        if (u.pathname === "/rest/v1/rpc/study_puzzles_put") sql = "select public.study_puzzles_put(" + q(JSON.parse(opt.body).p_items) + ");";
        if (!sql) return reply({}, 404);
        const r = sb.as("service_role", null, sql);
        if (!r.ok) { err = String(r.err); return reply({ message: err }, 400); }
        return reply(last(r));
      };
      try {
        const call = async () => { const r = mkRes(); await handler({ method: "POST", headers: {}, body: { mode: "study", items: [{ lesson: "t_fork", li: ["abc12"], data: { id: "evil" } }] } }, r); return r; };
        const a = await call(), b = await call();
        const nos = ((a.body && a.body.puzzles) || []).map((x) => x.no);
        const row = nos.length ? last(sb.admin("select count(*) filter (where creator_username = 'openchesskr' and is_public and data -> 'themes' ? 'study') || '/' || count(*) from public.puzzles where no in (" + nos.join(",") + ");")) : "0";
        const li = last(sb.admin("select count(*) from public.puzzles where data ->> 'source' = 'lichess' and data -> 'themes' ? 'checkmate';"));
        const evil = last(sb.admin("select count(*) from public.puzzles where data ->> 'id' = 'evil';"));
        const daily = last(sb.admin("select count(*) from public.puzzles p where p.no = public._daily_puzzle_pick_for(current_date) and p.data ->> 'study' is not null;"));
        const good = a.code === 200 && nos.length >= 4 && row === nos.length + "/" + nos.length && JSON.stringify(a.body) === JSON.stringify(b.body) && li === "1" && evil === "0" && daily === "0";
        return { breached: !good, evidence: "응답 " + a.code + "·" + b.code + " · 등록 " + row + " · Lichess " + li + " · 보낸 본문 " + evil + " · 일일 퍼즐로 뽑힘 " + daily + (err ? " · 오류 " + err.slice(0, 200) : "") };
      } finally { globalThis.fetch = real; }
    } },
];
