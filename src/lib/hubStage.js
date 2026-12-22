// (v0.8.8, 사용자 요청) 플레이 탭 미니게임 버튼의 "무대" — 버튼마다 8×8 보드가 꽉 차고, 이름과 레이팅은 아래 두세 줄에 놓인다.
//  기물이 서거나 움직여도 되는 칸은 위 다섯 줄(8~4랭크) 중 가운데 육각형 홈·둥근 바깥 모서리에 걸리지 않는 칸뿐이다.
//  화면(play.jsx)·장면 생성기(scripts/build-hub-scenes.mjs)·검사(scripts/check-hub-scenes.mjs)가 이 표 하나를 함께 쓴다. 칸은 "열,줄"(왼쪽 위가 0,0).
export const STAGE_COLS = 8, STAGE_ROWS = 5;
const BLOCKED = {
  coord: ["0,0"],                       // 위 왼쪽 버튼 — 육각형 홈은 여섯째 줄부터라 바깥 모서리만
  knight: ["7,0", "0,0"],               // 위 오른쪽 버튼
  attack: ["0,0", "5,0", "6,0", "7,0", "6,1", "7,1", "6,2", "7,2"],   // 아래 왼쪽 버튼 — 오른쪽 위가 육각형 홈
  rush: ["7,0", "2,0", "1,0", "0,0", "1,1", "0,1", "1,2", "0,2"],     // 아래 오른쪽 버튼 — 왼쪽 위가 육각형 홈
};
const SETS = Object.fromEntries(Object.entries(BLOCKED).map(([k, v]) => [k, new Set(v)]));
export const stageBlocked = (mode) => SETS[mode];
export const stageOk = (mode, c, r) => c >= 0 && r >= 0 && c < STAGE_COLS && r < STAGE_ROWS && !SETS[mode].has(c + "," + r);
