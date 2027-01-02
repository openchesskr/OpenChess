#!/usr/bin/env node
/** (v0.9.7) 의견 보내기와 답장, 아이디를 정하지 않은 소셜 가입 정리(BUG-342)를 일회용 PostgreSQL에서 실제로 실행해 확인한다. 운영 DB에는 접속하지 않는다.
 *  실행: npm run test:feedback-db (PostgreSQL이 설치된 곳에서만. 빌드 전 검사에는 check-feedback이 들어간다) */
import { Sandbox } from "./sandbox.mjs";
const box = new Sandbox(), fails = [];
let n = 0;
const ok = (name, cond, extra = "") => { n++; if (!cond) fails.push(name + (extra !== "" ? " → " + String(extra).slice(0, 300) : "")); };
const id = (k) => `000000${String(k).padStart(2, "0")}-0000-4000-8000-000000000000`;
const DEV = id(1), A = id(2), B = id(3), NOPROFILE = id(4);
const as = (u, q) => box.as(u ? "authenticated" : "anon", u, q + ";");
const val = (u, q) => { const r = as(u, q); if (!r.ok) fails.push("질의 실패: " + q.slice(0, 120) + " → " + r.err.slice(0, 300)); return r.out.trim(); };
const sql = (q) => { const r = box.admin(q); if (!r.ok) throw new Error(r.err + "\n" + q); return r.out.trim(); };
const denied = (name, u, q, re) => { const r = as(u, q); ok(name, !r.ok && re.test(r.err), r.ok ? "성공해 버림" : r.err); };
const send = (kind, body) => `select public.feedback_send('${kind}', ${body}, 'puzzle', '0.9.7', 'Chrome, Android')`;
try {
  box.boot();
  sql(`insert into auth.users(id, email) values ${[DEV, A, B, NOPROFILE].map((u, i) => `('${u}','u${i}@t.t')`).join(",")};
    insert into public.profiles(id, username, pub) values ('${DEV}','openchesskr','{}'),('${A}','alice','{}'),('${B}','bob','{}') on conflict (id) do update set username = excluded.username;
    insert into public.push_devices(token, uid, platform, friend, chat, invite) values ('${"T".repeat(30)}','${A}','android',false,false,false);`);

  // 보내기
  const F = val(A, send("bug", "E'  보드가 안 보임\\n  '"));
  ok("보낸 내용 저장", sql(`select body || '|' || kind || '|' || screen || '|' || app_version || '|' || device || '|' || status from public.user_feedback where id = ${F}`) === "보드가 안 보임|bug|puzzle|0.9.7|Chrome, Android|open");
  denied("로그인하지 않으면 못 보냄", null, send("bug", "'x'"), /permission denied/);
  denied("아이디를 정하지 않은 계정", NOPROFILE, send("bug", "'x'"), /profile required/);
  denied("빈 내용", A, send("bug", "E' \\n\\t '"), /invalid feedback/);
  denied("없는 유형", A, send("evil", "'x'"), /invalid feedback/);
  denied("2,001자", A, send("bug", "repeat('가', 2001)"), /invalid feedback/);
  ok("긴 기기 정보는 잘라서 받음", as(A, `select public.feedback_send('idea', repeat('가', 2000), repeat('s', 500), repeat('v', 500), repeat('d', 5000))`).ok);
  for (let i = 0; i < 8; i++) val(A, send("other", `'의견 ${i}'`));
  denied("하루 10건까지", A, send("other", "'x'"), /too many/);
  ok("다른 사람은 영향 없음", as(B, send("idea", "'비의 의견'")).ok);

  // 읽기와 직접 쓰기
  ok("본인 것만 읽음", val(A, "select count(*), count(distinct uid) from public.user_feedback") === "10|1" && val(B, "select count(*) from public.user_feedback") === "1");
  denied("로그인 없이 표를 못 읽음", null, "select * from public.user_feedback", /permission denied/);
  for (const [k, q] of [["추가", `insert into public.user_feedback(uid, kind, body) values ('${A}','bug','x')`], ["수정", `update public.user_feedback set reply = '가짜 답장'`], ["삭제", "delete from public.user_feedback"]]) denied("표에 직접 " + k, A, q, /permission denied/);
  ok("개발자가 아니면 목록이 비어 있음", val(A, "select count(*) from public.feedback_for_dev(100)") === "0");
  denied("개발자가 아니면 답장 못 함", B, `select public.feedback_reply(${F}, 'x')`, /dev only/);
  denied("개발자가 아니면 상태를 못 바꿈", A, `select public.feedback_set_status(${F}, 'done')`, /dev only/);
  for (const f of ["purge_old_feedback", "purge_unfinished_signups", "_unfinished_signups"]) for (const u of [null, A, DEV]) denied(f + "는 서버 전용", u, `select * from public.${f}()`, /permission denied/);

  // 답장
  ok("개발자는 전체를 봄", val(DEV, "select count(*) from public.feedback_for_dev(100)") === "11");
  denied("빈 답장", DEV, `select public.feedback_reply(${F}, '  ')`, /invalid reply/);
  denied("없는 의견", DEV, `select public.feedback_reply(999999, 'x')`, /not found/);
  ok("답장", val(DEV, `select public.feedback_reply(${F}, '고쳤음')`) === "t");
  ok("보낸 사람이 답장을 읽음", val(A, `select reply || '|' || status from public.user_feedback where id = ${F}`) === "고쳤음|done");
  ok("알림 한 개", val(A, `select count(*) from public.notifications where kind = 'feedback_reply' and payload ->> 'id' = '${F}'`) === "1" && val(B, "select count(*) from public.notifications") === "0");
  ok("같은 답장은 다시 알리지 않음", val(DEV, `select public.feedback_reply(${F}, ' 고쳤음 ')`) === "f" && sql("select count(*) from public.push_outbox") === "1");
  sql("update public.notifications set read = true where kind = 'feedback_reply'");
  ok("답장을 고치면 새로 알리고 앞의 알림은 지움", val(DEV, `select public.feedback_reply(${F}, '다음 버전에 반영')`) === "t" && val(A, `select count(*), bool_or(read) from public.notifications where kind = 'feedback_reply'`) === "1|f");
  const push = JSON.parse(box.as("service_role", null, `select public.push_claim('${DEV}');`).out);
  ok("푸시는 한 번, 종류별 설정과 상관없이", push.length === 1 && push[0].kind === "feedback_reply" && push[0].to === A && String(push[0].ref) === F && !JSON.stringify(push).includes("반영"), JSON.stringify(push));
  denied("답장 알림을 위조하지 못함", B, `insert into public.notifications(to_uid, kind, payload) values ('${A}','feedback_reply','{}')`, /row-level security/);
  ok("처리한 의견은 뒤로", val(DEV, "select status from public.feedback_for_dev(300) offset 10") === "done");
  val(DEV, `select public.feedback_set_status(${F}, 'open')`); ok("처리 대기로 되돌림", sql(`select status || coalesce(resolved_at::text, '-') from public.user_feedback where id = ${F}`) === "open-");
  denied("없는 상태", DEV, `select public.feedback_set_status(${F}, null)`, /bad status/);

  // 보관 기간
  sql(`insert into public.user_feedback(uid, kind, body, status, resolved_at, created_at) values
    ('${B}','bug','지남1','done', now() - interval '366 days', now() - interval '400 days'), ('${B}','bug','남음1','done', now() - interval '360 days', now() - interval '400 days'),
    ('${B}','bug','지남2','open', null, now() - interval '731 days'), ('${B}','bug','남음2','open', null, now() - interval '700 days')`);
  ok("보관 기간이 지난 의견만 지움", sql("select public.purge_old_feedback()") === "2" && sql("select string_agg(body, ',' order by body) from public.user_feedback where uid = '" + B + "'") === "남음1,남음2,비의 의견");
  sql(`select public._erase_account('${B}')`); ok("탈퇴하면 의견도 지움", sql(`select count(*) from public.user_feedback where uid = '${B}'`) === "0");

  // BUG-342: 지우는 것은 30일이 지난, 프로필도 기록도 없는 소셜 가입뿐
  const U = (k, days, seen, provider, more = "") => `insert into auth.users(id, email, created_at, last_sign_in_at) values ('${id(k)}','s${k}@t.t', now() - interval '${days} days', ${seen == null ? "null" : `now() - interval '${seen} days'`});
    ${provider ? `insert into auth.identities(user_id, provider) values ('${id(k)}','${provider}');` : ""} ${more}`;
  sql([U(20, 31, 31, "google"), U(21, 40, null, "apple"), U(22, 29, 29, "google"), U(23, 90, 2, "google"), U(24, 90, 90, "email"), U(25, 90, 90, null),
    U(26, 90, 90, "google", `insert into public.profiles(id, username, pub) values ('${id(26)}','done26','{}') on conflict (id) do nothing;`),
    U(27, 90, 90, "google", `insert into public.user_progress(id, progress) values ('${id(27)}','{"solved":["a"]}');`)].join("\n"));
  ok("미리 세기", sql("select string_agg(right(split_part(uid::text, '-', 1), 2), ',' order by uid) from public._unfinished_signups()") === "20,21");
  const before = Number(sql("select count(*) from auth.users"));
  ok("대상만 지움", sql("select public.purge_unfinished_signups()") === "2" && Number(sql("select count(*) from auth.users")) === before - 2 && sql(`select count(*) from auth.users where id in ('${id(20)}','${id(21)}')`) === "0");
  ok("다시 돌려도 더 지우지 않음", sql("select public.purge_unfinished_signups()") === "0");
  sql(`insert into auth.users(id, email, created_at) select gen_random_uuid(), 'bulk' || g || '@t.t', now() - interval '60 days' from generate_series(1, 130) g; insert into auth.identities(user_id, provider) select id, 'google' from auth.users where email like 'bulk%'`);
  ok("하루 100명까지", sql("select public.purge_unfinished_signups()") === "100" && sql("select public.purge_unfinished_signups()") === "30");
} catch (e) { fails.push("실행 중단: " + e.message); } finally { box.stop(); }
if (fails.length) { console.error("✖ feedback-db 실패 " + fails.length + "건:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ feedback-db: " + n + "개 확인");
