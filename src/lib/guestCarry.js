// (v0.9.8, 사용자 결정) 가입하기 전에 이 기기에서 푼 퍼즐과 끝낸 레슨을 새 계정으로 옮긴다.
//  · 아직 아무 기록도 저장된 적이 없는 계정에만 옮긴다. 쓰던 계정으로 로그인하면 아무것도 섞지 않는다(기기를 함께 쓰는 다른 사람의 기록일 수 있다).
//  · 경험치, 코인, 퍼즐 레이팅은 옮기지 않는다. 게스트 값은 브라우저에서 고칠 수 있고, 이 값들의 주인은 서버다(BUG-113).
//  · 옮긴 기록만으로 생기는 업적(퍼즐 솔버)은 이미 받은 것으로 넣어 둔다. 그러지 않으면 가입하자마자 업적 코인이 청구된다.
//  · 서버의 첫 풀이, 첫 완료 기록은 그대로 비어 있어, 로그인한 뒤 다시 풀거나 끝내면 보상을 받는다.
// 검사: scripts/check-guest-carry.mjs
import { normalizeLessonState } from "./lessons/state.js";
import { TITLE_SERIES, titleId } from "./titles.js";

const MAX = 5000;
const idOk = (id) => typeof id === "string" && id.length > 0 && id.length <= 80;

/** 저장된 진행이 하나도 없는 계정인지(막 가입했거나, 가입한 뒤 처음 로그인). */
export const isBlankProgress = (pr) => !pr || (typeof pr === "object" && Object.keys(pr).length === 0);

/** guest: { solved, lineSolves, lessons } | null. 옮길 것이 없거나 쓰던 계정이면 null, 아니면 { progress: 새 계정이 시작할 진행, puzzles, lessons: 옮긴 수 } */
export function carryGuest(guest, progress) {
  if (!guest || !isBlankProgress(progress)) return null;
  const solved = [...new Set(guest.solved || [])].filter(idOk).slice(0, MAX);
  const lineSolves = {};
  for (const [id, tags] of Object.entries(guest.lineSolves || {}).slice(0, MAX)) {
    const list = Array.isArray(tags) ? tags.filter((x) => typeof x === "string" || typeof x === "number") : [];
    if (idOk(id) && list.length) lineSolves[id] = list;
  }
  const lessons = normalizeLessonState(guest.lessons), nLessons = Object.keys(lessons.done).length;
  if (!solved.length && !nLessons && !Object.keys(lineSolves).length) return null;
  const titles = TITLE_SERIES.filter((s) => s.metric === "solved").flatMap((s) => s.mins.map((m, i) => (solved.length >= m ? titleId(s.key, i + 1) : null))).filter(Boolean);
  return { progress: { solved, lineSolves, lessons, titles, seenTitles: titles }, puzzles: solved.length, lessons: nLessons };
}
