import { createClient } from "@supabase/supabase-js";
import { apiUrl } from "./siteConfig.js";
import { cleanPubRows } from "./publicProfile.js";

/* ===== Supabase 백엔드 (선택) — Vite 환경변수로 주입, 미설정 시 자동으로 localStorage 폴백 =====
   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY 를 .env / 호스트 환경변수에 넣으면 활성화됨 */
export const SB_URL = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_URL) || "";
export const SB_KEY = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_ANON_KEY) || "";
export const SB_ON = !!(SB_URL && SB_KEY);
export let SB_TOKEN = null; // Supabase Auth access_token (로그인 시 채워짐; 없으면 anon 으로 동작)
export const sbHeaders = () => ({ apikey: SB_KEY, Authorization: "Bearer " + (SB_TOKEN || SB_KEY), "Content-Type": "application/json" });
// (v0.0.5 성능) 나머지 REST 호출은 그대로 fetch 기반(sbSelect/sbInsert 등)을 쓰되, Realtime(WebSocket)
// 구독에만 공식 SDK 클라이언트를 둔다 — 자체 세션 관리(persistSession/autoRefreshToken)는 이미
// SB_TOKEN/refresh_token 로 직접 하고 있으므로 꺼서 두 세션 소스가 어긋나지 않게 한다.
export const sbClient = SB_ON ? createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
// RLS가 auth.uid() 기준이라 Realtime 소켓도 같은 access_token으로 인증해야 내 알림/채팅만 필터링되어 온다 —
// 로그인·로그아웃·토큰 갱신이 일어나는 모든 지점에서 SB_TOKEN을 직접 대입하지 않고 이 함수를 거치게 한다.
/** (v0.9.4) 접근 토큰이 만료될 때까지 남은 시간(ms). 모르면 null. 폰은 화면이 꺼진 동안 갱신 타이머가 멈춰, 돌아왔을 때 이미 만료돼 있을 수 있다. */
export function sbTokenLeftMs(now = Date.now()) {
  try { const e = JSON.parse(atob(SB_TOKEN.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp; return typeof e === "number" ? e * 1000 - now : null; } catch { return null; }
}
export function setSbToken(token) { SB_TOKEN = token || null; if (sbClient) sbClient.realtime.setAuth(SB_TOKEN || SB_KEY); }
// (v0.9.0) 상대 폰으로 가는 알림 — 상대에게 알릴 일을 저장한 뒤 서버를 깨운다. 무엇을 보낼지는 DB 트리거가 정하므로 내용은 싣지 않는다(api/_lib/push.js).
//  연달아 보낸 메시지는 한 번으로 묶는다. keepalive라 보내자마자 창을 닫아도 전달된다. 서버에 Firebase 설정이 없으면 이번 접속 동안 더 부르지 않는다.
const PUSH_RPCS = new Set(["friend_request", "friend_request_by_mid", "friend_accept", "pvp_invite_friend", "pvp_invite_respond", "feedback_reply"]);
let pushTimer = 0, pushOff = false;
function pokePush() {
  if (pushOff || pushTimer || !SB_TOKEN) return;
  const token = SB_TOKEN;
  pushTimer = setTimeout(async () => {
    pushTimer = 0;
    try {
      const r = await fetch(apiUrl("/api/pvp-finish"), { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ action: "push_flush" }) });
      if (r.ok && (await r.json()).configured === false) pushOff = true;
    } catch { /* 알림은 못 가도 메시지는 이미 저장됐다 */ }
  }, 300);
}
// (버그 수정, 사용자 제보) "퍼즐 삭제·FEN 퍼즐 이름 변경이 안 된다" — puzzle_delete/puzzle_set_name은
// SQL에서 `returns void`로 선언돼 있어, PostgREST가 이 RPC 호출에 본문 없는 204 No Content로
// 응답한다(공식 동작 — void 반환 함수는 204). 그런데 이 함수는 응답이 ok(204도 포함)이기만 하면
// 항상 r.json()을 호출했는데, 빈 본문에 대한 json() 파싱은 항상 SyntaxError를 던진다 — 그 예외가
// 호출부의 try/catch에 걸려 서버 작업(삭제·이름 변경 등)은 실제로 성공했더라도 클라이언트는 매번
// 실패로 판정했다. void를 반환하는 다른 RPC(puzzle_reassign_creator·puzzle_creator_save 등) 전부
// 같은 구조적 결함을 안고 있었다 — 204거나 본문이 비어 있으면 파싱을 건너뛰고 null을 돌려준다.
export async function sbRpc(fn, args) {
  const r = await fetch(SB_URL + "/rest/v1/rpc/" + fn, { method: "POST", headers: sbHeaders(), body: JSON.stringify(args || {}) });
  // (v0.5.7 BUG-030) 서버가 돌려준 실패 이유(PostgREST의 code·message — 예: raise exception 'not friends', PGRST202 함수 없음)를 오류에 싣는다.
  // 예전엔 "rpc 400"만 남아, 화면에는 "신청하지 못했어요"만 뜨고 왜 실패했는지 알 수 없었다(신고 하루 한도 판정도 이 메시지를 봐서 한 번도 맞지 않았다).
  if (!r.ok) {
    let info = null;
    try { info = await r.json(); } catch { /* 본문 없음 */ }
    const e = new Error("rpc " + r.status + (info && info.message ? ": " + info.message : ""));
    e.status = r.status; e.code = info && info.code; e.serverMessage = (info && info.message) || ""; e.hint = info && info.hint;
    throw e;
  }
  if (PUSH_RPCS.has(fn)) pokePush();
  if (r.status === 204) return null;
  const text = await r.text();
  return text ? cleanPubRows(JSON.parse(text)) : null;
}
// (v0.5.5 재발 방지, BUG-001) 테이블 한 행(returns public.xxx)을 돌려주는 RPC가 SQL NULL을 돌려주면 PostgREST는 null이 아니라
// "모든 필드가 null인 객체"로 직렬화한다 — `if (row)`가 이를 실제 행으로 오인해 체스 PvP(v0.4.x)와 미니게임(v0.5.3~v0.5.4)에서
// 매칭 버튼을 누르자마자 "패배"가 뜨는 같은 버그가 두 번 났다. 그런 RPC는 반드시 이 함수로 부른다 — 모든 값이 null인 객체는 null로 바꾼다.
// scripts/check-rpc-null-rows.mjs(npm run build 전에 자동 실행)가 NULL을 돌려줄 수 있는 행 반환 RPC를 sbRpc로 직접 부르는 곳이 있으면 빌드를 막는다.
export async function sbRpcRow(fn, args) {
  const row = await sbRpc(fn, args);
  if (!row || typeof row !== "object" || Array.isArray(row)) return row || null;
  return Object.values(row).every((v) => v == null) ? null : row;
}
// (버그 수정, 사용자 제보) "생성자 회수·양도가 성공했다고 뜨는데 표시가 안 바뀐다" — RPC로 막 바꾼
// 값을 곧바로 이 GET으로 다시 읽어 화면에 반영하는 호출부(puzzleCreatorInfo 등)가 여럿인데, fetch
// 기본 캐시 모드("default")는 서버가 명시적으로 no-store를 내려주지 않는 한 브라우저가 같은 URL의
// 직전 응답을 그대로 재사용할 수 있다 — "쓰고 바로 읽기"에서 방금 쓴 값 대신 그 직전 값을 보여줄
// 여지가 있었다. 이 클라이언트가 하는 모든 읽기는 항상 최신 상태를 봐야 하므로 캐시를 끈다.
const httpError = (what, status) => Object.assign(new Error(what + " " + status), { status });
export async function sbSelect(path) { const r = await fetch(SB_URL + "/rest/v1/" + path, { headers: sbHeaders(), cache: "no-store" }); if (!r.ok) throw httpError("sel", r.status); return cleanPubRows(await r.json()); }
// (v0.9.1) 조건에 맞는 행의 정확한 개수만 — 목록은 최대 1,000줄까지만 와서 길이로 셀 수 없다
export async function sbCount(path) { const r = await fetch(SB_URL + "/rest/v1/" + path, { method: "HEAD", headers: { ...sbHeaders(), Prefer: "count=exact" }, cache: "no-store" }); const n = parseInt((r.headers.get("content-range") || "").split("/")[1], 10); if (!r.ok || !(n >= 0)) throw new Error("count " + r.status); return n; }
export async function sbUpsert(table, row) { const r = await fetch(SB_URL + "/rest/v1/" + table, { method: "POST", headers: { ...sbHeaders(), Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(row) }); if (!r.ok) throw httpError("up", r.status); }
export async function sbInsert(table, row) { const r = await fetch(SB_URL + "/rest/v1/" + table, { method: "POST", headers: sbHeaders(), body: JSON.stringify(row) }); if (!r.ok) throw new Error("ins " + r.status); if (table === "chat_messages") pokePush(); }
// (18차 보충 UX4) id가 GENERATED ALWAYS AS IDENTITY 인 테이블(notifications/chat_messages)은 sbUpsert(POST +
// merge-duplicates)로 갱신하면 id 명시 삽입이 거부되어 read 플래그가 서버에 반영되지 않았다(새로고침 시 배지 부활).
// PATCH(부분 업데이트)로 특정 행만 갱신한다.
export async function sbPatch(table, filter, patch) { const r = await fetch(SB_URL + "/rest/v1/" + table + "?" + filter, { method: "PATCH", headers: { ...sbHeaders(), Prefer: "return=minimal" }, body: JSON.stringify(patch) }); if (!r.ok) throw new Error("patch " + r.status); }
export async function sbDelete(table, filter) { const r = await fetch(SB_URL + "/rest/v1/" + table + "?" + filter, { method: "DELETE", headers: { ...sbHeaders(), Prefer: "return=minimal" } }); if (!r.ok) throw new Error("del " + r.status); }
// (v0.4.5 기능, 사용자 요청) 체크메이트·스테일메이트·3회 동형 반복은 pvp_finish로 직접 보고하지 않고
// 이 서버리스 함수(api/pvp-finish.js)를 거친다 — sans를 chess.js로 재생해 실제로 그 결과가 맞는지
// 서버가 독립적으로 검증한 뒤에만 확정하므로, 승자·패자 어느 쪽 클라이언트가 먼저(또는 유일하게)
// 살아 있어도 결과가 확정된다(pvp_finish의 자기 승리 선언 금지 가드를 안전하게 우회할 방법이 없어
// 이 검증 경로를 대신 만들었다 — supabase-setup.sql의 pvp_finish/pvp_finish_verified 주석 참고).
export async function pvpFinishVerified(gameId, status) {
  if (!SB_ON || !SB_TOKEN) return false;
  // (v0.6.4) 네트워크 오류·서버 5xx는 몇 번 다시 시도한다 — 한 번 실패하면 아무도 결과를 확정하지 못한 채 대국이 active로 남는다.
  // 4xx(검증 거절·권한 없음)는 다시 해도 같은 결과라 바로 포기한다.
  const waits = [0, 800, 2500, 6000];
  for (const w of waits) {
    if (w) await new Promise((res) => setTimeout(res, w));
    try {
      const r = await fetch(apiUrl("/api/pvp-finish"), { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_TOKEN }, body: JSON.stringify({ game_id: gameId, status }) });
      if (r.ok) return true;
      if (r.status < 500) return false;
    } catch { /* 네트워크 오류 — 다시 시도 */ }
  }
  return false;
}
// (v0.9.5, BUG-377) 시간 초과를 서버에 확정시킨다. 보통은 pvp_check_flag로 끝난다. 상대에게 킹만 남았을 수 있어 서버가 확정을 미뤘으면(active로 돌아옴)
//  기보를 재생하는 api/pvp-finish.js가 무승부인지 시간패인지 정한다. 서버 시계가 아직 조금 남았을 때도 있어 끝날 때까지 몇 번 다시 확인한다.
export async function confirmFlag(gameId, waits = [0, 1500, 3000, 6000, 20000]) {
  for (const w of waits) {
    if (w) await new Promise((res) => setTimeout(res, w));
    try {
      const g = await sbRpcRow("pvp_check_flag", { p_game_id: gameId });
      if (g && g.status !== "active") return true;
      const r = await fetch(apiUrl("/api/pvp-finish"), { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_TOKEN }, body: JSON.stringify({ action: "flag", game_id: gameId }) });
      const b = r.ok ? await r.json() : null;
      if (b && (b.alreadyFinished || (b.game && b.game.status !== "active"))) return true;
    } catch { /* 네트워크 오류: 다시 시도 */ }
  }
  return false;
}
// (v0.8.7) 데크메이트 실시간 대전 — 카드 내기·교체는 서버(api/pvp-finish.js의 dm_* 경로)가 덱·손패를 들고 검증한다.
//  반환: { ok, status, body }. 409(stale: 다른 요청이 먼저 반영됨)·422(규칙 위반)는 호출부가 상태를 다시 읽어 맞춘다. 네트워크 오류·5xx는 두 번 더 시도.
//  (v0.9.0) extra: { pick } 여러 수로 읽힐 때 고른 SAN, { code } 이모티콘
export async function deckmateAction(action, gameId, cards, extra) {
  if (!SB_ON || !SB_TOKEN) return { ok: false, status: 0, body: null };
  for (const w of [0, 600, 1800]) {
    if (w) await new Promise((res) => setTimeout(res, w));
    try {
      const r = await fetch(apiUrl("/api/pvp-finish"), { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_TOKEN }, body: JSON.stringify({ action, game_id: gameId, cards: cards || [], ...(extra || {}) }) });
      let body = null; try { body = await r.json(); } catch { }
      if (r.ok || r.status < 500) return { ok: r.ok, status: r.status, body };
    } catch { /* 네트워크 오류 — 다시 시도 */ }
  }
  return { ok: false, status: 0, body: null };
}
