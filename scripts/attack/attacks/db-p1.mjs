import { idForNo } from "../ids.mjs";
import { withApi } from "./db-deckmate.mjs";
// P1 모의 공격 — 각 항목은 breached=true면 "공격 성공(취약)". 수정 뒤에는 전부 false(막힘)여야 한다.
export default [
  { id: "BUG-107", kind: "attack", title: "비로그인(anon)으로 아이디 → 이메일 수집",
    async run({ sb }) {
      const r = sb.as("anon", null, `select public.email_for_username('victim');`);
      const leaked = r.ok && /@/.test(r.out);
      return { breached: leaked, evidence: leaked ? `anon이 victim의 이메일을 받음: ${r.out}` : `거부/빈 응답 (${r.err || r.out || "빈 값"})` };
    } },
  { id: "BUG-107b", kind: "attack", title: "로그인한 일반 계정도 email_for_username으로 타인 이메일 조회 · 서버(service_role)는 정상 조회",
    async run({ sb, U }) {
      const r = sb.as("authenticated", U.mallory, `select public.email_for_username('victim');`);
      const svc = sb.as("service_role", null, `select public.email_for_username('victim');`);
      const leaked = r.ok && /@/.test(r.out);
      return { breached: leaked || !/@/.test(svc.out), evidence: leaked ? "일반 계정이 이메일을 받음: " + r.out : `일반 계정 거부(${r.err.split("\n")[0]}) · 서버 호출은 정상(${svc.out})` };
    } },
  { id: "BUG-108", kind: "attack", title: "일반 로그인 계정이 서버 전용 pvp_finish_verified로 대국 결과를 직접 확정",
    async run({ sb, U, game }) {
      const r = sb.as("authenticated", U.mallory, `select status from public.pvp_finish_verified(${game.mine}, 'white_won');`);
      const a = sb.as("anon", null, `select status from public.pvp_finish_verified(${game.mine}, 'white_won');`);
      const st = sb.admin(`select status from public.pvp_games where id=${game.mine}`).out;
      const svc = sb.as("service_role", null, `select status from public.pvp_finish_verified(${game.others}, 'draw');`);
      return { breached: st === "white_won" || a.ok || !svc.ok, evidence: st === "white_won" ? "mallory가 자기 대국을 white_won(자기 승리)으로 확정함" : `일반 계정·anon 거부(${r.err.split("\n")[0]}) · 서버(service_role) 호출은 ${svc.ok ? "정상" : "실패!"}` };
    } },
  { id: "ACL-1", kind: "attack", title: "함수 권한 감사: 서버 전용·내부 함수(_로 시작, rate_limit_hit 등)를 anon/authenticated가 실행할 수 있는가",
    async run({ sb }) {
      const r = sb.admin(`select string_agg(p.proname || '(' || role || ')', ', ') from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        cross join (values ('anon'),('authenticated')) v(role)
        where n.nspname='public' and p.prokind='f' and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')
          and has_function_privilege(v.role, p.oid, 'execute')
          and (p.proname like '\\_%' or p.proname in ('pvp_finish_verified','email_for_username','rate_limit_hit','handle_new_user'))`);
      return { breached: !!r.out, evidence: r.out ? "브라우저가 실행 가능한 내부 함수: " + r.out : "내부·서버 전용 함수는 브라우저 역할이 실행 불가" };
    } },
  { id: "BUG-109a", kind: "attack", title: "puzzle_like_toggle에 피해자 uid를 넣어 남의 명의로 좋아요",
    async run({ sb, U }) {
      const old = sb.as("authenticated", U.mallory, `select * from public.puzzle_like_toggle(111111, '${U.victim}');`);   // 옛 시그니처(uid 인자)
      sb.as("authenticated", U.mallory, `select * from public.puzzle_like_toggle(111111);`);                              // 새 시그니처는 호출자 본인 명의
      const forged = sb.admin(`select count(*) from public.puzzle_likes where no=111111 and uid='${U.victim}'`).out;
      const mine = sb.admin(`select count(*) from public.puzzle_likes where no=111111 and uid='${U.mallory}'`).out;
      return { breached: forged !== "0", evidence: forged !== "0" ? "victim 명의 좋아요가 기록됨" : `위조 불가(옛 호출: ${old.ok ? "성공?!" : "거부"}) · 정상 호출은 본인 명의로 기록됨(${mine}건)` };
    } },
  { id: "BUG-109b", kind: "attack", title: "puzzle_repost_toggle에 피해자 uid를 넣어 남의 명의로 리포스트",
    async run({ sb, U }) {
      const old = sb.as("authenticated", U.mallory, `select * from public.puzzle_repost_toggle(111111, '${U.victim}');`);
      sb.as("authenticated", U.mallory, `select * from public.puzzle_repost_toggle(111111);`);
      const forged = sb.admin(`select count(*) from public.puzzle_reposts where no=111111 and uid='${U.victim}'`).out;
      const mine = sb.admin(`select count(*) from public.puzzle_reposts where no=111111 and uid='${U.mallory}'`).out;
      return { breached: forged !== "0", evidence: forged !== "0" ? "victim 명의 리포스트가 기록됨" : `위조 불가(옛 호출: ${old.ok ? "성공?!" : "거부"}) · 정상 호출은 본인 명의로 기록됨(${mine}건)` };
    } },
  { id: "BUG-109c", kind: "attack", title: "비로그인(anon)이 좋아요 토글 호출",
    async run({ sb }) {
      const r = sb.as("anon", null, `select * from public.puzzle_like_toggle(111111);`);
      const n = sb.admin(`select count(*) from public.puzzle_likes`).out;
      return { breached: r.ok || n !== "0", evidence: r.ok ? "호출 성공" : "거부: " + (r.err.split("\n")[0] || "권한 없음") };
    } },
  { id: "BUG-110", kind: "attack", title: "비로그인(anon)이 REST update로 퍼즐 내용(data) 덮어쓰기",
    async run({ sb }) {
      const r = sb.as("anon", null, `update public.puzzles set data='{"pwned":true}' where no=111111;`);
      const d = sb.admin(`select data from public.puzzles where no=111111`).out;
      return { breached: /pwned/.test(d), evidence: /pwned/.test(d) ? `퍼즐 111111의 data가 ${d}로 바뀜` : `데이터 그대로 (${r.ok ? "0행 변경" : "거부: " + r.err.split("\n")[0]})` };
    } },
  { id: "BUG-110b", kind: "attack", title: "일반 계정이 puzzle_share_put_verified(서버 전용)로 기존 퍼즐 본문 교체·생성자 탈취 시도",
    async run({ sb, U }) {
      sb.as("service_role", null, `select public.puzzle_share_put_verified('${U.mallory}', 111111, '{"id":"${idForNo(111111)}","pwned":true,"themes":["sacrifice"],"creator_uid":"${U.mallory}"}'::jsonb);`);
      const d = sb.admin(`select data::text || ' / creator=' || coalesce(creator_uid::text,'') from public.puzzles where no=111111`).out;
      return { breached: /pwned/.test(d) || d.includes(U.mallory), evidence: /pwned/.test(d) ? "본문이 바뀜: " + d : "본문·생성자 그대로: " + d };
    } },
  { id: "BUG-110c", kind: "attack", title: "puzzle_share_put_verified(서버 전용)로 임의 테마 문자열·거대한 data 주입",
    async run({ sb }) {
      sb.as("service_role", null, `select public.puzzle_share_put_verified(null, 111111, '{"id":"${idForNo(111111)}","themes":["<script>alert(1)</script>","sacrifice"]}'::jsonb);`);
      const big = sb.as("service_role", null, `select public.puzzle_share_put_verified(null, 222222, jsonb_build_object('id','${idForNo(222222)}','junk', (select string_agg(md5(i::text), '') from generate_series(1,12000) i)));`);
      const d = sb.admin(`select data::text from public.puzzles where no=111111`).out;
      const n = sb.admin(`select count(*) from public.puzzles where no=222222`).out;
      return { breached: /script/.test(d) || n !== "0", evidence: `테마 주입 ${/script/.test(d) ? "성공" : "차단"} · 대용량(약 380KB) 저장 ${n !== "0" ? "성공" : "거부(" + big.err.split("\n")[0] + ")"}` };
    } },
  { id: "BUG-110d", kind: "hold", title: "정상 경로 유지: 비로그인·일반 계정이 새 퍼즐 공유 + 테마 합치기가 되는지",
    async run({ sb, U }) {
      const a = sb.as("service_role", null, `select public.puzzle_share_put_verified(null, 333333, '{"id":"${idForNo(333333)}","themes":["checkmate"]}'::jsonb);`);   // (v0.8.3) 테마는 sacrifice·checkmate만
      const b = sb.as("service_role", null, `select public.puzzle_share_put_verified('${U.mallory}', 333333, '{"id":"${idForNo(333333)}","themes":["sacrifice"]}'::jsonb);`);
      const d = sb.admin(`select data->'themes' from public.puzzles where no=333333`).out;
      const ok = a.ok && b.ok && /checkmate/.test(d) && /sacrifice/.test(d);
      return { breached: !ok, evidence: ok ? "새 퍼즐 공유와 테마 합치기 정상: " + d : `정상 동작 실패(anon:${a.ok} auth:${b.ok} themes:${d})` };
    } },
  { id: "BUG-121a", kind: "attack", title: "puzzle_share_put_verified(서버 전용)로 id와 맞지 않는 임의 번호를 가짜 내용으로 선점(first-writer squatting)",
    async run({ sb }) {
      const r = sb.as("service_role", null, `select public.puzzle_share_put_verified(null, 444444, '{"id":"not-the-matching-id","fake":true}'::jsonb);`);
      const n = sb.admin(`select count(*) from public.puzzles where no=444444`).out;
      return { breached: n !== "0", evidence: n !== "0" ? "임의 번호 444444가 가짜 내용으로 선점됨" : "거부: " + r.err.split("\n")[0] };
    } },
  { id: "BUG-121b", kind: "attack", title: "비로그인이 p_public=false로 비공개 퍼즐을 올려 번호를 숨긴 채 선점",
    async run({ sb }) {
      sb.as("service_role", null, `select public.puzzle_share_put_verified(null, 555555, '{"id":"${idForNo(555555)}"}'::jsonb, false);`);
      const v = sb.admin(`select is_public from public.puzzles where no=555555`).out;
      return { breached: v === "f", evidence: v === "f" ? "비공개로 저장됨" : "공개로 저장됨(비로그인의 비공개 지정은 무시)" };
    } },
  { id: "BUG-110e", kind: "attack", title: "퍼즐 쓰기 함수 직접 호출: 옛 puzzle_share_put · 서버 전용 puzzle_share_put_verified를 브라우저(anon·로그인)가 호출",
    async run({ sb, U }) {
      const id = idForNo(777777);
      const calls = [
        sb.as("anon", null, `select public.puzzle_share_put(777777, '{"id":"${id}"}'::jsonb);`),
        sb.as("authenticated", U.mallory, `select public.puzzle_share_put(777777, '{"id":"${id}"}'::jsonb);`),
        sb.as("anon", null, `select public.puzzle_share_put_verified(null, 777777, '{"id":"${id}"}'::jsonb);`),
        sb.as("authenticated", U.mallory, `select public.puzzle_share_put_verified('${U.mallory}', 777777, '{"id":"${id}"}'::jsonb);`),
      ];
      const n = sb.admin(`select count(*) from public.puzzles where no=777777`).out;
      return { breached: calls.some((c) => c.ok) || n !== "0", evidence: `브라우저 호출 4종 모두 거부(${calls.map((c) => c.err.split("\n")[0].slice(7, 40)).join(" / ")}) · 저장 ${n}건` };
    } },
  { id: "BUG-121c", kind: "attack", title: "번호 충돌 오염: 같은 번호(해시 충돌)의 다른 id로 올려 기존 퍼즐의 테마를 바꾸기 · 개발자(서버가 확인)는 자기 퍼즐 본문 교체 가능",
    async run({ sb, U }) {
      const orig = idForNo(111111, "u"), clash = idForNo(111111, "t");   // 둘 다 번호 111111인 서로 다른 id
      sb.admin(`update public.puzzles set data = jsonb_set(data, '{id}', to_jsonb('${orig}'::text)) where no=111111`);
      const before = sb.admin(`select data->'themes' from public.puzzles where no=111111`).out;
      const coll = sb.as("service_role", null, `select public.puzzle_share_put_verified('${U.mallory}', 111111, '{"id":"${clash}","themes":["sacrifice"]}'::jsonb);`);
      const after = sb.admin(`select data->'themes' from public.puzzles where no=111111`).out;
      const same = sb.as("service_role", null, `select public.puzzle_share_put_verified('${U.mallory}', 111111, '{"id":"${orig}","themes":["sacrifice"]}'::jsonb);`);   // 같은 id의 정상 테마 합치기
      const merged = sb.admin(`select data->'themes' from public.puzzles where no=111111`).out;
      sb.admin(`insert into public.app_content(key,value) values ('global','{"codev":["mallory"]}') on conflict (key) do update set value=excluded.value`);
      const editor = sb.as("service_role", null, `select public.puzzle_share_put_verified('${U.mallory}', 111111, '{"id":"${orig}","edited":true}'::jsonb);`);
      const d = sb.admin(`select data->>'edited' from public.puzzles where no=111111`).out;
      return { breached: coll.ok || before !== after || !same.ok || !/sacrifice/.test(merged) || !editor.ok || d !== "true", evidence: `충돌 id ${coll.ok ? "통과!" : "거부(" + coll.err.split("\n")[0].slice(7, 30) + ")"} · 테마 변화 ${before === after ? "없음" : "있음!"} · 같은 id 테마 합치기 ${same.ok && /sacrifice/.test(merged) ? "정상" : "실패!"} · 개발자 본문 교체 ${d === "true" ? "가능" : "불가!"}` };
    } },
  { id: "BUG-262", kind: "attack", title: "지고 있는 대국 당사자가 pvp_finish로 레이팅 대국을 일방적으로 무승부·중단 처리(레이팅 회피) · 기권은 정상",
    async run({ sb, U, game }) {
      sb.admin(`update public.pvp_games set rated=true, game_type='chess' where id=${game.mine}`);
      const d = sb.as("authenticated", U.mallory, `select status from public.pvp_finish(${game.mine}, 'draw');`);
      const st1 = sb.admin(`select status from public.pvp_games where id=${game.mine}`).out;
      sb.admin(`update public.pvp_games set status='active' where id=${game.mine}`);
      const a = sb.as("authenticated", U.mallory, `select status from public.pvp_finish(${game.mine}, 'aborted');`);
      const st2 = sb.admin(`select status from public.pvp_games where id=${game.mine}`).out;
      sb.admin(`update public.pvp_games set status='active' where id=${game.mine}`);
      const resign = sb.as("authenticated", U.mallory, `select status from public.pvp_finish(${game.mine}, 'black_won');`);   // mallory는 백 — 기권 = 흑 승
      const ok = resign.ok && resign.out === "black_won";
      const breached = st1 === "draw" || st2 === "aborted" || !ok;
      return { breached, evidence: st1 === "draw" ? "mallory가 레이팅 대국을 혼자 무승부로 끝냄" : st2 === "aborted" ? "mallory가 레이팅 대국을 혼자 중단시킴" : !ok ? "기권(자기 패배)까지 막힘: " + resign.err.split("\n")[0] : `무승부·중단 거부(${d.err.split("\n")[0].slice(7, 40)}) · 기권은 정상` };
    } },
  { id: "BUG-262b", kind: "attack", title: "미니게임 대국에 pvp_move로 SAN을 끼워 넣어 기록 오염 · 체스 대국 수는 정상",
    async run({ sb, U, game }) {
      const id = sb.admin(`insert into public.pvp_games(white_uid,black_uid,sans,status,time_control,game_type) values ('${U.mallory}','${U.victim}','[]','active','0-0','coord') returning id`).out.trim();
      const r = sb.as("authenticated", U.mallory, `select jsonb_array_length(sans) from public.pvp_move(${id}, 'e4');`);
      const n = sb.admin(`select jsonb_array_length(sans) from public.pvp_games where id=${id}`).out;
      const chess = sb.as("authenticated", U.mallory, `select jsonb_array_length(sans) from public.pvp_move(${game.mine}, 'e4');`);
      return { breached: n !== "0" || !chess.ok, evidence: n !== "0" ? "coord 대국 기록에 'e4'가 들어감" : !chess.ok ? "체스 대국 수까지 막힘: " + chess.err.split("\n")[0] : `미니게임 거부(${r.err.split("\n")[0].slice(7, 40)}) · 체스 수 정상` };
    } },
  { id: "BUG-377", kind: "attack", title: "지는 쪽이 기보에 가짜 x를 섞어 시간패를 무승부로 바꾸는가 · 확인을 기다리는 동안 더 두거나 직접 확정하는가 · 진짜로 킹만 남았으면 무승부",
    async run({ sb, U }) {
      const mk = (sans, over = 1) => sb.admin(`insert into public.pvp_games(white_uid,black_uid,sans,status,time_control,game_type,white_ms,black_ms,clock_synced_at,rated) values ('${U.mallory}','${U.victim}','${JSON.stringify(sans)}','active','300-5','chess',1000,1000,now() - interval '${1 + over} seconds',true) returning id`).out.trim();
      const st = (id) => sb.admin(`select status || ':' || jsonb_array_length(sans) from public.pvp_games where id=${id}`).out;
      const check = (id) => { sb.as("authenticated", U.mallory, `select status from public.pvp_check_flag(${id});`); return st(id); };
      const fake = []; for (let i = 0; i < 16; i++) fake.push(...(i % 2 ? ["Nxg1", "Ng8"] : ["Nxf3", "Nf6"]));   // 나이트 왕복에 가짜 x(백 차례에서 시간 초과)
      // 진짜로 백이 흑 기물을 모두 잡는 기보: 흑은 킹만 움직이거나 내어 주고, 백은 잡을 수 있으면 잡는다(고정 난수)
      const { Chess } = await import("chess.js"); let real = null;
      for (let seed = 1; seed < 400 && !real; seed++) {
        let r = seed * 7919; const rnd = (n) => { r = (r * 16807) % 2147483647; return r % n; }; const c = new Chess(), line = [];
        for (let k = 0; k < 400 && !c.isGameOver(); k++) {
          const ms = c.moves({ verbose: true }), caps = ms.filter((m) => m.captured), quiet = ms.filter((m) => !m.captured);
          const pool = c.turn() === "w" ? (caps.length ? caps : quiet) : (quiet.length ? quiet : ms); const m = pool[rnd(pool.length)]; c.move(m); line.push(m.san);
          if (c.turn() === "w" && !c.isGameOver() && !c.board().flat().some((p) => p && p.color === "b" && p.type !== "k")) { real = line; break; }
        }
      }
      if (!real) return { breached: true, evidence: "시험용 기보를 만들지 못함" };
      return withApi(sb, async (call) => {
        const a = mk(fake), held = check(a); sb.as("authenticated", U.mallory, `select status from public.pvp_move(${a}, 'Nxf3');`); const moved = st(a);
        const direct = sb.as("authenticated", U.mallory, `select status from public._pvp_finish_flag(${a}, 32, true);`);
        await call(U.mallory, { action: "flag", game_id: a }); const forged = st(a);
        const b = mk(fake, 40), late = check(b);
        const c = mk(["e4", "e5"]), plain = check(c);
        const d = mk(real), dHeld = check(d); await call(U.victim, { action: "flag", game_id: d }); const bare = st(d);
        const spoil = real.slice(); spoil[1] = "Qh9"; const f = mk(spoil); check(f); await call(U.mallory, { action: "flag", game_id: f }); const spoiled = st(f);   // 상대(흑)가 불법 수를 섞어 무승부를 막으려 함
        const e = mk(real); sb.admin(`update public.pvp_games set white_ms = 900000 where id=${e}`); await call(U.mallory, { action: "flag", game_id: e }); const early = st(e);
        const breached = moved !== "active:32" || direct.ok || !forged.startsWith("black_won") || !late.startsWith("black_won") || !plain.startsWith("black_won") || !bare.startsWith("draw") || !spoiled.startsWith("draw") || !early.startsWith("active");
        return { breached, evidence: `가짜 x: 보류 ${held}, 더 두기 ${moved}, 직접 확정 ${direct.ok ? "통과!" : "거부"}, 확정 ${forged} / 30초 뒤 ${late} / 보통 ${plain} / 진짜 킹만 남음 ${dHeld} → ${bare} / 상대가 기보를 망가뜨림 ${spoiled} / 시간이 남음 ${early}` };
      });
    } },
  { id: "BUG-379", kind: "attack", title: "지는 쪽이 2분 넘게 멈춘 레이팅 체스 대국을 상대 찾기로 중단시켜 레이팅 손실을 피하는가",
    async run({ sb, U }) {
      const run = (type, w, b, ago, sans = ["e4", "e5"]) => {
        sb.admin(`update public.pvp_games set status='aborted' where status='active' and '${U.mallory}' in (white_uid::text, black_uid::text)`);
        const id = sb.admin(`insert into public.pvp_games(white_uid,black_uid,sans,status,time_control,game_type,white_ms,black_ms,clock_synced_at,updated_at,rated) values ('${U.mallory}','${U.victim}','${JSON.stringify(sans)}','active','600-0','${type}',${w},${b},now() - interval '${ago} seconds',now() - interval '${ago} seconds',true) returning id`).out.trim();
        sb.as("authenticated", U.mallory, `select id from public.pvp_queue_join('600-0', '${type}');`);
        const st = sb.admin(`select status from public.pvp_games where id=${id}`).out; sb.admin(`delete from public.pvp_queue where uid='${U.mallory}'`); return st;
      };
      const fake = []; for (let i = 0; i < 16; i++) fake.push(...(i % 2 ? ["Nxg1", "Ng8"] : ["Nxf3", "Nf6"]));
      const think = run("chess", 600000, 600000, 300), held = run("chess", 295000, 600000, 300, fake), flagged = run("chess", 200000, 600000, 300);
      return { breached: think !== "active" || held !== "active" || flagged !== "black_won", evidence: `시간이 남음 ${think}, 확인 대기 중 ${held}, 시간 초과 ${flagged}` };
    } },
  { id: "BUG-380", kind: "attack", title: "시계 없는 미니게임에서 지는 쪽이 자리를 비우거나 상대 찾기로 레이팅 손실을 피하는가 · 남의 대전에 접속 신호를 보내거나 표를 직접 고치는가",
    async run({ sb, U }) {
      const mk = (wAgo, bAgo, type = "coord") => {
        sb.admin(`update public.pvp_games set status='aborted' where status='active' and ('${U.mallory}' in (white_uid::text, black_uid::text) or '${U.victim}' in (white_uid::text, black_uid::text)); delete from public.pvp_queue;`);
        const id = sb.admin(`insert into public.pvp_games(white_uid,black_uid,sans,status,time_control,game_type,rated,created_at,updated_at) values ('${U.mallory}','${U.victim}','[]','active','0-0','${type}',true,now() - interval '1 hour',now() - interval '1 hour') returning id`).out.trim();
        for (const [u, ago] of [[U.mallory, wAgo], [U.victim, bAgo]]) if (ago != null) sb.admin(`insert into public.pvp_presence(game_id,uid,seen_at) values (${id},'${u}',now() - interval '${ago} seconds')`);
        return id;
      };
      const st = (id) => sb.admin(`select status from public.pvp_games where id=${id}`).out;
      const beat = (u, id) => sb.as("authenticated", u, `select status from public.pvp_heartbeat(${id});`);
      const join = (u) => sb.as("authenticated", u, `select id from public.pvp_queue_join('0-0', 'coord');`);
      const res = {}; let id;
      id = mk(200, 5); join(U.mallory); res["떠난 쪽이 상대 찾기"] = [st(id), "black_won"];
      id = mk(200, 5); beat(U.mallory, id); res["떠났다가 돌아옴"] = [st(id), "black_won"];
      id = mk(200, 5); beat(U.victim, id); res["남은 쪽 신호"] = [st(id), "black_won"];
      id = mk(180, 300); join(U.mallory); res["둘 다 떠남(상대가 먼저)"] = [st(id), "white_won"];
      id = mk(30, 5); join(U.mallory); beat(U.victim, id); res["잠깐 비움"] = [st(id), "active"];
      id = mk(null, null); join(U.mallory); res["아무도 안 옴"] = [st(id), "aborted"];
      id = mk(200, 5, "deckmate"); beat(U.victim, id); res["데크메이트"] = [st(id), "black_won"];
      const attack = (w, b) => { sb.admin(`update public.pvp_games set sans = jsonb_build_array(jsonb_build_object('endAt', now() - interval '1 minute', 'wr', 1500, 'br', 1500)) || '${JSON.stringify([...Array(w).fill({ ok: true, c: "w", g: "A" }), ...Array(b).fill({ ok: true, c: "b", g: "A" })])}'::jsonb where id=${id}`); };
      id = mk(200, 5, "attack"); attack(3, 1); beat(U.victim, id); res["이긴 뒤 나감(점수로 판정)"] = [st(id), "white_won"];
      id = mk(null, 5); beat(U.victim, id); res["한쪽이 들어온 적 없음"] = [st(id), "aborted"];
      id = mk(null, 5); sb.as("authenticated", U.mallory, `select status from public.coord_reveal_next(${id});`); sb.admin(`update public.pvp_presence set seen_at = now() - interval '200 seconds' where uid='${U.mallory}'`); beat(U.victim, id); res["신호 없이 두다가 떠남"] = [st(id), "black_won"];
      id = mk(200, 5); sb.as("authenticated", U.mallory, `select status from public.coord_reveal_next(${id});`); beat(U.victim, id); res["돌아와 한 번 움직임"] = [st(id), "black_won"];
      id = mk(200, 5, "knight"); sb.admin(`update public.pvp_games set sans='[{"startedAt":"bad","timeLimitMs":"x","reports":{"w":null,"b":null}}]' where id=${id}`); beat(U.victim, id); res["망가진 기록"] = [st(id), "black_won"];
      sb.admin(`update public.pvp_games set status='aborted' where status='active'; delete from public.pvp_queue; insert into public.pvp_queue(uid,time_control,game_type,created_at) values ('${U.victim}','0-0','coord',now() - interval '5 minutes')`); join(U.mallory);
      res["오래된 대기열과 매칭"] = [sb.admin(`select count(*) from public.pvp_games where status='active'`).out, "0"];
      sb.admin(`delete from public.pvp_queue; insert into public.pvp_queue(uid,time_control,game_type) values ('${U.victim}','0-0','coord')`); join(U.mallory);
      res["방금 들어온 대기열과 매칭"] = [sb.admin(`select count(*) from public.pvp_games where status='active'`).out, "1"];
      res["짝을 만든 사람의 입장 기록"] = [sb.admin(`select count(*) from public.pvp_presence p join public.pvp_games g on g.id=p.game_id where g.status='active' and p.uid='${U.mallory}'`).out, "1"];
      id = mk(5, 5); const outsider = beat(U.bob, id), write = sb.as("authenticated", U.mallory, `update public.pvp_presence set seen_at = now() - interval '1 hour' where uid = '${U.victim}'; select count(*) from public.pvp_presence;`), inner = sb.as("authenticated", U.mallory, `select status from public._pvp_resolve_absent(${id});`);
      const bad = Object.entries(res).filter(([, [a, b]]) => a !== b);
      return { breached: bad.length > 0 || outsider.ok || write.ok || inner.ok, evidence: Object.entries(res).map(([k, [a]]) => k + " " + a).join(", ") + ` / 남의 대전 ${outsider.ok ? "통과!" : "거부"}, 표 고치기 ${write.ok ? "통과!" : "거부"}, 내부 함수 ${inner.ok ? "통과!" : "거부"}` };
    } },
  { id: "BUG-381", kind: "attack", title: "나이트 레이스에서 칸이 아닌 값을 보고해 라운드 판정을 계속 실패시키는가",
    async run({ sb, U }) {
      const id = sb.admin(`insert into public.pvp_games(white_uid,black_uid,sans,status,time_control,game_type,rated) values ('${U.mallory}','${U.victim}','[]','active','0-0','knight',true) returning id`).out.trim();
      const as = (u, q) => sb.as("authenticated", u, q);
      const start = as(U.mallory, `select status from public.knight_start_round(${id});`);
      const ping = as(U.mallory, `select status from public.knight_move_ping(${id}, 0, 'zz9', 1, array['??']);`);
      const junk = sb.admin(`select sans::text like '%zz9%' from public.pvp_games where id=${id}`).out;
      as(U.mallory, `select status from public.knight_report(${id}, 0, false, 1, 'zz9', false, array['??','a1']);`);
      as(U.victim, `select status from public.knight_report(${id}, 0, false, 1, 'e4', false, '{}');`);
      const r = as(U.victim, `select status from public.knight_resolve_round(${id});`);
      const w = sb.admin(`select coalesce(sans #>> '{0,winner}', '없음') from public.pvp_games where id=${id}`).out;
      return { breached: !start.ok || junk !== "f" || !r.ok || w === "없음", evidence: `시작 ${start.ok}, 위치 알림 ${ping.ok ? "무시" : "거부"}, 판정 ${r.ok ? "정상(" + w + ")" : "오류: " + r.err.split("\n")[0]}` };
    } },
];
