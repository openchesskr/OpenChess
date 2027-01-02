// (v0.9.8, 사용자 요청) 시작 화면 튜토리얼의 내용. 화면은 app/startTour.jsx, 포지션과 수가 실제 규칙에 맞는지는 scripts/check-start-tour.mjs가 검사한다.
//  fen: 기물 배치(없으면 앞 단계에서 이어진다). view: [왼쪽 파일 번호(0=a), 아래 랭크, 한 변의 칸 수]. move: 둘 수, reply: 상대의 응수. mate: 체크메이트로 끝난다(상대 킹이 쓰러진다).
//  bar: 평가 막대에서 흰 부분의 비율 [두기 전, 둔 뒤], arrow: 추천 수 화살표, label: 둔 뒤에 뜨는 오프닝 이름.
import { t } from "./i18n.js";

const BACK_RANK = [2, 3, 6], FULL = [0, 1, 8];
export const TOURS = {
  learn: {
    cta: () => t("첫 레슨 시작"),
    steps: [
      { view: [2, 2, 4], fen: "k7/8/8/8/8/8/3P4/6K1", move: "d2d3", head: () => t("폰은 앞으로 한 칸"), todo: () => t("폰을 누르고 금색 칸 누르기. 끌어서 놓아도 됨"), done: () => t("처음 움직일 때는 두 칸도 가능. 뒤로는 갈 수 없음") },
      { view: [2, 2, 4], fen: "k7/8/8/8/2PPP3/3N4/8/6K1", move: "d3e5", head: () => t("나이트는 ㄱ자로 점프"), todo: () => t("앞을 막은 폰을 넘어 금색 칸으로"), done: () => t("다른 기물을 뛰어넘을 수 있는 유일한 기물") },
      { view: [2, 2, 4], fen: "k7/8/8/3b4/8/8/3R4/6K1", move: "d2d5", head: () => t("상대 기물은 잡아서 치우기"), todo: () => t("룩을 직선으로 움직여 비숍 잡기"), done: () => t("잡은 기물의 칸을 그대로 차지") },
    ],
  },
  bot: {
    cta: () => t("상대 고르기"),
    steps: [
      { view: FULL, fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR", move: "e2e4", reply: "e7e5", head: () => t("내가 두면 봇도 한 수"), todo: () => t("가운데 폰을 두 칸 앞으로"), done: () => t("백이 먼저. 그다음부터 번갈아 한 수씩") },
      { view: FULL, move: "g1f3", reply: "b8c6", head: () => t("기물을 꺼내 중앙으로"), todo: () => t("나이트로 상대 폰 노리기"), done: () => t("봇도 나이트를 꺼내 폰을 지킴") },
      { view: BACK_RANK, fen: "6k1/5ppp/8/8/8/4R3/5PPP/6K1", move: "e3e8", mate: true, head: () => t("킹이 달아날 곳 없으면 승리"), todo: () => t("룩을 맨 윗줄까지 올리기"), done: () => t("체크메이트. 대국은 여기서 끝") },
    ],
  },
  puzzle: {
    cta: () => t("첫 퍼즐 풀기"),
    steps: [
      { view: BACK_RANK, fen: "6k1/5p1p/5B2/6Q1/8/8/5PPP/6K1", move: "g5g7", mate: true, head: () => t("정답은 단 한 수"), todo: () => t("퀸을 킹 바로 앞으로"), done: () => t("비숍이 퀸을 지켜 킹이 잡을 수 없는 체크메이트") },
      { view: BACK_RANK, fen: "8/5k2/3R4/2R5/8/8/8/1K6", move: "c5c7", reply: "f7f8", head: () => t("상대의 다음 수까지 읽기"), todo: () => t("룩으로 킹이 있는 줄 공격"), done: () => t("맨 윗줄로 밀려난 킹") },
      { view: BACK_RANK, move: "d6d8", mate: true, head: () => t("마지막 수로 마무리"), todo: () => t("남은 룩을 맨 윗줄로"), done: () => t("두 수 만에 체크메이트") },
    ],
  },
  browse: {
    cta: () => t("분석 보드 열기"),
    steps: [
      { view: FULL, fen: "rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R", move: "f3h4", bar: [0.56, 0.9], head: () => t("수마다 달라지는 평가"), todo: () => t("나이트로 퀸을 잡고 왼쪽 막대 보기"), done: () => t("흰 부분이 길수록 백이 유리") },
      { view: FULL, fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R", move: "f1c4", bar: [0.53, 0.54], arrow: true, label: "Italian Game", head: () => t("화살표는 엔진의 추천"), todo: () => t("화살표를 따라 비숍 옮기기"), done: () => t("둔 수에 맞는 오프닝 이름까지 표시") },
    ],
  },
};
/** "e2" → [파일 0~7, 랭크 1~8] */
export const sqXY = (s) => [s.charCodeAt(0) - 97, +s[1]];
/** FEN 배치 → [{ id, t, w, sq }] */
export function tourPieces(fen) {
  const out = [];
  fen.split("/").forEach((row, r) => { let f = 0; for (const ch of row) { if (+ch) f += +ch; else { const sq = String.fromCharCode(97 + f) + (8 - r); out.push({ id: sq, t: ch.toLowerCase(), w: ch < "a", sq }); f++; } } });
  return out;
}
/** 한 수를 둔 뒤의 기물. 잡힌 기물은 그 자리에 두고 gone으로 표시한다(사라지는 움직임용). */
export const tourMove = (list, mv) => list.map((p) => (p.gone ? p : p.sq === mv.slice(0, 2) ? { ...p, sq: mv.slice(2, 4) } : p.sq === mv.slice(2, 4) ? { ...p, gone: true } : p));
