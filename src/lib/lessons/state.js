// (v0.7.9 성능, 번들 분할) 레슨 진행 기록의 가벼운 부분 — 상태 = { v, done: { 레슨 id: 완료 시각(ms) }, prev? }.
// App(첫 화면)·소셜 탭은 저장·완료 표시·요약만 쓰므로 레슨 본문(curriculum.js)이 필요 없다. 다음 레슨·잠금 판정은 progress.js(학습 탭).
// (v0.8.1, 사용자 요청) 레슨 분량을 크게 늘리며 모든 유저의 레슨 진척도를 초기화한다 — 버전(v)이 LESSON_STATE_VERSION이 아닌 기록은 비운다.
//  비울 때 예전에 끝낸 레슨 id는 prev에 남긴다: 서버가 그 레슨의 코인 보상을 이미 줬으므로(economy_claim_chapter는 레슨당 1회) 완료 화면이 코인을 약속하지 않게 한다.
import { LESSON_IDS } from "./lessonIds.js";

export const LESSON_STATE_VERSION = 2;
const ID_OK = (k) => typeof k === "string" && k.length > 0 && k.length <= 40;
export function normalizeLessonState(raw) {
  const done = {}, ok = raw && typeof raw === "object";
  const src = ok && raw.done && typeof raw.done === "object" ? raw.done : {};
  if (ok && raw.v !== LESSON_STATE_VERSION) {
    // 예전 버전 기록 → 초기화(끝낸 레슨 id만 prev로)
    const prev = [...new Set([...(Array.isArray(raw.prev) ? raw.prev : []), ...Object.keys(src)])].filter(ID_OK).slice(0, 400);
    return prev.length ? { v: LESSON_STATE_VERSION, done, prev } : { v: LESSON_STATE_VERSION, done };
  }
  for (const [k, v] of Object.entries(src)) if (ID_OK(k)) done[k] = typeof v === "number" ? v : 1;
  const prev = ok && Array.isArray(raw.prev) ? raw.prev.filter(ID_OK).slice(0, 400) : [];
  return prev.length ? { v: LESSON_STATE_VERSION, done, prev } : { v: LESSON_STATE_VERSION, done };
}
export function markLessonDone(state, id) {
  const st = normalizeLessonState(state);
  if (st.done[id]) return st;
  return { ...st, done: { ...st.done, [id]: Date.now() } };
}
export const isLessonDone = (state, id) => !!(state && state.done && state.done[id]);
/** 초기화 전에 끝냈던 레슨(코인 보상을 이미 받았을 수 있다). */
export const wasLessonDoneBefore = (state, id) => !!(state && Array.isArray(state.prev) && state.prev.includes(id));
/** 프로필 공개용 요약 — 예전 mainQuestSummary와 같은 모양({ claimed, totalChapters })을 유지해 다른 버전 클라이언트도 그대로 읽는다. */
export function lessonSummary(state) {
  const claimed = LESSON_IDS.filter((id) => isLessonDone(state, id)).length;
  return { claimed, totalChapters: LESSON_IDS.length, doneItems: claimed, totalItems: LESSON_IDS.length };
}
