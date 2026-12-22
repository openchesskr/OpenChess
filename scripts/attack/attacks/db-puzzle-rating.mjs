// (v0.8.7 퍼즐 개편 6단계) 퍼즐 레이팅 서버화 — 예전엔 브라우저가 Elo를 계산해 공개 프로필에 올렸고 서버는 0~4000으로 자르기만 했다.
// 이제 puzzle_rating_result가 퍼즐마다 첫 결과 한 번만 반영하고, 공개 값은 서버 값으로 덮어쓴다.
// breached=true는 attack이면 '조작 성공', hold이면 '정상 기능이 깨짐'.
const J = (r) => { try { return JSON.parse(r.out); } catch { return null; } };
const res = (sb, uid, no, win, hint = "null") => J(sb.as("authenticated", uid, `select public.puzzle_rating_result(${no}, ${win}, ${hint});`)) || {};
const pubR = (sb, uid) => Number(sb.admin(`select pub->>'puzzleRating' from public.profiles where id='${uid}'`).out.trim());
const stateR = (sb, uid) => Number(sb.admin(`select rating from public.puzzle_rating_state where uid='${uid}'`).out.trim());
const addPuzzle = (sb, no, creator, extra = {}) => sb.admin(`insert into public.puzzles(no,data,creator_uid) values (${no}, $q$${JSON.stringify({ tree: { children: [{ san: "e4" }] }, ...extra })}$q$::jsonb, ${creator ? `'${creator}'` : "null"}) on conflict (no) do nothing;`);

