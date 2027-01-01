// (v0.8.8, 사용자 요청) 데스크톱 작은 창(검색·채팅·친구·프로필)을 별도 탭으로 여는 페이지 주소. 화면은 app/windowPages.jsx, 연결은 App.jsx.
export const WINDOW_PATH = { search: "/search", chat: "/chat", friend: "/friend", user: "/user" };
const KIND_OF = Object.fromEntries(Object.entries(WINDOW_PATH).map(([k, p]) => [p, k]));
const USERNAME = /^[A-Za-z0-9_.-]{1,40}$/;

/** 주소 → { kind, peer } | null. peer: /chat?with=<아이디>로 바로 열 대화 상대. /user/<MID>(남의 프로필)는 여기 해당하지 않는다. */
export function parseWindowPath(pathname, search) {
  const kind = KIND_OF[(pathname || "").replace(/\/$/, "")];
  if (!kind) return null;
  let peer = null;
  if (kind === "chat") { try { const v = new URLSearchParams(search || "").get("with"); if (v && USERNAME.test(v)) peer = v; } catch { /* 잘못된 쿼리 */ } }
  return { kind, peer };
}
/* (v0.9.5, 사용자 요청) 전용 페이지의 돌아가기 — 페이지끼리 옮겨 다녀도 처음 있던 창으로 한 번에 돌아간다.
   winDepth: 이 탭에서 전용 페이지를 연 뒤 쌓인 히스토리 칸 수. 작은 창의 외부 창 버튼으로 열린 새 탭은 그 탭을 닫으면 원래 창이 보인다. */
const onWindowPage = (p) => !!parseWindowPath(p) || /^\/user\/[A-Za-z]{5}[0-9]{4}$/.test(p || "");
/** 전용 페이지를 열 때 pushState에 넣을 winDepth */
export const nextWinDepth = (state, pathname) => (onWindowPage(pathname) ? ((state && state.winDepth) || 0) + 1 : 1);
const POPOUT_KEY = "oc_popout_tab";
/** 첫 로드에 한 번: 이 탭이 우리 사이트의 링크로 새로 열린 탭이면 기억한다(새로고침해도 유지). */
export function notePopoutTab() {
  try { if (onWindowPage(window.location.pathname) && window.history.length === 1 && document.referrer && new URL(document.referrer).host === window.location.host) window.sessionStorage.setItem(POPOUT_KEY, "1"); } catch { /* 저장소 없음 */ }
}
/** 돌아가는 방법: step(한 칸 뒤, 목록에서 연 남의 프로필) · { back: n } · close(새 탭 닫기) · home(돌아갈 창이 없음) */
export function windowReturnPlan(state, popout) {
  const st = state || {};
  if (st.userProfile) return { back: 1 };
  if (popout) return "close";
  return st.winDepth ? { back: st.winDepth } : "home";
}
/** 그 탭에서 보통 화면으로 나갔으면 더는 "닫으면 원래 창"인 탭이 아니다(쓰던 탭을 닫아 버리지 않게). */
export const forgetPopoutTab = () => { try { window.sessionStorage.removeItem(POPOUT_KEY); } catch { /* 저장소 없음 */ } };
export const isPopoutTab = () => { try { return window.sessionStorage.getItem(POPOUT_KEY) === "1"; } catch { return false; } };
export const chatPath = (username) => (username && USERNAME.test(username) ? WINDOW_PATH.chat + "?with=" + encodeURIComponent(username) : WINDOW_PATH.chat);
/** 작은 창(DockWindows의 win) → 외부 창 주소. 전용 페이지가 없는 창(차단 목록)은 null. */
export function popoutPath(win, myMid) {
  if (!win) return null;
  if (win.type === "search") return WINDOW_PATH.search;
  if (win.type === "friends") return WINDOW_PATH.friend;
  if (win.type === "chats") return WINDOW_PATH.chat;
  if (win.type === "chat") return chatPath(win.username);
  if (win.type === "profile" && win.mid) return win.mid === myMid ? WINDOW_PATH.user : WINDOW_PATH.user + "/" + win.mid;
  return null;
}
