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
  { id: "PR6-b", kind: "attack", title: "오늘의 퍼즐 복사본으로 같은 퍼즐 두 번 반영받기",
    async run({ sb, U }) {
      addPuzzle(sb, 222222, U.bob, { srcNo: "111111" });
      const a = res(sb, U.mallory, 111111, true, 1500), b = res(sb, U.mallory, 222222, true, 1500);
      return { breached: b.counted === true, evidence: `원본 반영=${a.counted}, 복사본 반영=${b.counted}(${b.reason || "-"})` };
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
      const c = res(sb, U.mallory, 333333, true, 2200);
      const after = sb.admin(`select rating from public.puzzle_difficulty where no=333333`).out.trim();
      return { breached: Number(d1) > 2200 || a.delta > 24 || c.delta > 24 || Number(after) > Number(before), evidence: `힌트 99999 → 시작 난이도 ${d1}(상한 2200), 변화 +${a.delta} · 333333 난이도 ${before} → 위조 힌트 2200 뒤 ${after}` };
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
];