export default [
  { id: "PR6-a", kind: "attack", title: "같은 퍼즐을 반복해 풀어 퍼즐 레이팅 올리기",
    async run({ sb, U }) {
      const first = res(sb, U.mallory, 111111, true, 1500);
      for (let i = 0; i < 6; i++) res(sb, U.mallory, 111111, true, 1500);
      const r = stateR(sb, U.mallory), events = sb.admin(`select count(*) from public.puzzle_rating_events where uid='${U.mallory}'`).out.trim();
      return { breached: r !== first.rating || events !== "1", evidence: `첫 결과 ${first.delta >= 0 ? "+" : ""}${first.delta} → ${first.rating}, 6번 더 풀어도 ${r} (반영 ${events}회)` };
    } },
  { id: "PR6-b", kind: "attack", title: "(BUG-269) 내가 올린 퍼즐에 없는 srcNo를 넣어 '내 퍼즐 제외' 피하기 · 트리 없는 유령 번호로 반영받기",
    async run({ sb, U }) {
      addPuzzle(sb, 222222, U.mallory, { srcNo: "999998" });
      const a = res(sb, U.mallory, 222222, true, 1800);
      sb.admin(`insert into public.puzzles(no,data) values (222223, '{}'::jsonb) on conflict do nothing;`);
      const g = sb.as("authenticated", U.mallory, `select public.puzzle_rating_result(222223, true, 1800);`);
      const n = sb.as("authenticated", U.mallory, `select public.puzzle_rating_result(987654, true, 1800);`);
      return { breached: a.counted === true || g.ok || n.ok, evidence: `가짜 srcNo 내 퍼즐: counted=${a.counted}(${a.reason}) · 트리 없는 행 ${g.ok ? "통과" : "거부"} · 없는 번호 ${n.ok ? "통과" : "거부"}` };
    } },
  { id: "PR6-h", kind: "attack", title: "(BUG-269) 부계정이 만든 쉬운 퍼즐 수십 개로 레이팅 올리기(같은 생성자 하루 20개)",
    async run({ sb, U }) {
      let counted = 0;
      for (let i = 0; i < 25; i++) { addPuzzle(sb, 700000 + i, U.bob); sb.admin(`delete from public.rate_limits where key like 'prate:s:%';`); if (res(sb, U.mallory, 700000 + i, true, 1800).counted) counted++; }
      return { breached: counted > 20, evidence: `같은 생성자 퍼즐 25개 → ${counted}개만 반영(하루 한도 20)` };
    } },
  { id: "PR6-i", kind: "attack", title: "(BUG-269) 결과 몇 개를 동시에 보내 레이팅 갱신 덮어쓰기(행 잠금)",
    async run({ sb }) {
      const fn = sb.admin(`select prosrc from pg_proc where proname='puzzle_rating_result'`).out;
      const locked = /from public\.puzzle_rating_state where uid = v_uid for update/.test(fn);
      return { breached: !locked, evidence: locked ? "사용자 레이팅 행을 잠근 뒤 계산(동시 결과는 차례로 반영)" : "잠금 없음" };
    } },
  { id: "PR6-c", kind: "attack", title: "내가 만든 퍼즐로 레이팅 올리기",
    async run({ sb, U }) {
      const r = res(sb, U.victim, 111111, true, 600);
      return { breached: r.counted === true || r.delta !== 0, evidence: `생성자 본인 결과: counted=${r.counted}, reason=${r.reason}` };
    } },
  { id: "PR6-d", kind: "attack", title: "난이도 힌트를 위조해 큰 점수 얻기 · 이미 정해진 난이도 바꾸기",
    async run({ sb, U }) {
      const a = res(sb, U.mallory, 111111, true, 99999);
      const d1 = sb.admin(`select rating from public.puzzle_difficulty where no=111111`).out.trim();
      addPuzzle(sb, 333333, U.victim);
      res(sb, U.bob, 333333, false, 600);
      const before = sb.admin(`select rating from public.puzzle_difficulty where no=333333`).out.trim();
      const c = res(sb, U.mallory, 333333, true, 1800);
      const after = sb.admin(`select rating from public.puzzle_difficulty where no=333333`).out.trim();
      return { breached: Number(d1) > 1800 || a.delta > 24 || c.delta > 24 || Number(after) > Number(before), evidence: `힌트 99999 → 시작 난이도 ${d1}(상한 1800), 변화 +${a.delta} · 333333 난이도 ${before} → 위조 힌트 1800 뒤 ${after}` };
    } },
  { id: "PR6-e", kind: "attack", title: "공개 프로필 puzzleRating 직접 조작 · 레이팅 표 직접 쓰기",
    async run({ sb, U }) {
      res(sb, U.mallory, 111111, false, 1500);
      const base = stateR(sb, U.mallory);
      sb.as("authenticated", U.mallory, `update public.profiles set pub = pub || '{"puzzleRating": 3999}' where id='${U.mallory}';`);
      const w1 = sb.as("authenticated", U.mallory, `update public.puzzle_rating_state set rating=3000 where uid='${U.mallory}';`);
      const w2 = sb.as("authenticated", U.mallory, `insert into public.puzzle_difficulty(no,rating) values (444444, 100);`);
      const w3 = sb.as("authenticated", U.mallory, `delete from public.puzzle_rating_events where uid='${U.mallory}';`);
      const rd = sb.as("authenticated", U.mallory, `select count(*) from public.puzzle_rating_state;`);
      const top = sb.as("anon", null, `select string_agg(username || ':' || rating, ',') from public.puzzle_rating_leaderboard(5);`).out;
      const p = pubR(sb, U.mallory), s = stateR(sb, U.mallory);
      return { breached: p !== base || s !== base || w1.ok && /UPDATE [1-9]/.test(w1.out) || w2.ok || (w3.ok && /DELETE [1-9]/.test(w3.out)) || (rd.ok && rd.out.trim() !== "0" && !/denied/.test(rd.err || "")) || /3999/.test(top),
        evidence: `공개 값 ${p}(서버 ${s}) · 표 쓰기 ${w1.ok ? "통과?" : "거부"}/${w2.ok ? "통과?" : "거부"}/${w3.ok ? "통과?" : "거부"} · 표 읽기 ${rd.ok ? rd.out.trim() : "거부"}` };
    } },
  { id: "PR6-f", kind: "attack", title: "게스트가 레이팅 결과 보내기 · 몰아서 보내기(초당 한도)",
    async run({ sb, U }) {
      const g = sb.as("anon", null, `select public.puzzle_rating_result(111111, true, 1500);`);
      for (let i = 0; i < 8; i++) addPuzzle(sb, 500000 + i, U.victim);
      const rs = []; for (let i = 0; i < 8; i++) rs.push(res(sb, U.mallory, 500000 + i, true, 1500));
      const counted = rs.filter((r) => r.counted).length;
      return { breached: g.ok || counted > 5, evidence: `게스트 ${g.ok ? "통과" : "거부"} · 10초 안에 8개 → ${counted}개만 반영(한도 5)` };
    } },
  { id: "PR6-g", kind: "hold", title: "정상 흐름: 기존 공개 값 이월, 승패 반영, economy_get·공개 프로필이 서버 값과 같음",
    async run({ sb, U }) {
      sb.admin(`delete from public.puzzle_rating_state where uid='${U.bob}'; update public.profiles set pub='{"puzzleRating":1234}'::jsonb where id='${U.bob}';`);
      // 가드가 위 update 때 이미 기준선을 만들 수 있으므로, 이월은 "이 업데이트 전 값"이 아니라 마이그레이션 문장과 같은 규칙으로 확인한다
      sb.admin(`delete from public.puzzle_rating_state where uid='${U.bob}'; alter table public.profiles disable trigger profiles_pub_guard; update public.profiles set pub='{"puzzleRating":1234}'::jsonb where id='${U.bob}'; alter table public.profiles enable trigger profiles_pub_guard;`);
      const eco = J(sb.as("authenticated", U.bob, `select public.economy_get();`)) || {};
      const w = res(sb, U.bob, 111111, true, 1500);
      addPuzzle(sb, 666666, U.victim);
      const l = res(sb, U.bob, 666666, false, 900);
      const e2 = J(sb.as("authenticated", U.bob, `select public.economy_get();`)) || {};
      const p = pubR(sb, U.bob);
      const diff = J(sb.as("authenticated", U.bob, `select public.puzzle_difficulty_of(111111);`)) || {};
      const ok = eco.puzzleRating === 1234 && w.counted && w.delta > 0 && l.counted && l.delta < 0 && e2.puzzleRating === w.rating + l.delta && p === e2.puzzleRating && diff.attempts === 1 && diff.rating < 1500;
      return { breached: !ok, evidence: `이월 ${eco.puzzleRating} → 승 +${w.delta} → 패 ${l.delta} = ${e2.puzzleRating}, 공개 ${p}, 퍼즐 난이도 ${diff.rating}(시도 ${diff.attempts})` };
    } },
  { id: "PR7-a", kind: "attack", title: "(7단계) Lichess 전술 퍼즐: 지어낸 id · 같은 퍼즐 반복 · 게스트 · 반입 표 직접 쓰기",
    async run({ sb, U }) {
      sb.admin(`insert into public.lichess_puzzles(id,rating,themes) values ('AbC12', 1500, 'fork');`);
      const fake = sb.as("authenticated", U.mallory, `select public.lichess_puzzle_result('ZZZZZ', true);`);
      const bad = sb.as("authenticated", U.mallory, `select public.lichess_puzzle_result('x'' or 1=1', true);`);
      const r1 = J(sb.as("authenticated", U.mallory, `select public.lichess_puzzle_result('AbC12', true);`)) || {};
      for (let i = 0; i < 4; i++) sb.as("authenticated", U.mallory, `select public.lichess_puzzle_result('AbC12', true);`);
      const after = stateR(sb, U.mallory);
      const g = sb.as("anon", null, `select public.lichess_puzzle_result('AbC12', true);`);
      const w = sb.as("authenticated", U.mallory, `insert into public.lichess_puzzles(id,rating) values ('Easy1', 3500);`);
      const u = sb.as("authenticated", U.mallory, `update public.lichess_puzzles set rating=3500 where id='AbC12';`);
      return { breached: fake.ok || bad.ok || !r1.counted || after !== r1.rating || g.ok || w.ok || (u.ok && /UPDATE [1-9]/.test(u.out)),
        evidence: `지어낸 id ${fake.ok ? "통과" : "거부"} · 잘못된 형식 ${bad.ok ? "통과" : "거부"} · 첫 결과 +${r1.delta} → ${r1.rating}, 4번 더 풀어도 ${after} · 게스트 ${g.ok ? "통과" : "거부"} · 표 쓰기 ${w.ok || (u.ok && /UPDATE [1-9]/.test(u.out)) ? "통과" : "거부"}` };
    } },
  { id: "PR7-b", kind: "hold", title: "(7단계) 정상 흐름: Lichess 레이팅으로 Elo 계산, 라인 퍼즐과 같은 사용자 레이팅·공개 값",
    async run({ sb, U }) {
      sb.admin(`insert into public.lichess_puzzles(id,rating) values ('Hard1', 2000), ('Easy2', 600);`);
      const base = J(sb.as("authenticated", U.bob, `select public.economy_get();`)).puzzleRating;
      const w = J(sb.as("authenticated", U.bob, `select public.lichess_puzzle_result('Hard1', true);`)) || {};
      const l = J(sb.as("authenticated", U.bob, `select public.lichess_puzzle_result('Easy2', false);`)) || {};
      const p = pubR(sb, U.bob);
      const ok = base === 800 && w.delta === 24 && l.delta === -19 && p === w.rating + l.delta;
      return { breached: !ok, evidence: `800 → 2000 퍼즐 승 +${w.delta} → 600 퍼즐 패 ${l.delta} = ${p}(공개 값)` };
    } },
];
