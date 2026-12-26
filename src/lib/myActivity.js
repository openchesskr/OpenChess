// (v0.9.1, 사용자 요청) 지금 이 사이트에서 무엇을 하고 있는지 — 친구의 채팅방 위쪽에 "퍼즐 푸는 중"처럼 보인다.
//  화면은 useActivity(종류)로 자기가 떠 있는 동안만 알리고, App이 startActivitySync로 서버에 보낸다. 서버는 정해진 종류만 받고 친구에게만 보여 준다(supabase-setup.sql presence_activity).
import { createContext, useContext, useEffect } from "react";

/** 서버(set_presence_activity)의 허용 목록과 같아야 한다 — scripts/check-activity.mjs가 비교한다. */
export const ACTIVITY_KINDS = ["puzzle", "daily", "lesson", "review", "analysis", "dex", "bot", "pvp", "deckmate", "coord", "knight", "attack", "rush"];
/** 이 시간이 지나도록 다시 알리지 않은 상태는 끝난 것으로 본다(탭을 그냥 닫은 경우). 앱은 25초마다 다시 알린다. */
export const ACTIVITY_FRESH_MS = 90000;
export const freshActivity = (row, now) => (row && ACTIVITY_KINDS.includes(row.kind) && now - new Date(row.updated_at).getTime() < ACTIVITY_FRESH_MS ? row.kind : null);

let claims = [], listeners = new Set();
const emit = () => listeners.forEach((f) => f());
/** 나중에 열린 화면이 앞선다(퍼즐 위에 리뷰를 열면 리뷰). 돌려준 함수를 부르면 그 화면의 알림만 빠진다. */
export function claimActivity(kind) { const c = { kind }; claims = [...claims, c]; emit(); return () => { claims = claims.filter((x) => x !== c); emit(); }; }
export const currentActivity = () => (claims.length ? claims[claims.length - 1].kind : null);

/** 숨겨 두기만 한 탭(플레이, 도감)은 false로 감싸 알리지 않게 한다. */
export const ActivityVisible = createContext(true);
export function useActivity(kind) { const on = useContext(ActivityVisible); useEffect(() => (on && kind ? claimActivity(kind) : undefined), [on, kind]); }

/** send(종류 | null)로 서버에 알린다. 알린 적 없는 탭은 비우지도 않는다(다른 탭이 알린 상태를 지우지 않게). */
export function startActivitySync(send, { delay = 700, beat = 25000, hidden = () => document.visibilityState === "hidden" } = {}) {
  let sent = null, timer = null, off = false;
  const push = (again) => {
    const k = currentActivity();
    if (off || hidden() || (k === sent && !(again && k))) return;
    sent = k;
    Promise.resolve(send(k)).catch((e) => { if (e && (e.code === "PGRST202" || e.status === 404)) stop(); });   // 서버에 아직 없는 기능이면 그만 부른다
  };
  const onChange = () => { clearTimeout(timer); timer = setTimeout(() => push(false), delay); };
  const id = setInterval(() => push(true), beat);
  function stop() { off = true; clearTimeout(timer); clearInterval(id); listeners.delete(onChange); }
  listeners.add(onChange); onChange();
  return () => { if (sent && !off) Promise.resolve(send(null)).catch(() => { }); stop(); };
}
