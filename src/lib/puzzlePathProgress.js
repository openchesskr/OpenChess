// (v0.8.5, 사용자 요청) 플레이 탭 메인 퍼즐 경로의 진행 — 이 기기에 저장(PATH_KEY)하고, 지금 할 단계 번호(at)를 공개 프로필(puzzlePathAt)로 올려
//  친구 화면의 메인 퍼즐 경로에 내 프로필이 그 단계 옆에 뜨게 한다. 무거운 경로 데이터(puzzlePath.jsx) 없이 App이 읽을 수 있게 가벼운 파일로 둔다.
export const PATH_KEY = "oc_puzzle_path_v1";
export const PATH_EVENT = "occ-puzzle-path";
export function readPathProgress() { try { const d = JSON.parse(window.localStorage.getItem(PATH_KEY) || "{}"); return d && typeof d === "object" ? d : {}; } catch { return {}; } }
/** 지금 할 단계 번호(0부터, 다 끝냈으면 단계 수). 아직 계산한 적이 없으면 null. */
export function readPathAt() { const at = readPathProgress().at; return Number.isInteger(at) && at >= 0 && at < 1000 ? at : null; }
export function writePathProgress(solvedIds, at) {
  try { window.localStorage.setItem(PATH_KEY, JSON.stringify({ s: [...solvedIds], at })); } catch { /* 저장소 접근 불가 */ }
  try { window.dispatchEvent(new Event(PATH_EVENT)); } catch { }
}
