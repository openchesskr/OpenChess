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
