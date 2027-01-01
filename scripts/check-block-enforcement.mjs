#!/usr/bin/env node
/** (v0.6.0, 스토어 심사 대비) 차단은 "서로 연락 불가"를 서버가 강제해야 한다. 사용자끼리 연락이 시작되는 모든 서버 경로가
 *  chat_blocked_between을 거치는지, 그 함수가 쓰이는 곳보다 먼저 정의되는지 검사한다(클라이언트만 막으면 REST로 우회 가능).
 *  새 "상대에게 무언가를 보내는" RPC·정책을 만들면 아래 CONTACT_PATHS에 추가한다.
 *  npm run build 전에 prebuild로 자동 실행된다. 실행: node scripts/check-block-enforcement.mjs
 */
import { readFileSync } from "node:fs";
import { readAppSource } from "./lib/appSource.mjs";

const sql = readFileSync(new URL("../supabase-setup.sql", import.meta.url), "utf8");
const fails = [];
const app0 = () => readFileSync(new URL("../src/app/analysis.jsx", import.meta.url), "utf8");
const CONTACT_PATHS = [
  { label: "friend_request", re: /create or replace function public\.friend_request\(/ },
  { label: "friend_request_by_mid", re: /create or replace function public\.friend_request_by_mid\(/ },
  { label: "pvp_invite_friend", re: /create or replace function public\.pvp_invite_friend\(/ },
  { label: "pvp_queue_join", re: /create or replace function public\.pvp_queue_join\(/ },   // (v0.9.5 BUG-371)
  { label: "pvp_rematch_offer", re: /create or replace function public\.pvp_rematch_offer\(/ },
  { label: "chat insert own 정책", re: /create policy "chat insert own"/ },
];
const defAt = sql.search(/create or replace function public\.chat_blocked_between\(/);
if (defAt < 0) fails.push("chat_blocked_between 정의 없음");
for (const { label, re } of CONTACT_PATHS) {
  const at = sql.search(re);
  if (at < 0) { fails.push(label + " 정의를 찾지 못함(이름이 바뀌었으면 이 검사도 갱신)"); continue; }
  if (defAt >= 0 && at < defAt) fails.push(label + "이(가) chat_blocked_between 정의보다 앞에 있음(첫 실행에서 실패)");
  // (v0.9.5) "end; $$;"로 끝나는 함수도 그 함수까지만 본다. 예전에는 다음 함수까지 읽어, 확인이 빠져도 뒤 함수의 것을 보고 통과했다.
  const m = /\n(end; )?\$\$;|\ncreate policy/.exec(sql.slice(at + 10)), end = m ? at + 10 + m.index : at + 3000;
  if (!/chat_blocked_between\(/.test(sql.slice(at, end))) fails.push(label + "에 차단 확인(chat_blocked_between)이 없음");
}
// 친구 추천도 차단 관계를 제외해야 한다.
const sug = sql.indexOf("create or replace function public.friend_suggestions");
if (sug < 0 || !/user_blocks/.test(sql.slice(sug, sql.indexOf("$$;", sug)))) fails.push("friend_suggestions가 차단 관계를 제외하지 않음");
// (v0.9.5 BUG-371) 남의 글을 모아 주는 곳은 내가 차단한 사람의 글을 빼야 한다. 새 목록을 만들면 여기에 추가한다.
for (const [label, start, end] of [["social_legacy_feed", "create or replace function public.social_legacy_feed(", "$$;"], ["move_notes_with_votes", "view public.move_notes_with_votes", ";"]]) {
  const at = sql.lastIndexOf(start);
  if (at < 0 || !/b\.blocker = auth\.uid\(\) and b\.blocked/.test(sql.slice(at, sql.indexOf("\n" + end === "\n;" ? ";\n" : "\n" + end, at)))) fails.push(label + "이(가) 차단한 사람의 글을 빼지 않음");
}
// (v0.9.5 BUG-370) 이용 정지는 이미 있는 두 관문에 붙어 있어야 모든 경로에 걸린다. 조치 함수는 개발자 계정만.
for (const f of ["my_deletion_pending", "chat_blocked_between"]) { const at = sql.indexOf("function public." + f + "("); if (!/_account_suspended\(/.test(sql.slice(at, sql.indexOf("$$;", at)))) fails.push(f + "이(가) 이용 정지를 확인하지 않음"); }
{ const at = sql.indexOf("function public.moderate("); if (at < 0 || !/_is_dev_account\(auth\.uid\(\)\)/.test(sql.slice(at, at + 700))) fails.push("moderate가 개발자 계정인지 확인하지 않음"); }
// (v0.9.5 BUG-374) 퍼즐을 만들거나 고쳐 공개하는 함수는 모두 정지를 확인한다(하나만 빠져도 그 길로 우회한다)
for (const f of ["puzzle_claim_creator", "puzzle_creator_save_verified", "puzzle_quiz_save_verified", "puzzle_set_name", "puzzle_set_visibility", "puzzle_share_put_verified"]) {
  const at = sql.indexOf("create or replace function public." + f + "("); if (at < 0 || !/_account_suspended\(|my_deletion_pending\(/.test(sql.slice(at, sql.indexOf("$$;", at)))) fails.push(f + "이(가) 이용 정지를 확인하지 않음");
}
if (!/lower\(v_pub ->> 'displayId'\) <> lower\(new\.username\)/.test(sql)) fails.push("_profiles_pub_guard가 표시 아이디(displayId)를 본인 아이디로 제한하지 않음(BUG-375)");
// (v0.9.5 BUG-368) 게시물마다 신고와 차단: 분석 탭 수 설명, 소셜 게시물
for (const f of ["analysis.jsx", "socialFeed.jsx"]) { const s = readFileSync(new URL("../src/app/" + f, import.meta.url), "utf8"); for (const k of ["report", "block"]) if (!s.includes(`{ key: "${k}", label:`)) fails.push(`src/app/${f} 게시물 메뉴에 ${k} 항목이 없음`); }
if (!/<MoveNoteCard [^>]*?onSafety=\{/.test(app0())) fails.push("수 설명 카드에 신고, 차단 동작(onSafety)이 연결되지 않음");
// 클라이언트: 설정에 차단 목록, 프로필에 신고·차단 메뉴(스토어 심사 요건).
const app = readAppSource();
// (v0.7.5) 프로필의 신고·차단은 내 페이지와 같은 점 세 개 메뉴(ProfileMoreMenu)에 들어 있다
if (!/<ProfileMoreMenu\b[\s\S]{0,900}setReportOpen\(true\)[\s\S]{0,400}setBlocked\(/.test(app)) fails.push("프로필 화면의 점 세 개 메뉴(ProfileMoreMenu)에 신고·차단 없음");
// (v0.7.8, 사용자 요청) 차단 목록은 설정 블록 안에 바로(최대 BLOCK_INLINE_MAX명) + 더보기 → 모바일 전체 화면 / 데스크톱 도킹 창
{ const set = readFileSync(new URL("../src/app/settings.jsx", import.meta.url), "utf8"), root = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8"), bl = readFileSync(new URL("../src/components/blockList.jsx", import.meta.url), "utf8");
  if (!/<BlockListBody myUid=\{myUid\} limit=\{BLOCK_INLINE_MAX\} onMore=\{openBlockMore\} \/>/.test(set)) fails.push("설정 차단 목록이 블록 안에 바로 보이지 않음(BlockListBody)");
  if (!/<BlockListPage /.test(set) || !/onOpenBlockWindow/.test(set)) fails.push("차단 목록 더보기: 모바일 전체 화면(BlockListPage)·데스크톱 창(onOpenBlockWindow) 연결이 없음");
  if (!/w\.type === "blocklist" \? <BlockListDocked myUid=\{uid\} \/>/.test(root) || !/dock\.open\(\{ id: "blocklist", type: "blocklist" \}\)/.test(root)) fails.push("App 도킹 창에 차단 목록(blocklist)이 없음");
  if (!/chatBlockSet\(myUid, uid, false\)/.test(bl)) fails.push("차단 목록에서 차단 해제가 안 됨");
  if (/" \/ Language"/.test(set) || /t\("선택하면 페이지가 새로고침됨"\)/.test(set) || /Stockfish 18 Lite, depth 15로 고정/.test(set) || /번역 서비스\(Google Gemini\)로 전송됨/.test(set)) fails.push("설정 탭에 삭제한 설명 문구가 남아 있음"); }
if (fails.length) { console.error("check-block-enforcement 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-block-enforcement: 연락과 매칭 경로 6곳 + 친구 추천, 피드, 수 설명이 차단을 서버에서 강제, 프로필 신고·차단과 차단 목록 UI, 게시물 신고와 차단, 정지 관문 있음");
