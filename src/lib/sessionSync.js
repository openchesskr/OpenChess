// (v0.8.8, 사용자 요청) 같은 브라우저의 OpenChess 탭끼리 로그인 상태를 맞춘다.
//  · 세션(refresh token)과 계정 uid는 localStorage 한 곳에만 둔다. 한 탭이 바꾸면 다른 탭은 storage 이벤트로 알아채고,
//    이벤트를 놓친 경우(백그라운드에서 멈춘 탭 등)는 화면이 다시 보일 때와 20초 간격 확인에서 맞춘다.
//  · 토큰 갱신은 한 번에 한 탭만(Web Locks) — refresh token은 쓸 때마다 바뀌어, 두 탭이 같은 토큰을 동시에 쓰면 세션이 끊길 수 있다.
//  · 저장된 로그인은 서버가 "이 토큰은 무효"라고 답했을 때만 지운다. 서버 오류·네트워크 끊김에는 그대로 두고 다시 시도한다(BUG-275).
// 검사: scripts/check-session-sync.mjs
export const SESS_KEY = "occ_sess";
export const SESS_UID_KEY = "occ_sess_uid";
const LOCK = "occ_sess_refresh";
export const SESSION_POLL_MS = 20000;

const ls = () => { try { return window.localStorage; } catch { return null; } };
const get = (k) => { try { return ls().getItem(k) || null; } catch { return null; } };
export const loadRefresh = () => get(SESS_KEY);
export const loadSessUid = () => get(SESS_UID_KEY);
/** uid를 먼저 쓴다 — 다른 탭이 토큰 변경 이벤트를 받을 때 누구 계정인지 이미 알 수 있게. */
export function saveSession(token, uid) {
  try {
    const s = ls();
    if (!token) { s.removeItem(SESS_UID_KEY); s.removeItem(SESS_KEY); return; }
    if (uid) s.setItem(SESS_UID_KEY, uid); else s.removeItem(SESS_UID_KEY);
    s.setItem(SESS_KEY, token);
  } catch { /* 저장소를 못 쓰는 환경 */ }
}

/** 이 탭이 할 일: "none" | "logout"(다른 탭에서 로그아웃) | "adopt"(다른 탭에서 로그인했거나 계정이 바뀜) */
export function decideSession({ token, storedUid, myUid, offline = false }) {
  if (!token) return myUid ? "logout" : "none";
  if (!myUid || offline) return "adopt";   // (v0.9.7, BUG-361) offline: 서버 확인 없이 기기 기록으로 켠 계정. 연결되면 서버 값으로 잇는다
  return storedUid && storedUid !== myUid ? "adopt" : "none";
}
/** (v0.9.7, BUG-361) 서버에 닿지 않아도 마지막 계정으로 시작할 수 있는지. 로그인이 이 기기에 남아 있고(로그아웃하면 지워진다) 그 계정의 기기 기록(raw)이 있을 때만.
 *  돌려주는 값: { uid, username, data } | null. 여럿이 쓰는 기기라도 로그아웃한 사람의 기록은 열리지 않는다. */
export function offlineAccount({ token, uid, raw }) {
  if (!token || !uid || !raw) return null;
  try { const data = JSON.parse(raw); return data && typeof data.acct === "string" && data.acct ? { uid, username: data.acct, data } : null; } catch { return null; }
}
/** ms 안에 끝나지 않으면 { late: true }. 요청은 계속 가므로(토큰은 한 번만 쓰인다) 끝난 뒤의 결과를 이어받을 것. */
export function settleWithin(promise, ms) {
  return new Promise((res) => {
    const id = setTimeout(() => res({ late: true }), ms);
    promise.then((value) => { clearTimeout(id); res({ value }); }, (error) => { clearTimeout(id); res({ error }); });
  });
}
/** 갱신 실패 응답이 "토큰이 무효"라는 확정 답인지. 429·5xx, API 키 설정 오류는 아니다. */
export function isTokenRejected(status, data) {
  const msg = String((data && (data.error_description || data.msg || data.message || data.error)) || "");
  if (/api key/i.test(msg)) return false;
  return status === 400 || status === 401 || status === 403;
}
export function withSessionLock(fn) {
  try { if (navigator.locks && navigator.locks.request) return navigator.locks.request(LOCK, fn); } catch { /* 지원 안 함 */ }
  return fn();
}

/** refresh token → 새 세션. 돌려주는 값: { data } 성공 · null 저장된 로그인 없음(또는 무효 확정). 일시적 실패는 예외.
 *  post(token) → { ok, status, data }. 응답을 기다리는 사이 다른 탭이 토큰을 바꾸거나 지웠으면 그 값을 따른다(로그아웃한 세션을 되살리지 않는다). */
export function refreshStoredSession(post, { clearOnReject = true, expectUid = null } = {}) {
  return withSessionLock(async () => {
    for (let i = 0; i < 3; i++) {
      const token = loadRefresh();
      if (!token) return null;
      if (expectUid && loadSessUid() && loadSessUid() !== expectUid) return null;
      const r = await post(token);
      const now = loadRefresh();
      if (now !== token) { if (!now) return null; continue; }
      if (r.ok && r.data && r.data.access_token) {
        saveSession(r.data.refresh_token || null, (r.data.user && r.data.user.id) || loadSessUid());
        return { data: r.data };
      }
      if (!r.ok && isTokenRejected(r.status, r.data)) { if (clearOnReject) saveSession(null); return null; }
      throw new Error("session refresh " + r.status);
    }
    throw new Error("session refresh busy");
  });
}

/** 세션이 바뀌었을 수 있을 때마다 check를 부른다. */
export function watchSession(check) {
  const onStorage = (e) => { if (!e.key || e.key === SESS_KEY || e.key === SESS_UID_KEY) check(); };
  const onSee = () => { if (document.visibilityState !== "hidden") check(); };
  window.addEventListener("storage", onStorage);
  window.addEventListener("online", onSee);
  window.addEventListener("focus", onSee);
  window.addEventListener("pageshow", onSee);
  document.addEventListener("visibilitychange", onSee);
  const id = setInterval(onSee, SESSION_POLL_MS);
  return () => {
    window.removeEventListener("storage", onStorage); window.removeEventListener("online", onSee); window.removeEventListener("focus", onSee); window.removeEventListener("pageshow", onSee);
    document.removeEventListener("visibilitychange", onSee); clearInterval(id);
  };
}
