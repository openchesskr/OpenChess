#!/usr/bin/env node
/** (v0.9.5, BUG-368 BUG-370 BUG-371) 신고, 차단, 운영자 조치를 일회용 PostgreSQL에서 실제로 실행해 확인한다. 운영 DB에는 접속하지 않는다.
 *  실행: npm run test:moderation-db (PostgreSQL이 설치된 곳에서만. 빌드 전 검사에는 글자 검사인 check-block-enforcement만 들어간다) */
import { readFileSync } from "node:fs";
import { Sandbox } from "./sandbox.mjs";
const box = new Sandbox(), fails = [];
let n = 0;
const ok = (name, cond, extra = "") => { n++; if (!cond) fails.push(name + (extra ? " → " + String(extra).slice(0, 300) : "")); };
const id = (k) => `0000000${k}-0000-4000-8000-000000000000`;
const DEV = id(1), A = id(2), B = id(3), C = id(4);
const as = (u, q) => box.as(u ? "authenticated" : "anon", u, q);
const val = (u, q) => { const r = as(u, q); if (!r.ok) fails.push("질의 실패: " + q.slice(0, 120) + " → " + r.err.slice(0, 300)); return r.out.trim(); };
const denied = (name, u, q, re) => { const r = as(u, q); ok(name, !r.ok && re.test(r.err), r.ok ? "성공해 버림" : r.err); };
const E = (t) => `{"sans":["e4"],"moveIndex":0,"kind":"best","savedAt":${t}}`;
try {
  box.boot();
  const NO = box.admin("select public.puzzle_no_of('x')").out;
  const seed = box.admin(`insert into auth.users(id, email) values ${[DEV, A, B, C].map((u, i) => `('${u}','u${i}@t.t')`).join(",")};
    insert into public.profiles(id, username, pub) values ('${DEV}','openchesskr','{}'),('${A}','alice','{}'),('${B}','bob','{"nickname":"나쁜이름","bio":"소개","legacies":{"p1":${E(1700000000001)},"p2":${E(1700000000002)}}}'),('${C}','carol','{"legacies":{"p3":${E(1700000000003)}}}')
      on conflict (id) do update set username = excluded.username, pub = excluded.pub;
    insert into public.friend_edges(from_uid, to_uid, status) values ('${A}','${B}','accepted');
    insert into public.puzzles(no, data, creator_uid) values (${NO}, '{"id":"x","name":"나쁜 퍼즐"}', '${B}');`);
  if (!seed.ok) throw new Error(seed.err);
  as(B, `insert into public.move_notes(move_key, uid, author_username, body) values ('e4','${B}','bob','bob note');`);
  as(C, `insert into public.move_notes(move_key, uid, author_username, body) values ('e4','${C}','carol','carol note');`);
  const note = box.admin("select id from public.move_notes where uid = '" + B + "'").out;
  const feed = (u) => val(u, "select string_agg(p ->> 'id', ',' order by p ->> 'id') from jsonb_array_elements(public.social_legacy_feed() -> 'posts') p;");
  const notes = (u) => val(u, "select string_agg(author_username, ',' order by id) from public.move_notes_with_votes where move_key = 'e4';");
  const pub = (k) => box.admin(`select pub ->> '${k}' from public.profiles where id = '${B}'`).out;

  // BUG-371 차단
  ok("차단 전 피드", feed(A) === "p1,p2,p3", feed(A)); ok("차단 전 수 설명", notes(A) === "bob,carol", notes(A));
  as(A, `insert into public.user_blocks(blocker, blocked) values ('${A}','${B}');`);
  ok("차단한 사람의 유산 숨김", feed(A) === "p3", feed(A)); ok("차단한 사람의 수 설명 숨김", notes(A) === "carol", notes(A));
  ok("다른 사람과 비로그인에게는 그대로", feed(C) === "p1,p2,p3" && feed(null) === "p1,p2,p3" && notes(null) === "bob,carol", feed(null) + " / " + notes(null));
  const join = (u) => val(u, "select coalesce((g).id::text, 'wait') from (select public.pvp_queue_join('600-0','chess') g) x;");
  join(B); ok("차단 관계는 매칭 안 됨", join(A) === "wait"); ok("다른 사람과는 매칭됨", join(C) !== "wait");
  ok("매칭된 상대는 먼저 기다린 사람", box.admin("select count(*) from public.pvp_games where status='active' and '" + C + "' in (white_uid, black_uid) and '" + B + "' in (white_uid, black_uid)").out === "1");
  box.admin("delete from public.pvp_games; delete from public.pvp_queue;");
  box.admin(`insert into public.pvp_games(id, white_uid, black_uid, time_control, game_type, status) overriding system value values (900,'${A}','${B}','600-0','chess','draw');`);
  denied("차단 관계는 재대결 안 됨", B, "select public.pvp_rematch_offer(900);", /blocked/);

  // BUG-368 신고
  const rep = (u, args) => as(u, `select public.user_report(${args});`);
  ok("수 설명 신고", rep(A, `'${B}', null, 'abuse', null, 'note', '${note}'`).ok);
  ok("유산 신고", rep(A, `'${B}', null, 'spam', null, 'legacy', 'p1'`).ok); ok("퍼즐 신고", rep(A, `'${B}', null, 'spam', null, 'puzzle', '${NO}'`).ok);
  ok("예전 앱의 4개 인자 신고도 됨", rep(A, `p_target => '${B}', p_message_id => null, p_reason => 'spam', p_detail => null`).ok);
  denied("남의 글을 다른 사람 것으로 신고 못 함", A, `select public.user_report('${C}', null, 'abuse', null, 'note', '${note}');`, /content not found/);
  denied("숫자가 아닌 번호", A, `select public.user_report('${B}', null, 'abuse', null, 'note', '1;x');`, /content not found/);
  ok("신고 본문은 서버가 복사", box.admin("select message_snapshot ->> 'body' from public.user_reports where message_snapshot ->> 'kind' = 'note'").out === "bob note");

  // BUG-370 조치
  for (const q of [`select public.moderate('suspend', '${C}');`, "select * from public.moderation_actions;", `insert into public.moderation_actions(target_uid, action) values ('${C}','suspend');`]) denied("일반 이용자의 조치 거부", A, q, /dev only|permission denied/);
  denied("비로그인의 조치 거부", null, `select public.moderate('suspend', '${C}');`, /permission denied/);
  ok("일반 이용자에게 신고 목록이 비어 보임", val(A, "select count(*) from public.reports_for_dev(10);") === "0");
  ok("개발자는 신고 목록과 대상을 봄", val(DEV, `select count(*) from public.reports_for_dev(10) where target_uid = '${B}';`) === "4");
  const mod = (a, ref = "null", days = "null") => JSON.parse(val(DEV, `select public.moderate('${a}', '${B}', ${ref}, ${days}, 1);`) || "{}");
  ok("수 설명 삭제", mod("remove_note", `'${note}'`).changed && notes(null) === "carol", notes(null));
  ok("이미 지운 글은 changed false", mod("remove_note", `'${note}'`).changed === false);
  ok("유산 삭제", mod("remove_legacy", "'p1'").changed && feed(C) === "p2,p3", feed(C));
  const push = (o) => as(B, `update public.profiles set pub = '${JSON.stringify(o)}' where id = '${B}';`);
  const full = { nickname: "나쁜이름", bio: "소개", legacies: { p1: JSON.parse(E(1700000000001)), p2: JSON.parse(E(1700000000002)) } };
  push(full); ok("이용자 기기가 다시 올려도 지운 유산이 돌아오지 않음", feed(C) === "p2,p3", feed(C));
  ok("닉네임 비우기", mod("clear_nickname").changed && pub("nickname") === "", pub("nickname"));
  push(full); ok("비운 닉네임이 돌아오지 않음, 소개글은 그대로", pub("nickname") === "" && pub("bio") === "소개", pub("nickname") + "/" + pub("bio"));
  push({ ...full, nickname: "새이름" }); ok("다른 닉네임으로는 바꿀 수 있음", pub("nickname") === "새이름", pub("nickname"));
  ok("퍼즐 삭제", mod("remove_puzzle", `'${NO}'`).changed && box.admin(`select count(*) from public.puzzles where no = ${NO}`).out === "0");
  { const r = box.as("service_role", null, `select public.puzzle_share_put_verified('${B}', ${NO}, '{"id":"x"}'::jsonb, true);`); ok("지운 퍼즐을 작성자가 다시 못 올림", !r.ok && /account restricted/.test(r.err), r.err); }

  // (BUG-374, BUG-375) 우회 시도
  const svc = (q) => box.as("service_role", null, q);
  const svcDenied = (name, q, re = /account restricted/) => { const r = svc(q); ok(name, !r.ok && re.test(r.err), r.ok ? "성공해 버림" : r.err); };
  const put = (who) => `select public.puzzle_share_put_verified(${who}, ${NO}, '{"id":"x"}'::jsonb, true);`;
  svcDenied("지운 퍼즐을 비로그인으로 다시 못 올림", put("null")); svcDenied("지운 퍼즐을 다른 계정으로 다시 못 올림", put(`'${C}'`));
  ok("개발자는 지운 퍼즐을 되살릴 수 있음", svc(put(`'${DEV}'`)).ok); box.admin(`delete from public.puzzles where no = ${NO}`);
  box.admin("insert into public.puzzles(no, data) values (222222, '{}')");
  denied("작성자 없는 퍼즐을 아무나의 것으로 신고 못 함", A, `select public.user_report('${C}', null, 'abuse', null, 'puzzle', '222222');`, /content not found/);
  push({ ...full, nickname: "새이름", displayId: "openchesskr" }); ok("표시 아이디로 남을 사칭 못 함", (pub("displayId") || "") === "", pub("displayId"));
  push({ ...full, nickname: "새이름", displayId: "BoB", chesscom: "old" }); ok("내 아이디의 대소문자 표기는 됨", pub("displayId") === "BoB", pub("displayId"));

  // 이용 정지
  box.admin("delete from public.user_blocks");
  as(B, `insert into public.chat_messages(from_uid, to_uid, body) values ('${B}','${A}','before');`);
  const msg = box.admin("select id from public.chat_messages limit 1").out; ok("정지 전에는 채팅 됨", !!msg);
  const su = mod("suspend", "null", "7"); ok("7일 정지", su.suspended && su.until, JSON.stringify(su));
  ok("본인은 정지 상태를 봄", /until/.test(val(B, "select public.my_suspension();"))); ok("다른 사람은 정지가 아님", val(A, "select public.my_suspension();") === "");
  denied("정지 중 채팅", B, `insert into public.chat_messages(from_uid, to_uid, body) values ('${B}','${A}','x');`, /row-level security/);
  denied("정지 중 메시지 수정", B, `select public.chat_edit_message(${msg || 0}, 'x');`, /account restricted/);
  denied("정지 중 수 설명", B, `insert into public.move_notes(move_key, uid, body) values ('d4','${B}','x');`, /row-level security/);
  denied("정지 중 매칭", B, "select public.pvp_queue_join('600-0','chess');", /pending/);
  ok("정지 중 친구 요청 거절", val(B, "select public.friend_request('carol');") === "blocked");
  push({ nickname: "정지중이름", bio: "", displayId: "BoB", chesscom: "old", legacies: { p2: JSON.parse(E(1)), p9: JSON.parse(E(1700000000009)) } });
  ok("정지 중 프로필: 새 이름과 새 유산은 막고, 지우기는 됨", pub("nickname") === "새이름" && pub("bio") === "" && feed(C) === "p2,p3", [pub("nickname"), pub("bio"), feed(C)].join("/"));
  push({ nickname: "새이름", displayId: "bOB", chesscom: "나쁜말", firstMoves: { white: "나쁜말" }, mineral: "x" });
  ok("정지 중에는 다른 표시 항목도 못 바꿈", pub("chesscom") === "old" && pub("displayId") === "BoB" && !pub("firstMoves") && !pub("mineral"), [pub("chesscom"), pub("displayId"), pub("firstMoves")].join("/"));
  box.admin(`insert into public.puzzles(no, data, creator_uid, is_public) values (333333, '{"id":"y"}', '${B}', false)`);
  svcDenied("정지 중 퍼즐 라인 편집", `select public.puzzle_creator_save_verified('${B}', 333333, '{}'::jsonb, '[]'::jsonb);`);
  svcDenied("정지 중 퍼즐 분류 저장", `select public.puzzle_quiz_save_verified('${B}', 333333, '{}'::jsonb);`);
  denied("정지 중 퍼즐 공개", B, "select public.puzzle_set_visibility(333333, true);", /account restricted/);
  ok("정지 중에도 비공개로 돌리기는 됨", as(B, "select public.puzzle_set_visibility(333333, false);").ok);
  as(B, "select public.puzzle_claim_creator(222222);"); ok("정지 중 퍼즐 작성자 등록 안 됨", box.admin("select creator_uid is null from public.puzzles where no = 222222").out === "t");
  ok("정지 해제", mod("unsuspend").suspended === false);
  ok("해제 뒤 채팅 됨", as(B, `insert into public.chat_messages(from_uid, to_uid, body) values ('${B}','${A}','after');`).ok);
  mod("suspend"); ok("무기한 정지", /"until": null/.test(val(B, "select public.my_suspension();")));
  mod("suspend", "null", "1"); box.admin("update public.moderation_actions set until = now() - interval '1 minute' where action='suspend' and lifted_at is null");
  ok("기한이 지나면 저절로 풀림", val(B, "select public.my_suspension();") === "" && val(B, "select public.my_deletion_pending();") === "f");
  denied("개발자 계정은 정지할 수 없음", DEV, `select public.moderate('suspend', '${DEV}');`, /cannot suspend/);
  // 서포터 구독 기한
  denied("구독을 스스로 켜기", A, `insert into public.supporters(uid, until) values ('${A}', now() + interval '1 year');`, /permission denied/);
  box.admin(`insert into public.supporters(uid, until) values ('${A}', now() + interval '1 day'), ('${B}', now() - interval '1 day')`);
  ok("구독 기한은 본인 것만, 지나면 없음", val(A, "select public.my_supporter();") !== "" && val(B, "select public.my_supporter();") === "" && val(C, "select public.my_supporter();") === "");
  // 이미 저장된 사칭 아이디는 SQL을 다시 실행할 때 정리된다
  box.admin(`alter table public.profiles disable trigger profiles_pub_guard; update public.profiles set pub = pub || '{"displayId":"openchesskr"}' where id = '${A}'; alter table public.profiles enable trigger profiles_pub_guard;`);
  const again = box.admin(readFileSync("supabase-setup.sql", "utf8")); ok("자료가 있는 DB에 SQL 다시 적용", again.ok, again.err);
  ok("저장돼 있던 사칭 아이디 정리", box.admin(`select pub ->> 'displayId' from public.profiles where id = '${A}'`).out === "");
  ok("SQL 재적용 뒤에도 조치 기록 유지", Number(box.admin("select count(*) from public.moderation_actions").out) > 0);
  ok("탈퇴하면 조치 기록도 지워짐", box.admin(`select public._erase_account('${B}'); select count(*) from public.moderation_actions where target_uid = '${B}'`).out.endsWith("0"));
  box.admin(`insert into public.puzzles(no, data, creator_uid) values (${NO}, '{"id":"x"}', '${C}')`);
  val(DEV, `select public.moderate('remove_puzzle', '${C}', '${NO}');`); box.admin(`select public._erase_account('${C}')`);
  svcDenied("작성자가 탈퇴해도 지운 퍼즐을 다시 못 올림", put(`'${A}'`));
} catch (e) { fails.push(e.message); } finally { box.stop(); }
if (fails.length) { console.error("moderation 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log(`✔ moderation: 신고, 차단, 운영자 조치 ${n}건을 실제 DB에서 확인(supabase-setup.sql 두 번 적용 포함)`);
