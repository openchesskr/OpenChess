// (v0.9.0, 사용자 요청) 앱 푸시 알림 — 채팅, 친구 요청, 대국 신청. 앱이 꺼져 있어도 온다. 보내는 쪽은 api/_lib/push.js.
//  · Firebase 설정(google-services.json) 없이 만든 앱에서 register를 부르면 앱이 종료되므로, 빌드 때 확인한 값(VITE_PUSH)이 있을 때만 켠다(scripts/build-app.mjs).
//  · iOS는 Apple 개발자 계정이 있어야 해서 아직 켜지 않는다.
//  · 로그아웃하면 이 폰의 알림 주소(토큰)를 지우고 서버 목록에서도 뺀다. 플러그인의 unregister는 연결이 없어 실패해도 성공으로 답하므로,
//    서버에서 뺀 것이 확인될 때까지 주소를 기억해 두고 다시 시도한다(BUG-314).
import { isNativeApp, nativePlatform, nativePlugin } from "./nativeApp.js";
import { sbRpc } from "./supabaseClient.js";
import { lang, t } from "./i18n.js";

const KEY = "occ_push";   // { chat, friend, invite, asked, live, token }. token: 서버에 등록했을 수 있는 이 폰의 주소
export const PUSH_KINDS = ["chat", "friend", "invite"], PUSH_PREF_EVENT = "oc:push";
const BUILT = (import.meta.env && import.meta.env.VITE_PUSH) || "";
const plugin = () => (isNativeApp() && BUILT.split(",").includes(nativePlatform()) ? nativePlugin("PushNotifications") : null);
export function pushAvailable() { return !!plugin(); }

export function loadPushPref() { let r = null; try { r = JSON.parse(window.localStorage.getItem(KEY)); } catch { } r = r || {}; return { chat: r.chat !== false, friend: r.friend !== false, invite: r.invite !== false, asked: r.asked === true, live: r.live === true, token: typeof r.token === "string" ? r.token : "" }; }
function store(patch) { const n = { ...loadPushPref(), ...patch }; try { window.localStorage.setItem(KEY, JSON.stringify(n)); } catch { } return n; }
export function savePushPref(patch) { store(patch); window.dispatchEvent(new Event(PUSH_PREF_EVENT)); }

/* 알림 권한. ask=true면 필요할 때 폰의 권한 창을 띄운다. */
export async function pushPermission(ask) {
  const p = plugin(); if (!p) return false;
  try {
    let r = await p.checkPermissions();
    if (ask && r.receive !== "granted") { store({ asked: true }); r = await p.requestPermissions(); }
    return r.receive === "granted";
  } catch { return false; }
}
/* 친구·채팅 화면을 처음 열 때 한 번만 묻는다(왜 필요한지 알 수 있는 순간). 거절하면 설정 탭에서만 다시 켤 수 있다. */
export async function askPushOnce() {
  if (!plugin() || loadPushPref().asked) return;
  if (await pushPermission(false)) return;   // 이미 허용됨(일일 퍼즐 알림 등으로)
  store({ asked: true });
  if (await pushPermission(true)) window.dispatchEvent(new Event(PUSH_PREF_EVENT));
}

let wantUid = null, listening = false;
/* 서버 목록에서 이 폰을 뺀다. 실패하면 주소를 남겨 다음 syncPush 때 다시 한다. */
async function forget() {
  const { token } = loadPushPref(); if (!token) return;
  await sbRpc("push_unregister", { p_token: token }); store({ token: "" });
}
async function register(token) {
  if (!token || !wantUid) return;
  if (loadPushPref().token && loadPushPref().token !== token) await forget().catch(() => { });   // 주소가 바뀌면 옛 주소는 뺀다
  const pref = store({ token });   // 응답을 못 받아도 등록됐을 수 있으므로 먼저 적는다
  try { await sbRpc("push_register", { p_token: token, p_platform: nativePlatform(), p_locale: lang, p_chat: pref.chat, p_friend: pref.friend, p_invite: pref.invite }); }
  catch (e) { console.warn("push register failed:", e); }
}
async function apply(uid) {
  const p = plugin(); if (!p) return;
  if (!uid) {
    if (loadPushPref().live) {
      await p.unregister(); await p.removeAllDeliveredNotifications().catch(() => { });
      store({ live: false });
    }
    return forget();
  }
  if (!(await pushPermission(false)) || wantUid !== uid) return;
  if (!listening) {
    listening = true;
    await p.addListener("registration", (ev) => enqueue(() => register(ev && ev.value)));
    await p.addListener("registrationError", (e) => console.warn("push registration error:", e && e.error));
  }
  if (p.createChannel) for (const [id, name] of [["chat", t("채팅")], ["friends", t("친구 요청")], ["games", t("대국 신청")], ["support", t("의견 답장")]]) await p.createChannel({ id, name, importance: id === "friends" ? 3 : 4, visibility: 0 }).catch(() => { });
  store({ live: true });
  await p.register();
}
/* 등록과 삭제는 겹쳐도 차례로 실행한다(늦게 끝난 등록이 삭제를 덮지 않게). */
let queue = Promise.resolve();
function enqueue(job) { queue = queue.then(job).catch((e) => { console.warn("push sync failed:", e); }); return queue; }
/* 로그인 상태에 맞춰 이 폰을 등록하거나(uid) 지운다(null). */
export function syncPush(uid) { wantUid = uid || null; return enqueue(() => apply(uid || null)); }
/* 앱을 보고 있으면 쌓인 알림은 지운다(내용은 앱 안에 있다). */
export function clearDeliveredPush() { const p = plugin(); if (p && loadPushPref().live) Promise.resolve(p.removeAllDeliveredNotifications()).catch(() => { }); }

/* 누른 알림의 내용. 모르는 종류나 빠진 값은 null. 순수 함수(테스트 대상). */
export function parsePushTap(ev) {
  const d = ev && ev.actionId === "tap" && ev.notification && ev.notification.data;
  if (!d || !["chat", "invite", "invite_accepted", "friend_request", "friend_accepted", "feedback_reply"].includes(d.kind) || !d.uid) return null;
  return { kind: d.kind, uid: String(d.uid), sender: String(d.sender || ""), ref: Number(d.ref) || null };
}
/* 알림을 눌렀을 때(앱이 꺼져 있었어도) handler를 부른다. 해제 함수를 돌려준다. */
export function listenPushTap(handler) {
  const p = plugin(); if (!p) return () => { };
  let off = null, dead = false;
  try { Promise.resolve(p.addListener("pushNotificationActionPerformed", (ev) => { const x = parsePushTap(ev); if (x) handler(x); })).then((h) => { if (dead) h.remove(); else off = h; }).catch(() => { }); } catch { }
  return () => { dead = true; try { off && off.remove(); } catch { } };
}
