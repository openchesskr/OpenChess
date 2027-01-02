// (v0.9.8) 시작 화면(app/startScreen.jsx)에서 고른 곳이 플레이 탭 안쪽 화면일 때, 플레이 탭이 처음 그려지며 한 번 읽어 그 화면부터 연다.
let want = null;
/** "bot"(일반 대국의 봇 고르기) | "puzzle"(퍼즐 경로) */
export const askPlayScreen = (k) => { want = k; };
export const wantsPlayScreen = (k) => want === k;
export const clearPlayScreen = () => { want = null; };
