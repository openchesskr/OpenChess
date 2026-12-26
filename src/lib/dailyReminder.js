// (v0.9.0) 일일 퍼즐 알림 — 앱 전용. 서버 푸시가 아니라 폰에 미리 예약해 두는 알림이라 외부 계정이 필요 없다.
//  · 매일 반복 알림 하나 대신 앞으로 REMINDER_DAYS일치를 하루에 하나씩 예약한다. 그래야 이미 푼 날의 알림만 뺄 수 있다.
//    앱을 켜거나 퍼즐을 풀 때마다 다시 예약하므로, REMINDER_DAYS일 동안 앱을 켜지 않으면 알림도 멈춘다.
//  · isExactNotification은 반드시 false다. 기본값(true)이면 안드로이드 12 이상에서 "정확한 알람" 설정 화면이 갑자기 열린다.
import { isNativeApp, nativePlugin } from "./nativeApp.js";
import { fmtDate, t } from "./i18n.js";

const KEY = "occ_daily_reminder", BASE_ID = 7100, CHANNEL = "daily-puzzle";
export const REMINDER_DAYS = 14, REMINDER_EVENT = "oc:reminder", DEFAULT_REMINDER_HOUR = 20;

export function loadReminderPref() {
  try {
    const r = JSON.parse(window.localStorage.getItem(KEY)) || {};
    return { on: r.on === true, hour: Number.isInteger(r.hour) && r.hour >= 0 && r.hour < 24 ? r.hour : DEFAULT_REMINDER_HOUR };
  } catch { return { on: false, hour: DEFAULT_REMINDER_HOUR }; }
}
/* 저장하고 App.jsx에 알려 다시 예약하게 한다. */
export function saveReminderPref(pref) {
  try { window.localStorage.setItem(KEY, JSON.stringify(pref)); } catch { }
  window.dispatchEvent(new Event(REMINDER_EVENT));
}
export function reminderHourLabel(hour) { return fmtDate(new Date(2026, 0, 1, hour), { hour: "numeric", minute: "2-digit" }); }

const plugin = () => (isNativeApp() ? nativePlugin("LocalNotifications") : null);
export function reminderAvailable() { return !!plugin(); }
/* 알림 권한. ask=true면 필요할 때 폰의 권한 창을 띄운다. 반환: 허용 여부. */
export async function reminderPermission(ask) {
  const p = plugin(); if (!p) return false;
  try {
    let r = await p.checkPermissions();
    if (ask && r.display !== "granted") r = await p.requestPermissions();
    return r.display === "granted";
  } catch { return false; }
}

/* 예약할 알림 목록. 시각은 폰의 현지 시각, 푼 날짜 비교는 퍼즐 날짜(dayOf: 한국 시간 기준 날짜)로 한다. 순수 함수(테스트 대상).
   streakDays: 그 알림이 울릴 때 이어지고 있는 연속 해결 일수(끊겼거나 2일 미만이면 0). */
export function planReminders({ now, hour, streak, dayOf }) {
  const out = [], last = streak && streak.lastDate;
  for (let i = 0; out.length < REMINDER_DAYS; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour);
    if (at <= now || dayOf(at) === last) continue;
    const alive = last && dayOf(new Date(at.getTime() - 24 * 3600e3)) === last && streak.count >= 2;
    out.push({ at, streakDays: alive ? streak.count : 0 });
  }
  return out;
}

async function apply({ streak, dayOf }) {
  const p = plugin(); if (!p) return;
  const ids = Array.from({ length: REMINDER_DAYS }, (_, i) => ({ id: BASE_ID + i }));
  await p.cancel({ notifications: ids });
  if (p.removeDeliveredNotificationsById) await p.removeDeliveredNotificationsById({ ids: ids.map((n) => n.id) }).catch(() => { });   // 앱에 들어왔으니 쌓인 알림을 지운다
  const { on, hour } = loadReminderPref();
  if (!on || !(await reminderPermission(false))) return;
  if (p.createChannel) await p.createChannel({ id: CHANNEL, name: t("일일 퍼즐 알림"), importance: 3 }).catch(() => { });   // 안드로이드 전용(iOS는 거부한다)
  await p.schedule({
    notifications: planReminders({ now: new Date(), hour, streak, dayOf }).map(({ at, streakDays }, i) => ({
      id: BASE_ID + i, channelId: CHANNEL, title: t("일일 퍼즐"),
      body: streakDays ? t("{0}일 연속 해결 중. 오늘도 풀면 기록 유지", streakDays) : t("오늘의 퍼즐 도착. 눌러서 바로 풀기"),
      schedule: { at, allowWhileIdle: true }, isExactNotification: false,
    })),
  });
}
/* 예약을 현재 상태에 맞춘다. 여러 번 불려도 지우기와 예약이 섞이지 않게 차례로 실행한다. */
let queue = Promise.resolve();
export function syncReminders(state) { queue = queue.then(() => apply(state)).catch(() => { }); return queue; }

/* 일일 퍼즐 알림을 눌렀을 때(앱이 꺼져 있었어도) handler를 부른다. 해제 함수를 돌려준다. */
export function listenReminderTap(handler) {
  const p = plugin(); if (!p) return () => { };
  let off = null, dead = false;
  try {
    Promise.resolve(p.addListener("localNotificationActionPerformed", (ev) => {
      const id = Number(ev && ev.notification && ev.notification.id);
      if (ev && ev.actionId === "tap" && id >= BASE_ID && id < BASE_ID + REMINDER_DAYS) handler();
    })).then((h) => { if (dead) h.remove(); else off = h; }).catch(() => { });
  } catch { }
  return () => { dead = true; try { off && off.remove(); } catch { } };
}
