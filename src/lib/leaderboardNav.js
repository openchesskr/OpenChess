// (v0.8.1, 사용자 요청) 플레이 탭 각 모드의 "랭킹" — 예전엔 모드 안의 별도 랭킹 화면을 열었다. 이제 소셜 탭 리더보드(app/puzzleSide.jsx Leaderboards)로 가서
//  그 모드의 순위를 바로 보여 준다. 플레이 탭은 이 함수만 부르고, App이 소셜 탭으로 옮기며(oc:open-leaderboard), 리더보드가 요청을 받아 그 종목으로 넘긴다.
//  key: chess | coord | knight | attack | rush | deckmate (리더보드 LB_PAGES 키), tc: 일반 대국 시간 분류(bullet·blitz·rapid·standard).
export const LEADERBOARD_EVENT = "oc:open-leaderboard";
let pending = null;
export function openLeaderboard(key, tc = null) {
  pending = { key, tc, nonce: Date.now() };
  try { window.dispatchEvent(new CustomEvent(LEADERBOARD_EVENT, { detail: pending })); } catch { /* 이벤트를 못 보내도 pending은 남는다 */ }
}
/** 아직 처리하지 않은 요청을 꺼낸다(한 번만). 리더보드가 처음 그려질 때 부른다(소셜 탭이 아직 안 그려졌을 때 온 요청). */
export function takePendingLeaderboard() { const p = pending; pending = null; return p; }
/** 게임 키(chess_blitz·coord 등) → 리더보드 키·시간 분류 */
export function leaderboardTarget(game) {
  const g = String(game || "");
  if (g.startsWith("chess_")) return { key: "chess", tc: g.slice(6) };
  return { key: g, tc: null };
}
