import { T } from "./theme.js";

import { t } from "./i18n.js";
// 수 등급(brilliant~blunder)별 색·표 행 순서·배지 이미지 — 화면마다 숫자·색이 어긋나지 않도록 한곳에 둔다.
export const QCOLOR = { brilliant: T.brilliant, best: T.best, only: T.only, excellent: T.excellent, good: T.good, inaccuracy: T.inaccuracy, miss: "#C8562F", mistake: T.mistake, blunder: T.blunder, book: T.book, tricky: T.tricky, pending: T.inkSoft };
export const ANALYSIS_KIND_ROWS = [["brilliant", t("탁월한 수")], ["only", t("유일한 수")], ["tricky", t("까다로운 수")], ["best", t("최선의 수")], ["excellent", t("우수한 수")], ["good", t("좋은 수")], ["book", t("이론")], ["inaccuracy", t("부정확")], ["mistake", t("실수")], ["miss", t("놓친 수")], ["blunder", t("블런더")]];
// (v0.9.5, 사용자 선택) 직접 그린 둥근 십각형 파셋 배지. scripts/build-move-badges.mjs가 만든다(손으로 고치지 말 것). 흰 테두리까지 그림에 들어 있으니
// 화면에서 색 원으로 다시 감싸지 않는다(check-move-fx가 검사). "miss"는 놓친 수.
export const PENDING_BADGE_SRC = "/move-badges/pending.svg";   // 등급이 정해지기 전의 회색 바탕(점 셋은 components/badges.jsx)
export const BADGE_ICON_SRC = {
  brilliant: "/move-badges/brilliant.svg",
  only: "/move-badges/only.svg",
  best: "/move-badges/best.svg",
  excellent: "/move-badges/excellent.svg",
  good: "/move-badges/good.svg",
  book: "/move-badges/book.svg",
  tricky: "/move-badges/tricky.svg",
  inaccuracy: "/move-badges/inaccuracy.svg",
  mistake: "/move-badges/mistake.svg",
  blunder: "/move-badges/blunder.svg",
  miss: "/move-badges/miss.svg",
};
